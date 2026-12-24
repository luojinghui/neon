import { LIFT_VARIANTS, synthesizeLift } from './lift';
import { heartbeat, musicWindow } from './stage/band';
import { rhythm, type Plan, type Shell, type Show } from './show';

const clips = ['bloom-0', 'bloom-1', 'bloom-2', 'bloom-3'] as const;
type Clip = (typeof clips)[number] | 'starlight';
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

// A six-pulse bar in D major. Alternate the right-hand phrases so the
// two-minute arrangement has a development and a return before the cadence.
const harmony = {
  D: [50, 57, 64, 66], A: [45, 52, 59, 61], Bm: [47, 54, 62],
  G: [43, 50, 59, 62], Em: [40, 47, 55, 62], Fsm: [42, 49, 57, 61]
};
type Bar = [keyof typeof harmony, [pulse: number, pitch: number][]];
type Chord = { at: number; pitches: number[]; pan: number };
const phrases: Bar[] = [
  ['D',   [[1, 62], [3, 69], [4, 66]]],
  ['G',   [[1, 64], [3, 62], [5, 69]]],
  ['Bm',  [[1, 71], [3, 74], [4, 69]]],
  ['A',   [[1, 66], [3, 64], [5, 61]]],
  ['D',   [[1, 74], [2, 76], [3, 81], [5, 78]]],
  ['Fsm', [[1, 76], [3, 73], [4, 69]]],
  ['G',   [[1, 71], [3, 74], [4, 76], [5, 74]]],
  ['A',   [[1, 69], [2, 71], [3, 73], [5, 76]]],
  ['Bm',  [[1, 74], [3, 69], [5, 66]]],
  ['G',   [[1, 62], [3, 64], [4, 67]]],
  ['D',   [[1, 69], [2, 66], [3, 64], [5, 62]]],
  ['A',   [[1, 61], [3, 64], [5, 69]]],
  ['G',   [[1, 74], [2, 76], [3, 79], [5, 78]]],
  ['Fsm', [[1, 76], [3, 73], [5, 69]]],
  ['Em',  [[1, 67], [2, 69], [3, 71], [5, 74]]],
  ['A',   [[1, 76], [2, 73], [3, 69], [4, 71], [5, 73]]]
];
const turnaround: Bar[] = [
  ['G', [[1, 69], [3, 71], [4, 74]]],
  ['A', [[1, 71], [2, 69], [3, 64], [5, 61]]]
];

