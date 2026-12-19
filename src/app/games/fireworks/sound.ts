import { duration, type Shell } from './show';

const clips = ['lift', 'bloom-0', 'bloom-1', 'bloom-2', 'bloom-3'] as const;
type Clip = (typeof clips)[number];
type Effect = { live: boolean; rising: boolean; x: number; at: number };

// MIDI pitches on the show's 600 ms grid. Leave the first bloom exposed.
// D–A returns an octave higher in the portraits and resolves under the willow.
const bells: Record<number, number[]> = {
  1: [50, 57, 64], 2: [62], 4: [69], 5: [66], 7: [43, 50, 59], 9: [64], 11: [62],
  // Portraits at 8.8, 22 and 35.2 seconds, separated by answering phrases.
  13: [47, 54, 62], 15: [74], 17: [81], 20: [76],
  22: [43, 50, 59], 23: [69], 25: [71], 26: [74], 28: [69],
  29: [45, 52, 59], 31: [66], 32: [64], 33: [61],
  35: [50, 57, 64], 37: [74], 39: [81], 41: [78], 43: [76],
  45: [47, 54, 62], 46: [66], 48: [69], 49: [71], 51: [74],
  52: [45, 52, 61], 53: [71], 55: [69],
  57: [43, 50, 59], 59: [74], 61: [81], 63: [76], 64: [74],
  // The fan rises, then clears a gap for the spoken dedication and reading.
  66: [45, 52, 59], 67: [64], 68: [69], 69: [71], 70: [76],
  75: [50, 57, 64], 77: [69], 81: [66], 84: [62],
  87: [43, 50, 59], 88: [64], 89: [66], 90: [69], 91: [76],
  92: [50, 57, 64, 66], 93: [62], 95: [69], 97: [74]
};

