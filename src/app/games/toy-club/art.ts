import { GROOVE, ROAD_HALF, TABLE_HEIGHT as H, TABLE_WIDTH as W, positionAt, type MapDef, type MapId, type Track } from './race';

// Pigments, line widths and fillets in this module belong to the illustrated
// tabletop, printed kit and toy bodies. Page chrome uses the site theme.
type Pen = CanvasRenderingContext2D;
const TAU = 2 * Math.PI;
const ink = '#243d44',
  paper = '#fff1cb',
  tomato = '#ec6048',
  brass = '#f5bf51';
const graphite = '#344b53';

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
  clip(c, 400, 283, 0.52);
  clip(c, 708, 357, -1.04);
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
  const light = c.createLinearGradient(0, 0, 470, 540);
  light.addColorStop(0, '#ffe4a721');
  light.addColorStop(0.7, '#fff0');
  c.fillStyle = light;
  c.fillRect(0, 0, W, H);
}

function tiles(c: Pen, size: number, base: string, grout: string) {
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);
  for (let x = 0; x <= W; x += size) stroke(c, [x, 0], [x, H], 2, grout);
  for (let y = 0; y <= H; y += size) stroke(c, [0, y], [W, y], 2, grout);
}
function kitchen(c: Pen) {
  tiles(c, 58, '#e8eef0', '#cfd8dc');
  // Gingham cloth under the track.
  c.save();
  c.translate(500, 300);
  c.rotate(0.03);
  round(c, -440, -232, 880, 470, 14, '#00000014');
  round(c, -446, -240, 880, 470, 14, '#fbf4e8');
  c.beginPath();
  c.roundRect(-446, -240, 880, 470, 14);
  c.clip();
  for (let x = -446; x < 440; x += 34) {
    c.fillStyle = '#e8574a33';
    c.fillRect(x, -240, 17, 470);
  }
  for (let y = -240; y < 230; y += 34) {
    c.fillStyle = '#e8574a33';
    c.fillRect(-446, y, 880, 17);
  }
  c.restore();
  // A spoon left on the cloth; the board, fruit and glass are 3D props.
  c.save();
  c.translate(950, 70);
  c.rotate(0.6);
  round(c, -6, -2, 90, 9, 4, '#0002');
  round(c, -8, -6, 90, 9, 4, '#c9cfd3');
  c.beginPath();
  c.ellipse(-22, -2, 22, 14, 0, 0, TAU);
  c.fillStyle = '#d7dde0';
  c.fill();
  c.restore();
  const light = c.createLinearGradient(0, 0, W, H);
  light.addColorStop(0, '#fff8e01a');
  light.addColorStop(1, '#30405010');
  c.fillStyle = light;
  c.fillRect(0, 0, W, H);
}
function playroom(c: Pen) {
  const floor = c.createLinearGradient(0, 0, W, H);
  floor.addColorStop(0, '#c99b6d');
  floor.addColorStop(1, '#a87a55');
  c.fillStyle = floor;
  c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 46) stroke(c, [0, y], [W, y], 1.5, '#6a44391f');
  // Round braided rug.
  c.save();
  c.translate(510, 300);
  c.scale(1.75, 1);
  const rings = ['#5a4b9a', '#f4c95d', '#ef7a85', '#62b6a5', '#f6eee0', '#8f7bd8', '#f4c95d', '#ef7a85', '#62b6a5'];
  rings.forEach((col, i) => {
    c.beginPath();
    c.arc(0, 0, 270 - i * 30, 0, TAU);
    c.fillStyle = col;
    c.fill();
    c.beginPath();
    c.arc(0, 0, 270 - i * 30 - 2, 0, TAU);
    c.strokeStyle = '#00000018';
    c.setLineDash([5, 6]);
    c.lineWidth = 2;
    c.stroke();
    c.setLineDash([]);
  });
  c.restore();
  // Star sticker in the infield.
  c.save();
  c.translate(500, 300);
  c.rotate(0.2);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 18 : 42;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.fillStyle = '#ffe17a';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#e2a93b';
  c.stroke();
  c.restore();
}

export type MapTheme = {
  background: (c: Pen) => void;
  border: string;
  edge: string;
  asphalt: string;
  asphaltShade: string;
  kerb: string;
  groove: string;
  /** Room colours around the table in the 3D view. */
  sky: string;
  floor: string;
  tableEdge: string;
};
export const MAP_THEMES: Record<MapId, MapTheme> = {
  desk: { background, border: '#42625e', edge: '#e5d4a6', asphalt: graphite, asphaltShade: '#35474b', kerb: tomato, groove: '#20343b', sky: '#f3e3c8', floor: '#9c7253', tableEdge: '#8a5f40' },
  kitchen: { background: kitchen, border: '#6b3b31', edge: '#fff4dc', asphalt: '#3f4250', asphaltShade: '#353845', kerb: '#e0873a', groove: '#262833', sky: '#e3eef1', floor: '#c4cfd3', tableEdge: '#9aa8ae' },
  playroom: { background: playroom, border: '#2e2a5a', edge: '#ffe9a8', asphalt: '#47406f', asphaltShade: '#3c3660', kerb: '#ef7a85', groove: '#2a2548', sky: '#f1e6f7', floor: '#8f6647', tableEdge: '#7a5238' }
};

