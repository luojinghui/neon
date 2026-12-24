import { createScene } from './renderer';
import { arrange, type Sound } from './sound';
import { initial, sequenceFor, type Show, type Shot, type Shell } from './show';

import { CHARGE, PATIENCE } from './stage/score';
import { noWish, type Wish } from './stage/live';

type Clip = { end: number; done: () => void };
/** Where the wish stands: asking, held, ready to let go, let go too early, or finished by the wind. */
export type Wishing = 'ask' | 'hold' | 'full' | 'short' | 'auto' | null;
type Hooks = {
  wish?: (state: Wishing) => void;
  /** Two people watching: the server decides when the wish is granted. */
  send?: () => boolean;
};

export function player(canvas: HTMLCanvasElement, audio: Sound, progress: (time: number | null) => void, hooks: Hooks = {}) {
  audio.preload();
  const scene = createScene(canvas);
  let epoch = performance.now() / 1000 - 0.95;
  const clock = () => performance.now() / 1000 - epoch;
  let show = initial,
    plan = sequenceFor(show),
    notes = arrange(show, plan);
  let start: number | null = null,
    still: number | null = null,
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
  // The second score waits at `wish`. While parked, `start` moves with the
  // clock, so the playhead stands still but the scene keeps living.
  let parked: { since: number; tried: number; sent?: number } | undefined,
    granted = false,
    held = 0,
    charge = 0,
    pressing = false,
    auto = false,
    beatAt = 0,
    buzzAt = 0,
    told: Wishing = null;
  const wishing = (): Wish => (plan.stage ? { held, charge, open: !!parked } : noWish);
  function tell(state: Wishing) {
    if (state !== told) hooks.wish?.((told = state));
  }
  function forget(time: number) {
    parked = undefined;
    held = 0;
    pressing = false;
    granted = !!plan.stage && time > plan.stage.wish + 0.001;
    charge = granted ? 1 : 0;
    tell(null);
  }
  /** Lets the show run on from the wish. `time` keeps two viewers together. */
  function grant(time = plan.stage?.wish ?? 0) {
    if (!plan.stage || granted || start === null) return;
    const now = frozen ?? clock();
    if (parked) held = now - parked.since;
    parked = undefined;
    granted = true;
    pressing = false;
    if (time >= plan.stage.wish) start = now - time;
    tell(null);
    if (frozen === null) resume(time >= plan.stage.wish ? time : now - start);
  }
  function wait(now: number, dt: number) {
    const { wish } = plan.stage!;
    if (!parked) {
      parked = { since: now, tried: 0 };
      charge = 0;
      window.clearInterval(timer);
      audio.hushMusic();
      progress(wish);
    }
    start = now - wish;
    held = now - parked.since;
    if (parked.sent !== undefined) {
      // A dropped connection must not leave anyone waiting forever.
      charge = Math.min(1, charge + dt / 0.4);
      if (now - parked.sent > 2.5) grant();
      return;
    }
    const alone = auto ? held > 0.5 : held > PATIENCE && !parked.tried;
    if (pressing || alone) charge = Math.min(1, charge + dt / CHARGE);
    else charge = Math.max(0, charge - dt * 1.6);
    if (now > beatAt) {
      audio.heartbeat();
      beatAt = now + 1.2 - 0.6 * charge;
    }
    if (pressing && charge > 0.05 && now > buzzAt) {
      navigator.vibrate?.(8 + charge * 14);
      buzzAt = now + 0.32 - 0.2 * charge;
    }
    if (pressing) tell(charge < 1 ? 'hold' : 'full');
    else if (alone) tell('auto');
    else if (parked.tried && now - parked.tried > PATIENCE) parked.tried = 0;
    else tell(parked.tried ? 'short' : 'ask');
    if (alone && charge >= 1) letGo();
  }
  function letGo() {
    if (!parked || parked.sent !== undefined) return;
    pressing = false;
    if (!auto && hooks.send?.()) parked.sent = frozen ?? clock();
    else grant();
  }
  let timer: number | undefined;

  // Audio nodes use the audio clock. Only schedule the next 100 ms so a
  // late render can't delay a beat, and a background tab never queues a show.
  function schedule() {
    if (start === null || frozen !== null || !audio.context || audio.context.state !== 'running') return;
    const time = clock() - start;
    const until = Math.min(clip?.end ?? plan.duration, granted || !plan.stage ? Infinity : plan.stage.wish - 0.001, time + 0.1);
    const audioStart = audio.context.currentTime - time;
    const due = (at: number) => scheduled < at && at <= until && time - at < 0.12;
    if (!local)
      notes.forEach(note => {
        if (due(note.at)) audio.note(note, audioStart + note.at, plan.duration);
      });
    for (const s of plan.track) {
      const rise = s.rise ?? 0.9;
      if (s.mute || s.quiet) continue;
      if (rise && due(s.at - rise)) void audio.effect(true, s, audioStart + s.at - rise);
      if (due(s.at)) void audio.effect(false, s, audioStart + s.at);
    }
    scheduled = until;
  }
  function resume(offset: number) {
    scheduled = offset - 0.001;
    void audio.track(local, offset, plan, clip?.end);
    schedule();
    window.clearInterval(timer);
    timer = window.setInterval(schedule, 25);
  }
  function stop() {
    window.clearInterval(timer);
    still = null;
    curtain = null;
    bursts.length = 0;
    audio.track();
    local = undefined;
    clip = undefined;
    start = null;
    frozen = null;
    reported = -1;
    forget(0);
    progress(null);
  }
  function play(offset = 0, song?: AudioBuffer, segment?: Clip) {
    still = null;
    curtain = null;
    bursts.length = 0;
    start = clock() - offset;
    frozen = null;
    local = song;
    clip = segment;
    forget(offset);
    auto = !!segment || recording;
    resume(offset);
    progress(offset);
  }
  function toggle() {
      if (start === null) return;
      if (frozen === null) {
        frozen = clock();
        pressing = false;
        window.clearInterval(timer);
        audio.track();
      } else {
        // Rebase the scene clock too, keeping water and free shots in sync.
        epoch += clock() - frozen;
        last = -1;
        const offset = frozen - start;
        frozen = null;
        if (parked) audio.track();
        else resume(offset);
      }
  }

  let ambientOn = false,
    recording = false;
  function ambientSound(now: number, previous: number) {
    if (!ambientOn || !audio.context || document.hidden || start !== null || curtain !== null ||
        covered || now - previous > 0.2) return;
    const period = scene.ambientPeriod;
    for (const s of scene.ambient) {
      // First launch of each cycle belongs to the preceding cycle's tail.
      const bloom = s.at + Math.ceil((previous - s.at) / period) * period;
      if (previous < bloom - 0.9 && bloom - 0.9 <= now) void audio.effect(true, s);
      if (previous < bloom && bloom <= now) void audio.effect(false, s);
    }
  }
  function tick() {
    frame = requestAnimationFrame(tick);
    const wall = clock();
    if (wall - last < (frozen !== null || covered || still !== null ? 0.12 : 1 / 60 - 0.002)) return;
    if (still !== null) {
      last = wall;
      scene.render(show, covered ? -2 : still, wall, soft, true, wishing());
      return;
    }
    ambientSound(wall, last);
    const dt = last < 0 ? 0 : Math.min(0.1, wall - last);
    last = wall;
    const now = frozen ?? wall;
    if (start !== null && frozen === null && plan.stage && !granted && now - start >= plan.stage.wish) {
      wait(now, dt);
      scene.render(show, covered ? -2 : plan.stage.wish, now, soft, covered, wishing());
      return;
    }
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
    if (time !== null && time >= plan.duration) {
      // Let the last sparks and echoes decay under the replay controls.
      curtain = start;
      start = null;
      frozen = null;
      window.clearInterval(timer);
      audio.finishMusic();
      progress(plan.duration);
    } else if (time !== null && frozen === null) {
      const step = Math.floor(time * 10);
      if (step !== reported) {
        progress(time);
        reported = step;
      }
    }
    const afterglow = curtain === null ? null : now - curtain;
    scene.render(show, covered ? -2 : afterglow ?? time, now, soft, frozen !== null || covered, wishing());
  }
  tick();
  return {
    play,
    stop,
    pan: scene.pan,
    center: scene.center,
    focus: scene.focus,
    size: scene.size,
    grant,
    press() {
      if (!parked || parked.sent !== undefined || frozen !== null || auto) return false;
      pressing = true;
      return true;
    },
    release() {
      if (!pressing || !parked) return;
      pressing = false;
      if (charge > 0.4) {
        navigator.vibrate?.([30, 40, 90]);
        letGo();
      } else parked.tried = frozen ?? clock();
    },
    toWorld: scene.toWorld,
    backdrop: scene.backdrop,
    set(showing: Show, reduce: boolean, cover = false) {
      if (showing !== show) {
        show = showing;
        plan = sequenceFor(show);
        notes = arrange(show, plan);
        last = -1;
        if (start === null) forget(0);
      }
      if (covered !== cover) last = -1;
      covered = cover;
      soft = reduce;
    },
    // Editor snapshots never advance the playhead, schedule sound or trigger
    // the recorder's end-of-show handling. Playback takes priority.
    still(offset: number | null) {
      if (start !== null || still === offset) return;
      if (still === null) {
        bursts.length = 0;
        audio.track();
      }
      still = offset;
      last = -1;
    },
    toggle,
    seek(offset: number, song?: AudioBuffer) {
      const paused = frozen !== null;
      play(Math.min(offset, plan.duration - 0.01), song);
      if (paused) toggle();
    },
    // A solo capture starts at the opening and returns to the old playhead.
    // A live room must never rewind, pause or desynchronise either viewer.
    capture(live: boolean, song?: AudioBuffer) {
      const offset = start === null ? null : Math.max(0, (frozen ?? clock()) - start);
      const segment = clip;
      const paused = frozen !== null;
      scene.setRecording(true, live);
      recording = !live;
      if (!live) {
        play(0, song);
        scene.render(show, 0, clock(), soft, false, wishing());
      }
      return () => {
        scene.setRecording(false);
        recording = false;
        if (live) return false;
        if (offset === null) {
          stop();
          progress(plan.duration);
          return false;
        }
        play(offset, song, segment);
        toggle();
        return !paused;
      };
    },
    ambience(enabled: boolean) {
      ambientOn = enabled;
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
