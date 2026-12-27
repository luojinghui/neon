import * as T from 'three';
import { clamp, rand, dist, timer, tau, directions, path, circle, text } from './base.js';
import { tree, vehicle, coin, bubbles, label, pop } from './stage.js';
import { battle } from './city-rules.js';
import { colors, compass, frenzy, pointer, comboBar, pad } from './city-art.js';
function cityFloor(v) {
  if (v.terrain) return v.terrain;
  const tile = v.texture(1024, (c, n) => {
    c.scale(4, 4);
    const rect = (x, y, w, h, col, r = 0) => {
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    };
    rect(0, 0, 256, 256, '#596b86');
    for (let j = 0; j < 4; j++) {
      c.save();
      c.translate(128, 128);
      c.rotate((j * Math.PI) / 2);
      c.translate(-128, -128);
      for (let k = 54; k < 205; k += 23) rect(k, -1, 12, 2, '#ffdf92');
      rect(44, 36, 168, 1.7, '#dee3e5');
      for (let k = -27; k <= 26; k += 7) rect(34, k, 9, 4, '#f8f4ee');
      c.restore();
    }
    for (let j = 0; j < 4; j++) {
      c.save();
      c.translate(128, 128);
      c.rotate((j * Math.PI) / 2);
      c.translate(-128, -128);
      for (let k = 54; k < 205; k += 28) {
        rect(k, 29, 18, 2, '#79889e');
        rect(k, 5, 12, 1, '#687e94');
      }
      rect(42, 30, 5, 2, '#ffffff');
      c.restore();
    }
    rect(39, 39, 178, 178, '#99a5b9', 13);
    rect(39, 38, 177, 177, '#eee8db', 13);
    rect(50, 50, 156, 156, '#c2db8c', 5);
    for (let i = 0; i < 200; i++) rect(rand(53, 201), rand(53, 201), 2, 1, '#a9cf79');
    rect(121, 50, 14, 156, '#ede4cb');
    rect(50, 121, 156, 14, '#ede4cb');
    for (let x of [54, 133]) for (let z of [54, 133]) rect(x, z, 69, 69, '#f8e4c4', 4);
  });
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.repeat.set(8, 8);
  tile.anisotropy = 4;
  v.terrain = v.batch(new T.PlaneGeometry().rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tile }), 1);
  return v.terrain;
}
function spiral(v) {
  if (v.spiral) return v.spiral;
  const tex = v.texture(384, (c, n) => {
    c.translate(n / 2, n / 2);
    let g = c.createRadialGradient(0, 0, 18, 0, 0, 191);
    g.addColorStop(0, '#070617');
    g.addColorStop(0.55, '#211546');
    g.addColorStop(0.92, '#53348d');
    g.addColorStop(1, '#ef6894');
    circle(c, 0, 0, 191, g);
    for (let j = 0; j < 6; j++)
      for (let i = 1; i < 86; i++) {
        let u = i / 86,
          r = 190 * u,
          a = (j * tau) / 6 + u * 5.4,
          d = a + 0.064;
        c.globalAlpha = 0.1 + u * 0.64;
        path(
          c,
          [
            [r * Math.cos(a), r * Math.sin(a)],
            [(r + 2.3) * Math.cos(d), (r + 2.3) * Math.sin(d)]
          ],
          j % 2 ? '#a26aff' : '#6044e1',
          u * u * 10
        );
      }
    c.globalAlpha = 1;
    circle(c, 0, 0, 43, '#080719');
    const aura = c.createRadialGradient(0, 0, 28, 0, 0, 188);
    aura.addColorStop(0, '#080514');
    aura.addColorStop(0.68, '#431e7800');
    aura.addColorStop(0.89, '#ff37c048');
    aura.addColorStop(1, '#ffddecbe');
    circle(c, 0, 0, 190, aura);
    for (let i = 0; i < 26; i++) {
      let a = i * 2.18,
        r = 42 + ((i * 71) % 135);
      let x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      circle(c, x, y, i % 3 === 0 ? 3 : 1.55, '#ffecff');
    }
  });
  v.spiral = v.batch(new T.PlaneGeometry().rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, alphaTest: 0.3 }), 5);
  return v.spiral;
}
function tower(v, x, z, r, h, col, style, base, lean, far) {
  const { box, bright, shadow } = v;
  let d = r * 1.82;
  if (base >= 0) {
    shadow(x + 0.28 * r, z - 0.35 * r, r * 4.3, r * 4, 0.03);
    if (!far) shadow(x + h * 0.3, z - h * 0.22, r * 3.7, r * 3.55, 0.025);
  }
  function layer(y, w, l, a, color, dx = 0, dz = 0) {
    box(
      x + dx * Math.cos(lean) - y * Math.sin(lean),
      z + dz,
      base + y * Math.cos(lean) + dx * Math.sin(lean),
      w,
      l,
      a,
      color,
      0,
      0,
      lean
    );
  }
  layer(h / 2, d, d, h, col);
  if (!far) {
    let count = Math.min(7, Math.max(1, Math.floor(h / 1.02)));
    let window = style % 2 ? '#365987' : '#146fa0';
    for (let i = 0; i < count; i++) {
      let y = ((i + 0.5) * h) / count;
      layer(y, d + 0.054, d + 0.054, (0.46 * h) / count, i === count - 1 ? '#579ac8' : window);
      layer(y + (0.23 * h) / count, d + 0.08, d + 0.08, 0.055, '#fffbec');
    }
    for (let u of [-0.44, 0, 0.44]) {
      layer(h / 2, d * 0.09, d + 0.126, h, col, u * d);
      layer(h / 2, d + 0.139, d * 0.09, h, col, 0, u * d);
    }
    layer(0.45, 0.74, 0.13, 0.87, '#213855', 0, d / 2);
    if (style % 2 === 0 && h > 2.6) {
      for (let j = 0; j < 7; j++)
        layer(1.04, d * 0.111, 0.58, 0.14, j % 2 ? '#fffaed' : '#fc5145', d * 0.109 * (j - 3), d * 0.5);
    }
  }
  layer(h + 0.06, d * 1.05, d * 1.05, 0.18, '#fffaea');
  layer(h + 0.17, d * 0.83, d * 0.83, 0.08, '#bac5d6');
  layer(h + 0.37, d * 0.38, d * 0.34, 0.45, '#f7f3df', -r * 0.24);
  layer(h + 0.61, d * 0.25, d * 0.24, 0.05, '#8396ac', -r * 0.24);
  if (!far && style % 3 === 1) {
    for (let i = 0; i < 3; i++) layer(h + 0.31, 0.31, d * 0.55, 0.15, '#476e9f', d * 0.29 + i * 0.19);
  }
  if (style % 3 === 0 && !far) {
    layer(h + 0.84, 0.11, 0.11, 1.4, '#344465', r * 0.52);
    layer(h + 1.53, 0.19, 0.19, 0.19, '#ff552c', r * 0.52);
  }
}
export function city(E) {
  const v = E.view,
    particles = bubbles(E),
    fx = [],
    falling = [],
    swallows = [];
  const floor = v && cityFloor(v),
    voidArt = v && spiral(v);
  const game = battle(E, hit);
  const { me, items, holes, claimed, yaw } = game;
  let cx = me.x,
    cy = me.y,
    span = 19,
    shock = 0,
    chime = 0;

  function hit(type, p, o, n) {
    if (!v) return;
    if (type === 'eat') {
      if (v.visible(o.x, o.y, 170)) falling.push({ o, p, dx: o.x - p.x, dy: o.y - p.y, f: 0 });
      if (p === me && n) {
        if (chime <= 0) {
          E.tone(o.type === 3 ? 114 : 230 + Math.min(me.combo, 16) * 20, 0.12);
          chime = 0.055;
        }
        if (o.type === 3) shock = 0.58;
        if (fx.length < 11) fx.push({ x: o.x, y: o.y, n, life: 0.72 });
      }
    } else if (type === 'boost') E.tone(170, 0.3);
    else if (type === 'frenzy') E.tone(105, 0.62);
    else if (type === 'return' && p === me) E.tone(390, 0.2);
    else if (type === 'duel') {
      swallows.push({ p, loser: o, dx: o.x - p.x, dy: o.y - p.y, f: 0 });
      if (p === me || o === me) {
        E.tone(p === me ? 720 : 93, 0.32);
        shock = 1;
        fx.push({ x: me.x, y: me.y, n: p === me ? n : 180 - n, life: 0.85, big: true });
        particles.burst(E.w / 2, E.h * 0.5, colors[p.idx], 24, 160);
      }
    }
  }
  function step(dt) {
    game.step(dt);
    if (!v) return;
    shock = Math.max(0, shock - dt * 2.8);
    chime -= dt;
    const speed = 1 - Math.exp(-dt * 12);
    cx += (me.x + me.vx * 0.073 - cx) * speed;
    cy += (me.y + me.vy * 0.073 - cy) * speed;
    const target = Math.max(game.frenzy ? 49 : 0, Math.min(61, 18 + me.r * 5.6) + (me.boost ? 3.5 : 0));
    span += (target - span) * (1 - Math.exp(-dt * 3.2));
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.f += dt / (f.o.type === 3 ? 0.56 : 0.33);
      if (f.f >= 1) {
        if (f.p === me && f.o.type >= 2) {
          const q = v.project(f.p.x, f.p.y);
          particles.burst(q.x, q.y, f.o.col || '#ffbf3a', f.o.type === 3 ? 9 : 4);
        }
        falling.splice(i, 1);
      }
    }
    for (let i = swallows.length - 1; i >= 0; i--) if ((swallows[i].f += dt * 1.8) > 1) swallows.splice(i, 1);
    for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].life -= dt) < 0) fx.splice(i, 1);
  }
  function draw(t) {
    const { w, h, c } = E,
      ready = E.mode === 'ready',
      rot = ready ? yaw + Math.sin(t * 0.23) * 0.087 : yaw;
    const zoom = ready ? 17.5 : span;
    const frame = Math.max(zoom, (zoom * 0.8 * h) / w);
    const scale = h / frame;
    const { box, bright, disc, ring, project } = v;
    v.begin(cx, cy, frame, rot, ready ? 0.83 : 1.035, '#5bcde1', 33);
    floor(0, 0, 0, 160, 160, 1, '#ffffff');
    for (let i = -80; i <= 80; i += 5)
      for (let d of [-1, 1]) {
        box(i, d * 80.3, -0.33, 5.01, 0.64, 0.9, '#fff4d4');
        box(d * 80.3, i, -0.33, 0.64, 5.01, 0.9, '#fff4d4');
      }
    if (game.frenzy) {
      const size = game.limit * 2;
      ring(0, 0, 0.14, size, size, 9, '#ff476b');
      ring(0, 0, 0.2, size + 0.7, size + 0.7, 3.2, '#ffeb6c');
    }
    const leader = holes.reduce((a, b) => (a.score >= b.score ? a : b));
    function portal(p, x, y, r) {
      if (!v.visible(x, y, 170)) return;
      const col = colors[p.idx],
        f = 2 * r;
      disc(x, y, 0.069, f * 1.04, f * 1.04, 0.035, '#11122b');
      ring(x, y, 0.11, f, f, 0.95 * r, col);
      ring(x, y, 0.14, f * 0.93, f * 0.93, 0.32 * r, p.guard ? '#92eeff' : '#fff0a9');
      voidArt(x, y, 0.128, f * 0.921, f * 0.921, 1, '#ffffff', -t * (p.boost ? 3.8 : 1.35));
      if (shock > 0 && p === me)
        ring(x, y, 0.13, f * (1.75 - shock * 0.66), f * (1.75 - shock * 0.66), shock * r, '#fff6bd');
      for (let k = 0; k < 15; k++) {
        const a = k * 2.4 + t * ((k % 3) + 1),
          r1 = r * (0.14 + 0.76 * ((((k * 0.73 - t * 0.8) % 1) + 1) % 1)),
          sz = 0.023 * r;
        bright(x + Math.cos(a) * r1, y + Math.sin(a) * r1, 0.18, sz, sz * 3, sz, k % 3 ? col : '#fff6cb', -a);
      }
      if (p.boost || p.guard) {
        const outer = f * (p.guard ? 1.08 : 1.21);
        ring(x, y, 0.13, outer, outer, 0.44 * r, p.guard ? '#46e8ff' : '#ffe751');
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12 + t * 2;
          bright(
            x + Math.cos(a) * outer * 0.5,
            y + Math.sin(a) * outer * 0.5,
            0.22,
            r * 0.08,
            r * 0.23,
            0.09,
            '#fffad0',
            -a
          );
        }
      }
      if (!ready && p === me && Math.hypot(p.vx, p.vy) > 3) {
        for (let i = 0; i < 9; i++) {
          const f = i / 9,
            d = r * (1 - 0.76 * f);
          disc(x - p.vx * (0.06 + f * 0.3), y - p.vy * (0.06 + f * 0.3), 0.048, d, d, 0.02, p.boost ? '#fff7a8' : col);
        }
      }
    }
    for (const p of holes) if (!p.stun) portal(p, p.x, p.y, p.r * (p.boost ? 1.29 : 1));
    for (const { p, loser, f, dx, dy } of swallows) portal(loser, p.x + dx * (1 - f), p.y + dy * (1 - f), loser.r * (1 - f));
    const center = project(me.x, me.y);
    function drawItem(o, x, y, f) {
      const { col } = o;
      const r = o.r * (1 - 0.9 * f * f),
        base = -f * f * (o.type === 3 ? o.h * 0.67 : r * 1.85);
      if (o.type === 0) {
        if (!f) v.shadow(x, y, 1.6);
        box(x, y, base + r * 0.82, r * 1.5, r * 1.5, r * 1.64, col, o.spin + f * 5);
        box(x, y, base + r * 1.66, r * 1.65, r * 1.65, 0.31 * r, '#fff6d4', o.spin + f * 5);
        box(x, y, base + r * 1.86, r * 0.3, r * 1.62, 0.12 * r, '#ff713e', o.spin + f * 5);
      } else if (o.type === 1) tree(v, x, y, r, o.style === 1 ? 1 : 0, base);
      else if (o.type === 2) vehicle(v, x, y, r, col, (o.style % 2) * Math.PI + f * 4, base);
      else if (o.type === 4) coin(v, x, y, base + 0.78 + Math.sin(t * 4 + o.spin) * 0.09, r, t * 2.1 + o.spin);
      else {
        const height = o.h * (1 - 0.72 * f * f),
          q = project(x, y),
          u = project(x, y, height);
        const cover =
          !ready &&
          !f &&
          Math.abs(q.x - center.x) < (r + me.r * 0.63) * scale * 1.25 &&
          q.y > center.y - 10 &&
          u.y < center.y + me.r * scale * 0.65;
        o.cut += ((cover ? 1 : 0) - o.cut) * (1 - Math.exp(-E.dt * 19));
        tower(
          v,
          x,
          y,
          r,
          height * (1 - 0.86 * o.cut),
          col,
          o.style,
          base,
          f * (x > me.x ? 1 : -1) * 1.15,
          zoom > 50 || o.cut > 0.65
        );
      }
    }
    for (const a of items)
      if (!claimed[a.id] && v.visible(a.x, a.y, Math.max(55, scale * (a.h + 2)))) drawItem(a, a.x, a.y, 0);
    for (const { o, p, dx, dy, f } of falling) {
      const a = f * 1.45,
        k = (1 - f) ** 1.3;
      drawItem(o, p.x + k * (dx * Math.cos(a) - dy * Math.sin(a)), p.y + k * (dx * Math.sin(a) + dy * Math.cos(a)), f);
    }
    v.show();
    for (const p of holes) {
      if (p.stun) continue;
      const q = project(p.x, p.y);
      if (q.x < 0 || q.x > w || q.y < 0 || q.y > h) {
        if (!game.frenzy || p === me) continue;
        const angle = Math.atan2(q.y - h * 0.5, q.x - w * 0.5);
        const factor = Math.min(
          (w * 0.5 - 24) / Math.max(1, Math.abs(q.x - w * 0.5)),
          (h * 0.5 - 58) / Math.max(1, Math.abs(q.y - h * 0.5))
        );
        pointer(c, w * 0.5 + (q.x - w * 0.5) * factor, h * 0.5 + (q.y - h * 0.5) * factor, angle, colors[p.idx]);
        continue;
      }
      const y = q.y - p.r * scale * 0.82 - 26 + Math.sin(t * 4) * 2;
      const name = p === me ? '你' : p.name;
      label(c, (leader === p && p.score > 0 ? '♛ ' : '') + name, q.x, y, colors[p.idx]);
      if (game.frenzy && p !== me && p.guard) circle(c, q.x, y - 17, 4, '#81efff');
    }
    for (const f of fx) {
      const q = project(f.x, f.y);
      c.globalAlpha = Math.min(1, f.life * 3);
      pop(c, (f.n > 0 ? '+' : '') + f.n, q.x, q.y - (0.87 - f.life) * 95, f.big ? 28 : 17, f.n > 0 ? '#ffe598' : '#ff886d');
    }
    c.globalAlpha = 1;
    if (!ready) {
      if (game.frenzy) frenzy(E, game, t);
      else comboBar(E, me);
      if (me.stun) pop(c, '即将回归', w * 0.5, h * 0.5, 20, '#fffbe4');
      compass(E, game, t);
      pad(c, game);
    }
    particles.draw();
  }
  return {
    ...game,
    step,
    draw,
    stats: () => [
      ['得分', me.score],
      ['排名', game.rank() + '/' + holes.length],
      ['剩余', timer(Math.max(0, game.seconds - 1e-6))],
      ['冲刺', Math.floor(me.charge)],
      ['吞洞', me.kills]
    ]
  };
}
