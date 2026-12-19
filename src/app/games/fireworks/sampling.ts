import { PARTICLE_LIMIT } from './particlesCodec';

type Landmark = { x: number; y: number };
type Source = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  faces?: Landmark[][];
  confidence?: Float32Array;
  mask?: Uint8Array;
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (v: number) => v * v * (3 - 2 * v);

function faceRegion(face: Landmark[], w: number, h: number) {
  const x = (i: number) => face[i].x * w;
  const y = (i: number) => face[i].y * h;
  return {
    x: (x(234) + x(454)) / 2,
    y: (y(10) + y(152)) / 2,
    rx: Math.max(2, Math.hypot(x(234) - x(454), y(234) - y(454)) * 0.61),
    ry: Math.max(2, Math.hypot(x(10) - x(152), y(10) - y(152)) * 0.62),
    features: [33, 133, 362, 263, 1, 13].map((i) => [x(i), y(i)])
  };
}
type Region = ReturnType<typeof faceRegion>;

// Keep connected subjects containing facial landmarks. Without landmarks,
// use the largest confident component (e.g. a profile or a back view).
function people(source: Source, regions: Region[]) {
  const { width: w, height: h, confidence, mask } = source;
  const alpha = confidence ?? mask;
  if (!alpha || alpha.length !== w * h) return;
  const labels = new Int32Array(alpha.length);
  const queue = new Int32Array(alpha.length);
  let id = 0, largest = 0, largestSize = 0;
  for (let start = 0; start < alpha.length; start++) {
    if (labels[start] || alpha[start] < 0.86) continue;
    labels[start] = ++id;
    queue[0] = start;
    let count = 1, strong = 0;
    for (let q = 0; q < count; q++) {
      const i = queue[q], x = i % w;
      if (alpha[i] >= 0.86) strong++;
      for (let direction = 0; direction < 4; direction++) {
        if ((!x && direction === 0) || (x === w - 1 && direction === 1)) continue;
        const j = i + (direction === 0 ? -1 : direction === 1 ? 1 : direction === 2 ? -w : w);
        if (j >= 0 && j < alpha.length && !labels[j] && alpha[j] >= 0.56) {
          labels[j] = id;
          queue[count++] = j;
        }
      }
    }
    if (strong > largestSize) {
      largest = id;
      largestSize = strong;
    }
  }
  if (largestSize < alpha.length * (regions.length ? 0.004 : 0.026) || largestSize > alpha.length * 0.96) return;
  const keep = new Set<number>();
  for (const region of regions) {
    for (const [x, y] of region.features) {
      const label = labels[Math.floor(y) * w + Math.floor(x)];
      if (label) keep.add(label);
    }
  }
  if (!regions.length) keep.add(largest);
  if (!keep.size) return;
  const result = new Uint8Array(labels.length);
  for (let i = 0; i < result.length; i++) {
    if (labels[i] && keep.has(labels[i]) && source.data[i * 4 + 3] > 100) result[i] = 1;
  }
  return result;
}

// Stickers and flat backdrops can have an exact cutout even without a model.
// A busy border has no single trustworthy background colour.
function cutout({ width: w, height: h, data }: Source) {
  const border: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) border.push(i * 4);
  }
  const mask = new Uint8Array(w * h);
  if (border.filter((i) => data[i + 3] < 32).length > border.length * 0.4) {
    for (let i = 0; i < mask.length; i++) mask[i] = Number(data[i * 4 + 3] > 100);
    return mask;
  }
  const [r, g, b] = [0, 1, 2].map((c) => border.map((i) => data[i + c]).sort((a, b) => a - b)[border.length >> 1]);
  const foreground = (p: number) => (data[p] - r) ** 2 + (data[p + 1] - g) ** 2 + (data[p + 2] - b) ** 2 > 22 ** 2;
  if (border.filter(foreground).length > border.length * 0.26) return;
  for (let i = 0; i < mask.length; i++) mask[i] = Number(foreground(i * 4));
  return mask;
}

