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

// MediaPipe mesh indices. Only the lines that make a face recognisable: lids,
// brows, lips and nostrils. The oval is already covered by the face ellipse.
const contours = [
  [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 33],
  [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249, 263],
  [70, 63, 105, 66, 107],
  [46, 53, 52, 65, 55],
  [300, 293, 334, 296, 336],
  [276, 283, 282, 295, 285],
  [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61],
  [78, 81, 13, 311, 308, 402, 14, 178, 78],
  [129, 98, 97, 2, 326, 327, 358]
];

// Void filling on a torus gives an ordered dither without clumps or gaps at
// any density. White noise at the same density reads as grain on smooth skin.
const tile = 64;
let dither: Float32Array | undefined;
function blueNoise() {
  if (dither) return dither;
  const total = tile * tile, reach = 7;
  const field = new Float32Array(total);
  let state = 90187;
  for (let i = 0; i < total; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    field[i] = state / 4294967296 / 1000;
  }
  const kernel: number[] = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) kernel.push(Math.exp(-(dx * dx + dy * dy) / 7.2));
  const result = new Float32Array(total);
  for (let n = 0; n < total; n++) {
    let best = 0;
    for (let i = 1; i < total; i++) if (field[i] < field[best]) best = i;
    result[best] = (n + 0.5) / total;
    const bx = best % tile, by = (best - bx) / tile;
    for (let dy = -reach, k = 0; dy <= reach; dy++) {
      const row = ((by + dy + tile) % tile) * tile;
      for (let dx = -reach; dx <= reach; dx++) field[row + ((bx + dx + tile) % tile)] += kernel[k++];
    }
    field[best] = Infinity;
  }
  return (dither = result);
}

function faceRegion(face: Landmark[], w: number, h: number) {
  const x = (i: number) => face[i].x * w;
  const y = (i: number) => face[i].y * h;
  return {
    x: (x(234) + x(454)) / 2,
    y: (y(10) + y(152)) / 2,
    rx: Math.max(2, Math.hypot(x(234) - x(454), y(234) - y(454)) * 0.61),
    ry: Math.max(2, Math.hypot(x(10) - x(152), y(10) - y(152)) * 0.62),
    features: [33, 133, 362, 263, 1, 13].map((i) => [x(i), y(i)]),
    lines: contours.map((line) => line.map((i) => [x(i), y(i)]))
  };
}
type Region = ReturnType<typeof faceRegion>;

// Rasterize the landmark contours once instead of testing every candidate
// against every segment. Values fall smoothly from 1 on the line to 0.
function featureLines(regions: Region[], w: number, h: number) {
  const field = new Float32Array(w * h);
  for (const { lines, rx } of regions) {
    const r = Math.max(1.6, rx * 0.075);
    for (const line of lines) {
      for (let k = 1; k < line.length; k++) {
        const [ax, ay] = line[k - 1], [bx, by] = line[k];
        const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
        const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + r)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + r));
        for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= y1; y++) {
          for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= x1; x++) {
            const t = length ? clamp(((x - ax) * dx + (y - ay) * dy) / length) : 0;
            const near = smooth(clamp(1 - Math.hypot(x - ax - t * dx, y - ay - t * dy) / r));
            if (near > field[y * w + x]) field[y * w + x] = near;
          }
        }
      }
    }
  }
  return field;
}

