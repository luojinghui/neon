import { tau, clamp, ease, seeded, sprite } from './finaleSparks';

const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
type Vein = { x: number; y: number; ink: 'ice' | 'lilac' | 'pearl'; weight: number };
type Curve = [number, number, number, number, number, number];

function buildShapes() {
  const random = seeded(462379);
  const scatter = () => random() + random() - 1;
  const cloud = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      u: (i + random()) / n,
      size: 0.7 + random() ** 2 * 0.77,
      shine: random(),
      x: scatter(),
      y: scatter(),
      phase: tau * random(),
      delay: random() * 0.23,
      wind: scatter(),
      burn: random(),
      hot: i % 17 === 0
    }));

  const inks = {
    ice: sprite('#87eaff', 24),
    lilac: sprite('#bf98ff', 24),
    rose: sprite('#ff78a1', 24),
    amber: sprite('#ffbb53', 24),
    pearl: sprite('#ffe3ba', 24),
    silver: sprite('#c7dfff', 24),
    flare: sprite('#fff0d8', 24, true)
  };
  // A monarch-like wing has two distinct lobes. Sample cubic segments by
  // length so the gently scalloped edge and fine veins share a grain size.
  const wing: Vein[] = [];
  function edge(start: [number, number], curves: Curve[], step: number, ink: Vein['ink'], weight: number) {
    let [a, b] = start;
    for (const [x1, y1, x2, y2, x3, y3] of curves) {
      let previousX = a,
        previousY = b,
        distance = 0;
      for (let i = 1; i <= 120; i++) {
        const u = i / 120,
          v = 1 - u;
        const x = a * v ** 3 + 3 * x1 * v * v * u + 3 * x2 * v * u * u + x3 * u ** 3;
        const y = b * v ** 3 + 3 * y1 * v * v * u + 3 * y2 * v * u * u + y3 * u ** 3;
        distance += Math.hypot(x - previousX, y - previousY);
        previousX = x;
        previousY = y;
        if (distance < step) continue;
        distance -= step;
        wing.push({ x, y, ink, weight });
      }
      a = x3;
      b = y3;
    }
  }
  edge(
    [0.016, -0.075],
    [
      [0.2, -0.48, 0.7, -0.78, 0.965, -0.796],
      [1.027, -0.77, 0.984, -0.55, 0.934, -0.44],
      [0.93, -0.33, 0.89, -0.27, 0.834, -0.239],
      [0.86, -0.13, 0.78, -0.076, 0.69, -0.03],
      [0.58, 0.031, 0.2, 0.05, 0.026, 0.002]
    ],
    0.017,
    'ice',
    0.97
  );
  edge(
    [0.04, 0.016],
    [
      [0.37, -0.018, 0.69, 0.026, 0.724, 0.192],
      [0.76, 0.292, 0.705, 0.385, 0.627, 0.407],
      [0.655, 0.495, 0.571, 0.588, 0.515, 0.557],
      [0.47, 0.672, 0.369, 0.65, 0.332, 0.613],
      [0.226, 0.67, 0.108, 0.454, 0.04, 0.016]
    ],
    0.017,
    'lilac',
    1.02
  );
  edge(
    [0.04, -0.056],
    [
      [0.33, -0.2, 0.56, -0.61, 0.91, -0.727],
      [0.852, -0.42, 0.58, -0.14, 0.04, -0.056]
    ],
    0.022,
    'lilac',
    0.84
  );
  edge([0.044, -0.01], [[0.28, -0.012, 0.58, -0.06, 0.823, -0.224]], 0.024, 'lilac', 0.66);
  edge(
    [0.05, 0.025],
    [
      [0.38, 0.07, 0.61, 0.31, 0.502, 0.49],
      [0.26, 0.502, 0.26, 0.241, 0.05, 0.025]
    ],
    0.02,
    'ice',
    0.84
  );
  edge([0.028, 0.049], [[0.062, 0.34, 0.193, 0.499, 0.316, 0.574]], 0.02, 'lilac', 0.68);
  edge([0.008, -0.118], [[0.02, -0.282, 0.142, -0.407, 0.183, -0.344]], 0.02, 'pearl', 0.69);
  for (const [cx, cy, rx, ry] of [
    [0.632, -0.436, 0.053, 0.076],
    [0.351, 0.294, 0.057, 0.084]
  ]) {
    for (let i = 0; i < 22; i++) {
      const a = (i * tau) / 22;
      wing.push({
        x: cx + rx * Math.cos(a) + 0.024 * Math.sin(a),
        y: cy + ry * Math.sin(a),
        ink: 'pearl',
        weight: 0.88
      });
    }
  }
  const veins = cloud(wing.length);
  const dust = cloud(132);
  const petals = cloud(8 * 58);
  const core = cloud(126);
  const bands = cloud(402);

  return { wing, veins, dust, petals, core, bands, inks };
}
type Shapes = ReturnType<typeof buildShapes>;
type Spark = Shapes['veins'][number];
let shapes: Shapes | undefined;
let pigment: { color: string; canvas: HTMLCanvasElement } | undefined;