// Build summed-area tables once. Outside the silhouette, even very bright
// background pixels must contribute nothing to local exposure or edge detail.
function exposure({ width: w, height: h, data }: Source, mask?: Uint8Array) {
  const stride = w + 1, histogram = new Uint32Array(256);
  const light = new Uint8Array(w * h);
  const sum = new Uint32Array(stride * (h + 1)), coverage = new Uint32Array(sum.length);
  let left = w, right = 0, top = h, bottom = 0;
  for (let y = 0; y < h; y++) {
    let row = 0, occupied = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, p = i * 4, k = (y + 1) * stride + x + 1;
      if (!mask || mask[i]) {
        light[i] = Math.round(0.255 * data[p] + 0.65 * data[p + 1] + 0.095 * data[p + 2]);
        histogram[light[i]]++;
        row += light[i];
        occupied++;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
      sum[k] = sum[k - stride] + row;
      coverage[k] = coverage[k - stride] + occupied;
    }
  }
  const count = coverage[coverage.length - 1];
  function percentile(fraction: number) {
    let remaining = count * fraction;
    for (let i = 0; i < 256; i++) if ((remaining -= histogram[i]) <= 0) return i;
    return 255;
  }
  function area(table: Uint32Array, x: number, y: number, r: number) {
    const a = Math.max(0, x - r), b = Math.min(w, x + r + 1);
    const c = Math.max(0, y - r) * stride, d = Math.min(h, y + r + 1) * stride;
    return table[d + b] - table[d + a] - table[c + b] + table[c + a];
  }
  const low = percentile(0.026), high = percentile(0.976);
  return { light, sum, coverage, area, left, top, right, bottom, count, centre: (low + high) / 2, span: Math.max(72, high - low) };
}

