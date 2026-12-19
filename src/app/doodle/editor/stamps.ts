import { summer } from './summer';

// Artwork pigments are deliberately independent of the UI theme. The shortest
// edge is 500 drawing units so circular shapes stay round even on panoramas.
const paper = '#fffdf3';
const lemon = '#ffe34a';
const coral = '#ff506c';
const lilac = '#beacff';
const mint = '#80f0cf';
const ink = '#50303c';

function stamp(paint: (tools: ReturnType<typeof pens>) => void) {
  return (ctx: CanvasRenderingContext2D) => {
    if (!ctx.canvas.width || !ctx.canvas.height) return;
    ctx.save();
    const unit = Math.min(ctx.canvas.width, ctx.canvas.height) / 500;
    ctx.scale(unit, unit);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paint(pens(ctx, ctx.canvas.width / unit, ctx.canvas.height / unit));
    ctx.restore();
  };
}

function pens(ctx: CanvasRenderingContext2D, w: number, h: number) {
  function at(x: number, y: number, angle: number, paint: () => void, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    paint();
    ctx.restore();
  }
  function fill(path: string, color = paper) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  function line(path: string, color = paper, size = 4) {
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke(new Path2D(path));
  }
  function dot(x: number, y: number, r: number, color = paper, ry = r, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, ry, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glint(x: number, y: number, color = paper, scale = 1) {
    at(x, y, 0.13, () => fill('M0 -22 Q2 -3 16 0 Q2 2 0 22 Q-2 3 -16 0 Q-3 -2 0 -22', color), scale);
  }
  return { ctx, w, h, at, fill, line, dot, glint };
}

const cosmic = stamp(({ ctx, w, h, at, fill, line, dot, glint }) => {
  // The back of Saturn's ring sits behind the sphere.
  at(97, 90, -0.36, () => {
    line('M-70 0 C-70 -21 72 -23 72 0', lemon, 6);
    dot(0, 0, 46, paper);
    dot(0, 0, 42, lilac);
    fill('M-41 -6 Q-28 26 13 16 Q34 11 42 -1 A42 42 0 0 1 -41 -6', '#9473f7');
    line('M-31 -15 Q-23 -33 -3 -34', paper, 5);
    dot(18, -18, 6, '#a18af4');
    dot(29, -7, 3.5, '#a18af4');
    line('M-70 0 C-70 22 72 22 72 0', lemon, 7);
    line('M-68 -26 l-11 -9 M-59 -38 l-4 -11 M-78 -11 l-12 -2', paper, 3.5);
  });
  glint(181, 51, lemon, 0.79);
  glint(197, 74, paper, 0.43);
  glint(48, h * 0.49, paper);
  glint(w - 62, h * 0.55, lemon, 0.9);
  glint(w - 90, h * 0.58, paper, 0.5);
  at(w - 78, 75, 0.21, () => {
    fill('M-24 -23 Q-38 11 -4 18 Q17 21 25 1 Q25 38 -12 36 Q-41 34 -42 6 Q-42 -12 -24 -23', lemon);
    glint(6, -13, paper, 0.82);
  });
  at(w - 92, h - 115, 0.53, () => {
    ctx.setLineDash([6, 9]);
    line('M-72 160 C-80 112 -22 124 6 115 C45 99 8 78 1 107 Q-3 114 0 80', paper, 3.5);
    ctx.setLineDash([]);
    fill('M-14 30 L0 73 L16 30Z', coral);
    fill('M-8 31 L0 56 L9 31Z', lemon);
    fill('M-20 -3 Q-43 11 -36 46 L-15 28 H15 L36 46 Q43 12 20 -3', lilac);
    fill('M0 -58 Q-35 -24 -18 31 H18 Q36 -24 0 -58');
    fill('M-17 -30 Q0 -25 17 -30 Q11 -48 0 -58Z', coral);
    dot(0, -5, 14, '#705bd7');
    dot(0, -5, 10, '#74dcff');
    line('M-6 -7 Q-4 -11 -1 -11', paper, 3);
    line('M-17 29 H17', '#7866d5', 7);
    line('M-49 -21 l-4 26 M43 -31 l3 22', paper);
  });
});

const heart = 'M0 29 C-10 17 -43 -4 -30 -23 Q-17 -38 0 -14 C12 -34 36 -37 32 -11 Q30 4 0 29Z';
const love = stamp(({ ctx, w, h, at, fill, line, dot, glint }) => {
  at(
    85,
    87,
    -0.22,
    () => {
      line(heart, paper, 7);
      fill(heart, coral);
      line('M-25 -13 Q-22 -24 -15 -22 M-8 -18 l1 1', paper, 3.5);
      line('M-32 -35 l-5 -10 M-40 -28 l-11 -7 M-44 -17 l-10 -1', paper, 3);
    },
    1.24
  );
  at(151, 54, 0.37, () => fill(heart, '#ffc1d1'), 0.48);
  glint(139, 101, paper, 0.6);
  at(w - 82, 96, 0.16, () => {
    line('M-14 0 C-29 -40 -67 -11 -43 21 L-27 41 Q-6 34 9 14 C38 -20 3 -40 -14 0 M-29 41 L-35 50', coral, 6);
    line('M18 -15 l16 -10 M22 -2 l19 -1 M20 11 l14 9');
  });
  glint(w - 61, h * 0.51, '#ffaac1');
  glint(w - 82, h * 0.54, paper, 0.6);
  at(w - 70, h - 105, 0.38, () => line(heart, paper, 5), 0.77);
  at(w - 122, h - 70, -0.22, () => fill(heart, coral), 0.43);
  at(87, h - 85, -0.2, () => {
    ctx.setLineDash([6, 9]);
    line('M8 -24 C74 -93 -41 -108 -11 -65 C20 -29 48 -78 33 -138', paper, 3.5);
    ctx.setLineDash([]);
    fill('M-52 -34 H52 V34 H-52Z');
    line('M-50 32 L-3 -8 L49 32', '#ffbace', 3);
    fill('M-52 -34 L0 6 L52 -34Z', '#ffe1e8');
    line('M-52 -34 L0 6 L52 -34', '#ff9caf', 3);
    at(0, 6, 0.06, () => fill(heart, coral), 0.44);
    line('M-62 2 h-13 M-63 15 h-21 M-60 27 h-11');
  });
  dot(87, h - 235, 3, '#fc7790');
  at(73, h - 254, 0.3, () => fill(heart, '#ff98b8'), 0.4);
});

const cat = stamp(({ w, h, at, line, fill, dot, glint }) => {
  function paw(x: number, y: number, angle: number, scale: number) {
    at(
      x,
      y,
      angle,
      () => {
        fill('M-18 15 C-23 8 -9 -5 -1 -6 Q7 -8 16 5 C26 21 13 22 4 19 C-5 16 -13 26 -18 15');
        dot(-21, -7, 5.7, paper, 8, -0.51);
        dot(-8, -18, 6.3, paper, 9, -0.12);
        dot(9, -19, 6.4, paper, 9, 0.13);
        dot(22, -8, 6, paper, 8, 0.6);
      },
      scale
    );
  }
  paw(50, 149, 0.04, 0.82);
  paw(104, 99, 0.53, 1.03);
  paw(163, 54, 0.82, 0.85);
  at(w - 83, 76, 0.23, () => {
    line('M-26 0 l-23 -19 1 39Z', paper, 6);
    fill('M-26 0 l-23 -19 1 39Z', '#ffbd71');
    const fish = 'M-29 0 Q3 -38 37 0 Q6 34 -29 0Z';
    line(fish, paper, 7);
    fill(fish, '#ffbd71');
    line('M3 -15 Q-5 -2 2 15 M-12 -9 l-2 5 M-10 5 l-2 4', paper, 3);
    dot(19, -3, 3, ink);
    dot(48, -10, 4);
    dot(53, -24, 2.5);
  });
  glint(w - 59, h * 0.43, lemon, 0.83);
  glint(w - 88, h * 0.45, paper, 0.56);
  glint(46, h * 0.64, lemon);
  at(w - 93, h - 54, -0.15, () => {
    // The kitten leans out from below the photo, paws folded over the edge.
    const head =
      'M-63 -16 L-53 -69 Q-51 -77 -43 -71 L-20 -49 Q-4 -54 18 -49 L45 -68 Q53 -73 54 -63 L61 -17 C80 27 49 51 0 50 C-43 50 -80 32 -63 -16Z';
    fill('M-56 28 Q-65 45 -58 87 L63 87 Q66 48 52 30', '#ffb159');
    line(head, paper, 9);
    fill(head, '#ffb159');
    fill('M-64 10 Q-25 13 0 -15 Q26 13 64 9 Q63 49 0 49 Q-59 48 -64 10');
    fill('M-48 -57 L-33 -43 L-52 -34 Z M33 -44 L47 -55 L50 -34Z', '#ff937c');
    line('M-11 -47 l4 12 M3 -48 v14 M17 -45 l-2 10', '#d87a38', 6);
    line('M-33 0 Q-26 -12 -20 -1 M18 -2 Q24 -14 32 -1 M0 10 Q-4 21 -12 13 M0 10 Q6 22 13 12', ink);
    fill('M-6 6 Q0 2 6 6 L0 12Z', ink);
    dot(-34, 12, 8, '#ffaea7', 4);
    dot(32, 12, 8, '#ffaea7', 4);
    line('M-49 6 l-30 -6 M-49 15 l-27 5 M48 5 l28 -8 M48 14 l26 5', ink, 3);
    for (const x of [-37, 37]) {
      dot(x, 51, 21, ink, 19);
      dot(x, 52, 18, paper, 17);
      line('M' + (x - 5) + ' 38 v8 m10 -8 v7', ink, 2.8);
    }
  });
  at(69, h - 82, 0.28, () => {
    line('M9 20 C31 42 80 21 93 51 M-19 -42 l-7 -12 M-32 -34 l-13 -5 M-37 -22 h-12');
    dot(0, 0, 33, paper);
    dot(0, 0, 29, '#fb6b85');
    line('M-28 -5 Q-14 -21 18 -21 M-27 5 Q-11 -15 26 -12 M-14 -7 Q8 1 13 25 M-22 0 Q-4 7 3 28 M-17 21 L-7 11 M16 4 L26 -3', '#ffcfdb', 3);
  });
});

const party = stamp(({ w, h, at, fill, line, dot, glint }) => {
  const colors = [coral, lemon, mint, lilac, paper];
  // A fixed spacing keeps the flags small on very wide crops.
  const count = Math.min(80, Math.max(9, Math.round(w / 54)));
  const gap = Math.min(54, w / count);
  // Lift the bunting above the centre when a landscape crop cuts into the hairline.
  const arc = w > h ? -32 : 102;
  line('M0 11 Q' + w / 2 + ' ' + (11 + arc / 2) + ' ' + w + ' 11', paper, 3);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    if (w > h && Math.abs(t - 0.5) < 0.23) continue;
    at(
      t * w,
      11 + arc * t * (1 - t),
      Math.atan((arc * (1 - 2 * t)) / w),
      () => {
        fill('M-21 0 H21 L1 37Z', colors[i % 5]);
        if (i % 2 === 0) line('M-15 8 H15', paper, 3);
      },
      (gap / 54) * (w > h ? 0.75 : 1)
    );
  }
  at(65, h - 72, 0.11, () => {
    const cone = 'M-38 48 L-20 -34 Q23 -25 34 13Z';
    line(cone, paper, 8);
    fill(cone, lemon);
    fill('M-26 -7 L-21 -28 Q11 -13 26 17 L9 26 Q-5 2 -26 -7 M-31 14 L-35 32 L-24 41 L-7 33 Q-15 21 -31 14', coral);
    dot(7, -10, 35, '#c4467c', 9, 0.71);
    line('M5 -8 C15 -57 83 -80 76 -51 C68 -15 4 -65 60 -103', lemon, 6);
    line('M10 -8 Q31 -31 72 -19 T123 -37', mint, 6);
    line('M-6 -23 Q-9 -41 -18 -58 M23 -22 l20 -16');
  });
  at(w - 64, 143, 0.3, () => {
    line('M-40 -35 C10 -28 24 0 -1 3 C-45 7 0 -37 27 -1 C54 36 -16 38 -4 75', coral, 7);
    line('M-29 25 l-8 12 M-15 30 l-1 14 M-42 14 l-12 7');
  });
  glint(50, 162, lemon, 1.3);
  glint(79, 132, paper, 0.78);
  glint(w - 64, h - 116, lemon, 1.25);
  glint(w - 105, h - 93, paper, 0.67);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = 22 + ((i * 41 + (side + 1) * 18) % 72);
      const y = 89 + ((i + 0.5) / 10) * (h - (side === 1 ? 120 : 293));
      if (side === 1 && y < 225 && x > 32) continue;
      at(side === 1 ? w - x : x, y, (i - 3) * 0.74, () => {
        const color = colors[(i + 3 + side) % 5];
        if (i % 3) fill('M-5 -9 L4 -8 L6 8 L-4 9Z', color);
        else dot(0, 0, 5, color);
      });
    }
  }
});

