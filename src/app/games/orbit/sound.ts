const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

interface Tone { from: number; to?: number; at?: number; length: number; gain: number; wave?: OscillatorType }

/** 合成音效，没有音频文件。 */
export class OrbitAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  /** 在点击事件里调用，手机浏览器才允许出声。 */
  unlock() {
    this.context();
  }

  dispose() {
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private context() {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  private play(tones: Tone[]) {
    const ctx = this.context();
    if (!ctx) return;
    for (const { from, to = from, at = 0, length, gain, wave = 'sine' } of tones) {
      const start = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, start);
      osc.frequency.exponentialRampToValueAtTime(to, start + length);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + length + 0.02);
    }
  }

  switchLane(lane: number) {
    this.play([lane ? { from: 390, to: 540, length: 0.07, gain: 0.07, wave: 'triangle' } : { from: 480, to: 340, length: 0.07, gain: 0.07, wave: 'triangle' }]);
  }

  star(streak: number) {
    const note = SCALE[(streak - 1) % SCALE.length];
    this.play([{ from: note, length: 0.2, gain: 0.1 }, { from: note * 2, length: 0.12, gain: 0.03 }]);
  }

  shield() {
    this.play([440, 554.37, 659.25].map((from, i) => ({ from, at: i * 0.055, length: 0.22, gain: 0.09, wave: 'triangle' })));
  }

  shieldBreak() {
    this.play([660, 440, 220].map((from, i) => ({ from, to: from * 0.7, at: i * 0.035, length: 0.18, gain: 0.11, wave: 'triangle' })));
  }

  burstStart() {
    this.play([
      { from: 130, to: 520, length: 0.32, gain: 0.12, wave: 'triangle' },
      ...[523.25, 659.25, 783.99, 1046.5].map((from, i) => ({ from, at: 0.08 + i * 0.05, length: 0.3, gain: 0.07 }))
    ]);
  }

  burstWarn(left: number) {
    this.play([{ from: left ? 740 : 988, length: 0.09, gain: 0.09, wave: 'triangle' }]);
  }

  burstEnd() {
    this.play([{ from: 620, to: 260, length: 0.22, gain: 0.08, wave: 'triangle' }]);
  }

  shatter(count: number) {
    const note = SCALE[count % SCALE.length];
    this.play([{ from: 130, to: 48, length: 0.15, gain: 0.17 }, { from: note * 1.5, to: note, length: 0.14, gain: 0.05, wave: 'triangle' }]);
  }

  tier() {
    this.play([{ from: 523.25, length: 0.2, gain: 0.08 }, { from: 783.99, at: 0.08, length: 0.24, gain: 0.08 }]);
  }

  over() {
    this.play([{ from: 320, to: 80, length: 0.42, gain: 0.14, wave: 'triangle' }, { from: 90, to: 40, length: 0.3, gain: 0.18 }]);
  }
}