// Shared early reflections. Disconnect the return on a seek or pause so no
// echoes from the old timeline can bleed into a new scene.
function instrument(context: AudioContext, output: GainNode) {
  const input = context.createGain();
  const room = context.createGain();
  input.connect(room).connect(output);
  for (const [seconds, level] of [[0.19, 0.12], [0.385, 0.08], [0.63, 0.055]]) {
    const echo = context.createDelay();
    echo.delayTime.value = seconds;
    const gain = context.createGain();
    gain.gain.value = level;
    input.connect(echo).connect(gain).connect(room);
  }
  const wave = context.createPeriodicWave([0, 0, 0, 0], [0, 1, 0.105, 0.036]);
  return { input, room, wave };
}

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
  private voices = new Map<AudioScheduledSourceNode, Effect | undefined>();
  private keys?: ReturnType<typeof instrument>;
  private beat = -1;
  private speaking = false;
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
        this.mix(0.005);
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
    this.mix(0.005);
  }

  duck(active: boolean) {
    if (active === this.speaking) return;
    this.speaking = active;
    this.mix(active ? 0.018 : 0.09);
  }

  private mix(response: number) {
    if (!this.context) return;
    const now = this.context.currentTime;
    // Keep mute independent of narration. Restore over ~400 ms after speech.
    this.fx?.gain.setTargetAtTime(this.effects ? (this.speaking ? 0.4 : 1) : 0, now, response);
    this.notes?.gain.setTargetAtTime(this.tune ? (this.speaking ? 0.5 : 1) : 0, now, response);
  }

  private remember(source: AudioScheduledSourceNode, effect?: Effect) {
    this.voices.set(source, effect);
    source.onended = () => this.voices.delete(source);
  }

  finishMusic() {
    this.music?.stop();
    this.music = undefined;
  }

  track(buffer?: AudioBuffer, offset = 0) {
    this.generation++;
    this.beat = -1;
    this.keys?.room.disconnect();
    this.keys = undefined;
    for (const source of this.voices.keys()) source.stop();
    this.voices.clear();
    this.finishMusic();
    const c = this.context;
    if (!c || !buffer || !buffer.duration || offset >= duration) return;
    this.music = c.createBufferSource();
    this.music.buffer = buffer;
    const now = c.currentTime;
    const end = now + duration - offset;
    const gain = c.createGain();
    const attack = Math.min(now + 0.02, (now + end) / 2);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.32, attack);
    gain.gain.setValueAtTime(0.32, Math.max(attack, end - 1));
    gain.gain.linearRampToValueAtTime(0, end);
    this.music.connect(gain).connect(this.notes!);
    this.music.loop = true;
    this.music.start(now, offset % buffer.duration);
    this.music.stop(end);
  }

  note(i: number, at = 1 + i * 0.6, when?: number) {
    const c = this.context;
    if (!c || !this.tune) return;
    // Shared songs can supply several onsets per slot. Use the actual onset
    // time, but only voice the corresponding phrase once.
    const beat = Math.round((at - 1) / 0.6);
    if (beat === this.beat || !bells[beat]) return;
    this.beat = beat;
    const keys = (this.keys ??= instrument(c, this.notes!));
    const start = Math.max(c.currentTime, when ?? c.currentTime);
    bells[beat].forEach((pitch, index, chord) => {
      const onset = start + 0.045 * index;
      const hz = 440 * 2 ** ((pitch - 69) / 12);
      const source = c.createOscillator();
      source.setPeriodicWave(keys.wave);
      source.frequency.value = hz;
      // Keep the two upper partials at the strike, then soften the sustain.
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = -3;
      filter.frequency.setValueAtTime(4 * hz, onset);
      filter.frequency.exponentialRampToValueAtTime(1.25 * hz, onset + 0.42);
      const gain = c.createGain();
      const level = chord.length > 1 ? 0.078 - 0.011 * index : pitch > 73 ? 0.044 : 0.058;
      const release = Math.min(pitch < 55 ? 5 : 3.8, duration - at - 0.045 * index);
      gain.gain.setValueAtTime(0, onset);
      gain.gain.linearRampToValueAtTime(level, onset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, onset + release);
      const pan = c.createStereoPanner();
      pan.pan.value = chord.length > 1 ? (index - 1) * 0.2 : beat % 2 ? -0.24 : 0.24;
      source.connect(filter).connect(pan).connect(gain).connect(keys.input);
      this.remember(source);
      source.start(onset);
      source.stop(onset + release);
    });
  }

  async effect(rising: boolean, shell: Shell, when?: number) {
    const c = this.context;
    if (!c || !this.effects) return;
    const { size, seed, x } = shell;
    const variant = shell.formation === 'willow' ? 3 : Math.floor(seed * 997) % 4;
    const name = rising ? 'lift' : clips[1 + variant];
    const generation = this.generation;
    // Distant, smaller blooms arrive later and lose more high frequencies.
    const distance = Math.max(0, 1.25 - size);
    const at = Math.max(c.currentTime, (when ?? c.currentTime) + (rising ? 0 : 0.06 + 0.11 * distance));
    const buffer = await this.samples.get(name);
    if (!buffer || !this.effects || generation !== this.generation || c.currentTime - at > 0.23 || c.state === 'closed')
      return;
    // Free taps have their own budget. Merge nearby shots before creating
    // nodes, so continuous tapping cannot crowd out the scored show.
    const live = when === undefined;
    let concurrent = 0;
    for (const active of this.voices.values()) {
      if (!active || active.live !== live || active.rising !== rising) continue;
      if (live && Math.abs(active.at - at) < 0.08 && Math.abs(active.x - x) < 0.28) return;
      concurrent++;
    }
    if (concurrent >= (rising ? 4 : 8)) return;
    const source = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createStereoPanner(),
      filter = c.createBiquadFilter();
    source.buffer = buffer;
    const variation = ((seed * 83) % 1) - 0.5;
    const finale = shell.formation === 'willow';
    source.playbackRate.value = rising ? 1.04 + variation * 0.22 : finale ? 0.9 : 1 + (1 - size) * 0.22 + variation * 0.15;
    const level = finale ? 1.25 : Math.min(1, size ** 1.35);
    gain.gain.value = (rising ? 0.16 : 0.58) * level / Math.sqrt(1 + concurrent * 0.38);
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(c.sampleRate / 2, rising ? 750 + 4750 * level : 1200 + 8500 * level);
    const position = (x - 0.5) * 1.56;
    pan.pan.setValueAtTime(position * (rising ? 0.72 : 1), at);
    if (rising) pan.pan.linearRampToValueAtTime(position, at + 0.86);
    source.connect(filter).connect(pan).connect(gain).connect(this.fx!);
    this.remember(source, { live, rising, at, x });
    source.start(Math.max(at, c.currentTime));
  }
  dispose() {
    this.track();
    void this.context?.close().catch(() => {});
    this.context = undefined;
    this.samples.clear();
  }
}
