// Record only the canvas and the Web Audio mix. No microphone or display capture.
export type Recording = { file: File; format: 'MP4' | 'WebM'; withAudio: boolean };

function formats(audio: boolean) {
  const aac = audio ? ',mp4a.40.2' : '';
  const opus = audio ? ',opus' : '';
  return [
    'video/mp4;codecs=avc1.42E028' + aac,
    'video/mp4;codecs=avc1.42E01E' + aac,
    'video/mp4;codecs=avc1' + aac,
    'video/mp4',
    'video/webm;codecs=vp8' + opus,
    'video/webm;codecs=vp9' + opus,
    'video/webm'
  ].filter(type => {
    try {
      return !window.MediaRecorder.isTypeSupported || window.MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

// Chromium's live WebM has an unknown-sized Segment, then a short Info and
// Tracks with no seek table. Only modify that layout. Indexed files and
// unfamiliar EBML sizes are left intact, and the video payload isn't read.
async function timedWebM(blob: Blob, elapsed: number) {
  if (!(elapsed > 0)) return blob;
  try {
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    const marker = [0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255, 0x15, 0x49, 0xa9, 0x66];
    const segment = head.findIndex((byte, i) => byte === 0x18 && marker.every((v, k) => head[i + k] === v));
    if (segment < 0) return blob;
    const size = segment + marker.length;
    if (head[size] < 128 || head[size] + 11 >= 255) return blob;
    const end = size + 1 + head[size] - 128;
    if (![0x16, 0x54, 0xae, 0x6b].every((v, i) => head[end + i] === v)) return blob;
    let scale = 1_000_000;
    for (let p = size + 1; p < end;) {
      const width = head[p] & 128 ? 1 : head[p] & 64 ? 2 : 3;
      if (width === 3 && !(head[p] & 32)) return blob;
      let id = 0;
      for (let k = 0; k < width; k++) id = id * 256 + head[p++];
      if (id === 0x4489 || p >= end || head[p] < 128) return blob;
      const n = head[p++] - 128;
      if (p + n > end) return blob;
      if (id === 0x2ad7b1) {
        if (n > 4) return blob;
        scale = 0;
        for (let i = 0; i < n; i++) scale = scale * 256 + head[p + i];
        if (!scale) return blob;
      }
      p += n;
    }
    const duration = new Uint8Array(11);
    duration.set([0x44, 0x89, 0x88]);
    new DataView(duration.buffer).setFloat64(3, elapsed * 1_000_000 / scale);
    head[size] += duration.length;
    return new Blob([head.subarray(0, end), duration, blob.slice(end)], { type: blob.type });
  } catch {
    return blob;
  }
}

async function makeFile(chunks: Blob[], mime: string, elapsed: number, withAudio: boolean): Promise<Recording> {
  const mp4 = /^video\/mp4/i.test(mime);
  const type = mp4 ? 'video/mp4' : 'video/webm';
  const data = new Blob(chunks, { type });
  const blob = mp4 ? data : await timedWebM(data, elapsed);
  const file = new File([blob], '烟花-' + Date.now() + (mp4 ? '.mp4' : '.webm'), { type });
  return { file, format: mp4 ? 'MP4' : 'WebM', withAudio };
}

export class SkyRecorder {
  static supported() {
    return (
      typeof window !== 'undefined' &&
      typeof window.MediaRecorder === 'function' &&
      typeof window.HTMLCanvasElement?.prototype.captureStream === 'function' &&
      typeof window.File === 'function' &&
      (formats(true).length > 0 || formats(false).length > 0)
    );
  }

  private end?: () => void;

  constructor(private canvas: HTMLCanvasElement, private audio: MediaStream | null) {}

  // Start capture and encoding synchronously in the originating user gesture.
  start(): Promise<Recording> {
    if (this.end) throw new Error('请先结束录制');
    if (!SkyRecorder.supported()) throw new Error('请用 Safari 或 Chrome 录制');
    let stream: MediaStream;
    let sound: MediaStreamTrack | undefined;
    let watchdog: number | undefined;
    const release = () => {
      window.clearTimeout(watchdog);
      for (const track of stream?.getVideoTracks() ?? []) track.stop();
      sound?.stop();
      this.end = undefined;
    };
    try {
      stream = this.canvas.captureStream(30);
      if (!stream.getVideoTracks().length) throw new Error();
      const source = this.audio?.getAudioTracks().find(track => track.readyState !== 'ended');
      if (source) {
        const clone = source.clone();
        if (clone === source) throw new Error();
        sound = clone;
        stream.addTrack(sound);
      }
    } catch {
      release();
      throw new Error('无法采集画面或声音');
    }

    const types = formats(!!sound);
    return new Promise<Recording>((resolve, reject) => {
      let stopped: number | undefined;
      let recorder: MediaRecorder;
      const detach = () => {
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
        if (recorder.state !== 'inactive') {
          try { recorder.stop(); } catch { /* The encoder may already have failed. */ }
        }
      };
      const fail = (message: string) => {
        if (recorder) detach();
        release();
        reject(new Error(message));
      };

      // Some phones accept AVC but fail to start at the canvas dimensions.
      // Retry only during startup, never silently discard a successful take.
      const begin = () => {
        while (types.length) {
          const mimeType = types.shift()!;
          try {
            recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
            const chunks: Blob[] = [];
            const started = performance.now();
            recorder.ondataavailable = e => {
              if (e.data?.size) chunks.push(e.data);
            };
            const retryOrFail = (message: string) => {
              if (!chunks.length && stopped === undefined && performance.now() - started < 500 && types.length) {
                detach();
                begin();
              } else fail(message);
            };
            recorder.onerror = () => retryOrFail('录制中断，请重试');
            recorder.onstop = () => {
              const elapsed = (stopped ?? performance.now()) - started;
              if (!chunks.length) {
                retryOrFail('没有录到画面，请重试');
                return;
              }
              const type = [chunks[0].type, recorder.mimeType].find(value => /^video\/(mp4|webm)/i.test(value)) || mimeType;
              detach();
              release();
              makeFile(chunks, type, elapsed, !!sound).then(resolve, () => reject(new Error('生成视频失败')));
            };
            recorder.start(1000);
            return;
          } catch {
            if (recorder) detach();
          }
        }
        fail('当前设备无法录制视频');
      };
      this.end = () => {
        if (stopped !== undefined) return;
        stopped = performance.now();
        // Backgrounded WebKit sessions may not deliver the final stop event.
        watchdog = window.setTimeout(() => fail('录制超时，请重试'), 8_000);
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          fail('无法结束录制');
        }
      };
      begin();
    });
  }

  stop() {
    this.end?.();
  }

  static canShare(file: File) {
    try {
      return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
    } catch {
      return false;
    }
  }

  static async share(file: File) {
    if (!SkyRecorder.canShare(file)) throw new Error('分享不可用，请先保存');
    return navigator.share({ files: [file] });
  }

  static download(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.rel = 'noopener';
    link.target = '_blank';
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  }
}
