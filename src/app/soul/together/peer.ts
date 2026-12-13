import { message, total, type Invitation, type Signal } from './types';

const chunk = 16 * 1024;
const block = 1024 * 1024;
const digest = async (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
interface Events {
  record: (state: string) => void;
  signal: (s: Signal) => void;
  progress: (n: number) => void;
  received: (files: File[]) => void;
  error: (s: string) => void;
  route: (s: string) => void;
  voice: (stream: MediaStream) => void;
}
export class TogetherPeer {
  private pc: RTCPeerConnection;
  private closed = false;
  private channel?: RTCDataChannel;
  private candidates: RTCIceCandidateInit[] = [];
  private negotiation = Promise.resolve();
  private mic?: MediaStreamTrack;
  private timeout: ReturnType<typeof setTimeout>;
  private routeTimer?: ReturnType<typeof setInterval>;
  constructor(
    private session: Invitation,
    config: RTCConfiguration,
    files: File[],
    private events: Events
  ) {
    const pc = (this.pc = new RTCPeerConnection(config));
    this.timeout = setTimeout(() => this.fail(new Error('连接超时，请检查网络与 TURN 配置后重新邀请')), 45000);
    pc.onicecandidate = (e) => {
      if (e.candidate && !this.closed) events.signal({ ...e.candidate.toJSON(), type: 'candidate' });
    };
    pc.ontrack = (e) => {
      if (e.track.kind === 'audio') events.voice(new MediaStream([e.track]));
    };
    pc.onconnectionstatechange = () => {
      events.record(pc.connectionState);
      if (pc.connectionState === 'failed') this.fail(new Error('连接失败，请检查网络和中继配置'));
      if (pc.connectionState === 'connected') {
        clearTimeout(this.timeout);
        void this.route();
        if (!this.routeTimer) this.routeTimer = setInterval(() => void this.route(), 10000);
      }
    };
    pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (session.host) {
      const ch = (this.channel = pc.createDataChannel('together', { ordered: true }));
      ch.onopen = () => {
        events.record('channel_open');
        if (session.files.length) void this.send(ch, files).catch((e) => this.fail(e));
      };
      ch.onclose = () => this.channelClosed();
      void pc
        .setLocalDescription()
        .then(() => {
          if (!this.closed) events.signal(pc.localDescription!.toJSON());
        })
        .catch((e) => this.fail(e));
    } else
      pc.ondatachannel = (e) => {
        if (this.channel || e.channel.label !== 'together') {
          e.channel.close();
          return;
        }
        this.channel = e.channel;
        this.receive(e.channel);
      };
  }
  private async route() {
    try {
      const stats = await this.pc.getStats();
      stats.forEach((item) => {
        if (item.type !== 'transport' || !item.selectedCandidatePairId) return;
        const pair = stats.get(item.selectedCandidatePairId);
        if (!pair || this.closed) return;
        const relay = [pair.localCandidateId, pair.remoteCandidateId].some(
          (id) => stats.get(id)?.candidateType === 'relay'
        );
        this.events.route(relay ? 'TURN 中继' : 'WebRTC 直连');
      });
    } catch {
      /* Diagnostics must not interrupt a transfer. */
    }
  }
  signal(value: Signal) {
    this.negotiation = this.negotiation
      .then(async () => {
        const pc = this.pc;
        if (this.closed) return;
        if (value.type === 'candidate') {
          if (!pc.remoteDescription) this.candidates.push(value);
          else await pc.addIceCandidate(value);
          return;
        }
        await pc.setRemoteDescription(value);
        for (const c of this.candidates.splice(0)) await pc.addIceCandidate(c);
        if (value.type === 'offer') {
          await pc.setLocalDescription();
          if (!this.closed) this.events.signal(pc.localDescription!.toJSON());
        }
      })
      .catch((e) => this.fail(e));
  }
  get needsRepair() {
    return this.closed || this.pc.connectionState === 'failed' || this.channel?.readyState !== 'open';
  }
  private paused = false;
  private continueTransfer?: () => void;
  private cancelAck?: () => void;
  suspend(paused: boolean) {
    this.paused = paused;
    if (!paused) this.continueTransfer?.();
    if (this.mic) this.mic.enabled = !paused;
  }
  async microphone(on: boolean) {
    const sender = this.pc.getTransceivers()[0]?.sender;
    if (!on) {
      this.mic?.stop();
      this.mic = undefined;
      await sender?.replaceTrack(null);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const track = stream.getAudioTracks()[0];
    if (this.closed) {
      track.stop();
      return;
    }
    try {
      await sender.replaceTrack(track);
      this.mic = track;
      track.enabled = !this.paused;
    } catch (e) {
      track.stop();
      throw e;
    }
  }
  // Each block is independently checked and acknowledged before advancing.
  private async send(ch: RTCDataChannel, files: File[]) {
    let sent = 0;
    for (const file of files) {
      for (let start = 0; start < file.size; start += block) {
        const buffer = await file.slice(start, start + block).arrayBuffer();
        const checksum = await digest(buffer);
        if (this.paused && !this.closed) await new Promise<void>(resolve => { this.continueTransfer = resolve; });
        this.continueTransfer = undefined;
        if (this.closed) return;
        for (let n = 0; n < buffer.byteLength; n += chunk) ch.send(buffer.slice(n, n + chunk));
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('接收确认超时，请重新邀请')), 90000);
          this.cancelAck = () => { clearTimeout(timeout); reject(new Error('传输已取消')); };
          ch.onmessage = (e) => {
            this.cancelAck = undefined;
            clearTimeout(timeout);
            ch.onmessage = null;
            if (e.data === checksum) resolve();
            else reject(new Error('校验失败，传输已停止'));
          };
          ch.send(checksum);
        });
        sent += buffer.byteLength;
        this.events.progress(sent / total(files));
      }
    }
  }
  private receive(ch: RTCDataChannel) {
    ch.binaryType = 'arraybuffer';
    let parts: ArrayBuffer[] = [],
      blocks: Blob[] = [],
      size = 0,
      current = 0,
      received = 0,
      checking = false;
    const files: File[] = [];
    ch.onclose = () => this.channelClosed();
    ch.onmessage = async (e) => {
      try {
        const f = this.session.files[files.length];
        if (!f || checking) throw new Error('接收顺序异常');
        const expected = Math.min(block, f.size - current);
        if (e.data instanceof ArrayBuffer) {
          if (
            !e.data.byteLength ||
            e.data.byteLength > chunk ||
            size + e.data.byteLength > expected ||
            parts.length >= 128
          )
            throw new Error('分块大小异常');
          parts.push(e.data);
          size += e.data.byteLength;
          return;
        }
        checking = true;
        const blob = new Blob(parts);
        if (size !== expected || (await digest(await blob.arrayBuffer())) !== e.data) throw new Error('文件校验失败');
        if (this.closed) return;
        ch.send(e.data);
        blocks.push(blob);
        received += size;
        current += size;
        size = 0;
        parts = [];
        if (current === f.size) {
          files.push(new File(blocks, f.name, { type: f.type }));
          current = 0;
          blocks = [];
        }
        checking = false;
        this.events.progress(received / total(this.session.files));
        if (files.length === this.session.files.length) this.events.received(files);
      } catch (err) {
        this.fail(err);
      }
    };
  }
  private channelClosed() {
    this.events.record('channel_closed');
    if (!this.closed) this.fail(new Error('连接已关闭，可重新邀请'));
  }
  private fail(e: unknown) {
    if (!this.closed) {
      this.events.error(message(e));
      this.close();
    }
  }
  close() {
    this.closed = true;
    clearTimeout(this.timeout);
    clearInterval(this.routeTimer);
    this.cancelAck?.();
    this.continueTransfer?.();
    this.mic?.stop();
    this.channel?.close();
    this.pc.close();
  }
}
