import { TABLE_HEIGHT as H, TABLE_WIDTH as W, positionAt, type Point, type Race, type Track } from './race';

// Pigments, line widths and fillets in this module belong to the illustrated
// tabletop, printed kit and toy bodies. Page chrome uses the site theme.
type Pen = CanvasRenderingContext2D;
const TAU = 2 * Math.PI;
const ink = '#243d44',
  paper = '#fff1cb',
  tomato = '#ec6048',
  brass = '#f5bf51';
const graphite = '#344b53',
  ice = '#9ce6da';

function shape(c: Pen, color: string, vertices: number[][]) {
  c.fillStyle = color;
  c.beginPath();
  vertices.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}
function round(c: Pen, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function circle(c: Pen, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function stroke(c: Pen, a: number[], b: number[], width: number, color: string) {
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function label(c: Pen, text: string, x: number, y: number, size: number, color: string, weight = 700) {
  c.font = weight + ' ' + size + 'px Arial, sans-serif';
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function pencil(c: Pen, x: number, y: number, angle: number, length: number, color: string) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  round(c, 1, 4, length, 11, 2, '#0003');
  round(c, 0, 0, length, 10, 2, color);
  c.fillStyle = '#fff5';
  c.fillRect(0, 1, length - 18, 2.5);
  c.fillStyle = '#0002';
  c.fillRect(0, 7, length - 15, 3);
  shape(c, '#e5b887', [
    [0, 0],
    [-19, 5],
    [0, 10]
  ]);
  shape(c, ink, [
    [-13, 3],
    [-19, 5],
    [-13, 7]
  ]);
  round(c, length - 10, 0, 11, 10, 2, '#eba897');
  for (let i = 0; i < 4; i++) stroke(c, [length - 17 + i * 2, 0], [length - 17 + i * 2, 10], 2, i % 2 ? '#dfd8b8' : '#99a09b');
  c.restore();
}
function tapeRoll(c: Pen, x: number, y: number, r: number, color: string) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#0002';
  c.beginPath();
  c.ellipse(4, 8, r + 1, r * 0.84, 0, 0, TAU);
  c.fill();
  c.scale(1, 0.82);
  const ring = (yy: number, outer: number, inner: number, col: string) => {
    c.beginPath();
    c.arc(0, yy, outer, 0, TAU);
    c.arc(0, yy, inner, 0, TAU, true);
    c.fillStyle = col;
    c.fill();
  };
  ring(5, r, r * 0.54, '#8d795e');
  ring(0, r, r * 0.53, color);
  ring(0, r * 0.6, r * 0.5, '#f0d7ac');
  c.beginPath();
  c.arc(0, 0, r - 2, Math.PI, 1.8 * Math.PI);
  c.strokeStyle = '#fff6';
  c.lineWidth = 1.3;
  c.stroke();
  c.restore();
}
function mug(c: Pen) {
  c.save();
  c.translate(957, 29);
  c.rotate(-0.44);
  c.shadowColor = '#392c3466';
  c.shadowBlur = 10;
  c.shadowOffsetY = 10;
  round(c, 30, -13, 38, 29, 13, '#547b7a');
  circle(c, 0, 0, 49, '#597f82');
  c.shadowColor = 'transparent';
  round(c, 43, -6, 16, 13, 6, '#bb956b');
  circle(c, -2, -3, 45, '#c8d6bb');
  circle(c, -3, -4, 39, '#728f82');
  circle(c, -3, -3, 36, '#593d32');
  circle(c, -3, -3, 31, '#725043');
  c.beginPath();
  c.arc(-3, -4, 27, -2.9, -0.8);
  c.lineWidth = 2.5;
  c.strokeStyle = '#deb995';
  c.stroke();
  circle(c, 15, 12, 3, '#b98c6b');
  circle(c, 20, 8, 1.5, '#d2a685');
  c.restore();
}
function clip(c: Pen, x: number, y: number, a: number) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const path = new Path2D('M0 3 L0 -13 C0 -23 13 -23 13 -13 L13 12 C13 21 -3 22 -3 11 L-3 -10');
  c.strokeStyle = '#293e44';
  c.lineWidth = 3;
  c.stroke(path);
  c.translate(-0.6, -0.7);
  c.strokeStyle = '#d4d5b7';
  c.lineWidth = 1.5;
  c.stroke(path);
  c.restore();
}
function booklet(c: Pen) {
  c.save();
  c.translate(454, 309);
  c.rotate(-0.095);
  round(c, -3, -48, 186, 106, 4, '#102f3373');
  round(c, -6, -53, 185, 105, 3, '#c59b71');
  round(c, -7, -56, 184, 105, 3, '#e7d2ab');
  round(c, -8, -59, 184, 104, 3, '#f2debc');
  c.fillStyle = '#d1674f';
  c.fillRect(-8, -59, 8, 104);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? tomato : brass;
    c.beginPath();
    c.moveTo(101 + i * 12, -59);
    c.lineTo(112 + i * 12, -59);
    c.lineTo(66 + i * 12, 45);
    c.lineTo(55 + i * 12, 45);
    c.fill();
  }
  label(c, 'POCKET', 7, -22, 26, ink, 900);
  label(c, 'MOTORS', 7, 1, 26, ink, 900);
  label(c, 'FIELD MANUAL', 9, 29, 8, ink);
  round(c, 133, 11, 29, 22, 2, ink);
  label(c, '07', 137, 28, 17, paper, 900);
  c.restore();
}
function background(c: Pen) {
  const wood = c.createLinearGradient(0, 0, W, H);
  wood.addColorStop(0, '#f0c38d');
  wood.addColorStop(0.58, '#cf9c72');
  wood.addColorStop(1, '#a87959');
  c.fillStyle = wood;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 95; i++) {
    const y = (i * 41) % H;
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(280, y - 8 - (i % 4) * 2, 420, y + 11, 1000, y - 1);
    c.lineWidth = i % 3 === 0 ? 1.3 : 0.6;
    c.strokeStyle = i % 2 ? '#6a443916' : '#fff3';
    c.stroke();
  }
  c.save();
  c.translate(500, 296);
  c.rotate(-0.027);
  c.shadowColor = '#513b3770';
  c.shadowBlur = 7;
  c.shadowOffsetY = 6;
  round(c, -454, -242, 908, 484, 12, '#345d59');
  c.shadowColor = 'transparent';
  const mat = c.createLinearGradient(-454, -242, 454, 242);
  mat.addColorStop(0, '#7daf96');
  mat.addColorStop(0.55, '#588e7e');
  mat.addColorStop(1, '#447a70');
  c.fillStyle = mat;
  c.beginPath();
  c.roundRect(-454, -242, 908, 481, 12);
  c.fill();
  for (let x = -430; x <= 430; x += 18) stroke(c, [x, -218], [x, 215], x % 5 === 0 ? 1.4 : 0.65, '#d9e2b53d');
  for (let y = -218; y <= 216; y += 18) stroke(c, [-430, y], [430, y], 1, '#d9e2b53d');
  c.strokeStyle = '#e8e7bf80';
  c.lineWidth = 1.3;
  c.strokeRect(-431, -219, 862, 435);
  label(c, 'A2   /   CUTTING MAT', -428, -225, 9, '#e7e8ba');
  label(c, 'DESK SERIES     SCALE 1:64', 225, 230, 9, '#e8e9c2');
  c.restore();
  booklet(c);
  pencil(c, 392, 326, 2.95, 110, '#edba50');
  pencil(c, 375, 341, 3.0, 88, '#c9614a');
  tapeRoll(c, 722, 285, 37, '#eeaa80');
  tapeRoll(c, 757, 318, 22, '#c1b685');
  clip(c, 400, 283, 0.52);
  clip(c, 708, 357, -1.04);
  mug(c);
  pencil(c, 722, 18, -0.08, 137, '#587d84');
  pencil(c, 705, 35, -0.06, 133, '#e6aa44');
  // Cropped graph-paper pad and folded corner at the desk edge.
  c.save();
  c.translate(55, 548);
  c.rotate(0.16);
  round(c, -76, -22, 144, 86, 3, '#a68b71');
  round(c, -78, -26, 145, 86, 3, '#f2dfb5');
  for (let i = -65; i < 65; i += 9) stroke(c, [i, -25], [i, 60], 0.6, '#afa997');
  for (let i = -19; i < 60; i += 9) stroke(c, [-77, i], [65, i], 0.6, '#afa997');
  shape(c, '#c8b993', [
    [52, -26],
    [67, -12],
    [52, -12]
  ]);
  c.restore();
  c.save();
  c.translate(946, 526);
  c.rotate(0.33);
  round(c, -58, -21, 116, 42, 7, '#47576550');
  round(c, -59, -25, 116, 41, 7, '#dc947b');
  round(c, -33, -26, 70, 42, 2, '#e8d9ba');
  label(c, 'SOFT', -26, 0, 15, ink, 900);
  c.restore();
  const light = c.createLinearGradient(0, 0, 470, 540);
  light.addColorStop(0, '#ffe4a721');
  light.addColorStop(0.7, '#fff0');
  c.fillStyle = light;
  c.fillRect(0, 0, W, H);
}

