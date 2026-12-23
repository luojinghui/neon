// Art palette is independent of the surrounding UIKit theme.
export function random(seed: number) {
  let state = Math.floor(seed * 2147483647) || 1;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas.getContext('2d')!;
}

export function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
  light.addColorStop(0.26, 'rgba(' + rgb + ',' + a * 0.35 + ')');
  light.addColorStop(1, 'rgba(' + rgb + ',0)');
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export const shore = 0.735;

export type LakeTone = { sky: string[]; glow: string; glowAlpha: number; mist: string; hills: string[]; water: string[] };
const dusk: LakeTone = {
  sky: ['#050619', '#0d1433', '#1f254e', '#4e416b', '#bb7387'],
  glow: '255,142,88',
  glowAlpha: 0.68,
  mist: '255,178,186',
  hills: ['#57415d', '#352e50', '#1d203e', '#10152d', '#080e20'],
  water: ['#302640', '#151832', '#050819']
};

export function night(c: CanvasRenderingContext2D, horizon: number, tone = dusk) {
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  tone.sky.forEach((color, i) =>
    sky.addColorStop([0, 0.34, 0.68, 0.89, 1][i], color)
  );
  return sky;
}

export type Layer = { canvas: HTMLCanvasElement; depth: number; top: number; height: number };

