// 烟花的花型。图案都以 ±1 为范围、y 向下，由 SVG 路径等距取点。
const Shapes = (() => {
  const rand = Repo.random(0.618);
  const four = () => [rand(), rand(), rand(), rand()];
  const mirror = (d) => {
    // 只处理成对坐标的绝对路径命令，把 x 取反得到另一侧。
    let i = 0;
    return d.replace(/[A-Z]|-?\d*\.?\d+/g, (v) => (/[A-Z]/.test(v) ? ((i = 0), v) : (i++ % 2 ? v : String(-v)) + ' '));
  };
  const ring = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}`;
  function trace(d, gap) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    const total = path.getTotalLength(), n = Math.max(2, Math.round(total / gap));
    return Array.from({ length: n }, (_, i) => { const p = path.getPointAtLength((total * i) / n); return [p.x / 48, p.y / 48]; });
  }
  const HEART = 'M0 40C-14 28-46 8-46-16C-46-34-32-42-20-42C-10-42-3-36 0-28C3-36 10-42 20-42C32-42 46-34 46-16C46 8 14 28 0 40Z';
  const petal = (a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [[0, -6], [-17, -18], [-20, -38], [-6, -46], [0, -39], [6, -46], [20, -38], [17, -18], [0, -6]].map(([x, y]) => [x * c - y * s, x * s + y * c].map((v) => v.toFixed(2)).join(' '));
  };
  const flower = Array.from({ length: 5 }, (_, i) => { const p = petal((i * Math.PI * 2) / 5); return `M${p[0]}C${p[1]} ${p[2]} ${p[3]}L${p[4]}L${p[5]}C${p[6]} ${p[7]} ${p[8]}`; });
  const loop = 'M0 0C-10-26-46-36-46-9C-46 18-14 14 0 0', tailR = 'M-3 6C-7 18-16 29-26 38L-13 37L-8 45C-4 32-1 18 0 8';
  const wing = 'M-1-6C-10-32-44-46-46-24C-47-5-22 3-1 1', low = 'M-1 2C-16 3-35 14-29 30C-23 42-6 28-1 9';
  const both = (d) => [d, mirror(d)];
  const drawings = {
    heart: [[HEART, 0, 2.5]],
    bow: [...both(loop).map((d) => [d, 0, 2.5]), ...both(tailR).map((d) => [d, 0, 2.7]), ...both('M-9-3C-18-13-30-16-36-9').map((d) => [d, 1, 3.4]), [ring(0, 1, 6), 2, 2.4]],
    cat: [
      ['M-31-16L-34-40C-34-45-30-46-27-43L-15-32C-6-35 6-35 15-32L27-43C30-46 34-45 34-40L31-16C43 2 37 31 0 31C-37 31-43 2-31-16Z', 0, 2.2],
      ...both('M-28-26L-29-36L-22-30').map((d) => [d, 1, 2.6]),
      ...[-15, 15].flatMap((x) => [[ring(x, 0, 4.6), 2, 1.9], [ring(x, 0, 2), 2, 1.9], [ring(x * 1.68, 12, 3.2), 1, 2.4]]),
      ...both('M-8 12C-7 17-1 17 0 12').map((d) => [d, 1, 1.7]), [ring(0, 8, 1.2), 1, 1.6],
      ...both('M-33 5L-48 2M-33 13L-48 15').map((d) => [d, 0, 3])
    ],
    butterfly: [...both(wing).map((d) => [d, 0, 2.5]), ...both(low).map((d) => [d, 1, 2.6]), ...both('M-10-12C-18-26-34-32-36-22').map((d) => [d, 2, 3.6]), ['M0-14L0 20', 2, 2.6], ...both('M0-14C-3-26-10-31-15-33').map((d) => [d, 2, 3])],
    sakura: [...flower.map((d) => [d, 0, 2.7]), [ring(0, 0, 5), 2, 2.6], ...Array.from({ length: 5 }, (_, i) => { const a = (i * 72 + 36 - 90) * Math.PI / 180; return [`M${8 * Math.cos(a)} ${8 * Math.sin(a)}L${17 * Math.cos(a)} ${17 * Math.sin(a)}`, 2, 3]; })]
  };
  function flat(name) {
    const stars = drawings[name].flatMap(([d, group, gap]) => trace(d, gap).map(([x, y]) => ({ dir: [x + (rand() - 0.5) * 0.02, y + (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.12], rnd: four(), group })));
    if (name === 'heart') for (const [x, y] of trace(HEART, 3.6)) stars.push({ dir: [x * 0.62, y * 0.62 + 0.02, 0], rnd: four(), group: 1 });
    return stars;
  }
  function sphere(n, low = 0.88, high = 1.06) {
    return Array.from({ length: n }, (_, i) => {
      const z = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - z * z), a = i * 2.39996 + rand() * 0.12, v = low + rand() * (high - low);
      return { dir: [Math.cos(a) * r * v, Math.sin(a) * r * v, z * v], rnd: four() };
    });
  }
  const orbit = (n, r) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return { dir: [Math.cos(a) * r, Math.sin(a) * r * 0.3, Math.sin(a) * r], rnd: four(), group: 1 }; });
  const kinds = {
    peony: { stars: () => sphere(150), seg: 7, drag: 2.3, grav: 0.055, life: 2.1, trail: 0.32, width: 1.15, size: 7.5 },
    chrys: { stars: () => sphere(190, 0.8), seg: 12, drag: 1.85, grav: 0.07, life: 2.9, trail: 0.85, width: 1.25, size: 6.5, glit: 1 },
    core: { stars: () => sphere(70, 0.7), seg: 6, drag: 2.6, grav: 0.05, life: 1.9, trail: 0.3, width: 1.2, size: 7 },
    willow: { stars: () => sphere(130, 0.55, 1.05), seg: 22, drag: 1.45, grav: 0.135, life: 4.6, trail: 1.7, width: 1.1, size: 5, glit: 1 },
    saturn: { stars: () => [...sphere(110, 0.6, 0.7), ...orbit(64, 1.22)], seg: 7, drag: 2.3, grav: 0.05, life: 2.3, trail: 0.3, width: 1.1, size: 7 },
    palm: { stars: () => sphere(20, 0.85, 1.05), seg: 18, drag: 1.7, grav: 0.13, life: 2.7, trail: 1, width: 2.7, size: 9 },
    mine: { stars: () => Array.from({ length: 26 }, () => { const a = -Math.PI / 2 + (rand() + rand() - 1) * 0.36, v = 0.7 + rand() * 0.75; return { dir: [Math.cos(a) * v, Math.sin(a) * v, 0], rnd: four() }; }), seg: 14, drag: 1.7, grav: 0.13, life: 2.3, trail: 0.7, width: 1.9, size: 7.5 },
    ...Object.fromEntries(Object.keys(drawings).map((name) => [name, { stars: () => flat(name), seg: 6, drag: 3.3, grav: 0.014, life: 3.5, trail: 0.24, width: 1, size: 8.5, shape: 1, flap: name === 'butterfly' ? 1 : 0 }]))
  };

  // 文字取点：笔画边缘密而亮，内部稀而暗，远看像一块被点亮的灯牌。
  const FONT = '"Yuanti SC","PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei",sans-serif';
  const EM = 168;
  const split = (text) => [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  function letters(text, perRow) {
    const chars = split(text.trim()), count = Math.ceil(chars.length / perRow), rows = [];
    for (let i = 0, left = chars.length; i < count; i++) { const n = Math.ceil(left / (count - i)); rows.push(chars.splice(0, n)); left -= n; }
    const c = Repo.surface(EM * 1.5, EM * 1.5);
    c.font = `800 ${EM}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const size = c.canvas.width, wide = rows.map((row) => row.map((ch) => Math.max(0.36, c.measureText(ch).width / EM) + 0.07));
    const width = Math.max(...wide.map((r) => r.reduce((a, b) => a + b, 0))), data = [], homes = [];
    rows.forEach((row, line) => {
      let x = -wide[line].reduce((a, b) => a + b, 0) / 2;
      const y = (line - (rows.length - 1) / 2) * 1.16;
      row.forEach((ch, i) => {
        const cx = x + wide[line][i] / 2, index = homes.length;
        x += wide[line][i];
        homes.push([cx, y]);
        c.clearRect(0, 0, size, size);
        c.fillStyle = c.strokeStyle = '#fff';
        c.lineWidth = EM * 0.022;
        c.fillText(ch, size / 2, size / 2 + EM * 0.04);
        c.strokeText(ch, size / 2, size / 2 + EM * 0.04);
        const px = c.getImageData(0, 0, size, size).data, on = (a, b) => px[(Math.round(b) * size + Math.round(a)) * 4 + 3] > 120;
        const used = new Set();
        for (const [edge, gap] of [[1, 4.6], [0, 5.6]])
          for (let b = 4; b < size - 4; b += 1.5) for (let a = 4; a < size - 4; a += 1.5) {
            if (!on(a, b)) continue;
            const rim = !on(a - 3, b) || !on(a + 3, b) || !on(a, b - 3) || !on(a, b + 3);
            if (rim !== !!edge) continue;
            const key = edge + ':' + Math.round(a / gap) + ':' + Math.round(b / gap);
            if (used.has(key)) continue;
            used.add(key);
            const loose = edge ? 1 : 3.4, px1 = cx + (a + (rand() - 0.5) * loose - size / 2) / EM, py1 = y + (b + (rand() - 0.5) * loose - size / 2) / EM;
            data.push(px1, py1, cx, y, ...four(), index, edge, px1 / width + 0.5);
          }
      });
    });
    return { data, homes, width, height: rows.length * 1.16 };
  }
  // 结尾定格的爱心，和文字共用一套停留与散落方式。
  function emblem() {
    const data = [];
    for (const [scale, gap, edge] of [[1, 0.9, 1], [0.955, 1.3, 1], [0.8, 2, 0], [0.66, 2.8, 0]])
      for (const [x, y] of trace(HEART, gap)) {
        const jx = x * scale + (rand() - 0.5) * 0.035, jy = y * scale + (rand() - 0.5) * 0.035;
        data.push(jx, jy, 0, 0, ...four(), 0, edge, jx * 0.5 + 0.5);
      }
    return { data, homes: [[0, 0]], width: 2, height: 2 };
  }
  return { kinds, letters, emblem, split };
})();
