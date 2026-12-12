import type { Socket } from 'socket.io-client';

export type Device = {
  id: string;
  name: string;
  kind: 'phone' | 'tablet' | 'computer';
};
export type Entry = { id: string; by: string; name: string; digest: string; time: number; pin: boolean };
export type Room = { id: string; code: string; local: boolean; members: Device[]; items: Entry[] };
export type Content = { text: string } | { file: string; size: number; mime: string; thumbnail?: string };
type Link = {
  pc: RTCPeerConnection;
  channel?: RTCDataChannel;
  pending: RTCIceCandidateInit[];
  state: 'connecting' | 'ready' | 'failed';
  timer?: number;
  sending: boolean;
};
type Download = { parts: ArrayBuffer[]; offset: number; paused: boolean; preview: boolean; timer?: number };
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; retry?: boolean };

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const FRAME = 16 * 1024 - 40; // UUID, uint32 offset and payload fit one 16 KiB SCTP message.
const BATCH = FRAME * 16;
export const MAX_FILE = 256 * 1024 * 1024;
const MAX_BODY = 48 * 1024;

async function hash(raw: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(raw));
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
}

export const isImage = (mime: string) => /^image\/(png|jpeg|webp|gif|avif|bmp|heic|heif)$/i.test(mime);

// A small inline JPEG travels with the encrypted metadata. Full bytes stay on demand.
async function thumbnail(file: File) {
  if (!isImage(file.type) || file.size > 16 * 1024 * 1024) return;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 240 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.72);
    return data.length <= 24000 ? data : undefined;
  } catch {
    return;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function saveFile(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

// The server sequences IDs and digests. The room never sends user content through Socket.IO.
export class RelayMesh {
  room: Room | null = null;
  stun: string[] = [];
  links = new Map<string, Link>();
  bodies = new Map<string, Content>();
  files = new Map<string, File>();
  preview: { id: string; name: string; url: string } | null = null;
  downloads = new Map<string, Download>();
  private pending = new Set<string>();
  private offered = new Map<string, Set<string>>();

  constructor(
    private socket: Socket,
    private update: () => void,
    private warn: (reason: string) => void
  ) {}

  private removeLink(id: string) {
    const link = this.links.get(id);
    this.links.delete(id);
    clearTimeout(link?.timer);
    link?.channel?.close();
    link?.pc.close();
    for (const sources of this.offered.values()) sources.delete(id);
    for (const item of this.room?.items || []) if (item.by === id) this.pause(item.id);
  }

  private forget(id: string) {
    clearTimeout(this.downloads.get(id)?.timer);
    if (this.preview?.id === id) {
      URL.revokeObjectURL(this.preview.url);
      this.preview = null;
    }
    this.bodies.delete(id);
    this.files.delete(id);
    this.downloads.delete(id);
    this.offered.delete(id);
  }

  close() {
    for (const id of this.links.keys()) this.removeLink(id);
    for (const id of this.bodies.keys()) this.forget(id);
    this.offered.clear();
    this.pending.clear();
    this.room = null;
  }

  sync(room: Room | null) {
    if (!room || room.id !== this.room?.id) this.close();
    this.room = room;
    if (!room) {
      this.update();
      return;
    }
    const ids = new Set(room.items.map((i) => i.id));
    for (const id of this.bodies.keys()) {
      if (ids.has(id)) this.pending.delete(id);
      else if (!this.pending.has(id)) this.forget(id);
    }
    for (const id of this.links.keys()) if (!room.members.some((m) => m.id === id)) this.removeLink(id);
    for (const m of room.members) {
      if (m.id === this.socket.id) continue;
      if (!this.links.has(m.id)) this.connect(m.id);
      this.ask(m.id);
    }
    this.update();
  }

  private signal(to: string, signal: Signal) {
    if (this.room && this.socket.connected) this.socket.emit('signal', { room: this.room.id, to, signal });
  }

  retry(id: string) {
    if (!this.links.has(id)) return;
    this.signal(id, { retry: true });
    this.removeLink(id);
    this.connect(id);
    this.update();
  }

  private connect(id: string) {
    const pc = new RTCPeerConnection({ iceServers: this.stun.length ? [{ urls: this.stun }] : [] });
    const link: Link = { pc, pending: [], state: 'connecting', sending: false };
    this.links.set(id, link);
    const current = () => this.links.get(id) === link;
    const fail = () => {
      if (!current()) return;
      link.state = 'failed';
      this.update();
    };
    link.timer = window.setTimeout(fail, 18_000);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') fail();
    };
    pc.onicecandidate = (e) => {
      if (current() && e.candidate) this.signal(id, { candidate: e.candidate.toJSON() });
    };
    const bind = (channel: RTCDataChannel) => {
      if (!current() || link.channel) {
        channel.close();
        return;
      }
      link.channel = channel;
      channel.binaryType = 'arraybuffer';
      channel.onopen = () => {
        if (!current()) return;
        clearTimeout(link.timer);
        link.state = 'ready';
        this.ask(id);
        this.update();
      };
      channel.onclose = fail;
      channel.onerror = fail;
      channel.onmessage = (e) => {
        if (current()) void this.receive(id, link, e.data).catch(() => this.warn('传输中断，请重试'));
      };
    };
    // A deterministic initiator prevents simultaneous offers.
    if (this.socket.id! < id) {
      bind(pc.createDataChannel('relay'));
      pc.setLocalDescription()
        .then(() => {
          if (current() && pc.localDescription) this.signal(id, { description: pc.localDescription.toJSON() });
        })
        .catch(fail);
    } else pc.ondatachannel = (e) => bind(e.channel);
  }

  async handleSignal({ room, from, signal }: { room: string; from: string; signal: Signal }) {
    const link = this.links.get(from);
    if (!link || room !== this.room?.id) return;
    if (signal.retry) {
      this.removeLink(from);
      this.connect(from);
      this.update();
      return;
    }
    const { pc, pending } = link;
    try {
      if (signal.description) {
        const offer = signal.description.type === 'offer';
        if (offer !== this.socket.id! > from) return;
        await pc.setRemoteDescription(signal.description);
        for (const candidate of pending.splice(0)) await pc.addIceCandidate(candidate);
        if (offer) {
          await pc.setLocalDescription();
          if (this.links.get(from) === link && pc.localDescription) this.signal(from, { description: pc.localDescription.toJSON() });
        }
      } else if (signal.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
        else if (pending.length < 64) pending.push(signal.candidate);
      }
    } catch {
      if (this.links.get(from) === link && signal.description) {
        link.state = 'failed';
        this.update();
      }
    }
  }

  private send(to: string, message: object) {
    const ch = this.links.get(to)?.channel;
    if (ch?.readyState !== 'open' || ch.bufferedAmount > 2 * 1024 * 1024) return false;
    try {
      ch.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  private ask(peer: string) {
    if (this.links.get(peer)?.state !== 'ready') return;
    for (const item of this.room?.items || []) {
      if (this.bodies.has(item.id)) continue;
      if (item.by !== peer && this.links.has(item.by) && this.links.get(item.by)?.state !== 'failed') continue;
      const sources = this.offered.get(item.id) || new Set<string>();
      if (!sources.has(peer) && this.send(peer, { get: item.id })) {
        sources.add(peer);
        this.offered.set(item.id, sources);
      }
    }
  }

  async publish(value: string | File) {
    const room = this.room;
    if (!room || !this.socket.connected) return;
    if (typeof value === 'string' && encoder.encode(JSON.stringify({ text: value })).length > MAX_BODY) {
      value = new File([value], '接力文本.txt', { type: 'text/plain' });
    }
    if (typeof value !== 'string' && value.size > MAX_FILE) {
      this.warn('单个文件最大 256 MB，请拆分后发送');
      return;
    }
    // The random salt only travels over DTLS. The index cannot reveal guessed short clipboard values.
    const salt = crypto.randomUUID();
    const body = typeof value === 'string' ? { text: value, salt } : { file: value.name, size: value.size, mime: value.type, thumbnail: await thumbnail(value), salt };
    const id = crypto.randomUUID();
    const digest = await hash(JSON.stringify(body));
    if (this.room?.id !== room.id || !this.socket.connected) return;
    this.pending.add(id);
    this.bodies.set(id, body);
    if (typeof value !== 'string') this.files.set(id, value);
    this.socket.emit('publish', { room: room.id, id, digest });
    window.setTimeout(() => {
      if (this.pending.delete(id)) {
        this.forget(id);
        this.warn('共享失败，请重试');
      }
    }, 8000);
  }

  private async receive(from: string, link: Link, data: string | ArrayBuffer) {
    if (typeof data !== 'string') {
      this.chunk(from, data);
      return;
    }
    if (data.length > 64000) return;
    let packet;
    try {
      packet = JSON.parse(data);
    } catch {
      return;
    }
    if (!packet || typeof packet !== 'object') return;
    const { get, id, body, offset } = packet;
    if (typeof get === 'string') {
      const content = this.bodies.get(get);
      if (content) this.send(from, { id: get, body: content });
      return;
    }
    const item = this.room?.items.find((i) => i.id === id);
    if (!item) return;
    if (body && !this.bodies.has(id)) {
      if (typeof body !== 'object' || Array.isArray(body)) return;
      if ('text' in body) {
        if (typeof body.text !== 'string' || 'file' in body) return;
      } else if (
        !(
          typeof body.file === 'string' &&
          body.file.length <= 512 &&
          typeof body.mime === 'string' &&
          (body.thumbnail === undefined ||
            (isImage(body.mime) && typeof body.thumbnail === 'string' && body.thumbnail.length <= 24000 && /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(body.thumbnail))) &&
          Number.isInteger(body.size) &&
          body.size >= 0 &&
          body.size <= MAX_FILE
        )
      )
        return;
      if (this.links.get(from) !== link || (await hash(JSON.stringify(body))) !== item.digest || !this.room?.items.some((i) => i.id === id && i.digest === item.digest)) return;
      this.bodies.set(id, body);
      this.update();
    } else if (item.by === this.socket.id && Number.isInteger(offset) && offset >= 0 && !link.sending) {
      const file = this.files.get(id);
      if (!file || offset >= file.size || !link.channel || link.channel.bufferedAmount > 1024 * 1024) return;
      link.sending = true;
      try {
        const bytes = new Uint8Array(await file.slice(offset, offset + BATCH).arrayBuffer());
        if (this.links.get(from) !== link || !this.files.has(id)) return;
        for (let pos = 0; pos < bytes.length; pos += FRAME) {
          const part = bytes.subarray(pos, pos + FRAME);
          const frame = new Uint8Array(40 + part.length);
          frame.set(encoder.encode(id));
          new DataView(frame.buffer).setUint32(36, offset + pos);
          frame.set(part, 40);
          link.channel.send(frame.buffer);
        }
      } finally {
        link.sending = false;
      }
    }
  }

  pause(id: string) {
    const d = this.downloads.get(id);
    if (d) {
      clearTimeout(d.timer);
      d.paused = true;
      this.update();
    }
  }

  closePreview() {
    if (this.preview) URL.revokeObjectURL(this.preview.url);
    this.preview = null;
    this.update();
  }

  private display(id: string, file: File) {
    if (!isImage(file.type)) return;
    if (this.preview) URL.revokeObjectURL(this.preview.url);
    this.preview = { id, name: file.name, url: URL.createObjectURL(file) };
    this.update();
  }

  download(item: Entry, preview = false) {
    const body = this.bodies.get(item.id);
    if (!body || !('file' in body)) return;
    const local = this.files.get(item.id);
    if (local) {
      if (preview) this.display(item.id, local);
      else saveFile(local);
      return;
    }
    for (const id of this.downloads.keys()) if (id !== item.id) this.pause(id);
    const d = this.downloads.get(item.id) || { parts: [], offset: 0, paused: false, preview };
    d.preview = preview;
    d.paused = false;
    this.downloads.set(item.id, d);
    this.pull(item, d);
    this.update();
  }

  private pull(item: Entry, d: Download) {
    clearTimeout(d.timer);
    const body = this.bodies.get(item.id);
    if (!body || !('file' in body)) return;
    if (d.offset === body.size) {
      const file = new File(d.parts, body.file.replace(/[\\/]/g, '_'), { type: body.mime });
      this.downloads.delete(item.id);
      if (d.preview) this.display(item.id, file);
      else {
        saveFile(file);
        this.update();
      }
      return;
    }
    const stall = () => {
      this.pause(item.id);
      this.warn('接收已暂停，可继续传输');
    };
    if (!this.send(item.by, { id: item.id, offset: d.offset })) {
      stall();
      return;
    }
    d.timer = window.setTimeout(stall, 20_000);
  }

  private chunk(from: string, data: ArrayBuffer) {
    if (!(data instanceof ArrayBuffer) || data.byteLength <= 40 || data.byteLength > FRAME + 40) return;
    const id = decoder.decode(new Uint8Array(data, 0, 36));
    const item = this.room?.items.find((i) => i.id === id);
    const d = this.downloads.get(id);
    const body = this.bodies.get(id);
    if (
      !item ||
      item.by !== from ||
      !body ||
      !('file' in body) ||
      !d ||
      d.paused ||
      new DataView(data).getUint32(36) !== d.offset ||
      data.byteLength - 40 !== Math.min(FRAME, body.size - d.offset)
    )
      return;
    d.parts.push(data.slice(40));
    d.offset += data.byteLength - 40;
    if (d.offset === body.size || d.offset % BATCH === 0) {
      this.pull(item, d);
      this.update();
    }
  }
}