// A chair back or a lamp often joins the body through a sliver of uncertain
// pixels. Erode to break those bridges, keep the parts that belong to a
// person, then grow back within the original mask to restore the outline.
function detach(mask: Uint8Array, w: number, h: number, regions: Region[]) {
  const r = Math.max(1, Math.round(Math.max(w, h) * 0.009));
  const stride = w + 1;
  const table = (cells: Uint8Array) => {
    const sum = new Uint32Array(stride * (h + 1));
    for (let y = 0; y < h; y++) {
      for (let x = 0, row = 0; x < w; x++) {
        row += cells[y * w + x];
        sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
      }
    }
    return (x: number, y: number, radius: number) => {
      const a = Math.max(0, x - radius), b = Math.min(w, x + radius + 1);
      const c = Math.max(0, y - radius), d = Math.min(h, y + radius + 1);
      return { filled: sum[d * stride + b] - sum[d * stride + a] - sum[c * stride + b] + sum[c * stride + a], size: (b - a) * (d - c) };
    };
  };
  const solid = table(mask);
  const labels = new Int32Array(mask.length), queue = new Int32Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const { filled, size } = solid(i % w, Math.floor(i / w), r);
    if (filled === size) labels[i] = -1;
  }
  const sizes = [0];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== -1) continue;
    const id = sizes.length;
    labels[start] = id;
    queue[0] = start;
    let count = 1;
    for (let q = 0; q < count; q++) {
      const i = queue[q], x = i % w;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < labels.length && labels[j] === -1) {
          labels[j] = id;
          queue[count++] = j;
        }
      }
    }
    sizes.push(count);
  }
  const main = new Set<number>();
  for (const { features } of regions) {
    for (const [x, y] of features) {
      const label = labels[Math.floor(y) * w + Math.floor(x)];
      if (label > 0) main.add(label);
    }
  }
  if (!main.size) main.add(sizes.indexOf(Math.max(...sizes)));
  const body = Math.max(...Array.from(main, (id) => sizes[id]));
  if (!body) return mask;
  const core = new Uint8Array(mask.length);
  for (let i = 0; i < core.length; i++) core[i] = Number(main.has(labels[i]));
  // A strap or a cuff can split off a sleeve or a hand. Those lie right next
  // to the body, whereas furniture hangs on the far end of a bridge.
  const reach = table(core);
  const limbs = new Set<number>();
  for (let i = 0; i < core.length; i++) {
    const id = labels[i];
    if (id > 0 && !core[i] && !limbs.has(id) && sizes[id] > body * 0.02 && reach(i % w, Math.floor(i / w), 3 * r + 2).filled) limbs.add(id);
  }
  for (let i = 0; i < core.length; i++) if (limbs.has(labels[i])) core[i] = 1;
  const near = table(core);
  for (let i = 0; i < core.length; i++) {
    if (mask[i] && !near(i % w, Math.floor(i / w), r + 2).filled) mask[i] = 0;
  }
  return mask;
}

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
  return detach(result, w, h, regions);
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
  const { width: w, height: h, confidence } = photo;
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

  const lines = featureLines(regions, w, h);
  // Expose each face on its own range. A white shirt or backlight must not
  // decide how much contrast is left for the eyes and mouth.
  const exposures = regions.map((region) => {
    const levels: number[] = [];
    for (let y = Math.max(0, Math.floor(region.y - region.ry)); y < Math.min(h, region.y + region.ry); y++) {
      for (let x = Math.max(0, Math.floor(region.x - region.rx)); x < Math.min(w, region.x + region.rx); x++) {
        const d = ((x - region.x) / region.rx) ** 2 + ((y - region.y) / region.ry) ** 2;
        if (d < 0.66 && (!mask || mask[y * w + x])) levels.push(light[y * w + x]);
      }
    }
    levels.sort((a, b) => a - b);
    const at = (fraction: number) => levels[Math.floor((levels.length - 1) * fraction)] ?? centre;
    return { middle: (at(0.04) + at(0.97)) / 2, span: Math.max(56, at(0.97) - at(0.04)) };
  });
  // The photo cuts through this body. End it in a rounded bust, not a line.
  const cropped = !!person && bottom >= h - 2;
  const noise = blueNoise();

  // Each candidate gets a fixed, light-weighted priority. Changing the slider
  // reveals a longer prefix of this same field, without moving existing dots.
  // The grid is finer than the brightest skin needs, so its rows never show.
  const steps = 448;
  const fineness = (369 / steps) ** 2;
  const priorities = new Float32Array(steps * steps);
  const retention = new Uint8Array(priorities.length);
  const keep = new Uint8Array(priorities.length);
  const candidates = new Float32Array(5 * priorities.length);
  const order: number[] = [];
  let seed = 1297557;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < steps; row++) {
    for (let col = 0; col < steps; col++) {
      const u = (col + 0.1 + 0.8 * rand()) / steps - 0.5;
      const v = (row + 0.1 + 0.8 * rand()) / steps - 0.5;
      const x = Math.floor(cx + u * side), y = Math.floor(cy + v * side), i = y * w + x;
      const chance = noise[(row % tile) * tile + (col % tile)], heat = rand(), phase = rand();
      if (x < 0 || y < 0 || x >= w || y >= h || (mask && !mask[i])) continue;
      let face = 0, features = 0, focus = 0, skin = 0, offset = Infinity;
      for (let k = 0; k < regions.length; k++) {
        const region = regions[k];
        const dx = (x - region.x) / region.rx, dy = (y - region.y) / region.ry;
        const d = dx * dx + dy * dy;
        offset = Math.min(offset, Math.abs(dx) / 4);
        if (!person) {
          // A face without a reliable body mask still gives a conservative
          // head/shoulder envelope. Don't fill the rest of the photograph.
          const head = (dx / 1.24) ** 2 + ((dy + 0.16) / 1.31) ** 2;
          const torso = (dx / 2.15) ** 2 + ((dy - 2.45) / 1.83) ** 2;
          focus = Math.max(focus, smooth(clamp((1 - Math.min(head, torso)) * 2)));
        }
        if (d > 1.4) continue;
        const inside = clamp((1.32 - d) * 1.9);
        if (inside > face) {
          face = inside;
          skin = 0.51 + (0.78 * (light[i] - exposures[k].middle)) / exposures[k].span;
        }
        for (const [px, py] of region.features) {
          const distance = ((x - px) / (0.29 * region.rx)) ** 2 + ((y - py) / (0.185 * region.ry)) ** 2;
          features = Math.max(features, clamp(1 - distance * 0.48));
        }
      }
      const line = lines[i];
      features = Math.max(features, line);
      const emphasis = face * 0.69 + features * 0.31;
      const localCount = area(coverage, x, y, small);
      const fine = light[i] - area(sum, x, y, small) / localCount;
      const coarse = light[i] - area(sum, x, y, large) / area(coverage, x, y, large);
      const edge = mask ? clamp((1 - localCount / (2 * small + 1) ** 2) * 1.75) : 0;
      const base = 0.5 + (light[i] - centre) / span;
      let tone = base + (skin - base) * face * 0.72 + (fine * (0.51 + 0.46 * features + 0.7 * line) + coarse * (0.6 + 0.32 * face)) / span;
      // Lids, brows and lips are gaps in the light. Deepen the ones that are
      // already darker than the surrounding skin, never paint new features.
      tone -= line * 0.3 * clamp((-coarse / span) * 6);
      if (regions.length) tone *= 1 - 0.32 * (1 - face) * clamp((y - cy) / side * 2 + 0.55);
      tone = clamp(Math.max(tone, edge * 0.38, fine / span * 0.34));
      if (mask && !face) tone = 0.082 + 0.918 * tone;

      // Taper density as well as brightness so even a dense, white shirt
      // crossing the cropped edge cannot leave a straight row of particles.
      // Measure to a rounded frame so the corners of the photo dissolve first.
      const mx = Math.min(x, w - 1 - x) / Math.min(w, h), my = Math.min(y, h - 1 - y) / Math.min(w, h);
      const margin = mx < 0.16 && my < 0.16 ? 0.16 - Math.hypot(0.16 - mx, 0.16 - my) : Math.min(mx, my);
      let fade = smooth(clamp((margin - 0.009) / (0.102 - face * 0.06)));
      const curve = cropped ? 0.13 * Math.min(1, regions.length ? offset : (Math.abs(x - cx) / side) * 2) ** 2 : 0;
      fade *= smooth(clamp(((h - 1 - y) / side - curve) / 0.17));
      // Feather uncertain boundary pixels instead of tracing the mask's steps.
      if (person && confidence) fade *= smooth(clamp((confidence[i] - 0.48) / 0.34));
      if (!person && regions.length) fade *= focus;
      else if (!mask) {
        const radius = (x * 2 / w - 1) ** 2 + (y * 2 / h - 1) ** 2;
        fade *= smooth(clamp((0.95 - radius) * 2.3)) * clamp((Math.abs(coarse) + Math.abs(fine)) / span * 4.5);
      }
      const weight = (0.22 + 0.57 * tone + 0.74 * emphasis + 0.37 * edge) * fade;
      if (chance >= weight * 0.75 * fineness) continue;
      const n = order.length;
      const rank = chance / (weight * fineness);
      // Keep the silhouette and feature centres intact. Thin broad, bright
      // areas more than folds or hair, especially when landmarks are reliable.
      const core = clamp(Math.max(edge * 3.5, face * 0.68 + features, features * 3));
      const texture = clamp((Math.abs(coarse) + Math.abs(fine)) / span * 2.5);
      const fill = (regions.length ? 0.43 : 0.58) + 0.17 * texture;
      retention[n] = Math.round(255 * (fill + (1 - fill) * core));
      // An unrelated offset of the same tile keeps the thinned field even.
      keep[n] = Math.floor(255 * noise[((row + 23) % tile) * tile + ((col + 37) % tile)]);
      // Reserve more of the sparsest setting for eyes, brows and lips.
      priorities[n] = rank * (1 - 0.6 * emphasis * clamp(1 - rank / 0.5));
      order.push(n);
      candidates[n * 5] = u;
      candidates[n * 5 + 1] = v;
      candidates[n * 5 + 2] = (0.084 + 0.92 * Math.pow(tone, 1.46)) * (0.99 + 0.5 * (heat - 0.5) * (1 - 0.7 * face)) * (1.05 - 0.14 * face) * Math.sqrt(fade);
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
    if (keep[index] < retention[index]) {
      for (let j = 0; j < 5; j++) points[5 * kept + j] = candidates[5 * index + j];
      kept++;
    }
    retained[i + 1] = kept;
  }
  return { points, retained, limit };
}

