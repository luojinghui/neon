// All sounds are synthesised locally. Nothing is started before a gesture.
export class Sound {
  context?: AudioContext;
  noise?: AudioBuffer;
  music?: AudioBufferSourceNode;
  effects = true;
  tune = true;
  private fx?: GainNode;
  private notes?: GainNode;
  unlock() {
    try {
      if (!this.context) {
        const c = (this.context = new AudioContext());
        this.fx = c.createGain();
        this.notes = c.createGain();
        const limiter = c.createDynamicsCompressor();
        limiter.connect(c.destination);
        this.fx.connect(limiter);
        this.notes.connect(limiter);
        this.settings(this.effects, this.tune);
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      void this.context.resume().catch(() => {});
    } catch {
      /* Visual playback remains available without Web Audio. */
    }
    return this.context;
  }
  settings(fx: boolean, tune: boolean) {
    this.effects = fx;
    this.tune = tune;
    if (this.fx) this.fx.gain.value = fx ? 1 : 0;
    if (this.notes) this.notes.gain.value = tune ? 1 : 0;
  }
  track(buffer?: AudioBuffer, offset = 0) {
    this.music?.stop();
    this.music = undefined;
    const c = this.context;
    if (!c || !buffer || buffer.duration <= offset) return;
    this.music = c.createBufferSource();
    this.music.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = 0.45;
    this.music.connect(gain).connect(this.notes!);
    this.music.start(0, offset);
  }
  private tone(hz: number, to: number, seconds: number, volume: number, delay: number, fx = true) {
    const c = this.context!;
    const t = c.currentTime + delay;
    const osc = c.createOscillator(),
      gain = c.createGain();
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect((fx ? this.fx : this.notes)!);
    osc.start(t);
    osc.stop(t + seconds);
  }
  note(i: number) {
    if (!this.context || !this.tune) return;
    const hz = [392, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440][i % 8];
    this.tone(hz, hz, 1.35, 0.055, 0, false);
    if (i % 4 === 0) this.tone(hz / 2, hz / 2, 2.4, 0.05, 0, false);
  }
  effect(rising: boolean) {
    const c = this.context;
    if (!c || !this.effects) return;
    if (rising) this.tone(470, 1440, 0.85, 0.024, 0);
    else this.tone(121, 34, 0.95, 0.34, 0.07);
    const layer = (hz: number, volume: number, duration: number, delay: number) => {
      const t = c.currentTime + delay,
        n = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        gain = c.createGain();
      n.buffer = this.noise!;
      filter.type = rising ? 'bandpass' : 'lowpass';
      filter.frequency.value = hz;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      n.connect(filter).connect(gain).connect(this.fx!);
      n.start(t);
      n.stop(t + duration);
    };
    if (rising) layer(2100, 0.13, 0.85, 0);
    else {
      layer(420, 1.7, 1.8, 0.07);
      layer(2600, 0.38, 0.28, 0.07);
      for (let i = 0; i < 12; i++) layer(3500, 0.063, 0.065, 0.24 + Math.random() * 0.8);
    }
  }
  dispose() {
    void this.context?.close().catch(() => {});
  }
}
