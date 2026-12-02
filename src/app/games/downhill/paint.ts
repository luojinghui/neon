import { FINISH, ground, roofHeight, ROOFS, ROOF_LENGTH, slope, type GhostSample, type Race } from './race';
import { ghostAt } from './ghost';

// The paint below belongs to the illustrated valley, riders and track. The surrounding UI uses theme tokens.
type Brush = CanvasRenderingContext2D;
const ink = '#303d4d';
const cream = '#fff1cc';
const peach = '#eb7754';
const timber = '#9b6553';
const pine = '#32786e';
const TAU = Math.PI * 2;

function noise(n: number) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function poly(c: Brush, fill: string, ...points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function ellipse(c: Brush, x: number, y: number, rx: number, ry: number, color: string) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function line(c: Brush, color: string, width: number, ...points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function rect(c: Brush, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function clouds(c: Brush, width: number, offset: number) {
  for (let i = Math.floor(offset / 210) - 1; i <= (offset + width) / 210 + 1; i++) {
    const x = i * 210 - offset + noise(i) * 66;
    const y = 41 + noise(i + 3) * 67;
    const size = 0.5 + noise(i + 8) * 0.75;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.globalAlpha = 0.73;
    c.beginPath();
    c.moveTo(-46, 5);
    c.bezierCurveTo(-44, -1, -34, -4, -25, -1);
    c.bezierCurveTo(-15, -19, 4, -19, 10, -8);
    c.bezierCurveTo(21, -15, 30, -8, 31, -3);
    c.bezierCurveTo(43, -5, 53, 2, 54, 5);
    c.closePath();
    c.fillStyle = '#fff7db';
    c.fill();
    rect(c, -28, 10, 53, 1.5, '#fff5d9');
    c.restore();
  }
}

function peak(c: Brush, x: number, base: number, w: number, h: number, cool: boolean) {
  const top = base - h;
  const shadow = cool ? '#9cbbc3' : '#86aaac';
  const light = cool ? '#c3d1c8' : '#a4beb3';
  poly(
    c,
    light,
    x - w * 0.62,
    base,
    x - w * 0.23,
    top + h * 0.33,
    x - w * 0.16,
    top + h * 0.29,
    x,
    top,
    x + w * 0.13,
    top + h * 0.21,
    x + w * 0.21,
    top + h * 0.23,
    x + w * 0.68,
    base
  );
  poly(
    c,
    shadow,
    x,
    top + 1,
    x + w * 0.13,
    top + h * 0.21,
    x + w * 0.21,
    top + h * 0.23,
    x + w * 0.68,
    base,
    x + w * 0.05,
    base,
    x + w * 0.15,
    top + h * 0.68,
    x + w * 0.025,
    top + h * 0.62,
    x + w * 0.09,
    top + h * 0.44,
    x - w * 0.018,
    top + h * 0.3
  );
  poly(
    c,
    cool ? '#f8e9cf' : '#e2ddc2',
    x - w * 0.16,
    top + h * 0.29,
    x,
    top,
    x + w * 0.09,
    top + h * 0.14,
    x + w * 0.04,
    top + h * 0.115,
    x + w * 0.047,
    top + h * 0.2,
    x - w * 0.015,
    top + h * 0.12,
    x - w * 0.075,
    top + h * 0.23,
    x - w * 0.07,
    top + h * 0.18
  );
}

function fir(c: Brush, x: number, y: number, size: number, foliage: string, shade: string) {
  rect(c, x - size * 0.035, y - size * 0.48, size * 0.07, size * 0.5, '#756f58');
  for (let k = 0; k < 3; k++) {
    const cy = y - size * (0.09 + k * 0.21);
    const r = size * (0.26 - k * 0.055);
    const top = cy - size * (0.47 - k * 0.05);
    poly(c, foliage, x, top, x + r, cy - r * 0.12, x + r * 0.52, cy - r * 0.03, x + r * 0.28, cy + 1, x - r, cy - 2);
    poly(c, shade, x + 1, top + size * 0.1, x + r, cy - r * 0.12, x + r * 0.28, cy + 1, x - r * 0.12, cy, x + r * 0.18, cy - r * 0.3);
  }
}

function house(c: Brush, x: number, y: number, w: number, h: number, roof: string) {
  rect(c, x, y - h, w, h, '#f4dbad');
  rect(c, x + w * 0.68, y - h, w * 0.32, h, '#ddbd94');
  rect(c, x + w * 0.7, y - h * 1.36, w * 0.09, h * 0.33, '#c98a72');
  poly(c, roof, x - 3, y - h, x + w * 0.34, y - h * 1.5, x + w * 0.72, y - h * 1.5, x + w + 4, y - h + 1);
  poly(c, '#c78c70', x + w * 0.68, y - h, x + w * 0.72, y - h * 1.5, x + w + 4, y - h + 1);
  for (let j = 0; j < 3; j++) rect(c, x + w * (0.1 + j * 0.24), y - h * 0.65, w * 0.1, h * 0.29, '#658c88');
}

function landscape(c: Brush, w: number, height: number, pos: number, time: number) {
  const sky = c.createLinearGradient(0, 0, 0, height * .88);
  sky.addColorStop(0, '#87bdd1');
  sky.addColorStop(0.53, '#d7e1cd');
  sky.addColorStop(1, '#f7dbad');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, height);
  const sunX = w * 0.7 - 13 * Math.sin(pos / 2500);
  ellipse(c, sunX, height * .19, 39, 39, '#f5e9bd');
  ellipse(c, sunX, height * .19, 32, 32, '#fff2c5');
  clouds(c, w, pos * 0.035);
  c.save();
  c.translate(0, (height - 370) * .67);
  for (let layer = 0; layer < 2; layer++) {
    const spacing = layer ? 197 : 253;
    const offset = pos * (layer ? 0.115 : 0.064);
    for (let k = Math.floor(offset / spacing) - 1; k < (offset + w) / spacing + 2; k++) {
      peak(c, k * spacing - offset + 80, layer ? 275 : 244, spacing * 1.6, (layer ? 104 : 138) + noise(k + layer * 23) * 52, !layer);
    }
  }
  // A distant railway and terraced hillside sit underneath the track.
  const back = pos * 0.19;
  const villageGround = (x: number) => 216 + Math.sin((x + back) / 202) * 12;
  c.fillStyle = '#b4c5a0';
  c.beginPath();
  c.moveTo(-3, 350);
  for (let x = -3; x <= w + 16; x += 12) c.lineTo(x, villageGround(x));
  c.lineTo(w + 16, 350);
  c.closePath();
  c.fill();
  for (let k = Math.floor(back / 140) - 1; k <= (back + w) / 140 + 1; k++) {
    const x = k * 140 - back;
    house(c, x + 15, villageGround(x + 30) + 2, 36, 19, '#c88f7c');
    house(c, x + 53, villageGround(x + 65) + 3, 28, 16, '#8caa9d');
    fir(c, x, villageGround(x) + 2, 38, '#86a99a', '#769e92');
    fir(c, x + 99, villageGround(x + 99) + 3, 28, '#8bab9b', '#779d91');
    line(c, '#c9ceab', 1.5, x + 6, villageGround(x + 6) + 8, x + 35, villageGround(x + 35) + 8, x + 52, villageGround(x + 52) + 10);
  }
  const viaduct = pos * 0.23;
  rect(c, 0, 232, w, 5, '#9da89a');
  rect(c, 0, 230, w, 1, '#e5d1aa');
  for (let k = Math.floor(viaduct / 70) - 1; k <= (viaduct + w) / 70 + 1; k++) {
    const x = k * 70 - viaduct;
    c.fillStyle = '#adb4a0';
    c.beginPath();
    c.moveTo(x, 236);
    c.lineTo(x + 70, 236);
    c.lineTo(x + 70, 292);
    c.lineTo(x + 63, 292);
    c.lineTo(x + 63, 266);
    c.bezierCurveTo(x + 61, 235, x + 9, 235, x + 7, 266);
    c.lineTo(x + 7, 292);
    c.lineTo(x, 292);
    c.closePath();
    c.fill();
  }
  const forest = pos * 0.32;
  c.fillStyle = '#7fa18a';
  c.beginPath();
  c.moveTo(-5, 400);
  for (let x = -5; x <= w + 20; x += 16) {
    c.lineTo(x, 270 + 7 * Math.sin((x + forest) / 84));
  }
  c.lineTo(w + 20, 400);
  c.closePath();
  c.fill();
  for (let i = Math.floor(forest / 33) - 1; i <= (forest + w) / 33 + 1; i++) {
    const x = i * 33 - forest;
    fir(c, x, 285 + Math.sin(i * 0.39) * 8, 37 + 24 * noise(i + 28), '#6a9c89', '#639380');
  }
  const bx = ((w + 100 - ((pos * 0.085) % (w + 100)) + w * 0.23) % (w + 100)) - 32;
  for (let j = 0; j < 3; j++) {
    const y = 55 + j * 4 + Math.sin(time * 2 + j);
    line(c, '#789095', 1.3, bx + j * 13, y, bx + j * 13 + 3.5, y + 1.8, bx + j * 13 + 7, y - 1);
  }
  c.restore();
}

function school(c: Brush, x: number, y: number) {
  c.save();
  c.translate(x, y);
  rect(c, -105, -76, 157, 81, '#edcf9d');
  rect(c, -105, -43, 157, 4, '#d5ae7e');
  poly(c, '#58888b', -115, -75, -99, -95, 47, -95, 62, -75);
  for (let k = 0; k < 8; k++) {
    for (let j = 0; j < 2; j++) {
      rect(c, -97 + k * 18, -68 + j * 33, 12, 15, '#839fa0');
      rect(c, -96 + k * 18, -67 + j * 33, 4, 13, '#c4d0b8');
    }
  }
  rect(c, -54, -85, 32, 89, '#f4deae');
  rect(c, -47, -23, 17, 26, '#5a7875');
  poly(c, '#be745e', -62, -84, -38, -111, -14, -84);
  ellipse(c, -38, -75, 9, 9, '#667878');
  ellipse(c, -38, -75, 7.2, 7.2, cream);
  line(c, ink, 1.4, -38, -80, -38, -75, -33, -76);
  line(c, '#7c826e', 2, -38, -110, -38, -128);
  poly(c, peach, -37, -128, -17, -124, -37, -118);
  c.restore();
}

function iceCart(c: Brush, x: number, y: number) {
  c.save();
  c.translate(x, y);
  for (const wheel of [-22, 24]) {
    ellipse(c, wheel, -6, 8, 8, ink);
    ellipse(c, wheel, -6, 4, 4, cream);
  }
  rect(c, -34, -36, 70, 27, '#de8265');
  rect(c, -35, -39, 73, 5, cream);
  rect(c, -29, -66, 3, 28, timber);
  rect(c, 28, -66, 3, 28, timber);
  poly(c, '#fff0c9', -39, -62, -29, -73, 29, -73, 39, -62);
  for (let j = 0; j < 4; j++) {
    poly(c, peach, -37 + j * 19, -62, -28 + j * 15, -73, -20 + j * 15, -73, -27 + j * 19, -62);
    rect(c, -36 + j * 19, -62, 9, 4, peach);
  }
  c.fillStyle = cream;
  c.font = '600 13px sans-serif';
  c.textAlign = 'center';
  c.fillText('冰棍', 0, -18);
  line(c, timber, 3, 45, 0, 45, -54);
  rect(c, 32, -62, 28, 16, cream);
  for (let n = 0; n < 6; n++) for (let m = 0; m < 3; m++) if ((n + m) % 2 === 0) rect(c, 32 + n * 4.6, -62 + m * 5, 4.6, 5, ink);
  c.restore();
}

function roof(c: Brush, start: number) {
  const left = roofHeight(start, start);
  const right = roofHeight(start, start + ROOF_LENGTH);
  const w = ROOF_LENGTH;
  // Open colonnades make the lower road visible underneath each roof.
  for (let i = 0; i <= 5; i++) {
    const x = start + 12 + (i * (w - 24)) / 5;
    const top = roofHeight(start, x);
    rect(c, x - 2.3, top, 4.6, Math.max(4, ground(x) - top), '#b69776');
  }
  c.fillStyle = '#c97460';
  c.beginPath();
  c.moveTo(start - 4, left + 2);
  c.quadraticCurveTo(start + w * 0.5, (left + right) * 0.5 - 19, start + w + 3, right + 2);
  c.lineTo(start + w + 3, right + 10);
  c.quadraticCurveTo(start + w * 0.5, (left + right) * 0.5 - 11, start - 4, left + 10);
  c.closePath();
  c.fill();
  for (let x = start + 6; x < start + w; x += 12) {
    const y = roofHeight(start, x);
    line(c, '#dfa080', 2, x, y + 2, x - 1.5, y + 6.5);
  }
  line(c, timber, 2, start - 76, ground(start - 76), start - 76, ground(start - 76) - 33);
  const signX = start - 76,
    signY = ground(start - 76) - 33;
  poly(c, '#f5ca74', signX - 13, signY, signX, signY - 13, signX + 13, signY, signX, signY + 13);
  line(c, '#6e5648', 2.5, signX - 5, signY + 4, signX + 4, signY - 5, signX - 1, signY - 5);
}

function rider(c: Brush, x: number, y: number, angle: number, spin: number, crouch: number, rival: boolean) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const coat = rival ? '#5e9f95' : '#e97653';
  const helmet = rival ? '#eccd70' : '#f08460';
  const low = crouch * 8;
  for (const ax of [-17, 18]) {
    ellipse(c, ax, -6, 6.5, 6.5, ink);
    ellipse(c, ax, -6, 3.6, 3.6, '#ddceac');
    line(c, '#7d7d72', 1, ax - 3 * Math.cos(spin), -6 - 3 * Math.sin(spin), ax + 3 * Math.cos(spin), -6 + 3 * Math.sin(spin));
    ellipse(c, ax, -6, 1.5, 1.5, ink);
  }
  line(c, ink, 3.2, -17, -7, -12, -10, 11, -10, 15, -27, 12, -30, 21, -30);
  line(c, '#e5b45e', 2.5, -13, -9, 9, -9, 13, -13);
  line(c, ink, 4, -3, -25 + low, 4, -18 + low * 0.3, -1, -11);
  line(c, '#59646b', 4, -5, -25 + low, -10, -19 + low * 0.25, -8, -11);
  line(c, '#f6dd9b', 3, -8, -11, -4, -11);
  poly(c, coat, -6, -40 + low, 1, -40 + low, 5, -30 + low, 0, -24 + low, -10, -25 + low, -9, -32 + low);
  line(c, '#ae5747', 2.2, -5, -35 + low, -7, -29 + low);
  poly(c, '#416e70', -8, -38 + low, -12, -39 + low, -16, -31 + low, -13, -27 + low, -7, -29 + low);
  line(c, coat, 4, 0, -36 + low, 7, -29 + low * 0.5, 13, -31);
  ellipse(c, 14, -31, 2.2, 2.1, '#f1c29a');
  ellipse(c, 1, -44 + low, 6, 7, '#f3be91');
  poly(c, ink, -4, -46 + low, 0, -48 + low, -1, -40 + low, -4, -41 + low);
  ellipse(c, 1, -48 + low, 7.2, 5.2, helmet);
  line(c, ink, 1.7, -6, -46 + low, 8, -46 + low);
  line(c, cream, 1.5, -3, -50 + low, 1, -51 + low);
  poly(c, rival ? '#e6bc65' : '#e4ad58', -6, -39 + low, -15, -38 + low, -21, -40 + low, -17, -35 + low, -6, -37 + low);
  c.restore();
}

function drawStreet(c: Brush, x0: number, x1: number, bottom: number) {
  const sample = 8;
  c.beginPath();
  c.moveTo(x0, bottom);
  for (let x = x0; x <= x1 + sample; x += sample) c.lineTo(x, ground(x));
  c.lineTo(x1 + sample, bottom);
  c.closePath();
  c.fillStyle = '#c7976e';
  c.fill();
  const ribbon = (depth: number, thickness: number, color: string) => {
    c.beginPath();
    for (let x = x0; x <= x1 + sample; x += sample) {
      const y = ground(x) + depth;
      if (x === x0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.lineWidth = thickness;
    c.strokeStyle = color;
    c.stroke();
  };
  ribbon(29, 25, '#bd8b69');
  ribbon(18, 12, '#d8a873');
  ribbon(9, 12, '#e8c48a');
  ribbon(3, 6, '#f6daa0');
  ribbon(0, 1.8, '#fff1bf');
  for (let i = Math.floor(x0 / 19); i < x1 / 19 + 1; i++) {
    const x = i * 19;
    const y = ground(x) + 46 + noise(i) * 57;
    const size = 2 + noise(i + 5) * 9;
    poly(c, '#bc8a69', x, y, x + size * 0.5, y - 3, x + size, y - 1, x + size + 1, y + 1, x + 2, y + 2);
    if (i % 3 === 0) line(c, '#e5ba83', 1.1, x, ground(x) + 13, x + 6, ground(x + 6) + 13);
  }
}

export function draw(c: Brush, width: number, height: number, s: Race, ghost: GhostSample[] | null = null) {
  if (width <= 0 || height <= 0) return;
  // Keep enough of the next slope visible when the phone is upright.
  const zoom = Math.min(height / 370, width / 365);
  const worldHeight = height / zoom;
  const w = width / zoom;
  const anchor = Math.min(w * 0.29, 275);
  const x0 = s.x - anchor;
  const flight = Math.max(0, ground(s.x) - s.y);
  const y0 = ground(s.x) * 0.64 + ground(s.x + 70) * 0.36 - worldHeight * .69 - flight * 0.31;
  c.save();
  c.scale(zoom, zoom);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  landscape(c, w, worldHeight, s.x, s.elapsed);
  c.translate(-x0, -y0);
  const x1 = x0 + w + 8;
  if (x0 < 40) school(c, -52, ground(-50) + 7);
  for (let k = Math.floor(x0 / 137) - 1; k <= x1 / 137 + 1; k++) {
    const x = k * 137 + noise(k) * 40;
    if (x < 85 || Math.abs(x - FINISH) < 120 || ROOFS.some((start) => x > start - 35 && x < start + ROOF_LENGTH + 35)) continue;
    const y = ground(x) + 3;
    if (k % 5 === 1 && s.x > 3200) house(c, x, y, 44 + noise(k) * 20, 36 + noise(k + 2) * 17, k % 3 ? '#ad7263' : '#587f7e');
    else {
      fir(c, x, y, 47 + noise(k + 3) * 38, '#498b77', pine);
      if (k % 4 === 2) fir(c, x + 21, ground(x + 21) + 4, 37, '#6b9d7e', '#528b73');
    }
  }
  if (x0 < 230) {
    const x = 118,
      y = ground(x);
    line(c, timber, 3, x, y, x, y - 61);
    poly(c, peach, x + 1, y - 60, x + 27, y - 55, x + 1, y - 47);
  }
  drawStreet(c, Math.floor(x0 / 8) * 8, x1, y0 + worldHeight + 60);
  for (const start of ROOFS) if (start - 160 < x1 && start + ROOF_LENGTH > x0) roof(c, start);
  if (FINISH + 80 > x0 && FINISH - 60 < x1) iceCart(c, FINISH + 19, ground(FINISH + 19));
  for (let k = Math.floor(x0 / 44); k < x1 / 44 + 1; k++) {
    const x = k * 44 + noise(k) * 15;
    const y = ground(x) + 17;
    line(c, '#86915e', 1.7, x - 3, y, x - 6, y - 4, x - 4, y, x - 1, y - 6, x + 1, y - 2, x + 4, y - 4);
    if (k % 3 === 0) ellipse(c, x - 1, y - 6, 2.1, 1.9, '#ffe0a0');
  }
  if (ghost) {
    const friend = ghostAt(ghost, s.elapsed);
    if (friend.x + 40 > x0 && friend.x - 40 < x1) {
      c.save();
      c.globalAlpha = 0.74;
      rider(c, friend.x, friend.y - 4, friend.angle, friend.x * 0.2, 0.35, true);
      c.restore();
      poly(c, '#328b82', friend.x - 4, friend.y - 69, friend.x + 4, friend.y - 69, friend.x, friend.y - 63);
    }
  } else if (s.rivalX + 40 > x0 && s.rivalX - 40 < x1) {
    rider(c, s.rivalX, ground(s.rivalX) - 3, Math.atan(slope(s.rivalX)), s.rivalX * 0.2, 0.4, true);
  }
  const shadeY = s.roof >= 0 ? roofHeight(s.roof, s.x) : ground(s.x);
  c.save();
  c.globalAlpha = Math.max(0.09, 0.22 - flight * 0.0008);
  ellipse(c, s.x, shadeY + 1, Math.max(9, 23 - flight * 0.06), 3, ink);
  c.restore();
  if (s.boost > 0 || s.charge > 0.68 || s.puff > 0) {
    const trail = s.puff > 0 ? (1 - s.puff) * 22 : 0;
    for (let j = 0; j < 4; j++) {
      const dx = 23 + j * 8 + trail;
      const y = s.y - 8 - (j % 2) * 7;
      line(c, j % 2 ? '#f5cf80' : '#fff0b5', 2 - j * 0.3, s.x - dx - 9, y + 2, s.x - dx, y);
    }
  }
  rider(c, s.x, s.y, s.angle, s.x * 0.2, s.duck ? Math.min(1, s.charge + 0.4) : 0, false);
  // Pennants fill with wind as the rider compresses; their height and position belong to the artwork.
  if (s.duck && s.grounded) {
    c.save();
    c.globalAlpha = 0.91;
    for (let j = 0; j < 4; j++) {
      poly(c, s.charge > (j + 0.3) / 4 ? '#f7bf54' : '#657e76', s.x - 14 + j * 8, s.y - 63, s.x - 8 + j * 8, s.y - 63, s.x - 12 + j * 8, s.y - 57);
    }
    c.restore();
  }
  c.restore();
}