// Someone much smaller than the main subject is a passer-by. Their face must
// not pull a piece of the background into the picture.
function mainFaces({ faces = [], width, height }: Source) {
  const regions = faces.filter((f) => f.length >= 468).map((face) => faceRegion(face, width, height));
  const tallest = Math.max(0, ...regions.map((r) => r.ry));
  return regions.filter((r) => r.ry >= tallest * 0.36);
}

// Find the frame around the people, with enough room that only a real photo
// edge, and not the tighter crop, will fade the silhouette.
export function locatePeople(source: Source) {
  const { width: w, height: h } = source;
  const regions = mainFaces(source);
  const person = people(source, regions);
  let left = w, right = 0, top = h, bottom = 0;
  if (person) {
    for (let i = 0; i < person.length; i++) {
      if (!person[i]) continue;
      const x = i % w, y = Math.floor(i / w);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = y + 1;
    }
  }
  for (const r of regions) {
    // Without a mask, leave room for hair and shoulders around the face.
    left = Math.min(left, r.x - r.rx * (person ? 1.2 : 3));
    right = Math.max(right, r.x + r.rx * (person ? 1.2 : 3));
    top = Math.min(top, r.y - r.ry * (person ? 1.3 : 2));
    bottom = Math.max(bottom, r.y + r.ry * (person ? 1.2 : 5));
  }
  if (right <= left || bottom <= top) return;
  const side = Math.max(right - left, bottom - top);
  const x = Math.max(0, left - side * 0.13), y = Math.max(0, top - side * 0.13);
  return { x, y, w: Math.min(w, right + side * 0.13) - x, h: Math.min(h, bottom + side * 0.19) - y };
}

export function prepareSampling(source: Source) {
  const regions = mainFaces(source);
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