export function drawShapes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  style: 'butterfly' | 'flower' | 'rings',
  color: string,
  soft: boolean
) {
  const { wing, veins, dust, petals, core, bands, inks } = (shapes ??= buildShapes());
  if (pigment?.color !== color) pigment = { color, canvas: sprite(color, 24) };
  const tint = pigment.canvas;
  const r = Math.min(0.39 * w, 0.195 * h),
    size = Math.min(1.75, Math.max(0.38, r / 147));
  const x0 = w * 0.5,
    y0 = h * 0.3,
    gain = ctx.globalAlpha * ease(t / 0.43) * ease((7.8 - t) / 0.92) * (soft ? 0.88 : 1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  function spot(ink: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number) {
    const power = gain * alpha * ease((1.18 - y) / 0.22);
    if (power < 0.008) return;
    ctx.globalAlpha = Math.min(1, power);
    const d = radius * size;
    ctx.drawImage(ink, x0 + r * x - d, y0 + r * y - d, 2 * d, 2 * d);
  }
  // Each spark coasts out from the break and sheds a separate, ballistic
  // cinder. Lower lobes and outer petals cool before the centre.
  function mote(
    p: Spark,
    ink: HTMLCanvasElement,
    x: number,
    y: number,
    power: number,
    delay = 0,
    glint = 0,
    scale = 1
  ) {
    const age = t - delay - p.delay;
    if (age <= 0) return;
    const flight = out(age / (0.94 + p.burn * 0.44));
    const drop = Math.max(0, t - (5.96 + 0.65 * p.burn - 0.46 * y - 0.22 * Math.abs(x)));
    const a =
      power * ease(age / 0.65) * ease(1 - drop / 1.36) * (soft ? 1 : 0.914 + 0.086 * Math.sin(p.phase + 2.8 * t));
    if (a < 0.012) return;
    x = x * flight + drop * (0.14 * p.wind + 0.072 * drop);
    y = y * flight + drop * drop * (0.21 + 0.29 * p.shine);
    spot(drop > 0.62 ? inks.amber : ink, x, y, 3.38 * scale * p.size, a);
    if (p.hot || glint > 0.16) {
      const pulse = p.hot ? (soft ? 0.18 : 0.75 * Math.max(0, Math.sin(t * 2.62 + p.phase)) ** 6) : 0;
      const k = pulse + glint;
      spot(inks.flare, x, y, 6 + 6 * k, a * k * 0.84);
    }
  }
  const expansion = out(t / 1.5);
  for (const p of dust) {
    const a = t * (0.13 + 0.095 * p.shine) + p.phase;
    const d = expansion * (0.72 + 0.46 * p.u);
    const x = Math.cos(a) * d,
      y = Math.sin(a) * d * 0.78 - 0.09 * (t - 2) * p.burn;
    spot(
      p.hot ? inks.flare : p.shine > 0.49 ? tint : inks.pearl,
      x,
      y,
      p.hot ? 7.5 : 2.45 * p.size,
      ease(t / 1.6) * ease((7.18 - t) / 1.75) * (0.19 + 0.31 * p.shine)
    );
  }
  if (style === 'butterfly') {
    const phase = t * 3.82 + Math.sin(t * 1.64) * 0.58;
    const height = 0.067 + 0.046 * Math.sin(t * 1.9);
    const yaw = 0.06 * Math.sin(t * 1.27);
    for (let i = 0; i < wing.length; i++) {
      const node = wing[i],
        p = veins[i],
        distance = node.x;
      const fold = (soft ? 0.09 : 0.255) * (0.5 + 0.5 * Math.cos(phase - distance * 0.87)) ** 1.8;
      const sweep = Math.max(0, 1 - Math.abs((((t - 1) * 0.53) % 1.75) - distance) / 0.1);
      for (let side = -1; side <= 1; side += 2) {
        const x = side * (distance + 0.021 * p.x) * (1 - fold) + node.y * yaw;
        const y = node.y + height - distance * fold * 0.32 + 0.021 * p.y - x * yaw;
        mote(p, inks[node.ink], x, y, node.weight, 0.29 * distance, p.shine > 0.76 ? sweep * 0.7 : 0);
        if (i % 3 === 0 && distance > 0.22) {
          mote(
            p,
            p.shine < 0.35 ? tint : inks.lilac,
            x * (0.64 + 0.3 * p.shine),
            y + 0.082 * p.wind,
            0.42,
            0.32,
            0,
            0.77
          );
        }
      }
    }
    for (let i = 0; i < 22; i++) {
      const u = i / 21;
      mote(
        core[i],
        i < 6 ? inks.pearl : inks.lilac,
        (u - 0.38) * 0.53 * yaw,
        height - 0.158 + 0.51 * u,
        1,
        0,
        0,
        1.32 - u * 0.68
      );
    }
  } else if (style === 'flower') {
    // Three offset whorls. The outside opens first in a broad arc, then
    // secondary petals uncurl into the gaps and the pollen ignites.
    for (let layer = 0; layer < 3; layer++) {
      const start = 0.23 * layer;
      const k = ease((t - start - 0.26) / 1.8);
      const reach = (1 - 0.221 * layer) * (0.59 + 0.41 * k);
      const twist = 0.128 * (t - 2) * (layer === 1 ? -0.59 : 1) + 0.29 * (1 - k);
      const n = layer === 2 ? 6 : 8;
      for (let i = 0; i < n * 58; i++) {
        const p = petals[(i + layer * 59) % petals.length];
        const u = (i % 58) / 58;
        const half = Math.sin(Math.PI * u);
        const l = half ** 0.92;
        const radius = 0.105 + reach * (0.84 * l + 0.034 * p.x);
        const curve = Math.sin(tau * u) * (0.13 + 0.21 * k) * (0.57 + 0.43 * l);
        const a = (tau * (Math.floor(i / 58) + 0.5 * (layer % 2))) / n + twist + curve + 0.023 * p.y;
        const x = radius * Math.cos(a),
          y = radius * Math.sin(a);
        const wave = soft ? 0 : Math.max(0, 1 - Math.abs(l - (t - start - 0.7) * 0.53) / 0.09);
        const ink = p.shine < 0.16 ? inks.pearl : layer === 2 ? inks.amber : layer === 1 ? tint : inks.rose;
        mote(p, ink, x, y, (0.27 + 0.68 * l) * (0.7 + 0.3 * p.shine), start + 0.35 * l, wave * 0.54, 0.99);
      }
    }
    for (const p of core) {
      const a = p.u * 2.39996 * core.length + t * 0.14,
        d = 0.19 * Math.sqrt(p.u);
      mote(p, p.hot ? inks.pearl : inks.amber, d * Math.cos(a), d * Math.sin(a), 0.84, 0.69, p.hot ? 0.25 : 0, 0.9);
    }
  } else {
    // Linked circles. The nearest band alternates at the two crossing
    // points. Each band carries its own moving bead and comet tail.
    const tilt = -0.21 + 0.07 * Math.sin(0.83 * t);
    const cs = Math.cos(tilt),
      sn = Math.sin(tilt);
    for (let side = -1; side <= 1; side += 2) {
      const lead = side * t * 1.61 + (side < 0 ? 1.3 : 2.8);
      const ink = side < 0 ? inks.amber : inks.silver;
      for (const p of bands) {
        const a = tau * p.u;
        const thickness = p.shine > 0.66 ? 0.068 : 0.023;
        const radius = 0.624 + p.x * thickness;
        const depth = side * Math.sin(a);
        const x = side * 0.418 + radius * Math.cos(a);
        const y = radius * Math.sin(a) * (0.938 + 0.035 * side * Math.sin(t));
        const gap = depth < 0 ? 0.12 + 0.88 * ease(Math.abs(x) / 0.074) : 1;
        const trail = (tau * 4 + side * (lead - a)) % tau;
        const flash = Math.max(0, 1 - trail / 1.2) ** 3;
        const alpha = gap * (0.72 + 0.11 * depth + 0.18 * p.burn + 0.38 * flash);
        mote(p, p.shine > 0.93 ? tint : ink, x * cs - y * sn, y * cs + x * sn, alpha, 0.38 * p.u, flash * 0.79, 1.06);
      }
      const x = side * 0.418 + 0.624 * Math.cos(lead),
        y = 0.624 * Math.sin(lead) * (0.938 + 0.035 * side * Math.sin(t));
      const power = ease((t - 1.21) / 0.68) * ease((5.61 - t) / 0.76);
      spot(ink, x * cs - y * sn, y * cs + x * sn, 19, power * 0.34);
      spot(inks.flare, x * cs - y * sn, y * cs + x * sn, 16, power);
    }
  }

  ctx.restore();
}