function buildParticles(photo: Source, regions: Region[], person?: Uint8Array) {
  const { width: w, height: h } = photo;
  const mask = person ?? cutout(photo);
  const { light, sum, coverage, area, left, top, right, bottom, count, centre, span } = exposure(photo, mask);
  if (!count) return;
  let side = Math.max(w, h), cx = w / 2, cy = h / 2;
  if (person) {
    side = Math.max(right - left + 1, bottom - top + 1) * 1.065;
    cx = (left + right + 1) / 2;
    cy = (top + bottom + 1) / 2;
  } else if (regions.length) {
    const x0 = Math.max(0, Math.min(...regions.map((r) => r.x - 2.15 * r.rx)));
    const x1 = Math.min(w, Math.max(...regions.map((r) => r.x + 2.15 * r.rx)));
    const y0 = Math.max(0, Math.min(...regions.map((r) => r.y - 1.47 * r.ry)));
    const y1 = Math.min(h, Math.max(...regions.map((r) => r.y + 4.28 * r.ry)));
    side = Math.max(x1 - x0, y1 - y0) * 1.065;
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2;
  }
  const small = Math.max(1, Math.round(side / 150)), large = Math.max(5, Math.round(side / 31));

  // Each candidate gets a fixed, light-weighted priority. Changing the slider
  // reveals a longer prefix of this same field, without moving existing dots.
  const steps = 369;
  const priorities = new Float32Array(steps * steps);
  const retention = new Uint8Array(priorities.length);
  const candidates = new Float32Array(5 * priorities.length);
  const order: number[] = [];
  let seed = 1297557;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < steps; row++) {
    for (let col = 0; col < steps; col++) {
      const u = (col + 0.09 + 0.82 * rand()) / steps - 0.5;
      const v = (row + 0.09 + 0.82 * rand()) / steps - 0.5;
      const x = Math.floor(cx + u * side), y = Math.floor(cy + v * side), i = y * w + x;
      const chance = rand(), heat = rand(), phase = rand();
      if (x < 0 || y < 0 || x >= w || y >= h || (mask && !mask[i])) continue;
      let face = 0, features = 0, focus = 0;
      for (const region of regions) {
        const dx = (x - region.x) / region.rx, dy = (y - region.y) / region.ry;
        const d = dx * dx + dy * dy;
        if (!person) {
          // A face without a reliable body mask still gives a conservative
          // head/shoulder envelope. Don't fill the rest of the photograph.
          const head = (dx / 1.24) ** 2 + ((dy + 0.16) / 1.31) ** 2;
          const torso = (dx / 2.15) ** 2 + ((dy - 2.45) / 1.83) ** 2;
          focus = Math.max(focus, smooth(clamp((1 - Math.min(head, torso)) * 2)));
        }
        if (d > 1.4) continue;
        face = Math.max(face, clamp((1.32 - d) * 1.9));
        for (const [px, py] of region.features) {
          const distance = ((x - px) / (0.29 * region.rx)) ** 2 + ((y - py) / (0.185 * region.ry)) ** 2;
          features = Math.max(features, clamp(1 - distance * 0.48));
        }
      }
      const emphasis = face * 0.69 + features * 0.31;
      const localCount = area(coverage, x, y, small);
      const fine = light[i] - area(sum, x, y, small) / localCount;
      const coarse = light[i] - area(sum, x, y, large) / area(coverage, x, y, large);
      const edge = mask ? clamp((1 - localCount / (2 * small + 1) ** 2) * 1.75) : 0;
      let tone = 0.5 + (light[i] - centre + fine * (0.51 + 0.46 * features) + coarse * (0.6 + 0.32 * face)) / span;
      if (regions.length) tone *= 1 - 0.32 * (1 - face) * clamp((y - cy) / side * 2 + 0.55);
      tone = clamp(Math.max(tone, edge * 0.38, fine / span * 0.34));
      if (mask && !face) tone = 0.082 + 0.918 * tone;

      // Taper density as well as brightness so even a dense, white shirt
      // crossing the cropped edge cannot leave a straight row of particles.
      const margin = Math.min(x, w - 1 - x, y, h - 1 - y) / Math.min(w, h);
      let fade = smooth(clamp((margin - 0.009) / (0.102 - face * 0.06)));
      fade *= smooth(clamp((h - 1 - y) / side / 0.17));
      if (!person && regions.length) fade *= focus;
      else if (!mask) {
        const radius = (x * 2 / w - 1) ** 2 + (y * 2 / h - 1) ** 2;
        fade *= smooth(clamp((0.95 - radius) * 2.3)) * clamp((Math.abs(coarse) + Math.abs(fine)) / span * 4.5);
      }
      const weight = (0.22 + 0.57 * tone + 0.74 * emphasis + 0.31 * edge) * fade;
      if (chance >= weight * 0.75) continue;
      const n = order.length;
      const rank = chance / weight;
      // Keep the silhouette and feature centres intact. Thin broad, bright
      // areas more than folds or hair, especially when landmarks are reliable.
      const core = clamp(Math.max(edge * 3.5, face * 0.68 + features, features * 3));
      const texture = clamp((Math.abs(coarse) + Math.abs(fine)) / span * 2.5);
      const fill = (regions.length ? 0.43 : 0.58) + 0.17 * texture;
      retention[n] = Math.round(255 * (fill + (1 - fill) * core));
      // Reserve more of the sparsest setting for eyes, brows and lips.
      priorities[n] = rank * (1 - 0.6 * emphasis * clamp(1 - rank / 0.5));
      order.push(n);
      candidates[n * 5] = u;
      candidates[n * 5 + 1] = v;
      candidates[n * 5 + 2] = (0.084 + 0.92 * Math.pow(tone, 1.46)) * (0.74 + 0.5 * heat) * (1.05 - 0.14 * face) * Math.sqrt(fade);
      candidates[n * 5 + 3] = phase;
      candidates[n * 5 + 4] = emphasis;
    }
  }
  if (order.length < 20) return;
  order.sort((a, b) => priorities[a] - priorities[b]);
  // Thin only after applying the cap. Otherwise lower-ranked fill would
  // replace every removed point in dense photos. Map each original slider
  // prefix to its retained length so protected stars never move or disappear.
  const limit = Math.min(PARTICLE_LIMIT, order.length);
  const retained = new Uint16Array(limit + 1);
  const points = new Float32Array(5 * limit);
  let kept = 0;
  for (let i = 0; i < limit; i++) {
    const index = order[i];
    if (rand() * 255 < retention[index]) {
      for (let j = 0; j < 5; j++) points[5 * kept + j] = candidates[5 * index + j];
      kept++;
    }
    retained[i + 1] = kept;
  }
  return { points, retained, limit };
}

export function prepareSampling(source: Source) {
  const regions = (source.faces ?? []).filter((f) => f.length >= 468).map((face) => faceRegion(face, source.width, source.height));
  const person = people(source, regions);
  const field = buildParticles(source, regions, person);
  return {
    detected: !!person || regions.length > 0,
    sample(detail: number) {
      if (!field) return new Float32Array();
      const q = clamp(detail / 100);
      const density = 0.25 + 0.75 * q * (1.82 - 0.82 * q);
      return field.points.subarray(0, 5 * field.retained[Math.round(field.limit * density)]);
    }
  };
}