function gate(c: Pen, track: Track, d: number) {
  const p = positionAt(track, d);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle);
  for (let y = -4; y < 4; y++)
    for (let x = 0; x < 2; x++) {
      c.fillStyle = (x + y) % 2 ? paper : '#253e47';
      c.fillRect(x * 8 - 8, y * 8, 8.4, 8.4);
    }
  for (const sign of [-1, 1]) {
    round(c, -5, sign * 46 - 4, 10, 9, 2, '#263f42');
    circle(c, 0, sign * 46 - 2, 3, brass);
  }
  c.restore();
}
function drawSlot(c: Pen, track: Track, index: number) {
  const slot = track.slots[index],
    p = positionAt(track, slot.distance, slot.lane);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle);
  if (slot.item === 'R') {
    round(c, -37, -16, 50, 32, 2, '#0a1f2c82');
    shape(c, '#916449', [
      [-38, -15],
      [9, -19],
      [13, -15],
      [-35, -11]
    ]);
    shape(c, '#d7a467', [
      [-37, -14],
      [9, -19],
      [10, 15],
      [-37, 16]
    ]);
    shape(c, '#f0cc86', [
      [-35, -13],
      [7, -17],
      [8, 11],
      [-35, 14]
    ]);
    for (let i = 0; i < 10; i++) stroke(c, [-33 + i * 4, 13 - i * 0.24], [-33 + i * 4, 9 - i * 0.24 - (i % 3 === 0 ? 4 : 0)], 1, ink);
    shape(c, '#95734e', [
      [-12, -9],
      [-5, -4],
      [-12, 2],
      [-11, -3]
    ]);
  } else if (slot.item === 'T') {
    shape(c, '#cfaa4c', [
      [-25, -16],
      [-22, -13],
      [-21, -17],
      [22, -17],
      [25, 16],
      [-21, 17]
    ]);
    for (let i = 0; i < 3; i++)
      shape(c, '#684e39', [
        [-17 + i * 12, -11],
        [-11 + i * 12, -11],
        [-4 + i * 12, 0],
        [-11 + i * 12, 11],
        [-17 + i * 12, 11],
        [-10 + i * 12, 0]
      ]);
  } else if (slot.item === 'S') {
    round(c, -22, -11, 40, 22, 4, '#1d323d');
    round(c, -21, -13, 39, 22, 4, '#acbcad');
    for (let x = -16; x < 7; x += 5) {
      stroke(c, [x, -10], [x + 5, 5], 2.6, '#516b72');
      stroke(c, [x + 0.8, -10], [x + 5.6, 4], 1, '#eef2ce');
    }
    shape(c, tomato, [
      [8, -7],
      [16, -3],
      [8, 2]
    ]);
  } else {
    round(c, -10, -13, 25, 29, 4, '#10293988');
    round(c, -12, -16, 24, 29, 4, '#e69e83');
    c.fillStyle = '#efdec0';
    c.fillRect(-11, -9, 22, 14);
    stroke(c, [-7, -5], [6, -5], 2, '#688581');
  }
  c.restore();
}
export function paintTable(c: Pen, track: Track, workshop = false, selected = 0) {
  background(c);
  const road = new Path2D();
  track.samples.forEach((s, i) => (i ? road.lineTo(s.x, s.y) : road.moveTo(s.x, s.y)));
  road.closePath();
  c.lineJoin = 'round';
  c.save();
  c.translate(2, 6);
  c.strokeStyle = '#153c3f75';
  c.lineWidth = 86;
  c.stroke(road);
  c.restore();
  for (const [width, color] of [
    [85, '#42625e'],
    [82, '#e5d4a6'],
    [73, '#35474b'],
    [69, graphite]
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(road);
  }
  for (let d = 0; d < track.length; d += 13) {
    const p = positionAt(track, d),
      next = positionAt(track, d + 8);
    const curve = Math.sin(next.angle - p.angle);
    if (Math.abs(curve) > 0.05 && Math.floor(d / 13) % 2 === 0) {
      const edge = curve > 0 ? 38.5 : -38.5;
      const a = positionAt(track, d, edge),
        b = positionAt(track, d + 12, edge);
      stroke(c, [a.x, a.y], [b.x, b.y], 4.5, tomato);
    }
  }
  for (const side of [-1, 1]) {
    const slotPath = new Path2D();
    track.samples.forEach((s, i) => {
      const x = s.x - Math.sin(s.angle) * side * 13,
        y = s.y + Math.cos(s.angle) * side * 13;
      if (i) slotPath.lineTo(x, y);
      else slotPath.moveTo(x, y);
    });
    slotPath.closePath();
    c.strokeStyle = '#20343b';
    c.lineWidth = 2.8;
    c.stroke(slotPath);
    c.strokeStyle = '#53676a';
    c.lineWidth = 0.65;
    c.stroke(slotPath);
  }
  for (let d = 55; d < track.length; d += 81) {
    const a = positionAt(track, d, -35),
      b = positionAt(track, d, 35);
    stroke(c, [a.x, a.y], [b.x, b.y], 1, '#1c333a99');
    circle(c, a.x, a.y, 1.5, '#c5c3a6');
    circle(c, b.x, b.y, 1.5, '#c5c3a6');
  }
  gate(c, track, 0);
  track.slots.forEach((_, i) => drawSlot(c, track, i));
  if (workshop)
    track.slots.forEach((s, i) => {
      const p = positionAt(track, s.distance, s.lane);
      circle(c, p.x, p.y - 36, i === selected ? 15 : 12, i === selected ? brass : paper);
      c.save();
      c.textAlign = 'center';
      label(c, String(i + 1), p.x, p.y - 31, 15, ink, 900);
      c.restore();
    });
}

function toy(c: Pen, p: Point & { angle: number }, color: string, number: string, yaw: number, lift: number, boost: boolean) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle + yaw);
  c.fillStyle = '#10273166';
  c.beginPath();
  c.ellipse(1 + lift * 0.3, 3 + lift, 18 + lift * 0.1, 9.7, 0, 0, TAU);
  c.fill();
  c.translate(-lift * 0.1, -lift * 0.5);
  c.scale(1 + lift * 0.016, 1 + lift * 0.016);
  if (boost) {
    shape(c, '#e8a247aa', [
      [-16, -4],
      [-33, 0],
      [-16, 4]
    ]);
    shape(c, paper, [
      [-16, -2],
      [-26, 0],
      [-16, 2]
    ]);
  }
  for (const x of [-10, 8]) for (const y of [-8, 5]) round(c, x - 4, y, 8, 4, 1.4, '#162831');
  round(c, -16, -6.8, 33, 14, 4.6, color);
  shape(c, '#fff4', [
    [-13, -5],
    [10, -5],
    [15, -3],
    [6, -3],
    [-13, -3]
  ]);
  shape(c, '#24434d', [
    [-8, -5],
    [4, -5],
    [8, -3.2],
    [8, 3.2],
    [4, 5],
    [-8, 5]
  ]);
  shape(c, '#bde0d3', [
    [3, -4],
    [6.5, -2.5],
    [6.5, 2.5],
    [3, 4]
  ]);
  round(c, -7, -4.8, 8, 9.6, 2, color);
  circle(c, -2.7, 0, 3.8, paper);
  c.save();
  c.translate(-2.8, 0);
  c.rotate(Math.PI / 2);
  c.textAlign = 'center';
  label(c, number, 0, 2.6, 7, ink, 900);
  c.restore();
  c.fillStyle = paper;
  c.fillRect(9, -1.8, 7.1, 2.5);
  round(c, 13, -5.2, 3.5, 2.7, 1, '#fcdf9c');
  round(c, 13, 2.4, 3.5, 2.7, 1, '#fcdf9c');
  round(c, -16, -8, 3.2, 16, 1.3, '#182e36');
  c.restore();
}

