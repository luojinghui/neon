/**
 * Procedural Web Audio synthesizer for 星桥 (Star Bridge).
 *
 * Features:
 *   - Smooth rising harmonic hum while growing the stick
 *   - Crisp tactile thud when the bridge lands
 *   - Ascending pentatonic crystalline chime for Red Heart Bullseye Combos!
 *   - Snappy playful pitch-sweep when flipping upside down
 *   - Sparkling dual-bell chime on star coin collection
 */

/** Pentatonic scale frequencies (C5 -> E6) for euphoric combo escalation. */
const COMBO_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

class StickAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private growOsc: OscillatorNode | null = null;
  private growGain: GainNode | null = null;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stopGrow();
  }

  isMuted() {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** 在用户手势里提前唤醒音频，声音本身由引擎事件触发。 */
  unlock() {
    this.ensureContext();
  }

  private chime(notes: Array<{ freq: number; at: number; dur: number; amp: number; type?: OscillatorType }>) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const note of notes) {
      const t = ctx.currentTime + note.at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? 'sine';
      osc.frequency.setValueAtTime(note.freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(note.amp, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + note.dur + 0.02);
    }
  }

  /** 星光蓄满。 */
  shieldReady() {
    this.chime([
      { freq: 783.99, at: 0.06, dur: 0.3, amp: 0.08 },
      { freq: 1174.66, at: 0.14, dur: 0.36, amp: 0.08 },
      { freq: 1567.98, at: 0.22, dur: 0.46, amp: 0.07 }
    ]);
  }

  /** 护盾救回：先低后高，和坠落声明显不同。 */
  rescue() {
    this.chime([
      { freq: 196, at: 0, dur: 0.22, amp: 0.13, type: 'triangle' },
      { freq: 392, at: 0.18, dur: 0.3, amp: 0.09 },
      { freq: 587.33, at: 0.28, dur: 0.34, amp: 0.09 },
      { freq: 880, at: 0.38, dur: 0.5, amp: 0.09 }
    ]);
  }

  /** 到站。 */
  station() {
    this.chime([
      { freq: 523.25, at: 0, dur: 0.5, amp: 0.09 },
      { freq: 659.25, at: 0.12, dur: 0.5, amp: 0.08 },
      { freq: 783.99, at: 0.24, dur: 0.7, amp: 0.08 }
    ]);
  }

  /** Begin subtle rising tone while the player holds to grow the stick. */
  startGrow() {
    this.stopGrow();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);

    this.growOsc = osc;
    this.growGain = gain;
  }

  /** Modulate grow tone pitch smoothly based on normalized stick length (0..1). */
  updateGrow(ratio: number) {
    if (!this.ctx || !this.growOsc) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const freq = 190 + clamped * 440;
    this.growOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.025);
  }

  /** Stop the grow tone cleanly. */
  stopGrow() {
    if (!this.ctx || !this.growOsc || !this.growGain) {
      this.growOsc = null;
      this.growGain = null;
      return;
    }
    const now = this.ctx.currentTime;
    try {
      this.growGain.gain.cancelScheduledValues(now);
      this.growGain.gain.setValueAtTime(Math.max(0.0001, this.growGain.gain.value), now);
      this.growGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      this.growOsc.stop(now + 0.05);
    } catch {
      // ignore already stopped oscillator
    }
    this.growOsc = null;
    this.growGain = null;
  }

  /** Crisp woody/crystalline thud when the bridge hits horizontal. */
  stickLand(onPlatform: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(onPlatform ? 210 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Light uplifting pop for a normal landing. */
  normalScore() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.07);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Red Heart Bullseye chime — ascends the pentatonic scale with each combo!
   * Adds a sparkling harmonic fifth & octave shimmer for high-craft satisfaction.
   */
  bullseye(combo: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const idx = Math.min(COMBO_SCALE.length - 1, Math.max(0, combo - 1));
    const baseFreq = COMBO_SCALE[idx];

    const notes = [
      { freq: baseFreq, delay: 0, dur: 0.28, amp: 0.14, type: 'sine' as OscillatorType },
      { freq: baseFreq * 1.5, delay: 0.045, dur: 0.26, amp: 0.09, type: 'triangle' as OscillatorType },
      { freq: baseFreq * 2, delay: 0.09, dur: 0.3, amp: 0.07, type: 'sine' as OscillatorType }
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + note.delay;
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(note.amp, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + note.dur + 0.02);
    }
  }

  /** Snappy whoosh/blip when flipping upside-down or back upright. */
  flip(inverted: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(inverted ? 520 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(inverted ? 310 : 620, now + 0.07);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Bright crystalline dual-bell sparkle when grabbing a star coin. */
  coin() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = [987.77, 1318.51]; // B5 -> E6
    freqs.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.13, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Soft descending synth slide on fall or wall-bonk. */
  fall(bonked: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = bonked ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(bonked ? 220 : 300, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.26);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(bonked ? 0.11 : 0.13, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

export const stickAudio = new StickAudio();
