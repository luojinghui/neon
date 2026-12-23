/* ---------- 场景：每个函数铺好远景、动态与前景，地平线都在 73.5% 处 ---------- */
const scenes = {
  lake: {
    name: '湖畔', tone: 'dusk', note: '现有夜景',
    paint(s, width, height, scale) {
      lakeTone = s.tone;
      const draw = Engine.land.landscape(width, height, scale);
      if (s.tone === tones.aurora) aurora(s);
      const rest = s.done();
      return { back: (c, x, y, t) => (draw(c, x, y), rest.back(c, x, y, t)), front: rest.front, mirror: 1, pool: 1, shade: 0 };
    }
  },

  rooftop: {
    name: '天台', tone: 'candy', note: '一起点仙女棒',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      sky(s, { moon: [0.24, 0.2], sun: 0.55, seed: 0.41 });
      clouds(s, [[0.2, 0.1, 0.15, 0.85], [0.84, 0.13, 0.17, 0.9], [0.52, 0.02, 0.13, 0.7], [0.02, 0.02, 0.12, 0.8]], 0.37);
      let c = s.plane(0.6, { top: H - k * 0.42 });
      skyline(c, s, { base: H, low: 0.06, high: 0.26, wide: 0.055, color: mix(tone.hills[0], tone.hills[1], 0.6), seed: 0.21, lights: 0.09, size: 1.1, deep: h - H });
      c = s.plane(0.85, { top: H - k * 0.42 });
      const low = H + (bottom - H) * 0.3;
      skyline(c, s, { base: low, low: 0.16, high: 0.4, wide: 0.1, color: tone.hills[3], seed: 0.63, lights: 0.17, size: 1.9, frame: 0.72, deep: h - low, edge: 0.05 });
      // 近处三块霓虹招牌，给城市一点颜色。
      [[0.17, -0.09, '#ff5fa2'], [0.79, -0.12, '#5fd9ff'], [0.9, 0.0, '#ffd25f']].forEach(([u, up, color], i) => {
        const x = w * u, y = H + up * k, sw = k * 0.022, sh = k * [0.1, 0.085, 0.06][i];
        glow(c, x + sw / 2, y + sh / 2, sh * 1.5, rgb(color), 0.42);
        c.fillStyle = mix(color, '#120a22', 0.55);
        c.fillRect(x, y, sw, sh);
        c.fillStyle = mix(color, '#ffffff', 0.55);
        for (let j = 0; j < 4; j++) c.fillRect(x + sw * 0.26, y + sh * (0.1 + j * 0.22), sw * 0.48, sh * 0.13);
      });
      const deck = bottom - Math.min(k * 0.13, (bottom - H) * 0.42);
      const rail = deck - k * 0.155;
      const ink = mix(tone.hills[4], '#05030d', 0.35), rim = rgba(tone.lit, 0.85);
      c = s.plane(1.3, { top: rail - k * 0.6, over: true });
      // 水箱、天线、灯串立杆。
      const tx = right - k * 0.1, tr = k * 0.056, ty = deck - k * 0.31;
      const barrel = c.createLinearGradient(tx - tr, 0, tx + tr, 0);
      barrel.addColorStop(0, mix(ink, tone.lit, 0.34));
      barrel.addColorStop(0.35, mix(ink, tone.lit, 0.1));
      barrel.addColorStop(1, ink);
      c.fillStyle = barrel;
      c.fillRect(tx - tr, ty, tr * 2, k * 0.12);
      shape(c, [[tx - tr * 1.12, ty], [tx, ty - k * 0.036], [tx + tr * 1.12, ty]], mix(ink, tone.lit, 0.16));
      for (const v of [0.3, 0.7]) line(c, [[tx - tr, ty + k * 0.12 * v], [tx + tr, ty + k * 0.12 * v]], ink, 1.2);
      for (const dx of [-0.85, 0.7]) c.fillRect(tx + dx * tr, ty + k * 0.12, k * 0.008, k * 0.2);
      line(c, [[tx - tr * 0.8, ty + k * 0.13], [tx + tr * 0.8, ty + k * 0.24]], ink, 1.6);
      line(c, [[tx + tr * 0.8, ty + k * 0.13], [tx - tr * 0.8, ty + k * 0.24]], ink, 1.6);
      const pole = [[left + k * 0.055, deck - k * 0.4], [tx - tr, deck - k * 0.3]];
      line(c, [pole[0], [pole[0][0], deck]], ink, k * 0.01);
      wire(c, pole[0], pole[1], k * 0.075, ink, 1.3);
      wire(c, [0, pole[0][1] + k * 0.06], pole[0], k * 0.02, ink, 1.3);
      // 栏杆与地面。
      const floor = c.createLinearGradient(0, deck, 0, bottom);
      floor.addColorStop(0, mix(ink, tone.lit, 0.16));
      floor.addColorStop(1, ink);
      c.fillStyle = floor;
      c.fillRect(0, deck, w, h - deck);
      for (let x = 0; x < w; x += k * 0.028) line(c, [[x, rail], [x, deck]], mix(ink, tone.lit, 0.09), 1.3);
      line(c, [[0, rail], [w, rail]], ink, k * 0.013);
      line(c, [[0, rail - k * 0.007], [w, rail - k * 0.007]], rgba(tone.lit, 0.6), 1);
      lampString(s, pole[0], pole[1], k * 0.075, 13, ['#ffd38a', '#ffb0c8', '#ffe9c0'], 1.3);
      // 女生举着仙女棒，男生穿同系列校服，以背影站在她身边。
      c = s.plane(1.3, { top: rail - k * 0.6, over: true });
      const size = k * 0.37, foot = deck + k * 0.055, px = left + k * 0.15, bx = px + size * 0.46;
      const glowing = { rim: mix(tone.lit, '#ffffff', 0.35), shade: mix(tone.hills[4], '#1a0f3a', 0.4), dim: 0.2 };
      disc(c, px, foot, size * 0.13, 'rgba(0,0,0,.35)', size * 0.018);
      disc(c, bx, foot, size * 0.14, 'rgba(0,0,0,.35)', size * 0.018);
      figure(c, bx, foot, size, (g) => boy(g, { pocket: -1, arms: [[[-9.2, -92], [-14.2, -78], [-7.8, -60]], [[9.2, -92], [13.6, -78], [17.4, -59]]] }), { ...glowing, light: [-1, -0.7] });
      figure(c, px, foot, size, (g) => {
        girl(g, { arms: [[[-8, -79], [-12.2, -69], [-12.4, -57]], [[8, -79], [13, -71.4], [19.4, -78.4]]] });
        line(g, [[19.4, -78], [23.4, -88]], '#c9b7c9', 0.6);
      }, glowing);
      sparkler(s, px + size * 0.236, foot - size * 0.89, k * 0.034, 1.3);
      cat(c, bx + k * 0.24, rail, k * 0.07, ink, rim);
      s.pool = 0.7;
      return s.done();
    }
  },

  beach: {
    name: '荧光海', tone: 'night', note: '牵着手看海',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      sky(s, { moon: [0.72, 0.17], sun: 0.3, seed: 0.52, stars: 1.7 });
      let c = s.plane(0.24, { top: 0, bottom: H, sky: true });
      const rand = random(0.713);
      for (let i = 0; i < 420; i++) {
        const u = rand(), spread = (rand() + rand() + rand() - 1.5) * 0.12;
        const x = w * (0.02 + u * 0.8), y = H * (0.98 - u * 0.95 + spread);
        glow(c, x, y, k * (0.01 + rand() * 0.07), i % 3 ? tone.mist : '190,170,255', 0.035);
        disc(c, x, y, rand() ** 3 * 1.1 + 0.2, `rgba(255,255,255,${rand() * 0.6})`);
      }
      clouds(s, [[0.12, 0.0, 0.12, 0.7], [0.9, 0.02, 0.13, 0.75]], 0.15);
      c = s.plane(0.68, { top: H - k * 0.4 });
      const cape = [[w * 0.52, H + 1]];
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        cape.push([w * (0.52 + u * 0.5), H - k * (0.006 + 0.1 * u ** 0.8 + 0.012 * Math.sin(u * 19) * u)]);
      }
      cape.push([w * 1.02, H + 1]);
      shape(c, cape, tone.hills[2]);
      const lx = w * 0.695, ly = H - k * 0.03, tall = k * 0.115;
      shape(c, [[lx - k * 0.012, ly], [lx + k * 0.012, ly], [lx + k * 0.008, ly - tall], [lx - k * 0.008, ly - tall]], mix(tone.lit, '#ffffff', 0.35));
      for (const v of [0.18, 0.5, 0.82]) {
        c.fillStyle = '#d8506e';
        c.fillRect(lx - k * 0.0105, ly - tall * v - k * 0.006, k * 0.021, k * 0.013);
      }
      c.fillStyle = tone.hills[4];
      c.fillRect(lx - k * 0.012, ly - tall - 2, k * 0.024, 2.5);
      disc(c, lx, ly - tall - k * 0.009, k * 0.008, '#fff0c0');
      shape(c, [[lx - k * 0.012, ly - tall - k * 0.017], [lx, ly - tall - k * 0.031], [lx + k * 0.012, ly - tall - k * 0.017]], tone.hills[4]);
      s.live(0.68, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        const a = Math.sin(t * 0.55), y = ly - tall - k * 0.009;
        const far = k * 0.62 * Math.abs(a) + 1, dir = Math.sign(a) || 1;
        const beam = g.createLinearGradient(lx, y, lx + dir * far, y);
        beam.addColorStop(0, 'rgba(255,240,195,.5)');
        beam.addColorStop(1, 'rgba(255,240,195,0)');
        shape(g, [[lx, y - 1], [lx + dir * far, y - k * 0.045], [lx + dir * far, y + k * 0.018], [lx, y + 1]], beam);
        dot(g, lx, y, k * (0.035 + 0.03 * (1 - Math.abs(a))), '#ffe7ae', 0.95);
      });
      const shoreline = H + (bottom - H) * 0.62;
      c = s.plane(1.05, { top: H });
      const sea = c.createLinearGradient(0, H, 0, shoreline + k * 0.05);
      sea.addColorStop(0, tone.water[0]);
      sea.addColorStop(0.45, mix(tone.water[1], '#0c4a78', 0.35));
      sea.addColorStop(1, '#0d6f9a');
      c.fillStyle = sea;
      c.fillRect(0, H, w, h - H);
      for (let i = 0; i < w * 5; i++) {
        const v = rand() ** 1.6, y = H + (shoreline - H) * v;
        c.fillStyle = `rgba(150,205,255,${rand() * 0.14})`;
        c.fillRect(rand() * w, y, rand() * (4 + v * 26), 0.5 + v * 0.6);
      }
      // 荧光浪：三道浪依次靠岸，浪头最亮。
      const crest = (u, n, t) => k * (0.012 * Math.sin(u * 9 + n * 2.1 + t * 0.4) + 0.006 * Math.sin(u * 23 - t * 0.6 + n));
      s.live(1.05, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        for (let n = 0; n < 3; n++) {
          const p = (t * 0.075 + n / 3) % 1;
          const base = H + (shoreline - H) * (0.36 + 0.68 * p);
          const power = Math.sin(p * Math.PI) ** 0.7;
          for (let i = 0; i <= 54; i++) {
            const u = i / 54, y = base + crest(u, n, t);
            const a = power * (0.35 + 0.35 * Math.sin(u * 17 + n * 5 + t * 0.5));
            if (a <= 0.02) continue;
            g.save();
            g.translate(u * w, y);
            g.scale(1, 0.3);
            dot(g, 0, 0, k * (0.03 + 0.03 * p), '#2fd2ff', a * 0.8);
            g.restore();
          }
          g.strokeStyle = '#b8f6ff';
          g.lineWidth = 0.8 + p * 1.3;
          g.globalAlpha = power * 0.6;
          g.beginPath();
          for (let i = 0; i <= 54; i++) g.lineTo((i / 54) * w, base + crest(i / 54, n, t));
          g.stroke();
        }
      });
      c = s.plane(1.4, { top: H - k * 0.55, over: true });
      const edge = (u) => shoreline + k * (0.03 * Math.sin(u * 4.2 + 0.6) + 0.02);
      const sand = [[0, h]];
      for (let i = 0; i <= 60; i++) sand.push([(w * i) / 60, edge(i / 60)]);
      sand.push([w, h]);
      const dry = c.createLinearGradient(0, shoreline, 0, bottom);
      dry.addColorStop(0, '#1b4a68');
      dry.addColorStop(0.14, mix(tone.hills[1], '#5a4a5e', 0.45));
      dry.addColorStop(1, mix(tone.hills[4], '#1a1420', 0.5));
      shape(c, sand, dry);
      c.save();
      c.shadowColor = '#46dcff';
      c.shadowBlur = 14;
      line(c, sand.slice(1, -1), 'rgba(190,248,255,.85)', 1.7);
      c.restore();
      for (let i = 0; i < 120; i++) {
        const u = rand(), y = edge(u) + rand() ** 2 * k * 0.07;
        glow(c, u * w, y, 1.5 + rand() * 3, '90,222,255', 0.7 * rand());
      }
      const ink = mix(tone.hills[4], '#02040c', 0.4), rim = 'rgba(126,226,255,.8)';
      // 牵手站在浪边：女生拎着鞋，裙摆和马尾被海风吹起。
      const size = k * 0.37, foot = shoreline + (bottom - shoreline) * 0.5, px = left + k * 0.17, bx = px + size * 0.285;
      const sealight = { rim: '#8fe9ff', shade: '#081a3c', dim: 0.2, light: [1, -0.4] };
      for (const x of [px, bx]) {
        glow(c, x, foot, size * 0.24, '70,215,255', 0.45);
        disc(c, x, foot, size * 0.13, 'rgba(2,8,24,.4)', size * 0.018);
      }
      figure(c, bx, foot, size, (g) => boy(g, { vest: null, bare: true, arms: [[[-9.2, -92], [-12.8, -77], [-14.4, -60]], [[9.2, -92], [14.2, -78], [7.8, -60]]] }), sealight);
      figure(c, px, foot, size, (g) => {
        girl(g, { hair: 'pony', hue: '#5a3340', skirt: '#5f8fd6', plaid: '#ffffff', bow: '#fff3f8', bare: true, wind: 1.7, arms: [[[-8, -79], [-12.6, -69], [-14, -58]], [[8, -79], [12, -69.6], [14.2, -60]]] });
        line(g, [[-14, -57], [-15.4, -52]], '#7a4650', 0.7);
        disc(g, -16.6, -50.4, 3.4, '#7a4650', 1.9);
        disc(g, -13.4, -49.6, 3.4, '#935560', 1.9);
      }, sealight);
      // 椰树从右侧探进来。
      const root = [right + k * 0.02, bottom], crown = [right - k * 0.07, H - k * 0.24];
      c.strokeStyle = ink;
      c.lineCap = 'round';
      for (let i = 0; i < 20; i++) {
        const at = (u) => [root[0] + (crown[0] - root[0]) * u ** 1.6 + k * 0.035 * Math.sin(u * Math.PI), root[1] + (crown[1] - root[1]) * u];
        c.lineWidth = k * (0.026 - 0.012 * (i / 20));
        c.beginPath();
        c.moveTo(...at(i / 20));
        c.lineTo(...at((i + 1) / 20));
        c.stroke();
      }
      for (const [angle, len] of [[-2.95, 0.23], [-2.5, 0.2], [-1.95, 0.16], [-1.2, 0.17], [-0.6, 0.2], [-0.1, 0.22], [2.75, 0.17], [0.4, 0.17]]) {
        const L = len * k, tip = [crown[0] + Math.cos(angle) * L, crown[1] + Math.sin(angle) * L * 0.7 + L * 0.34];
        const bend = [crown[0] + Math.cos(angle) * L * 0.55, crown[1] + Math.sin(angle) * L * 0.75 - L * 0.12];
        // 叶脉两侧各铺一排细叶，叶尖收窄。
        const spine = (u) => {
          const v = 1 - u;
          return [v * v * crown[0] + 2 * u * v * bend[0] + u * u * tip[0], v * v * crown[1] + 2 * u * v * bend[1] + u * u * tip[1]];
        };
        const under = [], over = [];
        for (let i = 0; i <= 72; i++) {
          const u = i / 72, [x, y] = spine(u), notch = i % 3 ? 0.62 : 1;
          const leaf = L * 0.24 * Math.sin(Math.min(1, u * 0.92 + 0.1) * Math.PI) ** 0.8 * notch;
          under.push([x + Math.cos(angle) * leaf * 0.5, y + leaf]);
          over.push([x + Math.cos(angle) * leaf * 0.3, y - leaf * 0.2]);
        }
        shape(c, [...over, ...under.reverse()], ink);
        line(c, Array.from({ length: 24 }, (_, i) => spine(i / 23)), rgba('#4f86b8', 0.4), 1);
      }
      s.mirror = 0.8;
      return s.done();
    }
  },

  park: {
    name: '游乐园', tone: 'candy', note: '摩天轮在转',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      sky(s, { moon: [0.2, 0.17], sun: 0.62, seed: 0.77 });
      clouds(s, [[0.12, 0.08, 0.14, 0.8], [0.5, 0.0, 0.12, 0.7]], 0.55);
      const rand = random(0.291);
      let c = s.plane(0.68, { top: H - k * 0.5, bottom: H + 1 });
      ridge(c, s, { rise: 0.07, color: tone.hills[1], seed: 0.18, rough: 0.2, valley: 0.3 });
      // 过山车：两座驼峰和一个回环。
      const track = [];
      for (let i = 0; i <= 90; i++) {
        const u = i / 90;
        track.push([left - k * 0.04 + u * k * 0.56, H - k * (0.05 + 0.15 * Math.max(0, Math.sin(u * 7.4 + 0.5)) * (1 - u * 0.62))]);
      }
      const steel = mix(tone.hills[2], tone.lit, 0.16);
      track.forEach(([x, y], i) => i % 4 === 0 && line(c, [[x, y], [x, H]], steel, 0.8));
      line(c, track, mix(tone.lit, '#ffffff', 0.2), 2);
      track.forEach(([x, y], i) => i % 3 === 0 && (glow(c, x, y, 6, '255,196,120', 0.65), disc(c, x, y, 0.9, '#fff2d0')));
      // 城堡。
      const cx = w * 0.485, stone = mix(tone.hills[2], tone.lit, 0.12);
      for (const [dx, tall, wide] of [[-0.056, 0.08, 0.027], [0.056, 0.08, 0.027], [-0.03, 0.108, 0.023], [0.03, 0.108, 0.023], [0, 0.138, 0.027]]) {
        const x = cx + dx * k;
        c.fillStyle = stone;
        c.fillRect(x - (wide * k) / 2, H - tall * k, wide * k, tall * k);
        shape(c, [[x - wide * k * 0.68, H - tall * k], [x, H - (tall + 0.05) * k], [x + wide * k * 0.68, H - tall * k]], mix('#6a4be0', tone.hills[1], 0.35));
        glow(c, x, H - tall * k * 0.68, k * 0.022, '255,205,130', 0.9);
        disc(c, x, H - tall * k * 0.68, k * 0.0045, '#fff0c8', k * 0.007);
      }
      c.fillStyle = stone;
      c.fillRect(cx - k * 0.075, H - k * 0.062, k * 0.15, k * 0.062);
      glow(c, cx, H - k * 0.018, k * 0.05, '255,180,110', 0.9);
      disc(c, cx, H, k * 0.016, '#ffe2a6', k * 0.034);
      // 摩天轮：轮圈、座舱与灯随时间转动。
      const R = k * 0.185, ox = right - R * 0.98, oy = H - R * 1.17;
      c = s.plane(0.9, { top: H - k * 0.5 });
      const frame = mix(tone.hills[3], '#000000', 0.1);
      line(c, [[ox - R * 0.42, H], [ox, oy], [ox + R * 0.42, H]], frame, k * 0.012);
      s.live(0.9, (g, t) => {
        const spin = t * 0.09, hues = ['#ff6fae', '#ffd166', '#6fe3ff', '#b58cff'];
        g.strokeStyle = rgba(mix(tone.lit, '#ffffff', 0.3), 0.55);
        g.lineWidth = 0.8;
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = spin + (i * TAU) / 16;
          g.moveTo(ox, oy);
          g.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R);
        }
        g.stroke();
        for (const r of [R, R * 0.9]) {
          g.beginPath();
          g.arc(ox, oy, r, 0, TAU);
          g.lineWidth = 1.5;
          g.stroke();
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 48; i++) {
          const a = spin + (i * TAU) / 48, wave = 0.55 + 0.45 * Math.sin(t * 1.7 - i * 0.39);
          dot(g, ox + Math.cos(a) * R * 0.95, oy + Math.sin(a) * R * 0.95, k * 0.017, hues[Math.floor(i / 12)], wave);
        }
        for (let i = 0; i < 8; i++) for (let j = 1; j < 5; j++) {
          const a = spin + (i * TAU) / 8;
          dot(g, ox + Math.cos(a) * R * j * 0.19, oy + Math.sin(a) * R * j * 0.19, k * 0.011, hues[(i + j) % 4], 0.5 + 0.45 * Math.sin(t * 1.7 - j));
        }
        dot(g, ox, oy, k * 0.05, '#ffe3a6', 0.95);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        for (let i = 0; i < 12; i++) {
          const a = spin + (i * TAU) / 12, x = ox + Math.cos(a) * R, y = oy + Math.sin(a) * R + k * 0.016;
          disc(g, x, y, k * 0.0135, hues[i % 4], k * 0.0145);
          g.fillStyle = '#fff3cf';
          g.fillRect(x - k * 0.008, y - k * 0.005, k * 0.016, k * 0.007);
        }
      });
      // 岸边摊位、旗串与人群剪影。
      c = s.plane(1.1, { top: H - k * 0.2 });
      const bank = H + k * 0.012;
      const booths = [[0.1, '#ff6b8f'], [0.2, '#ffc145'], [0.315, '#5cc9ff'], [0.62, '#ff8f5c'], [0.71, '#9d7bff'], [0.9, '#ff6b8f']];
      for (const [u, color] of booths) {
        const x = w * u, bw = k * 0.088, y = bank - k * 0.052;
        glow(c, x, bank - k * 0.02, k * 0.085, '255,190,110', 0.6);
        c.fillStyle = '#ffd994';
        c.fillRect(x - bw * 0.42, y, bw * 0.84, bank - y);
        c.fillStyle = mix(tone.hills[3], '#000000', 0.1);
        c.fillRect(x - bw * 0.46, bank - k * 0.022, bw * 0.92, k * 0.024);
        for (let i = 0; i < 6; i++) shape(c, [[x - bw / 2 + (bw * i) / 6, y + 2], [x - bw / 2 + (bw * (i + 1)) / 6, y + 2], [x - bw * 0.3 + (bw * 0.6 * (i + 1)) / 6, y - k * 0.036], [x - bw * 0.3 + (bw * 0.6 * i) / 6, y - k * 0.036]], i % 2 ? '#fff3e4' : color);
      }
      for (let i = 0; i < 64; i++) {
        const x = rand() * w, tall = k * (0.026 + rand() * 0.012);
        c.fillStyle = tone.hills[4];
        c.fillRect(x - tall * 0.13, bank - tall * 0.8, tall * 0.26, tall * 0.8);
        disc(c, x, bank - tall * 0.86, tall * 0.14, tone.hills[4]);
      }
      const water = c.createLinearGradient(0, bank, 0, bottom);
      tone.water.forEach((color, i) => water.addColorStop(i / 2, color));
      c.fillStyle = water;
      c.fillRect(0, bank, w, h - bank);
      const spill = [...booths.map(([u, color]) => [w * u, color, 0.05]), [cx, '#ffc890', 0.05], ...['#ff6fae', '#ffd166', '#6fe3ff', '#b58cff'].map((color, i) => [ox + (i - 1.5) * R * 0.5, color, 0.05])];
      for (const [x, color, spread] of spill)
        for (let j = 0; j < 46; j++) {
          const v = rand() ** 1.5, y = bank + v * (bottom - bank) * 0.8;
          c.fillStyle = rgba(color, 0.42 * (1 - v) * rand());
          c.fillRect(x + (rand() - 0.5) * k * spread * (1 + v * 1.7), y, k * (0.01 + rand() * 0.035), 1.1);
        }
      // 飘起的气球。
      s.live(1.35, (g, t) => {
        const hues = ['#ff6f9f', '#ffd166', '#7fd8ff', '#c39bff', '#ff9d6b'];
        for (let i = 0; i < 5; i++) {
          const p = (t * 0.022 + i * 0.217) % 1, side = i % 2 ? right - k * (0.05 + i * 0.024) : left + k * (0.05 + i * 0.03);
          const x = side + k * 0.018 * Math.sin(t * 0.7 + i * 2), y = bottom - p * (bottom - h * 0.48), r = k * 0.024;
          // 飘到文字区之前淡出。
          g.globalAlpha = 0.92 * Math.max(0, Math.min(1, (y - h * 0.5) / (h * 0.08)));
          if (!g.globalAlpha) continue;
          line(g, [[x, y + r], [x + 2 * Math.sin(t + i), y + r * 3.2]], 'rgba(255,255,255,.4)', 0.8);
          disc(g, x, y, r, hues[i], r * 1.18);
          disc(g, x - r * 0.35, y - r * 0.42, r * 0.2, 'rgba(255,255,255,.6)', r * 0.3);
        }
      }, { over: true });
      s.mirror = 0.72;
      return s.done();
    }
  },

  stage: {
    name: '演唱会', tone: 'night', note: '荧光棒跟随烟花配色',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      sky(s, { moon: null, sun: 0.5, seed: 0.13, stars: 0.6 });
      const rand = random(0.457);
      let c = s.plane(0.7, { top: H - k * 0.42 });
      // 环形看台与灯海。
      const bowl = (u) => H - k * (0.045 + 0.2 * Math.abs(u - 0.5) ** 1.35 * 2);
      const stand = [[0, h]];
      for (let i = 0; i <= 60; i++) stand.push([(w * i) / 60, bowl(i / 60)]);
      stand.push([w, h]);
      const seats = c.createLinearGradient(0, H - k * 0.24, 0, H + k * 0.05);
      seats.addColorStop(0, tone.hills[1]);
      seats.addColorStop(1, tone.hills[4]);
      shape(c, stand, seats);
      line(c, stand.slice(1, -1), rgba(tone.lit, 0.7), 1.4);
      const sea = [];
      for (let i = 0; i < 1500; i++) {
        const u = rand(), top = bowl(u), v = rand();
        const x = u * w, y = top + k * 0.012 + v * (H + k * 0.05 - top);
        if (i % 5 === 0) sea.push([x, y, rand() * 9]);
        else disc(c, x, y, 0.5 + rand() * 0.5, rgba(['#ffffff', '#ffd6ea', '#bfe6ff'][i % 3], 0.2 + rand() * 0.5));
      }
      s.live(0.7, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        const lead = backdrop.color;
        for (const [x, y, p] of sea) dot(g, x, y, k * 0.0085, lead, 0.32 + 0.38 * Math.sin(t * 1.6 - x * 0.012 + p * 0.2));
      });
      // 舞台：桁架、三块大屏与追光。
      c = s.plane(0.9, { top: H - k * 0.34 });
      const cx = w / 2, wide = k * 0.23, roof = H - k * 0.15, floor = H + k * 0.052;
      const metal = mix(tone.hills[4], '#000000', 0.25);
      const back = c.createLinearGradient(0, roof, 0, floor);
      back.addColorStop(0, mix('#ff4f9a', tone.hills[3], 0.7));
      back.addColorStop(1, mix('#ff7ab8', tone.hills[2], 0.35));
      c.fillStyle = back;
      c.fillRect(cx - wide, roof, wide * 2, floor - roof);
      glow(c, cx, floor - k * 0.04, k * 0.26, '255,120,190', 0.75);
      for (const [dx, sw, sh, up] of [[-0.152, 0.092, 0.088, 0.078], [0.152, 0.092, 0.088, 0.078], [0, 0.17, 0.1, 0.078]]) {
        const x = cx + dx * k - (sw * k) / 2, y = floor - (up + sh) * k;
        const screen = c.createLinearGradient(x, y, x + sw * k, y + sh * k);
        [['#7b5cff', 0], ['#ff5fa8', 0.55], ['#ffc36b', 1]].forEach(([color, at]) => screen.addColorStop(at, color));
        c.fillStyle = metal;
        c.fillRect(x - 2.5, y - 2.5, sw * k + 5, sh * k + 5);
        c.fillStyle = screen;
        c.fillRect(x, y, sw * k, sh * k);
        c.fillStyle = 'rgba(20,6,40,.16)';
        for (let yy = y; yy < y + sh * k; yy += 2.4) c.fillRect(x, yy, sw * k, 0.8);
      }
      // 大屏里的爱心手势。
      c.save();
      c.translate(cx, floor - k * 0.127);
      c.scale(k * 0.0021, k * 0.0021);
      c.fillStyle = 'rgba(255,255,255,.94)';
      c.fill(new Path2D('M0 14C-24-3-17-18-8-18-3-18 0-14 0-11 0-14 3-18 8-18 17-18 24-3 0 14Z'));
      c.restore();
      for (const y of [roof, roof - k * 0.02]) line(c, [[cx - wide * 1.08, y], [cx + wide * 1.08, y]], metal, 2.4);
      for (let i = 0; i <= 26; i++) line(c, [[cx - wide * 1.08 + (wide * 2.16 * i) / 26, roof - (i % 2) * k * 0.02], [cx - wide * 1.08 + (wide * 2.16 * Math.min(26, i + 1)) / 26, roof - ((i + 1) % 2) * k * 0.02]], metal, 1.2);
      for (const side of [-1, 1]) {
        c.fillStyle = metal;
        c.fillRect(cx + side * wide * 1.04 - k * 0.009, roof - k * 0.03, k * 0.018, floor - roof + k * 0.03);
        c.fillRect(cx + side * wide * 1.2 - k * 0.013, roof + k * 0.02, k * 0.026, k * 0.12);
      }
      [-0.055, -0.02, 0.02, 0.055].forEach((dx, i) => person(c, cx + dx * k, floor, k * 0.036, { hair: ['long', 'bun', 'short', 'hood'][i], color: '#140720', rim: '#fff0fa', arm: i % 2 ? 1 : -1 }));
      s.live(0.9, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        const hues = ['#ff6fb4', '#7fb8ff', '#b78cff', '#ffd48a', '#7fe8ff', '#ff8fc8'];
        for (let i = 0; i < 6; i++) {
          const x = cx + wide * (-1 + (i * 2) / 5), a = -Math.PI / 2 + (i - 2.5) * 0.19 + 0.26 * Math.sin(t * 0.5 + i * 1.3);
          const L = k * 0.72, far = [x + Math.cos(a) * L, roof + Math.sin(a) * L], nx = -Math.sin(a), ny = Math.cos(a);
          const beam = g.createLinearGradient(x, roof, ...far);
          beam.addColorStop(0, rgba(hues[i], 0.36));
          beam.addColorStop(0.4, rgba(hues[i], 0.075));
          beam.addColorStop(1, rgba(hues[i], 0));
          shape(g, [[x - 1.5, roof], [x + 1.5, roof], [far[0] - nx * k * 0.05, far[1] - ny * k * 0.05], [far[0] + nx * k * 0.05, far[1] + ny * k * 0.05]], beam);
          dot(g, x, roof, k * 0.026, hues[i], 0.95);
        }
      });
      // 前排观众：剪影不动，荧光棒跟着节拍摆。
      const rows = [];
      for (let r = 0; r < 4; r++) {
        const y = H + k * 0.05 + (bottom - H - k * 0.05) * [0.05, 0.27, 0.56, 0.95][r], size = k * [0.034, 0.05, 0.075, 0.108][r];
        const layer = s.plane(1 + r * 0.16, { top: y - size * 2.4, over: true });
        const ink = mix(mix(tone.hills[4], '#04030a', 0.4), '#c04a90', 0.16 - r * 0.045);
        layer.fillStyle = ink;
        layer.fillRect(0, y + size * 0.4, w, h - y);
        const sticks = [];
        for (let x = -rand() * size; x < w + size; x += size * (0.98 + rand() * 0.3)) {
          const yy = y + rand() * size * 0.28;
          disc(layer, x, yy, size * 0.35, ink, size * 0.4);
          disc(layer, x, yy + size * 0.85, size * 0.62, ink, size * 0.56);
          const hair = rand();
          if (hair > 0.72) disc(layer, x, yy - size * 0.47, size * 0.18, ink);
          else if (hair < 0.2) for (const e of [-1, 1]) disc(layer, x + e * size * 0.3, yy - size * 0.36, size * 0.17, ink);
          layer.strokeStyle = rgba('#ff9fd0', 0.34 - r * 0.05);
          layer.lineWidth = 1;
          layer.beginPath();
          layer.arc(x, yy, size * 0.38, -2.5, -0.64);
          layer.stroke();
          if (rand() > 0.47) sticks.push([x + size * 0.52, yy + size * 0.2, rand()]);
        }
        rows.push(sticks);
        s.live(1 + r * 0.16, (g, t) => {
          for (const [x, yy, p] of sticks) {
            const a = 0.3 * Math.sin(t * 2.6 + x * 0.006 + p * 0.9) + (p - 0.5) * 0.24;
            const hand = [x + Math.sin(a) * size * 0.7, yy - Math.cos(a) * size * 0.7], tip = [x + Math.sin(a) * size * 1.5, yy - Math.cos(a) * size * 1.32];
            g.globalAlpha = 1;
            line(g, [[x, yy + size * 0.3], hand], ink, size * 0.16);
            const color = p > 0.8 ? '#8fdcff' : p > 0.62 ? '#ffffff' : backdrop.color;
            g.globalCompositeOperation = 'lighter';
            dot(g, (hand[0] + tip[0]) / 2, (hand[1] + tip[1]) / 2, size * 0.66, color, 0.38);
            g.globalCompositeOperation = 'source-over';
            g.globalAlpha = 1;
            line(g, [hand, tip], rgba(mix(color, '#ffffff', 0.28), 0.78), Math.max(1.2, size * 0.068));
          }
        }, { over: true });
      }
      s.pool = 0.8;
      return s.done();
    }
  },

  snow: {
    name: '雪镇', tone: 'night', note: '小镇亮灯，雪人在等',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      sky(s, { moon: [0.24, 0.2], sun: 0.5, seed: 0.66 });
      const rand = random(0.619);
      // 雪始终偏蓝紫，窗光始终偏暖，天色只改变受光面。
      const bright = mix('#e3eaff', tone.lit, 0.2), cool = mix('#7287d6', tone.hills[0], 0.38), deep = mix('#2c3a80', tone.hills[1], 0.45);
      const slope = (g, top, a, z, end) => {
        const fill = g.createLinearGradient(0, top, 0, end);
        fill.addColorStop(0, a);
        fill.addColorStop(1, z);
        return fill;
      };
      let c = s.plane(0.5, { top: H - k * 0.5, bottom: H + 2 });
      ridge(c, s, { rise: 0.2, rough: 0.28, color: slope(c, H - k * 0.3, mix(cool, bright, 0.42), mix(deep, cool, 0.6), H), seed: 0.42, valley: 0.72 });
      ridge(c, s, { rise: 0.11, rough: 0.24, color: slope(c, H - k * 0.17, mix(cool, bright, 0.16), deep, H), seed: 0.17, valley: 0.6 });

      // 压着雪的松树：每层先画深色枝叶，再盖上略小的积雪。
      const pine = (g, x, y, tall, haze = 0) => {
        const leaf = mix('#1d4a5c', deep, haze), snow = mix(bright, cool, 0.04 + haze * 0.7), dim = mix(cool, deep, haze * 0.5);
        g.fillStyle = mix('#3a2a3e', deep, haze);
        g.fillRect(x - tall * 0.022, y - tall * 0.1, tall * 0.044, tall * 0.11);
        for (let i = 5; i >= 0; i--) {
          const top = y - tall * (1 - i * 0.142), low = top + tall * 0.235, half = tall * (0.085 + i * 0.045);
          const bough = (up, scale, color) => {
            const H2 = half * scale;
            g.fillStyle = color;
            g.beginPath();
            g.moveTo(x, top - up);
            g.quadraticCurveTo(x + H2 * 0.34, low - tall * 0.075 - up, x + H2, low - up);
            for (let j = 1; j <= 4; j++) {
              const from = x + H2 * (1 - (j - 1) / 2), to = x + H2 * (1 - j / 2);
              g.quadraticCurveTo((from + to) / 2, low + tall * 0.03 - up, to, low - tall * (j % 2 ? 0.004 : 0.012) - up);
            }
            g.quadraticCurveTo(x - H2 * 0.34, low - tall * 0.075 - up, x, top - up);
            g.fill();
          };
          bough(0, 1, leaf);
          bough(tall * (haze ? 0.026 : 0.04), haze ? 0.9 : 0.74, slope(g, top, snow, dim, low));
        }
      };
      // 带侧面的小屋：厚雪屋顶、阁楼圆窗、檐下冰凌。
      const chimneys = [];
      const house = (g, x, y, z, dir, wall) => {
        const a = z * 0.27, wallH = z * 0.36, peak = z * 0.42, b = z * 0.66 * dir, eave = y - wallH, tip = eave - peak;
        const side = mix(wall, '#160f38', 0.42), front = mix(wall, '#160f38', 0.14), snow = slope(g, tip, bright, mix(cool, bright, 0.25), eave);
        const edge = x + a * dir;
        glow(g, x + b * 0.3, y, z * 0.95, '255,176,96', 0.42);
        shape(g, [[edge, eave], [edge + b, eave], [edge + b, y - z * 0.02], [edge, y]], side);
        shape(g, [[x - a, y], [x - a, eave], [x, tip], [x + a, eave], [x + a, y]], front);
        g.fillStyle = side;
        g.fillRect(x + b * 0.62 - z * 0.045, tip - z * 0.1, z * 0.09, z * 0.22);
        disc(g, x + b * 0.62, tip - z * 0.1, z * 0.066, bright, z * 0.032);
        chimneys.push([x + b * 0.62, tip - z * 0.12, z]);
        shape(g, [[x, tip], [x + b, tip], [edge + b + dir * z * 0.05, eave + z * 0.02], [edge + dir * z * 0.05, eave + z * 0.02]], snow);
        line(g, [[edge + dir * z * 0.05, eave + z * 0.02], [edge + b + dir * z * 0.04, eave + z * 0.02]], bright, z * 0.065);
        line(g, [[x - a * 1.2, eave + z * 0.05], [x, tip], [x + a * 1.2, eave + z * 0.05]], bright, z * 0.085);
        for (let i = 1; i < 7; i++) line(g, [[edge + (b * i) / 7, eave + z * 0.04], [edge + (b * i) / 7, eave + z * (0.07 + 0.03 * (i % 3))]], rgba(bright, 0.8), z * 0.013);
        const pane = (px, py, pw, ph) => {
          glow(g, px + pw / 2, py + ph / 2, pw * 2, '255,190,100', 0.85);
          g.fillStyle = slope(g, py, '#fff0bd', '#ffbe62', py + ph);
          g.fillRect(px, py, pw, ph);
          g.fillStyle = front;
          g.fillRect(px + pw * 0.45, py, pw * 0.1, ph);
          g.fillRect(px, py + ph * 0.45, pw, ph * 0.1);
          g.fillStyle = bright;
          g.fillRect(px - pw * 0.12, py + ph, pw * 1.24, ph * 0.16);
        };
        disc(g, x, tip + peak * 0.56, z * 0.055, '#ffe09a');
        pane(x - a * 0.72, eave + wallH * 0.2, z * 0.13, z * 0.14);
        g.fillStyle = mix(wall, '#2a1030', 0.6);
        g.beginPath();
        g.roundRect(x + a * 0.08, y - wallH * 0.72, z * 0.15, wallH * 0.72, [z * 0.075, z * 0.075, 0, 0]);
        g.fill();
        disc(g, x + a * 0.08 + z * 0.075, y - wallH * 0.44, z * 0.032, '#ffd98c');
        for (const v of [0.14, 0.42, 0.7]) {
          const px = edge + b * v + (dir < 0 ? -z * 0.12 : 0);
          pane(px, eave + wallH * 0.28, z * 0.12, z * 0.13);
        }
        disc(g, x + b * 0.3, y + z * 0.012, z * 0.72, rgba(bright, 0.9), z * 0.035);
      };
      const walls = ['#c4575f', '#5f79b8', '#d09258', '#8a62a8', '#4f8f96'];
      const drift = (g, y, amp, phase, a, z, end = bottom) => {
        const points = [[0, h]];
        for (let i = 0; i <= 70; i++) {
          const u = i / 70;
          points.push([w * u, y - amp * (0.62 * Math.sin(u * 5.2 + phase) + 0.26 * Math.sin(u * 12 + phase * 2) + 1.5 * (Math.abs(u - 0.5) * 2) ** 1.6)]);
        }
        points.push([w, h]);
        shape(g, points, slope(g, y - amp * 2, a, z, end));
      };

      // 远处山坡上的镇子和教堂。
      c = s.plane(0.72, { top: H - k * 0.42 });
      drift(c, H - k * 0.018, k * 0.034, 1.1, mix(cool, bright, 0.3), deep, H + k * 0.1);
      for (let i = 0; i < 46; i++) {
        const u = rand(), away = Math.abs(u - 0.5) * 2;
        pine(c, u * w, H - k * (0.006 + 0.04 * away ** 1.6 + rand() * 0.012), k * (0.05 + rand() * 0.045), 0.6);
      }
      const cx = w * 0.5, cy = H + k * 0.012;
      glow(c, cx, cy - k * 0.06, k * 0.12, '255,190,110', 0.4);
      c.fillStyle = slope(c, cy - k * 0.12, mix('#8a7ac8', deep, 0.3), mix('#5a4a98', deep, 0.4), cy);
      c.fillRect(cx - k * 0.017, cy - k * 0.115, k * 0.034, k * 0.115);
      shape(c, [[cx - k * 0.022, cy - k * 0.113], [cx, cy - k * 0.164], [cx + k * 0.022, cy - k * 0.113]], slope(c, cy - k * 0.164, bright, cool, cy - k * 0.11));
      line(c, [[cx, cy - k * 0.162], [cx, cy - k * 0.175]], '#ffe09a', 1.3);
      disc(c, cx, cy - k * 0.092, k * 0.0095, '#ffe9b0');
      for (const dx of [-0.007, 0.007]) disc(c, cx + dx * k, cy - k * 0.058, k * 0.0038, '#ffd07a', k * 0.01);
      const far = [[0.2, 0.0, 0.062, 1, 0], [0.31, 0.012, 0.066, 1, 1], [0.405, 0.016, 0.058, 1, 2], [0.6, 0.016, 0.06, -1, 3], [0.7, 0.01, 0.068, -1, 0], [0.81, -0.004, 0.062, -1, 4]];
      for (const [u, dy, z, dir, n] of far) house(c, w * u, H + k * dy, k * z, dir, mix(walls[n], deep, 0.3));

      // 主街两侧的房子、松树，和一条亮着路灯的雪路。
      c = s.plane(0.98, { top: H - k * 0.4 });
      drift(c, H + k * 0.03, k * 0.018, 2.4, mix(cool, bright, 0.42), mix(deep, cool, 0.4));
      for (const [x, y, tall] of [[left + k * 0.02, 0.03, 0.17], [left + k * 0.33, 0.034, 0.105], [right - k * 0.03, 0.03, 0.18], [right - k * 0.35, 0.034, 0.1]]) pine(c, x, H + k * y, k * tall, 0.18);
      house(c, left + k * 0.13, H + k * 0.05, k * 0.145, 1, walls[0]);
      house(c, right - k * 0.12, H + k * 0.052, k * 0.15, -1, walls[2]);
      const road = (v) => [w * 0.5 + k * 0.075 * Math.sin(v * 3.6) * v, H + k * 0.03 + (bottom - H) * v];
      const wide = (v) => k * (0.012 + 0.17 * v ** 1.35);
      const lane = [];
      for (let i = 0; i <= 30; i++) lane.push([road(i / 30)[0] - wide(i / 30), road(i / 30)[1]]);
      for (let i = 30; i >= 0; i--) lane.push([road(i / 30)[0] + wide(i / 30), road(i / 30)[1]]);
      shape(c, lane, slope(c, H, rgba('#ffd9b0', 0.5), rgba(cool, 0.12), bottom));
      const lamps = [0.05, 0.16, 0.34].flatMap((v, i) => [-1, 1].map((side) => {
        const [x, y] = road(v), z = k * (0.045 + i * 0.026);
        return [x + side * (wide(v) + z * 0.32), y, z];
      }));
      for (const [x, y, z] of lamps) {
        c.save();
        c.translate(x, y);
        c.scale(1, 0.3);
        glow(c, 0, 0, z * 1.5, '255,190,110', 0.6);
        c.restore();
        line(c, [[x, y], [x, y - z]], '#2a2350', z * 0.045);
        c.fillStyle = '#ffe3a0';
        c.fillRect(x - z * 0.075, y - z * 1.14, z * 0.15, z * 0.17);
        shape(c, [[x - z * 0.13, y - z * 1.13], [x, y - z * 1.28], [x + z * 0.13, y - z * 1.13]], bright);
      }
      s.live(0.98, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        lamps.forEach(([x, y, z], i) => dot(g, x, y - z * 1.06, z * 0.62, '#ffc070', 0.75 + 0.1 * Math.sin(t * 1.4 + i)));
        g.globalCompositeOperation = 'source-over';
        for (const [x, y, z] of chimneys.slice(-2)) for (let i = 0; i < 6; i++) {
          const p = (t * 0.1 + i / 6) % 1;
          dot(g, x + z * 0.4 * p * p, y - z * 0.9 * p, z * (0.06 + 0.2 * p), '#cfd8ff', 0.26 * (1 - p));
        }
      });

      // 近景：女生和雪人隔着雪路相望，左右是挂着彩灯的松树。
      c = s.plane(1.3, { top: H - k * 0.5, over: true });
      const near = H + (bottom - H) * 0.64;
      drift(c, near, k * 0.03, 0.3, mix(cool, bright, 0.6), mix(deep, cool, 0.3));
      const trees = [[left + k * 0.005, near + k * 0.02, k * 0.42], [right - k * 0.005, near + k * 0.02, k * 0.45]];
      for (const [x, y, tall] of trees) pine(c, x, y, tall);
      const lit = { rim: '#ffe2c4', shade: '#1c1c58', dim: 0.1, light: [1, -0.7] };
      const gx = left + k * 0.215, gy = near + k * 0.075, mx = right - k * 0.215, my = near + k * 0.085;
      disc(c, gx, gy, k * 0.055, rgba('#1c2468', 0.4), k * 0.009);
      disc(c, mx, my, k * 0.1, rgba('#1c2468', 0.4), k * 0.014);
      figure(c, gx, gy, k * 0.335, (g) => {
        girl(g, { winter: true, hue: '#5a3648', skirt: '#3c4a94', arms: [[[-8.4, -79], [-13, -69], [-11, -59]], [[8.4, -79], [13.4, -71], [19.4, -76]]] });
        line(g, [[19.4, -76], [23.6, -86]], '#c9b7c9', 0.6);
      }, lit);
      figure(c, mx, my, k * 0.27, snowman, { ...lit, flip: -1, light: [-1, -0.7], edge: 1.3, dim: 0.04 });
      sparkler(s, gx + k * 0.335 * 0.238, gy - k * 0.335 * 0.87, k * 0.03, 1.3);
      s.live(1.3, (g, t) => {
        const hues = ['#ffcf70', '#ff7f9f', '#8fd8ff'];
        for (const [x, y, tall] of trees) for (let i = 0; i < 20; i++) {
          const v = 0.16 + (i / 20) * 0.72;
          dot(g, x + tall * 0.27 * v * Math.sin(i * 2.4), y - tall * (1 - v), k * 0.02, hues[i % 3], 0.62 + 0.36 * Math.sin(t * 1.5 + i * 2));
        }
      }, { over: true });
      const flakes = Array.from({ length: 80 }, () => [rand(), rand(), rand() ** 2, rand() * TAU]);
      s.live(1.2, (g, t) => {
        for (const [x, y, z, p] of flakes) {
          const yy = ((y + t * (0.02 + z * 0.035)) % 1) * bottom;
          g.globalAlpha = 0.3 + z * 0.5;
          disc(g, ((x + t * 0.005) % 1) * w + 12 * Math.sin(t * 0.5 + p), yy, 0.8 + z * 1.9, '#fff');
        }
      }, { over: true });
      s.pool = 1.3;
      return s.done();
    }
  },

  moon: {
    name: '月球', tone: 'night', note: '宇航员和玉兔',
    paint(s) {
      const { w, h, H, k, tone, left, right, bottom } = s;
      const c0 = s.plane(0.24, { sky: true });
      const rand = random(0.873);
      const deep = c0.createLinearGradient(0, 0, 0, H);
      deep.addColorStop(0, '#020208');
      deep.addColorStop(0.6, mix(tone.sky[1], '#020208', 0.35));
      deep.addColorStop(1, tone.sky[2]);
      c0.fillStyle = deep;
      c0.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const u = rand(), spread = (rand() + rand() + rand() - 1.5) * 0.3;
        glow(c0, u * w, h * (0.12 + u * 0.42 + spread), k * (0.03 + rand() * 0.16), i % 3 ? tone.mist : tone.glow, 0.028);
      }
      for (let i = 0; i < (w * h) / 420; i++) {
        const r = rand() ** 7 * 1.3 + 0.3;
        disc(c0, rand() * w, rand() * H, r, `rgba(255,255,255,${0.15 + rand() * 0.7})`);
      }
      if (tone === tones.aurora) aurora(s);
      // 地球从地平线后升起。
      let c = s.plane(0.5, { top: H - k * 0.6 });
      const R = k * 0.42, ex = w * 0.5, ey = H + R * 0.5;
      glow(c, ex, ey, R * 1.65, '80,160,255', 0.5);
      c.save();
      c.beginPath();
      c.arc(ex, ey, R, 0, TAU);
      c.clip();
      const ocean = c.createLinearGradient(ex - R, ey - R, ex + R, ey + R * 0.4);
      ocean.addColorStop(0, '#3f9be8');
      ocean.addColorStop(0.5, '#1c559f');
      ocean.addColorStop(1, '#0a1d44');
      c.fillStyle = ocean;
      c.fillRect(ex - R, ey - R, R * 2, R * 2);
      const blob = (x, y, rx, ry, color, seedling) => {
        const jag = random(seedling);
        const points = Array.from({ length: 40 }, (_, i) => {
          const a = (i * TAU) / 40, d = 0.86 + 0.16 * Math.sin(a * 3 + seedling * 9) + 0.1 * Math.sin(a * 7 + seedling * 30) + jag() * 0.07;
          return [ex + R * (x + Math.cos(a) * rx * d), ey + R * (y + Math.sin(a) * ry * d)];
        });
        shape(c, points, color);
      };
      blob(-0.3, -0.52, 0.32, 0.2, '#3f9f72', 0.12);
      blob(-0.1, -0.24, 0.2, 0.17, '#4aa873', 0.34);
      blob(0.42, -0.46, 0.26, 0.15, '#2f7f66', 0.56);
      blob(0.56, -0.12, 0.17, 0.16, '#296a5c', 0.78);
      blob(-0.66, -0.2, 0.15, 0.12, '#55b07c', 0.9);
      for (let i = 0; i < 26; i++) {
        const y = -0.86 + rand() * 0.95, x = (rand() - 0.5) * 1.8;
        c.save();
        c.translate(ex + R * x, ey + R * y);
        c.rotate(-0.12);
        disc(c, 0, 0, R * (0.08 + rand() * 0.2), `rgba(255,255,255,${0.16 + rand() * 0.28})`, R * (0.012 + rand() * 0.022));
        c.restore();
      }
      const dark = c.createRadialGradient(ex - R * 0.45, ey - R * 0.6, R * 0.5, ex - R * 0.2, ey - R * 0.3, R * 1.3);
      dark.addColorStop(0, 'rgba(3,6,20,0)');
      dark.addColorStop(1, 'rgba(3,6,20,.9)');
      c.fillStyle = dark;
      c.fillRect(ex - R, ey - R, R * 2, R * 2);
      c.restore();
      c.strokeStyle = 'rgba(160,214,255,.85)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(ex, ey, R, -2.9, -0.7);
      c.stroke();
      const dust = mix('#a3a2e0', tone.lit, 0.3);
      const ground = (g, y, amp, seed, a, b) => {
        const r = random(seed), phase = r() * 9, points = [[0, h]];
        for (let i = 0; i <= 80; i++) {
          const u = i / 80;
          points.push([w * u, y - amp * (0.5 * Math.sin(u * 6 + phase) + 0.3 * Math.sin(u * 15 + phase * 2) + 0.16 * Math.sin(u * 37)) - amp * 1.6 * Math.abs(u - 0.5)]);
        }
        points.push([w, h]);
        const fill = g.createLinearGradient(0, y - amp * 1.4, 0, bottom);
        fill.addColorStop(0, a);
        fill.addColorStop(1, b);
        shape(g, points, fill);
        line(g, points.slice(1, -1), rgba('#dff0ff', 0.45), 1);
      };
      const crater = (g, x, y, r, base) => {
        disc(g, x, y, r, mix(base, '#ffffff', 0.24), r * 0.3);
        disc(g, x, y + r * 0.035, r * 0.92, mix(base, '#05060f', 0.62), r * 0.25);
        disc(g, x + r * 0.05, y + r * 0.09, r * 0.74, mix(base, '#05060f', 0.38), r * 0.16);
      };
      c = s.plane(0.8, { top: H - k * 0.14 });
      ground(c, H + k * 0.012, k * 0.032, 0.23, mix(dust, '#0a0c1c', 0.42), mix(dust, '#0a0c1c', 0.78));
      for (const [u, v, r] of [[0.2, 0.05, 0.05], [0.44, 0.035, 0.03], [0.68, 0.055, 0.06], [0.88, 0.04, 0.035]]) crater(c, w * u, H + k * v, k * r, mix(dust, '#0a0c1c', 0.52));
      c = s.plane(1.25, { top: H - k * 0.35, over: true });
      const near = H + (bottom - H) * 0.5;
      ground(c, near, k * 0.03, 0.47, mix(dust, '#0a0c1c', 0.22), mix(dust, '#06070f', 0.86));
      for (const [u, v, r] of [[0.5, 0.3, 0.085], [0.76, 0.62, 0.11], [0.17, 0.7, 0.07], [0.9, 0.2, 0.05]]) crater(c, w * u, near + (bottom - near) * v, k * r, mix(dust, '#0a0c1c', 0.45));
      // 两位宇航员并肩坐着，旁边是玉兔和小火箭。
      const size = k * 0.215, ay = near + k * 0.085, ax = left + k * 0.135, pal = ax + size * 0.72;
      const starlit = { rim: '#cfe4ff', shade: '#1b1650', dim: 0.05, light: [0.9, -0.9], edge: 1.2 };
      for (const [x, wide] of [[ax, 0.36], [pal, 0.36], [pal + size * 0.72, 0.24]]) disc(c, x, ay + size * 0.02, size * wide, 'rgba(8,8,34,.45)', size * 0.06);
      const rx = right - k * 0.125, ry = near + k * 0.06;
      disc(c, rx, ry, k * 0.09, 'rgba(8,8,34,.45)', k * 0.013);
      figure(c, rx, ry, k * 0.235, rocket, starlit);
      figure(c, ax, ay, size, (g) => astronaut(g, { accent: '#7fb4ff', wave: false }), starlit);
      figure(c, pal, ay, size * 0.94, (g) => astronaut(g, { accent: '#ff9ac4', ears: true, wave: true }), starlit);
      figure(c, pal + size * 0.74, ay, size * 0.52, rabbit, starlit);
      // 面罩里映出远处的烟花，舷窗透出暖光。
      s.live(1.25, (g, t) => {
        g.globalCompositeOperation = 'lighter';
        [[ax, 1], [pal, 0.94]].forEach(([x, z], n) => {
          for (let j = 0; j < 2; j++) {
            const p = (t * 0.32 + j * 0.5 + n * 0.23) % 1, u = size * z;
            const cx = x + u * (j ? 0.07 : -0.05), cy = ay - u * (j ? 0.68 : 0.74), reach = u * 0.075 * Math.sqrt(p);
            for (let i = 0; i < 9; i++) dot(g, cx + Math.cos((i * TAU) / 9) * reach, cy + Math.sin((i * TAU) / 9) * reach, u * 0.022, j ? '#ffd9a0' : backdrop.color, (1 - p) * 0.95);
          }
        });
        dot(g, rx, ry - k * 0.132, k * 0.05, '#ffb85c', 0.5 + 0.12 * Math.sin(t * 1.6));
      }, { over: true });
      s.pool = 1.4;
      return s.done();
    }
  },

  pixel: {
    name: '像素城', tone: 'candy', note: '八位机画风',
    paint(s) {
      const { w, h, H, k, tone } = s;
      const P = Math.max(2, Math.round(k / 150)), rand = random(0.337);
      const cols = Math.ceil(w / P), rows = Math.ceil(h / P), hz = Math.round(H / P);
      // 先画在一格一像素的小图上，再不平滑地放大。
      const sprite = (depth, draw, options = {}) => {
        const small = surface(cols, rows);
        draw(small, (x, y, a, b, color) => {
          small.fillStyle = color;
          small.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b));
        });
        const layer = s.plane(depth, options);
        layer.imageSmoothingEnabled = false;
        layer.drawImage(small.canvas, 0, 0, cols * P, rows * P);
      };
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      sprite(0.24, (g, px) => {
        const ramp = [tone.sky[0], mix(tone.sky[0], tone.sky[1], 0.7), tone.sky[1], mix(tone.sky[1], tone.sky[2], 0.6), tone.sky[2], mix(tone.sky[2], tone.sky[3], 0.55), tone.sky[3], mix(tone.sky[3], tone.sky[4], 0.55), tone.sky[4]];
        for (let y = 0; y <= hz; y++) {
          const v = (y / hz) ** 1.25 * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(v));
          px(0, y, cols, 1, ramp[i]);
          for (let x = 0; x < cols; x++) if (v - i > (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16) px(x, y, 1, 1, ramp[i + 1]);
        }
        for (let i = 0; i < 90; i++) {
          const x = rand() * cols, y = rand() ** 1.3 * hz * 0.72;
          px(x, y, 1, 1, i % 4 ? 'rgba(255,255,255,.55)' : '#fff');
          if (i % 15 === 0) [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => px(Math.round(x) + a, Math.round(y) + b, 1, 1, 'rgba(255,255,255,.45)'));
        }
        const mx = Math.round(cols * 0.77), my = Math.round(rows * 0.19), r = 7;
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
          if (x * x + y * y <= r * r + 2 && (x + 4) ** 2 + (y + 3) ** 2 > r * r) px(mx - x, my + y, 1, 1, x > 3 ? '#fff6dc' : '#ffe3a8');
      }, { sky: true });
      if (s.tone === tones.aurora) aurora(s);
      // 像素云缓慢平移。
      const puff = ['...####.......', '..######.###..', '.############.', '##############', '.############.'];
      s.live(0.42, (g, t) => {
        [[0.1, 0.51, 2], [0.62, 0.57, 1], [0.9, 0.49, 1], [0.4, 0.61, 1]].forEach(([u, v, size], n) => {
          const x0 = Math.round((((u + t * 0.004 * (n % 2 ? 1 : 0.6)) % 1.2) - 0.1) * cols), y0 = Math.round(v * rows);
          puff.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch !== '#') return;
            g.fillStyle = y < 2 ? tone.lit : mix(tone.lit, tone.shade, 0.4 + y * 0.1);
            g.globalAlpha = 0.72;
            g.fillRect((x0 + x * size) * P, (y0 + y * size) * P, size * P, size * P);
          }));
        });
      });
      const blinks = [];
      const city = (px, low, high, wide, color, lit, density, frame) => {
        for (let x = -3; x < cols; ) {
          const bw = Math.round(wide * (0.6 + rand() * 0.8)), u = (x + bw / 2) / cols;
          const bh = Math.round(((low + rand() * (high - low)) * (1 - frame + frame * Math.min(1, Math.abs(u - 0.5) * 2.3)) * k) / P);
          px(x, hz - bh, bw, bh + 1, color);
          px(x, hz - bh, bw, 1, mix(color, tone.lit, 0.35));
          px(x + bw - 1, hz - bh, 1, bh, mix(color, '#000000', 0.25));
          if (rand() > 0.6) px(x + 2, hz - bh - 2, 3, 2, color);
          if (rand() > 0.72) {
            px(x + bw / 2, hz - bh - 6, 1, 6, color);
            blinks.push([Math.round(x + bw / 2), hz - bh - 7]);
          }
          for (let yy = hz - bh + 3; yy < hz - 1; yy += 3) for (let xx = x + 2; xx < x + bw - 2; xx += 3) if (rand() < density) px(xx, yy, 1, 2, lit[Math.floor(rand() * lit.length)]);
          x += bw + (rand() > 0.7 ? 1 : 0);
        }
      };
      sprite(0.6, (_, px) => city(px, 0.08, 0.27, 11, mix(tone.hills[0], tone.hills[1], 0.7), [mix(tone.lit, '#ffffff', 0.2)], 0.12, 0.45), { top: H - k * 0.4 });
      sprite(0.95, (_, px) => city(px, 0.06, 0.32, 16, tone.hills[3], ['#ffd166', '#ffd166', '#ff7eb6', '#74e0ff'], 0.42, 0.8), { top: H - k * 0.44 });
      s.live(0.95, (g, t) => {
        if (Math.sin(t * 2.4) > 0) for (const [x, y] of blinks) {
          g.fillStyle = '#ff5f7f';
          g.fillRect(x * P, y * P, P, P);
        }
      });
      sprite(1.05, (_, px) => {
        px(0, hz, cols, rows - hz, tone.water[1]);
        for (let y = hz; y < rows; y++) {
          const v = (y - hz) / (rows - hz);
          px(0, y, cols, 1, mix(tone.water[0], tone.water[2], Math.floor(v * 6) / 6));
          for (let i = 0; i < 9; i++) px(rand() * cols, y, 2 + rand() * (3 + v * 9), 1, rgba(tone.lit, 0.06 + rand() * 0.18 * (1 - v)));
        }
        for (let i = 0; i < 150; i++) px(rand() * cols, hz + rand() ** 2 * (rows - hz) * 0.4, 2 + rand() * 3, 1, rgba(['#ffd166', '#ff7eb6', '#74e0ff'][i % 3], 0.4 * rand()));
        px(0, hz, cols, 2, tone.hills[4]);
        for (let x = 0; x < cols; x += 6) px(x, hz - 2, 1, 2, tone.hills[4]);
        px(0, hz - 3, cols, 1, mix(tone.hills[4], tone.lit, 0.25));
      }, { top: H - P * 4 });
      // 前景木码头：两个小人、一只会甩尾巴的猫。
      const art = {
        a: ['..hhhh..', '.hhhhhh.', '.hhhhhh.', '.hhhhhh.', '..pppp..', '.pppppp.', 'pppppppp', 'p.pppp.p', 'p.pppp.p', '..bbbb..', '..bbbb..', '..b..b..', '..b..b..', '..w..w..'],
        b: ['..kkkk..', '.kkkkkk.', '.kkkkkk.', '..ssss..', '.tttttt.', 'tttttttt', 'tttttttt', 't.tttt.t', 't.tttt.t', '..nnnn..', '..nnnn..', '..n..n..', '..n..n..', '..w..w..'],
        c: ['o...o.', 'ooooo.', 'ooooo.', '.oooo.', '.ooooo', 'oooooo', 'oooooo']
      };
      const inks = { h: '#7a3b52', p: '#ff7eb6', b: '#ffd9ec', w: '#f8f4ff', k: '#1d1736', s: '#f2b48c', t: '#6fd6ff', n: '#3c4a9a', o: '#ffb45e' };
      const end = Math.round(s.bottom / P), dock = hz + Math.round((end - hz) * 0.6), x0 = Math.round(s.left / P) + 14, z = 1;
      sprite(1.35, (_, px) => {
        const wood = mix(tone.hills[4], '#8a5a4a', 0.42), span = Math.round(cols * 0.52);
        px(0, dock, span, 5, wood);
        px(0, dock, span, 1, mix(wood, tone.lit, 0.45));
        for (let x = 0; x < span; x += 9) px(x, dock + 1, 1, 4, mix(wood, '#000000', 0.35));
        for (let x = 6; x < span; x += 22) px(x, dock + 5, 3, rows, mix(wood, '#000000', 0.4));
        const put = (rowsOf, x, y) => rowsOf.forEach((row, j) => [...row].forEach((ch, i) => inks[ch] && px(x + i * z, y + j * z, z, z, inks[ch])));
        put(art.a, x0, dock - art.a.length);
        put(art.b, x0 + 10, dock - art.b.length);
        put(art.c, x0 + 25, dock - art.c.length);
        const lamp = span - 6;
        px(lamp, dock - 26, 1, 26, mix(tone.hills[4], tone.lit, 0.2));
        px(lamp - 2, dock - 28, 5, 3, '#ffe39a');
      }, { top: H - k * 0.3, over: true });
      s.live(1.35, (g, t) => {
        g.fillStyle = inks.o;
        const up = Math.floor(t * 2) % 2;
        g.fillRect((x0 + 31) * P, (dock - 3 - up) * P, P, 2 * P);
        g.fillRect((x0 + 32) * P, (dock - 4 - up * 2) * P, P, 2 * P);
        g.globalCompositeOperation = 'lighter';
        dot(g, (Math.round(cols * 0.52) - 5.5) * P, (dock - 26.5) * P, k * 0.12, '#ffcf70', 0.6 + 0.06 * Math.sin(t * 5));
      }, { over: true });
      s.mirror = 0.7;
      return s.done();
    }
  },

  photo: {
    name: '我的照片', tone: 'night', note: '仅本机预览',
    paint(s, width, height, scale) {
      const { w, h, H, k, bottom } = s, { image, x, y, zoom, light, level, mean, base } = backdrop.photo;
      const c = s.plane(0.5);
      // 有轮廓时照片铺到地平线，下面交给山影、灯火和水面；没有轮廓时铺满全屏。
      const top = base === 'none' ? h : H + 2;
      const fit = Math.max(w / image.width, top / image.height) * zoom;
      const iw = image.width * fit, ih = image.height * fit;
      c.fillStyle = '#04060f';
      c.fillRect(0, 0, w, h);
      c.save();
      c.beginPath();
      c.rect(0, 0, w, top);
      c.clip();
      c.drawImage(image, (w - iw) * x, (top - ih) * y, iw, ih);
      // 染成夜色：文字区压到固定亮度以下，靠近地平线逐渐放亮，保留照片的层次。
      c.globalCompositeOperation = 'multiply';
      const night = (target) => {
        const v = Math.min(1, target / Math.max(0.05, level));
        return `rgb(${[0.56, 0.62, 1].map((n) => Math.round(255 * Math.min(1, v * n))).join(',')})`;
      };
      const dim = 0.2 + light * 0.2, shade = c.createLinearGradient(0, 0, 0, H);
      [[0, 0.72], [0.35, 0.9], [0.66, 1], [0.84, 1.7], [1, 2.3]].forEach(([at, gain]) => shade.addColorStop(at, night(dim * gain)));
      c.fillStyle = shade;
      c.fillRect(0, 0, w, top);
      c.restore();
      if (base === 'none') {
        s.pool = 0.5;
        return s.done();
      }
      // 轮廓的颜色取自照片的平均色，和画面融在一起。
      const hue = mix(mix(mean, '#4a5ca8', 0.45), '#0a0e24', 0.42);
      const tone = {
        ...tones.night,
        hills: [0.12, 0.34, 0.54, 0.72, 0.85].map((v) => mix(hue, '#050816', v)),
        water: [mix(hue, '#0a1024', 0.35), mix(hue, '#080c1e', 0.68), '#050816'],
        lit: mix(hue, '#ffffff', 0.35)
      };
      s.tone = tone;
      const haze = c.createLinearGradient(0, H - k * 0.2, 0, H);
      haze.addColorStop(0, rgba(tone.hills[0], 0));
      haze.addColorStop(1, rgba(tone.hills[0], 0.72));
      c.fillStyle = haze;
      c.fillRect(0, H - k * 0.2, w, k * 0.2 + 2);
      if (base === 'lake') {
        // 直接借用湖畔的山影、岸灯、长桥和水面，山影压低，不挡照片主体。
        lakeTone = tone;
        Engine.land.landscape(width, height, scale);
        const [, hills, shoreline] = tone.layers;
        s.image(hills, 0.62);
        s.image(shoreline, 1);
      } else {
        const far = s.plane(0.68, { top: H - k * 0.3, bottom: H + 2 });
        const water = s.plane(1.1, { top: H - k * 0.3 });
        const rand = random(0.271);
        if (base === 'city') {
          skyline(far, s, { base: H, low: 0.03, high: 0.13, wide: 0.05, color: tone.hills[1], seed: 0.21, lights: 0.2, size: 1.2, frame: 0.4 });
          skyline(water, s, { base: H + 2, low: 0.02, high: 0.11, wide: 0.075, color: tone.hills[3], seed: 0.52, lights: 0.42, size: 1.6, frame: 0.55, edge: 0.04 });
        } else {
          ridge(far, s, { rise: 0.07, color: tone.hills[1], seed: 0.33, valley: 0.4 });
          for (let i = 0; i < 130; i++) {
            const x0 = (i / 130) * w + (rand() - 0.5) * 9, tall = k * (0.028 + 0.075 * rand() * (0.5 + Math.abs(i / 130 - 0.5)));
            for (let j = 0; j < 4; j++) shape(water, [[x0, H + 2 - tall * (1 - j * 0.2)], [x0 + tall * (0.1 + j * 0.05), H + 2 - tall * (0.62 - j * 0.2)], [x0 - tall * (0.1 + j * 0.05), H + 2 - tall * (0.62 - j * 0.2)]], tone.hills[4]);
          }
          water.fillStyle = tone.hills[4];
          water.fillRect(0, H - k * 0.008, w, k * 0.012);
        }
        const pond = water.createLinearGradient(0, H, 0, bottom);
        tone.water.forEach((color, i) => pond.addColorStop(i / 2, color));
        water.fillStyle = pond;
        water.fillRect(0, H + 1, w, h - H);
        for (let i = 0; i < w * 5; i++) {
          const v = rand() ** 1.8;
          water.fillStyle = base === 'city' && i % 3 === 0 ? `rgba(255,190,110,${rand() * 0.4 * (1 - v) ** 3})` : `rgba(180,190,240,${rand() * 0.13})`;
          water.fillRect(rand() * w, H + 1 + (h - H) * v, rand() * (3 + v * 28), 0.6 + v * 0.6);
        }
      }
      s.mirror = 0.95;
      return s.done();
    }
  }
};

// 当前选择。color 随作品配色更新，演唱会的荧光棒会读取它。
const backdrop = { key: 'lake', tone: 'dusk', color: '#ff9eb0', photo: null };
function paintBackdrop(width, height, scale, key = backdrop.key, tone = backdrop.tone) {
  const scene = scenes[key];
  return scene.paint(studio(width, height, scale, tones[tone]), width, height, scale);
}