export function arrange(show: Show, plan: Plan): Chord[] {
  if (plan.stage) return [];
  const { duration, finale, slots } = plan;
  const notes: Chord[] = [];
  function add(at: number, pitches: number[], side = pitches[0]) {
    notes.push({ at, pitches, pan: side % 2 ? -0.24 : 0.24 });
  }
  if (!show.sequence) {
    // Older shared songs can supply multiple onsets per slot. Keep the first.
    let last = -1;
    for (const at of rhythm(show)) {
      const beat = Math.round((at - 1) / 0.6);
      if (beat !== last && bells[beat]) add(at, bells[beat], beat);
      last = beat;
    }
    return notes;
  }

  const cadence = finale?.at ?? duration - 4.2;
  const opening = 0.26;
  const bars = Math.max(2, Math.round((cadence - opening) / 3.6));
  const beat = (cadence - opening) / (6 * bars);
  for (let i = 0; i < bars; i++) {
    const [chord, tune] = i < bars - 2 ? phrases[i % phrases.length] : turnaround[i - bars + 2];
    const start = opening + 6 * i * beat;
    add(start, harmony[chord]);
    for (const [step, pitch] of tune) {
      const at = start + step * beat;
      // Align treble accents with the subjects or the shared song's attacks.
      // The fixed bass pulse keeps tight sequences from changing tempo.
      const cue = slots.find(s => Math.abs(s.at - at) < beat * 0.28);
      const attack = show.beats.find(t => Math.abs(t - at) < beat * 0.28);
      add(cue?.at ?? attack ?? at, [pitch]);
    }
  }

  // The last chord lands on the final shell, even on a compressed timeline.
  const tail = duration - cadence;
  add(cadence, harmony.D);
  add(cadence + tail * 0.13, [69]);
  add(cadence + tail * 0.32, [74]);
  if (tail >= 5.5) add(cadence + tail * 0.48, [81]);
  add(cadence + tail * 0.65, [62, 69, 74]);
  return notes;
}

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
  private volume?: GainNode;
  private effects = true;
  private tune = true;
  private fx?: GainNode;
  private limiter?: DynamicsCompressorNode;
  private capture?: MediaStreamAudioDestinationNode;
  private lifts = new Map<number, AudioBuffer>();
  private notes?: GainNode;
  private files = new Map<Clip, Promise<ArrayBuffer | null>>();
  private samples = new Map<Clip, Promise<AudioBuffer | null>>();
  private voices = new Map<AudioScheduledSourceNode, Effect | undefined>();
  private keys?: ReturnType<typeof instrument>;
  private speaking = false;
  private generation = 0;

  preload() {
    for (const name of [...clips, 'starlight'] as const) {
      this.files.set(
        name,
        fetch('/fireworks/' + name + '.mp3', { priority: name === 'starlight' ? 'low' : 'auto' })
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
        this.limiter = limiter;
        limiter.connect(c.destination);
        this.fx.connect(limiter);
        this.notes.connect(limiter);
        this.mix(0.005);
        for (const [name, file] of this.files) {
          this.samples.set(
            name,
            file.then((data) => {
              if (!data) return null;
              // Bound the two-minute stereo buffer to 23 MB even on high-rate devices.
              const decoder = name === 'starlight' && typeof OfflineAudioContext !== 'undefined'
                ? new OfflineAudioContext(2, 1, 24000)
                : c;
              return decoder.decodeAudioData(data);
            }).catch(() => null)
          );
        }
      }
      void this.context.resume().catch(() => {});
    } catch {
      /* Visual playback remains available without Web Audio. */
    }
    return this.context;
  }

  // Tap the actual mix after mute, narration ducking and limiting. The
  // recorder clones the track so ending one take never stops another.
  get stream(): MediaStream | null {
    if (!this.capture && this.context && this.limiter) {
      try {
        const output = this.context.createMediaStreamDestination();
        this.limiter.connect(output);
        this.capture = output;
      } catch {
        // Canvas recording can still work on devices without an audio sink.
        return null;
      }
    }
    return this.capture?.stream ?? null;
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
    this.volume = undefined;
  }

  /** A local song bows out while the show waits for a wish. */
  hushMusic() {
    const gain = this.volume?.gain;
    this.volume = undefined;
    if (!this.music || !gain || !this.context) return;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, 0.25);
    this.music.stop(now + 1.4);
  }

  heartbeat() {
    if (this.tune && this.context?.state === 'running' && this.notes) {
      heartbeat(this.context, this.notes, (source) => this.remember(source));
    }
  }

  async track(buffer?: AudioBuffer, offset = 0, plan?: Plan, clipEnd = plan?.duration) {
    this.generation++;
    this.keys?.room.disconnect();
    this.keys = undefined;
    for (const source of this.voices.keys()) source.stop();
    this.voices.clear();
    this.finishMusic();
    const c = this.context;
    if (!c || !plan || !clipEnd || (!buffer && !plan.stage)) return;

    const zero = c.currentTime - offset;
    const local = !!buffer;
    const part = !buffer && plan.stage
      ? musicWindow(plan.stage, plan.duration, offset)
      : { start: 0, end: plan.duration, from: 0, rate: 1 };
    const end = zero + Math.min(clipEnd, part.end);
    const gain = (this.volume = c.createGain());
    buffer ??= (await this.samples.get('starlight')) ?? undefined;
    // A seek, pause, or wish can replace this timeline during decoding.
    if (gain !== this.volume || !buffer?.duration) return;
    const start = Math.max(c.currentTime, zero + part.start);
    if (start >= end) return;
    const position = part.from + (start - zero - part.start) * part.rate;
    if (!local && position >= buffer.duration) return;
    const source = (this.music = c.createBufferSource());
    source.buffer = buffer;
    source.loop = local;
    source.playbackRate.value = part.rate;
    const level = local ? 0.32 : 0.78;
    const attack = Math.min(start + (local ? 0.02 : 0.45), (start + end) / 2);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, attack);
    gain.gain.setValueAtTime(level, Math.max(attack, end - (local ? 1 : 1.8)));
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(this.notes!);
    source.start(start, local ? position % buffer.duration : position);
    source.stop(end);
  }

  note({ at, pitches, pan: side }: Chord, when: number, duration: number) {
    const c = this.context;
    if (!c || !this.tune) return;
    const keys = (this.keys ??= instrument(c, this.notes!));
    const start = Math.max(c.currentTime, when);
    pitches.forEach((pitch, index, chord) => {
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
      pan.pan.value = chord.length > 1 ? (index - 1) * 0.2 : side;
      source.connect(filter).connect(pan).connect(gain).connect(keys.input);
      this.remember(source);
      source.start(onset);
      source.stop(onset + release);
    });
  }

  // Variants are rendered on first use and shared by every later launch, so
  // a shot costs one source node instead of a bank of automated filters.
  private lift(c: AudioContext, output: AudioNode, at: number, x: number, level: number, seed: number, rise = 0.9) {
    const variant = Math.floor(seed * 977) % LIFT_VARIANTS;
    let buffer = this.lifts.get(variant);
    if (!buffer) {
      const samples = synthesizeLift(32000, variant);
      buffer = c.createBuffer(1, samples.length, 32000);
      buffer.copyToChannel(samples, 0);
      this.lifts.set(variant, buffer);
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    // Small shells are lighter and higher. Keep the change subtle enough for
    // the ascent to still meet its break.
    source.playbackRate.value = (0.97 + 0.07 * ((seed * 61) % 1) + 0.05 * Math.max(0, 1 - level)) * (0.9 / Math.max(0.6, rise));
    const pan = c.createStereoPanner();
    const position = (x - 0.5) * 1.56;
    pan.pan.setValueAtTime(position * 0.72, at);
    pan.pan.linearRampToValueAtTime(position, at + 0.86 * (rise / 0.9));
    const air = c.createBiquadFilter();
    air.type = 'lowpass';
    air.Q.value = -3;
    air.frequency.value = 2600 + 7400 * Math.min(1, level);
    const gain = c.createGain();
    gain.gain.value = level;
    source.connect(air).connect(gain).connect(pan).connect(output);
    source.start(at);
    return source;
  }

  auditionLift() {
    const c = this.unlock();
    if (!c) return;
    // An explicit audition doesn't change the show's mute settings.
    this.remember(this.lift(c, c.destination, c.currentTime, 0.5, 1, Math.random()));
  }

  async effect(rising: boolean, shell: Shell, when?: number) {
    const c = this.context;
    if (!c || !this.effects) return;
    const { size, seed, x } = shell;
    const finale = shell.formation === 'willow';
    const variant = finale ? 3 : Math.floor(seed * 997) % 4;
    const generation = this.generation;
    // Distant, smaller blooms arrive later and lose more high frequencies.
    const distance = Math.max(0, 1.25 - size);
    const at = Math.max(c.currentTime, (when ?? c.currentTime) + (rising ? 0 : 0.06 + 0.11 * distance));
    const buffer = rising ? null : await this.samples.get(clips[variant]);
    if (!this.effects || generation !== this.generation || c.currentTime - at > 0.23 || c.state === 'closed') return;
    // Free taps have their own budget. Merge nearby shots before creating
    // nodes, so continuous tapping cannot crowd out the scored show.
    const live = when === undefined;
    let concurrent = 0;
    for (const active of this.voices.values()) {
      if (!active || active.live !== live || active.rising !== rising) continue;
      if (live && Math.abs(active.at - at) < 0.08 && Math.abs(active.x - x) < 0.28) return;
      concurrent++;
    }
    const effect = { live, rising, at, x };
    if (rising) {
      if (concurrent >= 4) return;
      const level = size ** 1.2 / Math.sqrt(1 + concurrent * 0.36);
      this.remember(this.lift(c, this.fx!, at, x, level, seed, shell.rise), effect);
      return;
    }
    if (!buffer || concurrent >= 8) return;
    const source = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createStereoPanner(),
      filter = c.createBiquadFilter();
    source.buffer = buffer;
    const variation = ((seed * 83) % 1) - 0.5;
    source.playbackRate.value = finale ? 0.9 : 1 + (1 - size) * 0.22 + variation * 0.15;
    const level = finale ? 1.25 : Math.min(1, size ** 1.35);
    gain.gain.value = 0.58 * level / Math.sqrt(1 + concurrent * 0.38);
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(c.sampleRate / 2, 1200 + 8500 * level);
    pan.pan.value = (x - 0.5) * 1.56;
    source.connect(filter).connect(pan).connect(gain).connect(this.fx!);
    this.remember(source, effect);
    source.start(Math.max(at, c.currentTime));
  }

  dispose() {
    this.track();
    void this.context?.close().catch(() => {});
    this.capture?.stream.getTracks().forEach(track => track.stop());
    this.capture = undefined;
    this.limiter = undefined;
    this.lifts.clear();
    this.context = undefined;
    this.samples.clear();
    this.files.clear();
  }
}