const film = stamp(({ ctx, w, h, at, line, fill, dot }) => {
  // Edge light leaks and perforations are part of the printed negative.
  for (const [x, y, color] of [
    [0, h * 0.8, '#ff4b264f'],
    [w, h * 0.1, '#ff9c4160']
  ] as const) {
    const leak = ctx.createRadialGradient(x, y, 0, x, y, 200);
    leak.addColorStop(0, color);
    leak.addColorStop(1, 'rgba(255,113,10,0)');
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, w, h);
  }
  const black = '#221d1a',
    orange = '#ffc171';
  const pitch = h / Math.min(120, Math.round(h / 33));
  for (const x of [0, w - 23]) {
    ctx.fillStyle = black;
    ctx.fillRect(x, 0, 23, h);
    ctx.fillStyle = '#fff4d8';
    for (let y = pitch / 2; y < h; y += pitch) {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + 5.5, y - 7, 12, 14, 2);
      else ctx.rect(x + 5.5, y - 7, 12, 14);
      ctx.fill();
    }
  }
  at(46, 46, 0, () => line('M0 26 V0 H26', paper, 3));
  at(w - 46, 46, Math.PI / 2, () => line('M0 26 V0 H26', paper, 3));
  at(w - 46, h - 46, Math.PI, () => line('M0 26 V0 H26', paper, 3));
  at(46, h - 46, -Math.PI / 2, () => line('M0 26 V0 H26', paper, 3));
  ctx.fillStyle = black;
  ctx.fillRect(23, 0, w - 46, 19);
  ctx.fillRect(23, h - 19, w - 46, 19);
  // Vector frame numbers stay identical across platforms and image exports.
  for (const y of [9, h - 10]) {
    at(w - 100, y, 0, () => {
      fill('M0 -5 L11 0 L0 5Z', orange);
      line('M20 -5 H26 V0 H20 V5 H26 M34 -5 L30 1 H38 M36 -4 V5', orange, 1.65);
    });
    at(59, y, 0, () => {
      for (let x = 0; x < 38; x += 5) line('M' + x + ' -4 v8', orange, x % 3 === 0 ? 3 : 1.5);
      dot(51, 0, 3, orange);
    });
  }
});

export const stamps = [
  { id: 'summer', name: '夏日', draw: summer },
  { id: 'cosmic', name: '星球', draw: cosmic },
  { id: 'love', name: '心动', draw: love },
  { id: 'cat', name: '猫咪', draw: cat },
  { id: 'party', name: '彩带', draw: party },
  { id: 'film', name: '胶片', draw: film }
] as const;
export type StampId = (typeof stamps)[number]['id'];
