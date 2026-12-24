import type { Stage } from '../show';

// The recording settles at 101 s. The last 18 s are a separate swell and
// natural decay. Anchor those to the end even in a short or dense show.
export function musicWindow(stage: Stage, duration: number, offset: number) {
  if (offset < stage.wish) {
    // A two-minute show without an ending can have a longer opening.
    return { start: 0, end: stage.wish, from: 0, rate: Math.min(1, 101 / stage.wish) };
  }
  // Bring the strings in before the first salvo. Short cuts still resolve.
  const start = stage.wish;
  return { start, end: duration, from: Math.max(102, 120 - (duration - start)), rate: 1 };
}

// Keep the quiet double pulse as feedback while the music rests.
export function heartbeat(c: AudioContext, tune: AudioNode, remember: (source: AudioScheduledSourceNode) => void) {
  function env(at: number, peak: number, attack: number, release: number) {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    return g;
  }
  function run(source: AudioScheduledSourceNode, at: number, end: number) {
    remember(source);
    source.start(at);
    source.stop(end);
  }
  function kick(at: number, v = 1) {
    const o = c.createOscillator(), g = env(at, 0.55 * v, 0.003, 0.24);
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(44, at + 0.13);
    o.connect(g).connect(tune);
    run(o, at, at + 0.32);
  }
  const at = c.currentTime + 0.02;
  kick(at, 0.12);
  kick(at + 0.24, 0.075);
}