function gate(c: Pen, track: Track, d: number) {
  const p = positionAt(track, d);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle);
  const rows = Math.ceil((ROAD_HALF * 2) / 8);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < 2; x++) {
      c.fillStyle = (x + y) % 2 ? paper : '#253e47';
      c.fillRect(x * 8 - 8, -ROAD_HALF + y * 8, 8.4, Math.min(8.4, ROAD_HALF * 2 - y * 8));
    }
  // Gantry posts and a banner.
  for (const sign of [-1, 1]) {
    round(c, -6, sign * (ROAD_HALF + 8) - 5, 12, 11, 2, '#263f42');
    circle(c, 0, sign * (ROAD_HALF + 8) - 0.5, 3.4, brass);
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
    shape(c, '#e8bf4f', [
      [-25, -18],
      [-22, -15],
      [-21, -19],
      [22, -19],
      [25, 18],
      [-21, 19]
    ]);
    for (let i = 0; i < 3; i++)
      shape(c, '#684e39', [
        [-17 + i * 12, -12],
        [-11 + i * 12, -12],
        [-4 + i * 12, 0],
        [-11 + i * 12, 12],
        [-17 + i * 12, 12],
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
function drawHazard(c: Pen, track: Track, hazard: Track['hazards'][number]) {
  const p = positionAt(track, hazard.distance, hazard.lane);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.angle);
  if (hazard.kind === 'puddle') {
    c.fillStyle = '#f2a53a99';
    c.beginPath();
    c.ellipse(0, 0, 24, 17, 0.3, 0, TAU);
    c.ellipse(14, 8, 10, 8, 0, 0, TAU);
    c.ellipse(-16, -8, 9, 7, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ffe2a855';
    c.beginPath();
    c.ellipse(-5, -5, 9, 4, 0.3, 0, TAU);
    c.fill();
  } else {
    // Contact shadow; the brick itself is a 3D model.
    round(c, -16, -18, 34, 38, 5, '#00000033');
  }
  c.restore();
}
export function paintTable(c: Pen, map: MapDef, track: Track, workshop = false, selected = 0) {
  const theme = MAP_THEMES[map.id];
  theme.background(c);
  const road = new Path2D();
  track.samples.forEach((s, i) => (i ? road.lineTo(s.x, s.y) : road.moveTo(s.x, s.y)));
  road.closePath();
  c.lineJoin = 'round';
  c.save();
  c.translate(3, 8);
  c.strokeStyle = '#10202a66';
  c.lineWidth = ROAD_HALF * 2 + 18;
  c.stroke(road);
  c.restore();
  for (const [width, color] of [
    [ROAD_HALF * 2 + 16, theme.border],
    [ROAD_HALF * 2 + 11, theme.edge],
    [ROAD_HALF * 2 + 2, theme.asphaltShade],
    [ROAD_HALF * 2 - 4, theme.asphalt]
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(road);
  }
  // Apex kerbs on the inside of every bend.
  for (let d = 0; d < track.length; d += 14) {
    const p = positionAt(track, d),
      next = positionAt(track, d + 8);
    const curve = Math.sin(next.angle - p.angle);
    if (Math.abs(curve) > 0.045) {
      const edge = (curve > 0 ? 1 : -1) * (ROAD_HALF + 2.5);
      const a = positionAt(track, d, edge),
        b = positionAt(track, d + 13, edge);
      stroke(c, [a.x, a.y], [b.x, b.y], 6.5, Math.floor(d / 14) % 2 ? theme.kerb : '#fbf3e4');
    }
  }
  // Dashed centre line between the grooves.
  c.save();
  c.setLineDash([16, 18]);
  c.lineWidth = 2;
  c.strokeStyle = '#ffffff2e';
  c.stroke(road);
  c.restore();
  for (const side of [-1, 1]) {
    const slotPath = new Path2D();
    track.samples.forEach((s, i) => {
      const x = s.x - Math.sin(s.angle) * side * GROOVE,
        y = s.y + Math.cos(s.angle) * side * GROOVE;
      if (i) slotPath.lineTo(x, y);
      else slotPath.moveTo(x, y);
    });
    slotPath.closePath();
    c.strokeStyle = theme.groove;
    c.lineWidth = 3;
    c.stroke(slotPath);
    c.strokeStyle = '#ffffff22';
    c.lineWidth = 0.7;
    c.stroke(slotPath);
  }
  // Rivets where the printed kit pieces join.
  for (let d = 55; d < track.length; d += 90) {
    const a = positionAt(track, d, -ROAD_HALF + 4),
      b = positionAt(track, d, ROAD_HALF - 4);
    stroke(c, [a.x, a.y], [b.x, b.y], 1, '#00000033');
    circle(c, a.x, a.y, 1.6, '#d5d2b6');
    circle(c, b.x, b.y, 1.6, '#d5d2b6');
  }
  gate(c, track, 0);
  track.hazards.forEach((h) => drawHazard(c, track, h));
  track.slots.forEach((_, i) => drawSlot(c, track, i));
  if (workshop)
    track.slots.forEach((s, i) => {
      const p = positionAt(track, s.distance, s.lane);
      circle(c, p.x, p.y - 38, i === selected ? 17 : 13, '#00000033');
      circle(c, p.x, p.y - 40, i === selected ? 17 : 13, i === selected ? brass : paper);
      c.save();
      c.textAlign = 'center';
      label(c, String(i + 1), p.x, p.y - 34, 16, ink, 900);
      c.restore();
    });
}

/** Compact track outline for the minimap and map picker. */
export function trackPath(track: Track, scale = 1, step = 4) {
  const path = new Path2D();
  for (let i = 0; i < track.samples.length; i += step) {
    const s = track.samples[i];
    if (i) path.lineTo(s.x * scale, s.y * scale);
    else path.moveTo(s.x * scale, s.y * scale);
  }
  path.closePath();
  return path;
}
export function trackSvg(track: Track, step = 6) {
  let d = '';
  for (let i = 0; i < track.samples.length; i += step) d += (i ? 'L' : 'M') + track.samples[i].x.toFixed(0) + ' ' + track.samples[i].y.toFixed(0);
  return d + 'Z';
}
