// Hand-drawn stamp, in artwork coordinates. A vector path keeps the lettering
// identical in the editor, thumbnails and saved photos without a webfont.
export function summer(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const white = '#fffef7',
    yellow = '#ffe341',
    ink = '#562f1b';
  function path(d: string, color = white, weight = 4) {
    ctx.lineWidth = weight || 1;
    const p = new Path2D(d);
    if (weight) {
      ctx.strokeStyle = color;
      ctx.stroke(p);
    } else {
      ctx.fillStyle = color;
      ctx.fill(p);
    }
  }
  function place(x: number, y: number, angle: number, draw: () => void) {
    ctx.save();
    ctx.translate((width * x) / 500, (height * y) / 667);
    const scale = Math.min(width / 500, height / 520);
    ctx.scale(scale, scale);
    ctx.rotate(angle);
    draw();
    ctx.restore();
  }
  function star(x: number, y: number, size: number, color: string) {
    place(x, y, 0.12, () => {
      ctx.scale(size, size);
      path('M0 -26 Q2 -4 18 0 Q3 2 0 27 Q-3 4 -18 0 Q-2 -3 0 -26Z', color, 0);
    });
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  place(29, 77, -0.153, () => {
    path('M42 36 Q93 26 195 40 Q205 42 188 42 Q110 36 42 42 Q21 43 42 36', yellow, 0);
    path('M77 47 Q103 42 144 46', yellow, 2.8);
    path('M52 -11 C69 -42 21 -22 14 -11 C3 4 58 -5 48 15 C41 30 -2 34 1 22 C2 17 8 15 16 14', white, 6.5);
    path('M67 1 Q49 35 67 21 Q72 17 83 1 C74 20 72 34 92 12', white, 5.8);
    path('M96 1 L87 24 C102 0 118 -12 106 20 C119 4 135 -9 123 17 Q119 31 137 14', white, 5.8);
    path('M142 0 L133 24 C148 -1 163 -11 151 21 C166 1 179 -7 169 16 Q163 31 183 13', white, 5.8);
    path('M181 15 C211 9 201 -12 186 6 C170 27 192 33 212 9 M217 2 L209 24 Q226 -4 234 3', white, 5.8);
    path('M245 -5 l9 -9 M250 4 l14 -2 M238 -12 l4 -12', white, 3.8);
  });
  place(408, 119, 0.23, () => {
    path('M-29 3 C-30 -38 24 -39 29 -4 C35 35 -25 39 -29 3', yellow, 0);
    path('M-8 -9 l0 6 M8 -10 l0 6 M-13 6 Q0 22 13 5', ink, 3.6);
    path(
      'M-5 -40 L-6 -56 M16 -36 l6 -12 M32 -24 l13 -8 M39 -4 l16 -1 M36 15 l12 6 M23 32 l7 14 M5 40 l2 12 M-15 37 l-5 13 M-32 25 l-12 9 M-39 6 l-14 2 M-37 -14 l-12 -4 M-26 -31 l-8 -12',
      yellow,
      5
    );
  });
  star(64, 227, 1.07, yellow);
  star(90, 199, 0.56, white);
  star(399, 314, 0.83, white);
  star(426, 288, 0.56, yellow);
  place(39, 381, -0.25, () => {
    path('M4 -3 C-17 -39 21 -38 20 -17 C41 -42 62 -6 22 11 L9 16 Z', white, 4.8);
  });
  place(409, 443, -0.14, () => {
    ctx.setLineDash([7, 9]);
    path('M-184 194 C-129 184 -87 106 -61 95 C-22 79 -29 136 -62 129 C-109 119 -58 60 -23 33', white, 3.6);
    ctx.setLineDash([]);
    path('M-44 6 L51 -25 L12 45 L-7 24 L-25 33 L-19 16 Z', white, 0);
    path('M-17 16 L36 -14 L-7 22 L-21 30', '#75c9f7', 0);
    path('M-31 -7 L-43 -10 M-15 -15 l-10 -12', yellow, 4.6);
  });
  ctx.restore();
}