export function drawRace(
  c: Pen,
  cached: HTMLCanvasElement,
  track: Track,
  race: Race,
  view: { x: number; y: number; width: number; height: number },
  w: number,
  h: number,
  trail: Point[]
) {
  c.save();
  c.scale(w / view.width, h / view.height);
  c.translate(-view.x, -view.y);
  c.drawImage(cached, 0, 0, W, H);
  const player = positionAt(track, race.distance, race.lane);
  if (trail.length > 1) {
    c.beginPath();
    c.moveTo(trail[0].x, trail[0].y);
    trail.slice(1).forEach((p) => c.lineTo(p.x, p.y));
    c.lineWidth = 3.5;
    c.strokeStyle = '#18293280';
    c.stroke();
  }
  const rival = positionAt(track, race.rival, -10 + Math.sin(race.rival * 0.008) * 5);
  toy(c, rival, ice, '8', 0, 0, false);
  toy(c, player, tomato, '7', race.yaw, Math.sin((Math.PI * race.jump) / 0.7) * 12, race.boost > 0.05);
  if (race.drift > 0.42 && race.phase === 'racing') {
    for (let i = 0; i < 4; i++) {
      const t = (race.elapsed * 6 + i * 0.23) % 1;
      const a = player.angle + Math.PI + (i - 1.5) * 0.26;
      stroke(
        c,
        [player.x + Math.cos(a) * (14 + t * 8), player.y + Math.sin(a) * (14 + t * 8)],
        [player.x + Math.cos(a) * (18 + t * 9), player.y + Math.sin(a) * (18 + t * 9)],
        1.8,
        brass
      );
    }
  }
  c.restore();
}
