import { createScene } from './renderer';
import { Sound } from './sound';
import { duration, initial, rhythm, score, type Show, type Shot, type Shell } from './show';

export function player(canvas: HTMLCanvasElement, audio: Sound, progress: (time: number | null) => void) {
  audio.preload();
  const scene = createScene(canvas);
  const epoch = performance.now() / 1000 - 0.95;
  const clock = () => performance.now() / 1000 - epoch;
  let show = initial,
    beats = rhythm(show),
    track = score(show);
  let start: number | null = null,
    paused: number | null = null,
    previous = -1;
  let soft = true,
    local: AudioBuffer | undefined;
  let frame = 0,
    last = -1,
    reported = -1;
  let curtain: number | null = null;
  const bursts: Shell[] = [];
  function stop() {
    curtain = null;
    bursts.length = 0;
    audio.track();
    start = null;
    paused = null;
    previous = -1;
    reported = -1;
    progress(null);
  }
  function play(offset = 0, song?: AudioBuffer) {
    curtain = null;
    bursts.length = 0;
    start = clock() - offset;
    paused = null;
    local = song;
    previous = offset - 0.04;
    audio.track(song, Math.max(0, offset));
    progress(offset);
  }
  function tick() {
    frame = requestAnimationFrame(tick);
    const now = clock();
    if (now - last < (paused !== null ? 0.12 : 1 / 60 - 0.002)) return;
    last = now;
    const time = start === null ? null : (paused ?? now - start);
    while (bursts.length && bursts[0].at <= now) {
      const burst = bursts.shift()!;
      if (now - burst.at < 0.25 && paused === null) void audio.effect(false, burst);
    }
    if (time !== null && time >= duration) {
      // Let the last sparks and echoes decay under the replay controls.
      curtain = start;
      start = null;
      paused = null;
      audio.finishMusic();
      progress(duration);
    } else if (time !== null && time !== previous) {
      const step = Math.floor(time * 10);
      if (step !== reported) {
        progress(time);
        reported = step;
      }
      const due = (at: number) => previous < at && time >= at && time - at < 0.25;
      if (!local)
        beats.forEach((beat, i) => {
          if (due(beat)) audio.note(i);
        });
      for (const s of track) {
        if (due(s.at - 0.9)) void audio.effect(true, s);
        if (due(s.at)) void audio.effect(false, s);
      }
      previous = time;
    }
    const afterglow = curtain === null ? null : now - curtain;
    scene.render(show, afterglow ?? time, now, soft);
  }
  tick();
  return {
    play,
    stop,
    pan: scene.pan,
    center: scene.center,
    toWorld: scene.toWorld,
    set(showing: Show, reduce: boolean) {
      if (showing !== show) {
        show = showing;
        track = score(show);
        beats = rhythm(show);
      }
      soft = reduce;
    },
    toggle() {
      if (start === null) return;
      if (paused === null) {
        paused = clock() - start;
        audio.track();
      } else play(paused, local);
    },
    fire(shot: Shot, age = 0) {
      const at = clock() + 0.9 - age;
      scene.fire({ ...shot, at });
      const burst = { ...shot, at, size: 0.9 };
      if (age < 0.25) void audio.effect(true, burst);
      bursts.push(burst);
      bursts.sort((a, b) => a.at - b.at);
    },
    dispose() {
      cancelAnimationFrame(frame);
      scene.dispose();
      audio.dispose();
    }
  };
}
