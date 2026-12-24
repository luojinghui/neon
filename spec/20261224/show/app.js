(() => {
  const $ = (id) => document.getElementById(id);
  const [back, skyCanvas, front, world, veil, sign, wish, arc, hint, sheet, bar] = ['back', 'sky', 'front', 'world', 'veil', 'sign', 'wish', 'arc', 'hint', 'sheet', 'bar'].map($);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.hash.slice(1));
  const scenes = { rooftop: ['天台', 'candy'], beach: ['荧光海', 'night'], stage: ['演唱会', 'night'] };
  const pickFrom = (set, key, fallback) => (Object.hasOwn(set, key) ? key : fallback);
  const { suites } = GiftCard;
  const first = pickFrom(suites, query.get('suite'), 'cat');
  const work = {
    suite: first, motif: suites[first].motif, to: query.get('to') ?? '小婷', from: '小初',
    title: '又一年啦', body: '和你在一起以后，平常的日子也有了可以纪念的理由。往后的四季，还想和你一起过。',
    lines: ['遇见你以后', '所有平凡的夜晚', '都亮了起来'],
    scene: pickFrom(scenes, query.get('scene'), suites[first].scene), palette: pickFrom(Show.palettes, query.get('palette'), suites[first].palette), soft: calm.matches
  };
  const fx = FX.create(skyCanvas);
  if (!fx) { $('lost').hidden = false; return; }

  const b = back.getContext('2d', { alpha: false }), f = front.getContext('2d');
  // 发光叠加会冲淡颜色，先加深再送进着色器，才能保住粉和紫。
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.1);
  const plain = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const clamp = (v, a = 0, z = 1) => Math.max(a, Math.min(z, v));
  const ease = (v) => v * v * (3 - 2 * v);
  const kinds = Object.fromEntries(Object.entries(Shapes.kinds).map(([name, k]) => [name, { ...k, mesh: fx.burst(k.stars(), k.seg) }]));
  const emblem = fx.glyphs(Shapes.emblem().data);

  let w = 1, h = 1, scale = 1, view, plan, words = [];
  let mode = 'card', base = 0, noteAt = 0, shellAt = 0;
  let clock = 0, last = performance.now(), frames = 0, slow = 0, quality = 1;
  const free = [];
  let padAt = 0, padN = 0;
  let petals = 0, dim = 0, zoom = 1, tilt = 0, near = 0, hold = 0, joy = 0, cheer = 0, jump = 0;
  let charge = 0, pressed = false, wishAt = 0, auto = false, beatAt = 0, buzz = 0, fired = -9;

  // ── 画面 ──────────────────────────────
  function paint() {
    w = world.clientWidth;
    h = world.clientHeight;
    scale = Math.min(devicePixelRatio || 1, 2, 2200 / Math.max(w, h));
    for (const c of [back, front]) { c.width = Math.round(w * scale); c.height = Math.round(h * scale); }
    fx.resize(w, h, scale * quality);
    Cast.reset(work.scene, scale);
    const { studio, tones } = Repo;
    view = Repo.scenes[work.scene](studio(w, h, scale, tones[scenes[work.scene][1]]), w, h, scale);
  }
  function compose() {
    plan = Show.build(work);
    for (const item of words) item.mesh.free();
    words = plan.words.map((item) => {
      const made = Shapes.letters(item.text, item.row);
      return { ...item, ...made, mesh: fx.glyphs(made.data), step: item.name ? 0.12 : Math.min(0.2, 1.1 / made.homes.length) };
    });
    const day = new Date();
    sign.textContent = [work.from, `${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}`].filter(Boolean).join(' · ');
  }
  const palette = () => Show.palettes[work.palette];
  const radius = () => Math.min(w * 0.43, h * 0.27);
  const time = () => clock - base;
  const list = () => (mode === 'play' || mode === 'wish' ? plan.first : mode === 'finale' ? plan.finale : []);

  // ── 时间线 ────────────────────────────
  function seek(at, next) {
    Music.stop();
    mode = next;
    base = clock - at;
    const notes = next === 'finale' ? plan.closing : plan.music;
    noteAt = notes.findIndex(([t]) => t >= at);
    if (noteAt < 0) noteAt = notes.length;
    shellAt = 0;
    free.length = 0;
    charge = 0;
    pressed = auto = false;
    wish.classList.remove('on');
    document.body.dataset.mode = next;
  }
  function sound(t) {
    const now = Music.now;
    if (now === null || (mode !== 'play' && mode !== 'finale')) return;
    const notes = mode === 'finale' ? plan.closing : plan.music, ahead = 0.18;
    for (; noteAt < notes.length && notes[noteAt][0] < t + ahead; noteAt++) if (notes[noteAt][0] > t - 0.06) notes[noteAt][1](now + Math.max(0, notes[noteAt][0] - t));
    // 升空声和绽放声的时间不同，用一个小窗口逐个检查。
    for (const s of list()) {
      if (s.mute) continue;
      const up = s.at - s.rise;
      if (s.rise && !s.quiet && up > shellAt && up <= t + ahead && up > t - 0.06) Music.shell(s, now + Math.max(0, up - t), true);
      if (!s.quiet && s.at > shellAt && s.at <= t + ahead && s.at > t - 0.06) Music.shell(s, now + Math.max(0, s.at - t), false);
    }
    shellAt = t + ahead;
  }
  function openWish() {
    mode = document.body.dataset.mode = 'wish';
    wishAt = clock;
    beatAt = 0;
    hint.textContent = '长按，许个愿';
    wish.classList.add('on');
  }
  function launch() {
    Music.charge(0);
    navigator.vibrate?.([30, 40, 90]);
    seek(0, 'finale');
  }
  function press() {
    if (mode !== 'wish' || auto) return;
    pressed = true;
    Music.start();
  }
  function release() {
    if (!pressed) return;
    pressed = false;
    if (mode !== 'wish') return;
    if (charge > 0.4) launch();
    else hint.textContent = '再多按一会儿';
  }
  function wishing(dt) {
    const waited = clock - wishAt;
    if (!pressed && !auto && waited > 9 && charge === 0) { auto = true; hint.textContent = '风替你许好了'; }
    charge = pressed || auto ? Math.min(1, charge + dt / 1.6) : Math.max(0, charge - dt * 1.6);
    Music.charge(pressed || auto ? Math.max(0.01, charge) : 0);
    if (pressed) hint.textContent = charge < 1 ? '闭上眼睛，想一件事' : '松开手';
    if (auto && charge >= 1) return launch();
    if (Music.now !== null && clock > beatAt) { Music.heartbeat(Music.now + 0.02); beatAt = clock + 1.2 - 0.6 * charge; }
    if (pressed && charge > 0.05 && clock > buzz) { navigator.vibrate?.(8 + charge * 14); buzz = clock + 0.32 - 0.2 * charge; }
    arc.style.strokeDashoffset = 100 - charge * 100;
  }

  function shoot(x, y, size = 0.62, kind) {
    const all = ['heart', 'peony', 'bow', 'saturn', 'sakura', 'chrys'], n = Math.floor(Math.random() * all.length), [p, q, r, s] = palette().set;
    const shell = { at: clock + 0.6, rise: 0.6, x, y, size, kind: kind ?? all[n], colors: [[p, r, s], [q, p, r], [r, q, p]][n % 3], seed: Math.random() };
    if (shell.kind === 'heart') shell.spin = (x - 0.5) * 0.4;
    free.push(shell);
    if (free.length > 14) free.shift();
    if (mode !== 'card' && Music.now !== null) { Music.shell(shell, Music.now, true); Music.shell(shell, Music.now + 0.6, false); }
  }

  // ── 逐帧 ──────────────────────────────
  function frame(stamp) {
    if (!query.has('freeze')) requestAnimationFrame(frame);
    const dt = Math.min(0.25, (stamp - last) / 1000);
    last = stamp;
    if (document.hidden) return;
    clock += dt;
    // 礼物还没拆时夜空被布景挡住，不用画。
    if (mode === 'card' && GiftCard.phase === 'sealed') return;
    // 连续掉帧时先降低烟花层分辨率，人物和背景保持清晰。
    if (dt > 0.027) slow++;
    if (++frames >= 60) { if (slow > 24 && quality > 0.5) { quality -= 0.2; fx.resize(w, h, scale * quality); } frames = slow = 0; }

    let t = time();
    if (mode === 'play' && t >= Show.WISH) openWish();
    if (mode === 'wish') { wishing(dt); t = time(); }
    if (mode === 'finale' && t >= Show.END) putAway();
    sound(t);
    // 读卡：很轻的和弦；看完收回后，窗外还有零星烟花映在两个人身上。
    if (mode === 'card' && GiftCard.phase === 'card' && Music.now !== null && clock > padAt) { Music.hush(Music.now + 0.05, padN++); padAt = clock + 2.4; }
    if (mode === 'card' && GiftCard.kept && clock > fired + 1.8) {
      fired = clock;
      shoot(0.1 + Math.random() * 0.5, 0.2 + Math.random() * 0.25, 0.5 + Math.random() * 0.3, ['peony', 'saturn', 'heart', 'sakura'][Math.floor(Math.random() * 4)]);
    }

    const finale = mode === 'finale', kept = mode === 'card' && GiftCard.kept, after = finale, soft = work.soft;
    const wants = {
      dim: mode === 'wish' ? 0.5 : finale && t < Show.BLAST ? 0.62 : mode === 'play' && t > 26.4 && t < 28.7 ? 0.5 : 0,
      zoom: mode === 'wish' ? 1.05 + charge * 0.05 : finale && t < Show.BLAST ? 1.1 : mode === 'play' && t > 26.4 && t < 33.4 ? 1.05 : 1,
      petals: after ? 0.5 : mode === 'play' ? (t > 5.4 && t < 26 ? 0.55 : t > 28.8 && t < 34 ? 0.9 : 0.15) : 0.2
    };
    const follow = (v, to, rate) => (query.has('freeze') ? to : v + (to - v) * (1 - Math.exp(-dt * rate)));
    const blown = after && t > Show.BLAST;
    dim = follow(dim, wants.dim, blown && t < Show.BLAST + 1 ? 12 : 2.2);
    zoom = follow(zoom, wants.zoom, blown ? 3 : 1.1);
    petals = follow(petals, wants.petals, 1);
    tilt = follow(tilt, blown && t < Show.LAST + 2 ? 1 : 0, 1.4);
    near = follow(near, after || kept || mode === 'wish' || (mode === 'play' && t > 29) ? 1 : 0, 0.9);
    hold = follow(hold, kept || (after && t > Show.BLAST + 0.7) ? 1 : 0, 1.5);
    joy = follow(joy, blown && t < Show.LAST ? 1 : mode === 'play' && ((t > 1.2 && t < 5) || (t > 34 && t < 40)) ? 0.55 : 0, 2.5);
    cheer = follow(cheer, blown ? 1 : mode === 'wish' ? charge * 0.8 : joy, 3);
    jump = Math.max(0, jump - dt * 2.6);

    // 正在绽放的烟花合成一束光，照到人物、地面和荧光棒上。
    const lamp = [0, 0, 0];
    let level = 0, side = 0, shake = 0, flash = 0, hue = palette().set[0], best = 0, flashColor = [1, 1, 1];
    const shells = [...list().map((s) => [s, t - s.at]), ...free.map((s) => [s, clock - s.at])].filter(([s, age]) => age > -s.rise && age < kinds[s.kind].life);
    for (const [s, age] of shells) {
      if (age < 0) continue;
      const power = s.size ** 1.4 * Math.min(1, age * 14) * Math.exp(-age * 1.9) * (s.soft ?? 1), color = plain(s.colors[0]);
      level += power;
      side += power * s.x;
      color.forEach((v, i) => (lamp[i] += v * power));
      if (power > best) { best = power; hue = s.colors[0]; }
      if (s.hero && age < 1) {
        shake = Math.max(shake, Math.exp(-age * 5.5));
        const k = 0.5 * Math.min(1, age * 20) * Math.exp(-age * 6.5);
        if (k > flash) { flash = k; flashColor = color.map((v) => 0.35 + 0.65 * v); }
        if (age < 0.1) jump = 1;
      }
    }
    side = level ? side / level : 0.5;
    const light = level ? 1 - Math.exp(-level * 0.75) : 0;
    const lit = level ? '#' + lamp.map((v) => Math.round(clamp(v / level) * 255).toString(16).padStart(2, '0')).join('') : hue;
    if (soft || calm.matches) shake = flash = 0;
    const drift = calm.matches ? 0 : 1;
    const ox = w * 0.012 * Math.sin(clock * 0.17) * drift + Math.sin(clock * 61) * shake * 5;
    const oy = h * (0.022 * tilt + 0.004 * Math.sin(clock * 0.23) * drift) + Math.cos(clock * 53) * shake * 6;
    world.style.transform = `scale(${zoom.toFixed(4)})`;
    veil.style.opacity = dim.toFixed(3);
    Object.assign(Cast.state, { near, hold, joy, light, color: lit, jump: 4 * jump * (1 - jump) });

    // 背景与前景
    const mood = { clock, color: cheer > 0.45 ? palette().set[0] : hue, detail: 2, cheer };
    b.setTransform(scale, 0, 0, scale, 0, 0);
    b.globalAlpha = 1;
    b.globalCompositeOperation = 'source-over';
    view.back(b, ox, oy, mood);
    f.setTransform(scale, 0, 0, scale, 0, 0);
    f.globalAlpha = 1;
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, w, h);
    view.front?.(f, ox, oy, mood);
    if (light > 0.02) {
      f.globalCompositeOperation = 'source-atop';
      const wash = f.createRadialGradient(w * side, h * 0.62, 0, w * side, h * 0.62, Math.max(w, h * 0.6));
      wash.addColorStop(0, Repo.rgba(work.scene === 'stage' ? palette().set[0] : lit, (work.scene === 'stage' ? 0.15 : 0.22) * light));
      wash.addColorStop(1, Repo.rgba(lit, 0.06 * light));
      f.fillStyle = wash;
      f.fillRect(0, 0, w, h);
      f.globalCompositeOperation = 'source-over';
    }

    // 烟花
    const px = scale * quality, at = (x, y) => [(x * w + ox) * px, (y * h + oy) * px], horizon = Repo.shore, R = radius() * px;
    const [A, B, C] = palette().set.map(rgb), [tA, tB, tC] = palette().text.map(rgb);
    fx.begin();
    if (petals > 0.02) fx.drift({ uAge: clock, uAmount: petals, uMode: 0, uFloor: horizon * h * px, uOrigin: [0, 0], uA: [1, 0.62, 0.8], uB: [1, 0.85, 0.93] });
    for (const [s, age] of shells) {
      const k = kinds[s.kind], ground = s.kind === 'mine', origin = at(s.x, ground ? horizon + 0.005 : s.y), size = R * s.size, bright = (soft ? 0.8 : 1) * (s.soft ?? 1);
      const [ca, cb, cc] = s.colors.map(rgb);
      if (s.rise && age < 0.35) fx.rise({ uFrom: at(0.5 + (s.x - 0.5) * 0.86, horizon), uTo: origin, uA: ca, uAge: age + s.rise, uDur: s.rise, uSize: 0.7 + s.size * 0.7, uSeed: s.seed });
      if (age < 0) continue;
      const fade = Math.exp(-age * 2.1) * Math.min(1, age * 16);
      if (!ground) {
        fx.halo({ uOrigin: origin, uRadius: size * (0.75 + age * 0.4), uA: ca, uAmount: 0.3 * fade * bright });
        if (age < 0.4) fx.halo({ uOrigin: origin, uRadius: size * (0.12 + age * 0.5), uA: [1, 0.93, 0.82], uAmount: (soft ? 0.5 : 1.3) * (1 - age / 0.4) ** 2 });
        if (s.hero && age < 1.1) fx.halo({ uOrigin: origin, uRadius: size * (0.3 + 1.5 * (1 - (1 - age / 1.1) ** 3)), uA: cc, uAmount: 0.3 * (1 - age / 1.1) ** 2, uMode: 1 });
      }
      fx.star(k.mesh, {
        uOrigin: origin, uRadius: size, uAge: age, uDrag: k.drag, uGrav: k.grav, uLife: k.life, uTrail: k.trail, uWidth: k.width * (0.75 + 0.35 * s.size),
        uSize: k.size * (0.78 + 0.28 * s.size), uSpin: k.shape ? s.spin ?? 0 : s.seed * 6.28, uYaw: k.shape ? (s.seed - 0.5) * 0.3 : s.seed * 5, uShape: k.shape ?? 0, uFlap: k.flap ?? 0,
        uGlit: soft ? 0 : k.glit ?? 0, uBright: bright * (k.shape ? 1.25 : 1), uA: ca, uB: cb, uC: cc
      });
    }
    if (mode === 'play') for (const item of words) {
      const age = t - item.at;
      if (age < -0.8 || age > item.hold + 2.4) continue;
      const wide = Math.min(w * 0.88, h * 0.62), cap = h * (item.name ? 0.25 : item.key ? 0.125 : 0.085);
      const em = Math.min(wide / item.width / (1 + (item.zoom ?? 0.03)), cap) * px, cy = item.name ? 0.3 : 0.29, origin = at(0.5, cy);
      item.homes.forEach(([x, y], i) => {
        const spot = [origin[0] + x * em, origin[1] + y * em], local = age - i * item.step;
        if (!item.name && local > -0.7 && local < 0.35) fx.rise({ uFrom: at(0.5 + (x * em) / w / px * 0.35, horizon), uTo: spot, uA: tA, uAge: local + 0.7, uDur: 0.7, uSize: 0.7, uSeed: i * 0.31 });
        if (local > 0 && local < 0.6) fx.halo({ uOrigin: spot, uRadius: em * (0.6 + local), uA: tA, uAmount: (item.name ? 0.9 : 0.55) * (1 - local / 0.6) ** 2 });
      });
      if (item.name && age > 0) fx.halo({ uOrigin: origin, uRadius: em * 1.9, uA: tA, uAmount: 0.13 * clamp(age) * clamp((item.hold + 1 - age) / 1.4) });
      const thin = clamp(em / px / 90, 0.5, 1.5);
      if (age > 0) fx.glyph(item.mesh, {
        uOrigin: origin, uScale: em, uAge: age, uHold: item.hold, uStep: item.step, uZoom: item.zoom ?? 0.03, uSize: 3 + 3.4 * thin, uBright: (item.name ? 1.15 : 0.95) * (soft ? 0.85 : 1), uSoft: +soft,
        uBeat: item.name ? Math.exp(-((age % 0.6) * 6)) : 0, uA: tA, uB: tB, uC: tC
      });
    }
    // 许愿的光点
    const orb = [w * 0.5 * px, h * 0.57 * px];
    if (mode === 'wish') {
      const show = clamp((clock - wishAt) / 0.8), pulse = 1 + 0.08 * Math.sin(clock * (4 + charge * 10));
      fx.drift({ uAge: clock * (1 + charge * 0.4), uAmount: show * (0.22 + 0.78 * charge), uMode: 1, uFloor: 0, uOrigin: orb, uA: A, uB: C });
      fx.halo({ uOrigin: orb, uRadius: (34 + 74 * charge) * pulse * px, uA: C, uAmount: show * (0.55 + 0.6 * charge), uMode: 2 });
      fx.halo({ uOrigin: orb, uRadius: (90 + 200 * charge) * px, uA: A, uAmount: show * (0.16 + 0.34 * charge) });
    }
    if (finale && t < Show.BLAST + 0.35) {
      const up = Show.BLAST - 0.5;
      fx.rise({ uFrom: orb, uTo: at(0.5, 0.32), uA: C, uAge: t, uDur: up, uSize: 2.2, uSeed: 0.4 });
      if (t > up && t < Show.BLAST) fx.halo({ uOrigin: at(0.5, 0.32), uRadius: (10 + 16 * (1 - (t - up) / 0.5)) * px, uA: C, uAmount: 0.9, uMode: 2 });
    }
    const signed = after ? t - Show.SIGN : -1;
    if (after && signed > 0) {
      const em = Math.min(w * 0.36, h * 0.19) * px;
      fx.halo({ uOrigin: at(0.5, 0.29), uRadius: em * 2, uA: A, uAmount: 0.16 * clamp(signed) * clamp((9 - signed) / 2) });
      fx.glyph(emblem, { uOrigin: at(0.5, 0.29), uScale: em, uAge: signed, uHold: 7.4, uStep: 0, uZoom: 0.05, uSize: 5, uBright: 1.05 * (soft ? 0.85 : 1), uSoft: +soft, uBeat: Math.exp(-((signed % 1.2) * 4)) * 1.4, uA: tA, uB: tB, uC: tC });
    }
    sign.classList.toggle('on', signed > 1.1);
    fx.end({ uHorizon: (horizon * h + oy) / h, uMirror: view.mirror, uPool: view.pool, uTime: clock, uFlash: flash, uFlashColor: flashColor });
    while (free.length && clock - free[0].at > 5) free.shift();
    mark(t);
  }

  // ── 操作 ──────────────────────────────
  Show.chapters.forEach(([name, at]) => {
    const item = document.createElement('button');
    item.textContent = name;
    item.onclick = () => jumpTo(at);
    bar.append(item);
  });
  function jumpTo(at, extra = 0) {
    Music.start();
    if (typeof at === 'string' && at !== 'blast' && at !== 'last') {
      idle();
      GiftCard.keep(at === 'kept');
      near = hold = at === 'kept' ? 1 : 0;
      GiftCard.change(at === 'gift' ? 'sealed' : 'card');
      return;
    }
    GiftCard.change('gone');
    if (typeof at === 'number') { near = at > 29 ? 1 : 0; hold = 0; seek(at + extra, 'play'); }
    else seek((at === 'blast' ? Show.BLAST - 0.6 : Show.LAST - 0.4) + extra, 'finale');
    wake();
  }
  let current = -1, sleep;
  function mark(t) {
    const i = mode === 'card' ? (GiftCard.kept ? 7 : GiftCard.phase === 'card' ? 1 : 0) : mode === 'wish' ? 5 : mode === 'finale' ? 6 : Math.max(2, Show.chapters.findLastIndex(([, at]) => typeof at === 'number' && t >= at));
    if (i === current) return;
    current = i;
    [...bar.children].forEach((el, n) => (n === i ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current')));
  }
  function wake() {
    document.body.classList.add('awake');
    clearTimeout(sleep);
    sleep = setTimeout(() => document.body.classList.remove('awake'), 3200);
  }
  world.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || mode === 'card' || !sheet.hidden) return;
    if (mode === 'wish') { world.setPointerCapture(e.pointerId); return press(); }
    Music.start();
    shoot(clamp(e.clientX / w, 0.05, 0.95), clamp(e.clientY / h, 0.1, 0.6));
    wake();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) world.addEventListener(name, release);
  addEventListener('blur', release);
  const holdKey = (e) => (e.key === ' ' || e.key === 'Enter') && mode === 'wish' && !e.target.closest?.('button, input');
  addEventListener('keydown', (e) => { if (holdKey(e)) { e.preventDefault(); if (!e.repeat) press(); } else if (e.key === 'Tab') wake(); else if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
  addEventListener('keyup', (e) => holdKey(e) && release());
  addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { release(); Music.pause(document.hidden); last = performance.now(); });
  let wait;
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (world.clientWidth !== w || world.clientHeight !== h) paint(); GiftCard.measure(); }, 160); });

  // ── 卡片与烟花的衔接 ────────────────────
  function idle() {
    Music.stop();
    mode = document.body.dataset.mode = 'card';
    free.length = 0;
    padAt = 0;
    charge = 0;
    pressed = auto = false;
    wish.classList.remove('on');
    sign.classList.remove('on');
  }
  // 窗推近需要 1.5 秒。火星先从按钮飞到地平线，再由第一朵烟花的升空轨迹接上，炸开时正好全屏。
  function watch(button) {
    Music.start();
    const from = button.getBoundingClientRect(), lead = 0.75;
    GiftCard.change('leaving');
    seek(-lead, 'play');
    if (calm.matches) return;
    const at = (x, y, s) => `translate(${x}px, ${y}px) scale(${s})`, x = from.x + from.width / 2, y = from.y + from.height / 2;
    $('spark').animate([
      { opacity: 1, transform: at(x, y, 0.5) }, { opacity: 1, transform: at(x, y, 2.2), offset: 0.35, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { opacity: 1, transform: at(innerWidth / 2, innerHeight * Repo.shore, 0.8), offset: 0.96 }, { opacity: 0, transform: at(innerWidth / 2, innerHeight * Repo.shore, 0.5) }
    ], { duration: lead * 1000 });
  }
  // 放完以后窗收回卡片：还是同一张卡，窗里的两个人已经牵着手。
  function putAway() {
    idle();
    GiftCard.keep(true);
    GiftCard.change('closing');
    padAt = clock + 1.6;
  }
  function wrap() {
    idle();
    GiftCard.keep(false);
    GiftCard.fill(work);
    near = hold = 0;
    GiftCard.change('sealed');
  }
  GiftCard.bind({ open() { Music.start(); Music.chime(); }, watch, reply() { openSheet({ to: work.from, from: work.to, title: '收到啦', body: '你的烟花我看到了，卡片也好好收着。这一份换我送你，记得亲手拆开。', lines: ['收到你的烟花', '也想让你看看', '这片夜空'] }); } });
  const mute = $('mute');
  mute.onclick = () => { Music.start(); Music.mute(!Music.muted); mute.textContent = Music.muted ? '开声音' : '静音'; mute.setAttribute('aria-pressed', Music.muted); };

  const group = (id, options, key) => {
    const box = $(id);
    for (const [value, label, style] of options) {
      const el = document.createElement('label');
      el.innerHTML = `<input type="radio" name="${id}"><span></span>`;
      el.firstChild.checked = work[key] === value;
      el.lastChild.textContent = label;
      if (style) el.lastChild.style.setProperty('--swatch', style);
      el.firstChild.onchange = () => {
        work[key] = value;
        if (key !== 'suite') return;
        const { scene, palette, motif } = suites[value];
        Object.assign(work, { scene, palette, motif });
        groups();
        $('suites').querySelector(':checked').focus();
      };
      box.append(el);
    }
  };
  const groups = () => {
    for (const id of ['suites', 'scenes', 'palettes', 'lights']) $(id).querySelectorAll('label').forEach((el) => el.remove());
    group('suites', Object.entries(suites).map(([k, s]) => [k, s.name]), 'suite');
    group('scenes', Object.entries(scenes).map(([k, [name]]) => [k, name]), 'scene');
    group('palettes', Object.entries(Show.palettes).map(([k, p]) => [k, p.name, `linear-gradient(120deg, ${p.set.join(',')})`]), 'palette');
    group('lights', [[false, '璀璨'], [true, '柔和']], 'soft');
  };
  const fields = ['to', 'from', 'title', 'body', 'line0', 'line1', 'line2'].map($);
  const limits = [4, 6, 6, 70, 8, 8, 6];
  let before;
  function openSheet(changes) {
    before = { ...work };
    Object.assign(work, changes);
    [work.to, work.from, work.title, work.body, ...work.lines].forEach((v, i) => (fields[i].value = v));
    groups();
    sheet.hidden = false;
    $('form').scrollTop = 0;
    $('close').focus({ preventScroll: true });
  }
  function closeSheet() { Object.assign(work, before); sheet.hidden = true; $('edit').focus(); }
  $('edit').onclick = () => openSheet();
  $('close').onclick = closeSheet;
  $('form').onsubmit = (e) => {
    e.preventDefault();
    const [to, from, title, body, ...lines] = fields.map((el, i) => Shapes.split(el.value.trim()).slice(0, limits[i]).join(''));
    Object.assign(work, { to, from, title, body, lines });
    sheet.hidden = true;
    paint();
    compose();
    wrap();
  };

  paint();
  compose();
  wrap();
  // 评审用：#at=card 直接读卡，#at=20 从指定秒数开始，#at=blast+3 看齐放，#at=kept 看收回后的卡片，加 &freeze 停在那一帧。
  if (query.has('at')) {
    const at = query.get('at'), late = /^(blast|last)([+ -]?[\d.]+)?$/.exec(at);
    clock = 50;
    if (late) { GiftCard.change('gone'); seek((late[1] === 'blast' ? Show.BLAST : Show.LAST) + Number((late[2] ?? '0').replace(' ', '')), 'finale'); }
    else if (at === 'card' || at === 'kept') jumpTo(at);
    else if (at === 'wish') { jumpTo(Show.WISH); openWish(); if (query.has('charge')) { charge = Number(query.get('charge')); wishAt -= 2; } }
    else if (at !== 'gift') jumpTo(Number(at) || 0);
  }
  requestAnimationFrame((s) => { last = s; frame(s); });
})();
