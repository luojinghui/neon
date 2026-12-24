// 音乐全部现场合成，每拍 0.6 秒，和烟花共用同一条时间线。和弦走 G–A–F#m–Bm，八小节一轮回。
const Music = (() => {
  const BEAT = 0.6, BAR = 2.4;
  const chords = [[43, 59, 62, 66], [45, 57, 61, 64], [42, 57, 61, 66], [47, 59, 62, 66]];
  const tunes = [
    [74, 0, 76, 78, 0, 76, 74, 71], [73, 0, 74, 76, 0, 0, 69, 0], [69, 0, 73, 76, 0, 74, 73, 69], [71, 0, 74, 78, 0, 0, 0, 0],
    [78, 0, 79, 81, 0, 79, 78, 74], [76, 0, 78, 81, 0, 0, 76, 78], [78, 0, 76, 73, 0, 69, 73, 76], [74, 0, 0, 71, 0, 74, 76, 78]
  ];
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  let c, out, tune, fx, wet, noise, crackle, muted = false, clips = [], lifts = [], active = 0, riser;

  function start() {
    if (!c) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      c = new Context();
      const limit = c.createDynamicsCompressor();
      limit.threshold.value = -14;
      limit.ratio.value = 5;
      out = c.createGain();
      out.gain.value = muted ? 0 : 0.9;
      out.connect(limit).connect(c.destination);
      tune = c.createGain();
      fx = c.createGain();
      tune.gain.value = 0.8;
      fx.gain.value = 0.75;
      tune.connect(out);
      fx.connect(out);
      const len = c.sampleRate * 2.6, space = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = space.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
      const room = c.createConvolver();
      room.buffer = space;
      wet = c.createGain();
      wet.gain.value = 0.3;
      wet.connect(room).connect(tune);
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      noise.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1));
      // 噼啪声：稀疏的短脉冲，越往后越疏。
      crackle = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
      const d = crackle.getChannelData(0);
      for (let n = 0; n < 130; n++) { const at = Math.floor(Math.random() ** 1.4 * d.length * 0.94), a = 0.2 + Math.random() * 0.8; for (let i = 0; i < 260 && at + i < d.length; i++) d[at + i] += a * (Math.random() * 2 - 1) * Math.exp(-i / 46); }
      clips = Repo.clips.map((url) => fetch(url).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => b, () => null));
      clips.forEach((p, i) => p.then((b) => (clips[i] = b)));
      lifts = [0, 1, 2, 3].map((v) => { const s = Repo.synthesizeLift(32000, v), b = c.createBuffer(1, s.length, 32000); b.copyToChannel(s, 0); return b; });
    }
    void c.resume();
  }
  function env(at, peak, attack, release) {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    return g;
  }
  function tone(at, pitch, type, peak, attack, release, cut, detune = 0, send = 0.6) {
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = env(at, peak, attack, release);
    o.type = type;
    o.frequency.value = hz(pitch);
    o.detune.value = detune;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.35), at + attack + release);
    o.connect(f).connect(g).connect(tune);
    if (send) g.connect(wet);
    o.start(at);
    o.stop(at + attack + release + 0.05);
  }
  const pluck = (at, p, v = 1) => { tone(at, p, 'triangle', 0.13 * v, 0.005, 0.9, 5200); tone(at, p + 12, 'sine', 0.035 * v, 0.003, 0.5, 8000); };
  const lead = (at, p, v = 1) => { tone(at, p, 'sawtooth', 0.045 * v, 0.02, 0.62, 3800, 6); tone(at, p, 'square', 0.022 * v, 0.02, 0.6, 3000, -7); pluck(at, p, 0.7 * v); };
  const pad = (at, notes, len, v = 1) => notes.slice(1).forEach((p) => { for (const d of [-8, 7]) tone(at, p, 'sawtooth', 0.017 * v, 0.35, len, 1300, d); });
  const bass = (at, p, v = 1) => { tone(at, p, 'triangle', 0.24 * v, 0.008, 0.42, 700, 0, 0); tone(at, p - 12, 'sine', 0.2 * v, 0.008, 0.45, 400, 0, 0); };
  function kick(at, v = 1) {
    const o = c.createOscillator(), g = env(at, 0.55 * v, 0.003, 0.24);
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(44, at + 0.13);
    o.connect(g).connect(tune);
    o.start(at);
    o.stop(at + 0.32);
  }
  function hiss(at, type, freq, peak, release, dest = tune) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = env(at, peak, 0.002, release);
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    s.connect(f).connect(g).connect(dest);
    s.start(at, Math.random() * 0.8);
    s.stop(at + release + 0.05);
    return g;
  }
  const clap = (at, v = 1) => hiss(at, 'bandpass', 1700, 0.24 * v, 0.17).connect(wet);
  const hat = (at, v = 1) => hiss(at, 'highpass', 8200, 0.055 * v, 0.045);

  // 每小节一个能量档：0 只剩铺底，1 轻拨弦，2 加鼓和贝斯，3 全奏。
  function bars(energy, from) {
    const list = [];
    energy.forEach((level, n) => {
      const at = from + n * BAR, chord = chords[n % 4], line = tunes[n % 8];
      list.push([at, (t) => pad(t, chord, level ? 2.4 : 3.4, level ? 1 : 1.3)]);
      if (level) line.forEach((p, i) => p && list.push([at + (i * BEAT) / 2, (t) => (level > 2 ? lead : pluck)(t, p, 1)]));
      if (level) for (let i = 0; i < 8; i++) list.push([at + (i * BEAT) / 2, (t) => pluck(t, chord[1 + (i % 3)], level > 1 ? 0.3 : 0.42)]);
      if (level > 1) {
        for (let i = 0; i < 4; i++) {
          list.push([at + i * BEAT, (t) => kick(t, level > 2 ? 1 : 0.7)], [at + (i + 0.5) * BEAT, (t) => hat(t, 1)]);
          if (level > 2) list.push([at + (i + 0.5) * BEAT, (t) => bass(t, chord[0], 0.9)]);
          if (i % 2) list.push([at + i * BEAT, (t) => clap(t, level > 2 ? 1 : 0.6)]);
        }
        list.push([at, (t) => bass(t, chord[0])], [at + 1.5 * BEAT, (t) => bass(t, chord[0])]);
      }
      // 进入更强的一段前，加一串滚鼓。
      if ((energy[n + 1] ?? 0) > level && level) for (let i = 0; i < 8; i++) list.push([at + BAR - BEAT * (1 - i / 8), (t) => hiss(t, 'bandpass', 1500 + i * 140, 0.04 + i * 0.014, 0.07)]);
    });
    return list;
  }
  function closing(at) {
    return [
      [at, (t) => { [38, 50, 57, 62, 66].forEach((p, i) => tone(t + i * 0.03, p, 'triangle', 0.12, 0.01, 4.6, 3000)); pad(t, [38, 57, 62, 66], 5); }],
      ...[[1.2, 81], [1.8, 78], [2.4, 76], [3.6, 74], [4.8, 69], [6, 74]].map(([d, p]) => [at + d, (t) => pluck(t, p, 1)])
    ];
  }
  function shell(s, at, rising) {
    if (!c || !Repo.clips.length) return;
    if (active > 13) return;
    const src = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter(), v = Math.floor(s.seed * 997) % 4;
    src.buffer = rising ? lifts[v] : clips[v];
    if (!(src.buffer instanceof AudioBuffer)) return;
    const near = Math.min(1.25, s.size);
    src.playbackRate.value = rising ? 0.9 / Math.max(0.6, s.rise) : 1 + (1 - near) * 0.25 + (s.seed - 0.5) * 0.14;
    g.gain.value = (rising ? 0.34 : 0.62) * near ** 1.2 / Math.sqrt(1 + active * 0.32);
    p.pan.value = Math.max(-0.8, Math.min(0.8, (s.x - 0.5) * 1.5));
    f.type = 'lowpass';
    f.frequency.value = 1500 + 7600 * Math.min(1, near);
    src.connect(f).connect(p).connect(g).connect(fx);
    active++;
    src.onended = () => active--;
    src.start(at);
    if (!rising && s.kind === 'willow' && near > 0.9) {
      const k = c.createBufferSource(), kg = c.createGain();
      k.buffer = crackle;
      kg.gain.value = 0.2;
      k.connect(kg).connect(fx);
      k.start(at + 1.1);
    }
  }
  return {
    start, bars, closing, shell,
    get now() { return c && c.state === 'running' ? c.currentTime : null; },
    get muted() { return muted; },
    mute(on) { muted = on; if (c) out.gain.setTargetAtTime(on ? 0 : 0.9, c.currentTime, 0.03); },
    pause(on) { if (c) void (on ? c.suspend() : c.resume()); },
    // 名字亮起的那一下。
    hit(at) { kick(at, 1.1); clap(at, 0.8); [38, 50, 57, 62, 66, 74].forEach((p, i) => tone(at + i * 0.022, p, i < 2 ? 'triangle' : 'sawtooth', i < 2 ? 0.2 : 0.034, 0.01, 3.4, 3400)); },
    chime() { if (c && !muted) Repo.card.chime(c); },
    // 读卡时只有很轻的和弦铺底，和开场是同一组和弦。
    hush(at, n) { pad(at, chords[n % 4], 3.2, 0.8); if (n % 2) pluck(at + 1.2, chords[n % 4][3] + 12, 0.35); },
    heartbeat(at) { kick(at, 0.5); kick(at + 0.24, 0.32); },
    // 蓄力时逐渐升高的音，松手即停。
    charge(level) {
      if (!c) return;
      if (level <= 0) { if (riser) { riser.g.gain.setTargetAtTime(0, c.currentTime, 0.05); riser.o.stop(c.currentTime + 0.4); riser.s.stop(c.currentTime + 0.4); riser = null; } return; }
      if (!riser) {
        const o = c.createOscillator(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), og = c.createGain();
        o.type = 'triangle';
        og.gain.value = 0.35;
        s.buffer = noise;
        s.loop = true;
        f.type = 'bandpass';
        f.Q.value = 2;
        g.gain.value = 0;
        o.connect(og).connect(g);
        s.connect(f).connect(g);
        g.connect(tune);
        g.connect(wet);
        o.start();
        s.start();
        riser = { o, s, f, g };
      }
      riser.o.frequency.setTargetAtTime(hz(50 + level * 24), c.currentTime, 0.05);
      riser.f.frequency.setTargetAtTime(400 + level * 4200, c.currentTime, 0.05);
      riser.g.gain.setTargetAtTime(0.03 + level * 0.15, c.currentTime, 0.05);
    },
    stop() { this.charge(0); if (tune) { const t = c.currentTime; tune.gain.cancelScheduledValues(t); tune.gain.setValueAtTime(0, t + 0.01); tune.gain.setValueAtTime(0.8, t + 0.16); } }
  };
})();
