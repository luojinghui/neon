import { createScene } from './renderer';
import { Sound } from './sound';
import { duration, initial, melody, score, type Show, type Shot } from './show';

export function player(canvas: HTMLCanvasElement, audio: Sound, progress: (time: number | null) => void) {
  const scene = createScene(canvas);
  const epoch = performance.now() / 1000 - 0.95;
  const clock = () => performance.now() / 1000 - epoch;
  let show = initial,
    track = score(show);
  let start: number | null = null,
    paused: number | null = null,
    previous = -1;
  let still = false,
    soft = false,
    local: AudioBuffer | undefined;
  let frame = 0,
    last = -1,
    reported = -1;
  const bursts: number[] = [];
  function stop() {
    audio.track();
    start = null;
    paused = null;
    previous = -1;
    reported = -1;
    progress(null);
  }
  function play(offset = 0, song?: AudioBuffer) {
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
    if (now - last < (still || paused !== null ? 0.12 : 1 / 60 - 0.002)) return;
    last = now;
    const time = start === null ? null : (paused ?? now - start);
    while (bursts.length && bursts[0] <= now) {
      if (now - bursts.shift()! < 0.25) audio.effect(false);
    }
    if (time !== null && time >= duration) {
      stop();
      progress(duration);
    } else if (time !== null && time !== previous) {
      const step = Math.floor(time * 10);
      if (step !== reported) {
        progress(time);
        reported = step;
      }
      const due = (at: number) => previous < at && time >= at && time - at < 0.25;
      if (!local)
        (show.beats.length ? show.beats : melody).forEach((beat, i) => {
          if (due(beat)) audio.note(i);
        });
      if (!still)
        for (const s of track) {
          if (due(s.at - 0.9)) audio.effect(true);
          if (due(s.at)) audio.effect(false);
        }
      previous = time;
    }
    scene.render(show, time, now, still, soft);
  }
  tick();
  return {
    play,
    stop,
    set(showing: Show, freeze: boolean, reduce: boolean) {
      if (showing !== show) {
        show = showing;
        track = score(show);
      }
      still = freeze;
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
      if (still) return;
      const at = clock() + 0.9 - age;
      scene.fire({ ...shot, at });
      audio.effect(true);
      bursts.push(at);
    },
    dispose() {
      cancelAnimationFrame(frame);
      scene.dispose();
      audio.dispose();
    }
  };
}
