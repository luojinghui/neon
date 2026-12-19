import { createScene } from './renderer';
import { Sound } from './sound';
import { duration, initial, rhythm, score, type Show, type Shot, type Shell } from './show';

type Clip = { end: number; done: () => void };

export function player(canvas: HTMLCanvasElement, audio: Sound, progress: (time: number | null) => void) {
  audio.preload();
  const scene = createScene(canvas);
  let epoch = performance.now() / 1000 - 0.95;
  const clock = () => performance.now() / 1000 - epoch;
  let show = initial,
    beats = rhythm(show),
    track = score(show);
  let start: number | null = null,
    frozen: number | null = null,
    scheduled = -1;
  let soft = true,
    covered = false,
    local: AudioBuffer | undefined,
    clip: Clip | undefined;
  let frame = 0,
    last = -1,
    reported = -1;
  let curtain: number | null = null;
  const bursts: Shell[] = [];
  let timer: number | undefined;

  // Audio nodes use the audio clock. Only schedule the next 100 ms so a
  // late render can't delay a beat, and a background tab never queues a show.
  function schedule() {
    if (start === null || frozen !== null || !audio.context || audio.context.state !== 'running') return;
    const time = clock() - start;
    const until = Math.min(clip?.end ?? duration, time + 0.1);
    const audioStart = audio.context.currentTime - time;
    const due = (at: number) => scheduled < at && at <= until && time - at < 0.12;
    if (!local)
      beats.forEach((beat, i) => {
        if (due(beat)) audio.note(i, beat, audioStart + beat);
      });
    for (const s of track) {
      if (due(s.at - 0.9)) void audio.effect(true, s, audioStart + s.at - 0.9);
      if (due(s.at)) void audio.effect(false, s, audioStart + s.at);
    }
    scheduled = until;
  }
  function resume(offset: number) {
    scheduled = offset - 0.001;
    audio.track(local, Math.max(0, offset));
    schedule();
    window.clearInterval(timer);
    timer = window.setInterval(schedule, 25);
  }
  function stop() {
    window.clearInterval(timer);
    curtain = null;
    bursts.length = 0;
    audio.track();
    local = undefined;
    clip = undefined;
    start = null;
    frozen = null;
    reported = -1;
    progress(null);
  }
  function play(offset = 0, song?: AudioBuffer, segment?: Clip) {
    curtain = null;
    bursts.length = 0;
    start = clock() - offset;
    frozen = null;
    local = song;
    clip = segment;
    resume(offset);
    progress(offset);
  }
  function tick() {
    frame = requestAnimationFrame(tick);
    const wall = clock();
    if (wall - last < (frozen !== null || covered ? 0.12 : 1 / 60 - 0.002)) return;
    last = wall;
    const now = frozen ?? wall;
    const time = start === null ? null : now - start;
    while (bursts.length && bursts[0].at <= now) {
      const burst = bursts.shift()!;
      if (now - burst.at < 0.25 && frozen === null) void audio.effect(false, burst);
    }
    if (clip && time !== null && time >= clip.end) {
      const done = clip.done;
      stop();
      done();
      return;
    }
    if (time !== null && time >= duration) {
      // Let the last sparks and echoes decay under the replay controls.
      curtain = start;
      start = null;
      frozen = null;
      window.clearInterval(timer);
      audio.finishMusic();
      progress(duration);
    } else if (time !== null && frozen === null) {
      const step = Math.floor(time * 10);
      if (step !== reported) {
        progress(time);
        reported = step;
      }
    }
    const afterglow = curtain === null ? null : now - curtain;
    scene.render(show, covered ? -2 : afterglow ?? time, now, soft, frozen !== null || covered);
  }
  tick();
  return {
    play,
    stop,
    pan: scene.pan,
    center: scene.center,
    toWorld: scene.toWorld,
    set(showing: Show, reduce: boolean, cover = false) {
      if (showing !== show) {
        show = showing;
        track = score(show);
        beats = rhythm(show);
      }
      if (covered !== cover) last = -1;
      covered = cover;
      soft = reduce;
    },
    toggle() {
      if (start === null) return;
      if (frozen === null) {
        frozen = clock();
        window.clearInterval(timer);
        audio.track();
      } else {
        // Rebase the scene clock too, keeping water and free shots in sync.
        epoch += clock() - frozen;
        last = -1;
        const offset = frozen - start;
        frozen = null;
        resume(offset);
      }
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
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      scene.dispose();
      audio.dispose();
    }
  };
}