// Pad each depth plane so that panning never exposes an unpainted edge.
export function terrain(width: number, height: number, scale: number, tone = dusk): Layer[] {
  const w = width * 1.24,
    h = height * 1.24;
  // Crop transparent bands from the mountain and waterfront textures.
  const layers: Layer[] = [];
  function plane(depth: number, top = 0, bottom = h) {
    const layer = surface(w * scale, (bottom - top) * scale);
    layer.scale(scale, scale);
    layer.translate(0, -top);
    layers.push({ canvas: layer.canvas, depth, top, height: bottom - top });
    return layer;
  }
  let c = plane(0.24);
  const rand = random(0.1987);
  const horizon = h * shore;
  const unit = Math.min(w, h);
  c.fillStyle = night(c, horizon, tone);
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * 0.39, horizon);
  c.scale(3, 0.55);
  glow(c, 0, 0, h * 0.4, tone.glow, tone.glowAlpha);
  c.restore();
  // Wisps of stardust and a field of faint stars.
  for (let i = 0; i < 260; i++) {
    const x = rand() * w;
    const y = (0.47 - (0.36 * x) / w + (rand() + rand() - 1) * 0.24) * h;
    glow(c, x, y, rand() * unit * 0.13 + 1, '103,121,214', rand() * 0.044);
  }
  for (let i = 0; i < (w * h) / 550; i++) {
    const x = rand() * w,
      y = rand() * horizon,
      r = Math.pow(rand(), 6) + 0.32;
    c.fillStyle = 'rgba(236,239,255,' + (rand() * 0.67 + 0.1) * (1 - y / h) + ')';
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    if (r > 1.26) {
      glow(c, x, y, 8, '189,213,255', 0.38);
      c.fillRect(x - 3, y - 0.25, 6, 0.5);
      c.fillRect(x - 0.25, y - 4, 0.5, 8);
    }
  }
  const mx = w * 0.76,
    my = h * (height > width * 1.25 ? 0.233 : 0.28),
    mr = Math.max(10, unit * 0.018);
  glow(c, mx, my, mr * 7, '255,214,167', 0.21);
  const moon = surface(mr * 6, mr * 6);
  moon.fillStyle = '#fff3d2';
  for (const [dx, dy] of [
    [0, 0],
    [0.42, -0.31]
  ]) {
    moon.beginPath();
    moon.arc(mr * (3 + dx * 2), mr * (3 + dy * 2), mr * 2, 0, Math.PI * 2);
    moon.fill();
    moon.globalCompositeOperation = 'destination-out';
  }
  c.drawImage(moon.canvas, mx - mr * 1.5, my - mr * 1.5, mr * 3, mr * 3);
  for (let i = 0; i < 160; i++) {
    const x = rand() * w,
      y = (0.53 + rand() * 0.18) * h;
    c.save();
    c.translate(x, y);
    c.scale(1, 0.055 + rand() * 0.07);
    glow(c, 0, 0, w * (0.02 + rand() * 0.15), tone.mist, rand() * 0.085);
    c.restore();
  }
  c = plane(0.68, Math.max(0, horizon - h * 0.28 - 16), horizon + 1);
  // Fractal mountain silhouettes. Flatten the central valley to frame the show.
  tone.hills.forEach((color, layer) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, horizon);
    let jitter = 0;
    for (let x = 0; x < w + 2; x++) {
      const u = x / w;
      jitter = jitter * 0.957 + rand() - 0.5;
      const detail = [1, 2.7, 5, 11, 25, 62].reduce((sum, k) => sum + Math.sin(k * (u * 9 + layer * 13)) / k, 0);
      const away = Math.pow(Math.abs(u - 0.48) * 2, 2);
      const y =
        horizon - h * (0.054 - layer * 0.015 + (0.07 + layer * 0.012) * away + (0.016 + 0.03 * away) * detail) - jitter;
      c.lineTo(x, Math.min(horizon, y));
    }
    c.lineTo(w, horizon);
    c.fill();
  });
  c = plane(1.28, Math.max(0, horizon - h * 0.18 - 16));
  const lamp = (x: number, y: number, size: number) => {
    const warm = rand() > 0.14;
    glow(c, x, y, size * 7, warm ? '255,153,65' : '115,181,255', 0.36);
    c.fillStyle = warm ? '#ffd595' : '#ceecff';
    c.fillRect(x, y, size, size * 0.84);
  };
  for (let i = 0; i < w * 0.62; i++) {
    const x = rand() * w;
    const ht = rand() ** 2 * (0.4 + Math.abs(x / w - 0.45)) * unit * 0.055;
    c.fillStyle = rand() > 0.5 ? '#111530' : '#0b1026';
    c.fillRect(x, horizon - ht, rand() * 8 + 2, ht);
    if (rand() > 0.35) lamp(x, horizon - rand() * ht, rand() * 1.55 + 0.4);
  }
  // Suspension bridge, pin lights and distant shore.
  const span = Math.min(w * 0.34, h * 0.57);
  const left = w * 0.64 - span / 2,
    deck = horizon - unit * 0.026;
  c.fillStyle = '#101225';
  c.fillRect(left - span * 0.35, deck, span * 1.7, 3);
  for (const x of [left, left + span]) {
    c.fillStyle = '#101225';
    c.fillRect(x - 2, deck - span * 0.143, 4, horizon - deck + span * 0.143);
    lamp(x - 1, deck - span * 0.15, 2);
  }
  for (let i = -34; i <= 134; i++) {
    const t = i / 100,
      x = left + t * span;
    const y = deck - span * (0.023 + 0.12 * (2 * Math.min(Math.abs(t - 0.5), 1 - Math.abs(t - 0.5))) ** 2);
    c.fillStyle = '#17132a';
    if (i % 4 === 0) c.fillRect(x, y, 1, deck - y);
    if (i % 2 === 0) lamp(x, y, 1.1);
    if (i % 3 === 0) lamp(x, deck, 0.95);
  }
  for (let i = 0; i < w * 0.47; i++) lamp(rand() * w, horizon - rand() * 5, rand() * 1.9 + 0.35);
  const water = c.createLinearGradient(0, horizon, 0, h);
  water.addColorStop(0, tone.water[0]);
  water.addColorStop(0.32, tone.water[1]);
  water.addColorStop(1, tone.water[2]);
  c.fillStyle = water;
  c.fillRect(0, horizon, w, h);
  for (let i = 0; i < w * 10; i++) {
    const x = rand() * w,
      v = rand() ** 2,
      y = horizon + (h - horizon) * v;
    c.fillStyle = 'rgba(167,155,223,' + rand() * 0.15 + ')';
    c.fillRect(x, y, rand() * (4 + v * 33), 0.5 + v * 0.7);
  }
  for (let i = 0; i < w * 0.45; i++) {
    const x = rand() * w,
      depth = rand() ** 4 * unit * 0.12;
    for (let j = 0; j < depth; j += 1 + rand() * 3) {
      c.fillStyle = 'rgba(255,180,98,' + rand() * 0.52 * (1 - j / depth) + ')';
      c.fillRect(x + rand() * (j * 0.3 + 1) - j * 0.15, horizon + j, rand() * (2 + j * 0.07), 0.8);
    }
  }
  return layers;
}

export function landscape(width: number, height: number, scale: number, tone?: LakeTone) {
  const layers = terrain(width, height, scale, tone);
  const w = width * 1.24,
    h = height * 1.24;
  return (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    for (const layer of layers) {
      // The stars move more slowly. Keep the mountains and shoreline joined.
      const dy = layer === layers[0] ? y * layer.depth : y;
      ctx.drawImage(layer.canvas, (width - w) / 2 + x * layer.depth, (height - h) * shore + dy + layer.top, w, layer.height);
    }
  };
}
