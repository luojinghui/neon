// 场景里会动的人和猫。人物沿用正式版 figures.ts 的画法，这里只负责姿势、靠近、牵手和受光。
const Cast = (() => {
  const { surface, lerp } = { surface: Repo.surface, lerp: (a, b, t) => a + (b - a) * t };
  const FRAMES = 12, W = 170, T = 140, B = 14;
  const pose = (a, b, t) => a.map((p, i) => p.map((v, j) => lerp(v, b[i][j], t)));
  const looks = {
    rooftop: { sparkler: true, girl: {}, boy: {}, far: 0.47 },
    beach: { girl: { hair: 'pony', hue: '#5a3340', skirt: '#5f8fd6', plaid: '#ffffff', bow: '#fff3f8', bare: true, wind: 1.7 }, boy: { vest: null, bare: true }, far: 0.47 }
  };
  // 由外部每帧写入：靠近程度、牵手程度、雀跃、照在身上的光。
  const state = { near: 0, hold: 0, joy: 0, light: 0, color: '#ffffff', depth: 1, scene: 'rooftop' };
  let parts = {}, scale = 2;

  function sprite(size, draw, { rim, shade, dim, light = [1, -0.7] }) {
    const r = (size / 100) * scale, g = surface(W * r, (T + B) * r), { width, height } = g.canvas;
    g.scale(r, r);
    g.translate(W / 2, T);
    g.lineCap = g.lineJoin = 'round';
    draw(g);
    const edge = (dx, dy, color) => {
      const e = surface(width, height);
      e.drawImage(g.canvas, 0, 0);
      e.globalCompositeOperation = 'destination-out';
      e.drawImage(g.canvas, -dx * r, -dy * r);
      e.globalCompositeOperation = 'source-in';
      e.fillStyle = color;
      e.fillRect(0, 0, width, height);
      return e.canvas;
    };
    // 烟花从头顶照下来时用的亮边，平时不显示。
    const lit = edge(0.5, -1.7, '#fff'), base = edge(light[0] * 0.9, light[1] * 0.9, rim);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    const fall = g.createLinearGradient(0, height * 0.15, 0, height);
    fall.addColorStop(0, Repo.rgba(shade, dim));
    fall.addColorStop(1, Repo.rgba(shade, dim + 0.16));
    g.fillStyle = fall;
    g.fillRect(0, 0, width, height);
    g.globalAlpha = 0.85;
    g.drawImage(base, 0, 0);
    return { body: g.canvas, lit };
  }
  let tinted;
  function put(c, { body, lit }, x, y, size, lean) {
    const k = size / 100, box = [-(W / 2) * k, -T * k, W * k, (T + B) * k];
    c.save();
    c.translate(x, y);
    c.rotate(lean);
    c.imageSmoothingQuality = 'high';
    c.drawImage(body, ...box);
    if (state.light > 0.02) {
      if (!tinted || tinted.canvas.width !== lit.width || tinted.canvas.height !== lit.height) tinted = surface(lit.width, lit.height);
      tinted.globalCompositeOperation = 'copy';
      tinted.drawImage(lit, 0, 0);
      tinted.globalCompositeOperation = 'source-in';
      tinted.fillStyle = Repo.mix(state.color, '#ffffff', 0.45);
      tinted.fillRect(0, 0, lit.width, lit.height);
      c.globalAlpha = Math.min(1, state.light * 1.15);
      c.drawImage(tinted.canvas, ...box);
    }
    c.restore();
  }
  const smooth = (t) => t * t * (3 - 2 * t);
  const frame = () => Math.round(smooth(state.hold) * (FRAMES - 1));

  function boy(depth, s, x, foot, size, _draw, light) {
    const look = looks[state.scene];
    parts = { foot, size, bx: x };
    const frames = Array.from({ length: FRAMES }, (_, i) => sprite(size, (g) => Repo.boy(g, {
      ...look.boy, pocket: 1,
      arms: [pose([[-9.2, -92], [-12.4, -77], [-12.8, -60]], [[-9.2, -92], [-13, -77], [-13.4, -61.5]], i / (FRAMES - 1)), [[9.2, -92], [14.2, -78], [7.8, -60]]]
    }), light));
    s.live(depth, (c, t) => {
      const px = parts.gx ?? x - size * 0.46;
      const gap = lerp(lerp(look.far, 0.37, smooth(state.near)), 0.29, smooth(state.hold));
      const bx = px + size * gap;
      Repo.disc(c, bx, foot, size * 0.14, 'rgba(0,0,0,.34)', size * 0.018);
      put(c, frames[frame()], bx, foot - size * 0.008 * Math.abs(Math.sin(t * 5.2)) * state.joy, size, -0.026 * smooth(state.hold));
    }, { over: true });
  }
  function girl(depth, s, x, foot, size, _draw, light) {
    const look = looks[state.scene];
    parts.gx = x;
    const frames = Array.from({ length: FRAMES }, (_, i) => sprite(size, (g) => {
      const right = pose([[8, -79], [11.8, -69], [12, -57]], [[8, -79], [11.4, -69.6], [12, -61.5]], i / (FRAMES - 1));
      const left = look.sparkler ? [[-8, -79], [-13.4, -71], [-19.6, -80]] : [[-8, -79], [-12.6, -69], [-14, -58]];
      Repo.girl(g, { ...look.girl, arms: [left, right] });
      if (look.sparkler) Repo.line(g, [[-19.6, -79.6], [-24, -90]], '#c9b7c9', 0.6);
      else {
        Repo.line(g, [[-14, -57], [-15.4, -52]], '#7a4650', 0.7);
        Repo.disc(g, -16.6, -50.4, 3.4, '#7a4650', 1.9);
        Repo.disc(g, -13.4, -49.6, 3.4, '#935560', 1.9);
      }
    }, light));
    s.live(depth, (c, t) => {
      const lean = 0.05 * smooth(state.hold), hop = size * 0.02 * Math.abs(Math.sin(t * 5.2 + 0.5)) * state.joy;
      Repo.disc(c, x, foot, size * 0.13, 'rgba(0,0,0,.34)', size * 0.018);
      put(c, frames[frame()], x, foot - hop, size, lean);
      if (look.sparkler) spark(c, t, x - size * 0.243 + size * 0.9 * Math.sin(lean), foot - hop - size * 0.905, size * 0.092 * (1 + 0.35 * state.joy));
    }, { over: true });
  }
  function spark(g, t, x, y, size) {
    const roll = Repo.random(((Math.floor(t * 12) * 0.137) % 1) + 0.01);
    g.globalCompositeOperation = 'lighter';
    Repo.dot(g, x, y, size * 6, '#ff9a4a', 0.2 + 0.03 * Math.sin(t * 9));
    Repo.dot(g, x, y, size * 1.5, '#ffd088', 0.9);
    for (let i = 0; i < 17; i++) {
      const a = roll() * Repo.TAU, r = size * (0.35 + roll() * 0.95), ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
      g.globalAlpha = 0.85;
      Repo.line(g, [[x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2], [ex, ey]], i % 3 ? '#ffe0a0' : '#fff6dc', 0.8);
      Repo.dot(g, ex, ey, size * 0.17, '#ffdf9a', 0.9);
    }
    g.globalAlpha = 1;
    Repo.disc(g, x, y, size * 0.12, '#fffaf0');
  }
  // 栏杆上的猫：大烟花炸开时会被吓得跳一下。
  function cat(depth, s, draw) {
    s.live(depth, (c) => draw(c, -state.jump * s.k * 0.05), { over: true });
  }
  // 两个人在画面里的位置，供卡片画窗取景。
  const spot = (w, h) => parts.size && { x: parts.gx + parts.size * 0.16 - w * 0.12, foot: parts.foot - h * 0.24 * Repo.shore, size: parts.size };
  return { state, spot, boy, girl, cat, skip() {}, reset(scene, dpr) { state.scene = scene; scale = dpr; parts = {}; } };
})();
