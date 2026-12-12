import type { Shell } from './show';

const clips = ['lift', 'bloom-0', 'bloom-1', 'bloom-2', 'bloom-3'] as const;
type Clip = (typeof clips)[number];

// Fetch on scene mount. Decode once, after the user has enabled Web Audio.
export class Sound {
  context?: AudioContext;
  private music?: AudioBufferSourceNode;
  private effects = true;
  private tune = true;
  private fx?: GainNode;
  private notes?: GainNode;
  private files = new Map<Clip, Promise<ArrayBuffer | null>>();
  private samples = new Map<Clip, Promise<AudioBuffer | null>>();
  private voices = new Set<AudioScheduledSourceNode>();
  private generation = 0;

  preload() {
    for (const name of clips) {
      this.files.set(
        name,
        fetch('/fireworks/' + name + '.mp3')
          .then((response) => (response.ok ? response.arrayBuffer() : null))
          .catch(() => null)
      );
    }
  }

  unlock() {
    try {
      if (!this.context) {
        const c = (this.context = new AudioContext());
        this.fx = c.createGain();
        this.notes = c.createGain();
        const limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -13;
        limiter.knee.value = 9;
        limiter.ratio.value = 7;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.21;
        limiter.connect(c.destination);
        this.fx.connect(limiter);
        this.notes.connect(limiter);
        this.settings(this.effects, this.tune);
        for (const [name, file] of this.files) {
          this.samples.set(
            name,
            file.then((data) => (data ? c.decodeAudioData(data) : null)).catch(() => null)
          );
        }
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

  private remember(source: AudioScheduledSourceNode) {
    this.voices.add(source);
    source.onended = () => this.voices.delete(source);
  }

  finishMusic() {
    this.music?.stop();
    this.music = undefined;
  }

  track(buffer?: AudioBuffer, offset = 0) {
    this.generation++;
    for (const source of this.voices) source.stop();
    this.voices.clear();
    this.finishMusic();
    const c = this.context;
    if (!c || !buffer || !buffer.duration) return;
    this.music = c.createBufferSource();
    this.music.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = 0.32;
    this.music.connect(gain).connect(this.notes!);
    this.music.loop = true;
    this.music.start(0, offset % buffer.duration);
  }

  note(i: number) {
    const c = this.context;
    if (!c || !this.tune) return;
    const hz = [392, 493.88, 587.33, 739.99, 659.25, 587.33, 493.88, 440][i % 8];
    const tone = (pitch: number, duration: number) => {
      const osc = c.createOscillator(),
        gain = c.createGain(),
        t = c.currentTime;
      osc.frequency.value = pitch;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain).connect(this.notes!);
      this.remember(osc);
      osc.start(t);
      osc.stop(t + duration);
    };
    tone(hz, 1.35);
    if (i % 4 === 0) tone(hz / 2, 2.4);
  }

  async effect(rising: boolean, shell: Shell) {
    const c = this.context;
    if (!c || !this.effects) return;
    const { size, seed, x } = shell;
    const variant = shell.formation === 'willow' ? 3 : Math.floor(seed * 997) % 4;
    const name = rising ? 'lift' : clips[1 + variant];
    const generation = this.generation;
    // Distant, smaller blooms arrive later and lose more high frequencies.
    const distance = Math.max(0, 1.25 - size);
    const at = c.currentTime + (rising ? 0 : 0.06 + 0.11 * distance);
    const buffer = await this.samples.get(name);
    if (!buffer || !this.effects || generation !== this.generation || c.currentTime - at > 0.23 || c.state === 'closed')
      return;
    const source = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createStereoPanner(),
      filter = c.createBiquadFilter();
    source.buffer = buffer;
    const variation = ((seed * 83) % 1) - 0.5;
    const whistling = variant === 1 || variant === 2;
    source.playbackRate.value = rising ? 1.05 + variation * 0.34 : 1 + (1 - size) * 0.22 + variation * 0.15;
    gain.gain.value = (rising ? (whistling ? 0.158 : 0.23) : 0.77) * Math.min(1.1, size);
    filter.type = 'lowpass';
    filter.frequency.value = rising && !whistling ? 820 : 11500 - distance * 7100;
    pan.pan.value = (x - 0.5) * 1.28;
    source.connect(filter).connect(pan).connect(gain).connect(this.fx!);
    this.remember(source);
    source.start(Math.max(at, c.currentTime));
  }
  dispose() {
    this.track();
    void this.context?.close().catch(() => {});
  }
}
