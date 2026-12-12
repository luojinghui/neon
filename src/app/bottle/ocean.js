// Static illustrated background. Repaint on resize, lighting change and cast only.
export function paintOcean(v, day, lock) {
  const w = v.clientWidth,
    h = v.clientHeight,
    d = Math.min(devicePixelRatio, 2),
    H = h * 0.455,
    M = Math.min(h, w * 1.6),
    k = M / 820;
  v.width = w * d;
  v.height = h * d;
  const c = v.getContext('2d');
  if (!c) return;
  c.scale(d, d);
  let seed = 314;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function grad(y, Y, ...st) {
    let g = c.createLinearGradient(0, y, 0, Y);
    st.forEach((x, i) => g.addColorStop(i / (st.length - 1), x));
    return g;
  }
  function glow(x, y, R, col, sy = 1) {
    c.save();
    c.translate(x, y);
    c.scale(1, sy);
    let g = c.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, col);
    g.addColorStop(1, col.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
  }
  function disc(x, y, R, col, ry = R) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, R, ry, 0, 0, Math.PI * 2);
    c.fill();
  }
  const rect = (col, ...p) => {
    c.fillStyle = col;
    c.fillRect(...p);
  };
  // Fog, solar bloom and distant ridges.
  const sx = w * 0.706,
    sy = H * 0.787,
    sr = 24 * k;
  rect(day ? grad(0, H, '#93b9d0', '#bcd5e2', '#dce7e9', '#faede1', '#ffddbf') : grad(0, H, '#11223e', '#2c4869', '#526987', '#7589a4', '#d3b0af'), 0, 0, w, H + 1);
  glow(sx, H, w * 0.56, day ? '#ffd3aecc' : '#dfada250', 0.45);
  glow(sx, sy, 210 * k, day ? '#ffedd2f0' : '#ffeac266');
  glow(sx, sy, 68 * k, '#fff6dedd');
  disc(sx, sy, sr, '#fffcef');
  glow(w * 0.2, H * 0.7, w * 0.5, day ? '#edf9ff4a' : '#91c1dc1a', 0.36);
  if (!day) for (let i = 0; i < w / 13; i++) disc(w * r(), H * 0.73 * r(), 0.3 + r() * 0.62, '#f7fafc99');
  for (let side of [0, 1]) {
    c.save();
    if (side) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    for (let j = 0; j < 4; j++) {
      let L = w * ([0.57, 0.426, 0.326, 0.245][j] - (side ? 0.097 : 0)),
        amp = (0.047 + j * 0.033) * H * (side ? 0.73 : 1),
        p = r() * 5;
      c.fillStyle = day ? ['#9eb2bf40', '#8fa7b45c', '#7796a863', '#52758b70'][j] : ['#414f7233', '#354c6877', '#233d5677', '#1b354ea0'][j];
      c.beginPath();
      c.moveTo(0, H);
      for (let i = 0; i <= 500; i++) {
        let t = i / 500,
          yy = amp * (1 - t) ** 1.15 * (0.84 + 0.18 * Math.sin(t * 8 + p) + 0.1 * Math.sin(t * 19 + p) + 0.034 * Math.sin(t * 48) + 0.02 * Math.sin(t * 98) + r() * 0.015);
        c.lineTo(t * L, H - yy);
      }
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  rect(grad(H - h * 0.064, H, day ? '#fff0df00' : '#e5d8eb00', day ? '#ffefdfbe' : '#becddd63'), 0, H - h * 0.064, w, h * 0.064);
  for (let [x, y, z, angle] of [
    [0.272, 0.316, 1.1, -0.1],
    [0.318, 0.295, 0.68, 0.23],
    [0.234, 0.342, 0.52, -0.24]
  ]) {
    c.save();
    c.translate((x - (w < 650 ? 0.092 : 0)) * w, y * h);
    c.rotate(angle);
    c.scale(k * z, k * z);
    c.fillStyle = day ? '#49657aa8' : '#efeff8bf';
    c.beginPath();
    c.moveTo(-15, -4);
    c.quadraticCurveTo(-4, -4, 0, 0);
    c.quadraticCurveTo(6, -6, 16, -5);
    c.quadraticCurveTo(5, -3, 0, 3);
    c.quadraticCurveTo(-5, -2, -15, -4);
    c.fill();
    c.restore();
  }
  rect(day ? grad(H, h, '#f7e4d7', '#c2d9de', '#93bbc8', '#628fa5', '#385c73') : grad(H, h, '#909bb2', '#526e8b', '#354e71', '#233c5b', '#132742'), 0, H, w, h - H);
  glow(sx, H, 0.19 * w, day ? '#ffe9cfdf' : '#ffe6c96c', (1.4 * h) / w);
  // Soft horizontal reflections. The seeded noise stays fixed as the bottle moves.
  for (let i = 0; i < (w * h) / 170; i++) {
    let t = r() ** 1.7,
      y = H + t * (h - H),
      x = r() * w,
      L = (6 + r() ** 2 * 94) * k * (0.4 + t * 1.8),
      hh = (0.16 + t * t * 2.9) * r() + 0.22;
    let col = r() < 0.51 ? '#173f59' : '#fffaf0';
    c.globalAlpha = 0.02 + r() * 0.064;
    let g = c.createLinearGradient(x - L, y, x + L, y);
    g.addColorStop(0, col + '00');
    g.addColorStop(0.5, col);
    g.addColorStop(1, col + '00');
    disc(x, y, L, g, hh);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 380; i++) {
    let t = r() ** 1.7,
      dx = (r() + r() + r() - 1.5) * (0.028 + t * 0.08) * M,
      x = sx + dx,
      y = H + t * 0.32 * h;
    c.globalAlpha = 0.74 * (1 - t) * r();
    disc(x, y, (0.8 + r() * 13) * k, '#fffdf5', 0.3 + r() * 0.9);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 13; i++) {
    let t = r() * 0.23;
    glow(sx + (r() - 0.5) * M * t * 0.84, H + t * h, k * (3 + r() * 5), '#fff8dd99');
  }
  if (!lock) {
    const mid = 0.617 * h;
    glow(w * 0.5, mid, M * 0.18, day ? '#537f8f76' : '#192d4d9e', 0.108);
    glow(w * 0.5 - M * 0.036, mid, M * 0.085, '#2b536391', 0.1);
    for (let [i, width, op] of [
      [0, 0.135, 0.64],
      [1, 0.2, 0.38]
    ]) {
      let x = w * 0.5 - M * 0.02;
      c.save();
      c.translate(x, mid);
      c.scale(1, 0.098);
      let R = M * width;
      c.lineWidth = 2.2;
      c.strokeStyle = 'rgba(255,255,250,' + op + ')';
      c.beginPath();
      c.ellipse(0, 0, R, R, 0, -0.88, 4.5);
      c.stroke();
      c.restore();
    }
  }
  if (day) rect(grad(0.71 * h, h, '#12324b00', '#16395548', '#183e4f16'), 0, 0.71 * h, w, 0.29 * h);
  let b = c.getImageData(0, 0, v.width, v.height),
    p = b.data;
  for (let i = 0; i < p.length; i += 4) {
    let g = (r() + r() - 1) * 5;
    p[i] += g;
    p[i + 1] += g;
    p[i + 2] += g;
  }
  c.putImageData(b, 0, 0);
}
