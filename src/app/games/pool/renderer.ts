/** High-craft 2.5D top-down pool table renderer with true quaternion ball rotation and analytical aiming guides. */

import { poolAudio } from './audio';
import { ballColor, clothTheme, cueStyle, type ClothTheme } from './cues';
import {
  BALL_RADIUS,
  CORNER_GAP,
  CORNER_MOUTH,
  HALF_LENGTH,
  HALF_WIDTH,
  SIDE_GAP,
  SIDE_MOUTH,
  type Ball,
  type Simulation,
  type SoundEvent
} from './physics';
import { canPlace, KITCHEN_LINE, type GameState } from './rules';

const R = BALL_RADIUS;
const CUSHION_W = 0.056;
const RAIL_W = 0.124;
const FRAME_W = CUSHION_W + RAIL_W; // 0.18m around playing surface
const OUTER_HALF_L = HALF_LENGTH + FRAME_W;
const OUTER_HALF_W = HALF_WIDTH + FRAME_W;

// Pocket geometry derived from the Chinese 8-ball mouth sizes in physics.js (corner 85 mm / side 100 mm).
// Cushion noses end exactly at the mouth; the drop hole sits behind it in the throat.
const CORNER_NOSE = CORNER_MOUTH / Math.SQRT2; // nose distance from the rail corner point along each rail
const CORNER_JAW_GAP = CORNER_NOSE - 0.026;
const SIDE_JAW_GAP = SIDE_MOUTH / 2 - 0.03;
// Seen from above the slate drop hole is wider than the mouth (~2.1 ball diameters) and reaches the mouth line.
const CORNER_POCKET_R = 0.06;
const SIDE_POCKET_R = 0.06;
const CORNER_POCKET_OFFSET = 0.006;
const SIDE_POCKET_OFFSET = 0.05;

const POCKET_POSITIONS: ReadonlyArray<{ x: number; z: number; r: number; kind: 'corner' | 'side'; sx: number; sz: number }> = [
  { x: HALF_LENGTH + CORNER_POCKET_OFFSET, z: HALF_WIDTH + CORNER_POCKET_OFFSET, r: CORNER_POCKET_R, kind: 'corner', sx: 1, sz: 1 },
  { x: HALF_LENGTH + CORNER_POCKET_OFFSET, z: -(HALF_WIDTH + CORNER_POCKET_OFFSET), r: CORNER_POCKET_R, kind: 'corner', sx: 1, sz: -1 },
  { x: -(HALF_LENGTH + CORNER_POCKET_OFFSET), z: HALF_WIDTH + CORNER_POCKET_OFFSET, r: CORNER_POCKET_R, kind: 'corner', sx: -1, sz: 1 },
  { x: -(HALF_LENGTH + CORNER_POCKET_OFFSET), z: -(HALF_WIDTH + CORNER_POCKET_OFFSET), r: CORNER_POCKET_R, kind: 'corner', sx: -1, sz: -1 },
  { x: 0, z: HALF_WIDTH + SIDE_POCKET_OFFSET, r: SIDE_POCKET_R, kind: 'side', sx: 0, sz: 1 },
  { x: 0, z: -(HALF_WIDTH + SIDE_POCKET_OFFSET), r: SIDE_POCKET_R, kind: 'side', sx: 0, sz: -1 }
];

export interface RendererOptions {
  cueId: string;
  clothId: string;
  spinX: number;
  spinY: number;
  pullPower: number; // 0..1 visual cue pullback
  guideMode: 'long' | 'short';
  interactive: boolean;
}

export interface RendererHandlers {
  onPlace: (x: number, z: number) => void;
  onAimChange?: (angle: number) => void;
  /** Fired live during playback the moment a ball drops into a pocket. */
  onPocket?: (id: number) => void;
}

interface DisplayBall {
  id: number;
  x: number;
  z: number;
  pocketed: boolean;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

interface PocketAnim {
  fromX: number;
  fromZ: number;
  px: number;
  pz: number;
  t0: number;
}

interface Effect {
  kind: 'impact' | 'cushion' | 'pocket' | 'strike';
  x: number;
  z: number;
  t0: number;
  life: number;
  intensity: number;
  color: string;
}

const POCKET_ANIM_MS = 420;
const TRAIL_POINTS = 12;

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function hexToRgba(hex: string, alpha: number) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return `rgba(255, 255, 255, ${alpha})`;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

function nearestPocket(x: number, z: number) {
  let best = POCKET_POSITIONS[0];
  let bestD = Infinity;
  for (const p of POCKET_POSITIONS) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

interface AimHit {
  kind: 'ball' | 'cushion';
  ghostX: number;
  ghostZ: number;
  targetId?: number;
  targetX?: number;
  targetZ?: number;
  normalX: number;
  normalZ: number;
  dist: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function drawDiamondMark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.85, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.85, y);
  ctx.closePath();
  ctx.fill();
}

/** Deterministic noise so grain and nap stay identical between redraws. */
function seededRandom(start: number) {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Long, slightly wavy fibres following the length of each hardwood rail. */
function drawRailGrain(ctx: CanvasRenderingContext2D, s: number) {
  const rand = seededRandom(4211);
  const outerL = OUTER_HALF_L * s;
  const outerW = OUTER_HALF_W * s;
  const railW = RAIL_W * s;
  ctx.lineWidth = Math.max(0.6, s * 0.0026);
  for (const vertical of [false, true]) {
    const length = vertical ? outerW : outerL;
    const edge = vertical ? outerL : outerW;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 26; i += 1) {
        const across = side * (edge - rand() * railW);
        const start = -length + rand() * length * 1.4;
        const span = length * (0.3 + rand() * 0.9);
        const bend = (rand() - 0.5) * railW * 0.16;
        ctx.strokeStyle = rand() > 0.32 ? `rgba(28, 12, 4, ${0.08 + rand() * 0.16})` : `rgba(255, 214, 160, ${0.05 + rand() * 0.08})`;
        ctx.beginPath();
        if (vertical) {
          ctx.moveTo(across, start);
          ctx.quadraticCurveTo(across + bend, start + span / 2, across, start + span);
        } else {
          ctx.moveTo(start, across);
          ctx.quadraticCurveTo(start + span / 2, across + bend, start + span, across);
        }
        ctx.stroke();
      }
    }
  }
}

/** Slotted screw that fixes the metal castings to the rail. */
function drawScrew(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, slot: number) {
  const head = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  head.addColorStop(0, '#fff3cf');
  head.addColorStop(0.55, '#b98d48');
  head.addColorStop(1, '#5a3d18');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = head;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(slot) * r * 0.7, y - Math.sin(slot) * r * 0.7);
  ctx.lineTo(x + Math.cos(slot) * r * 0.7, y + Math.sin(slot) * r * 0.7);
  ctx.strokeStyle = 'rgba(40, 22, 6, 0.75)';
  ctx.lineWidth = Math.max(0.7, r * 0.26);
  ctx.stroke();
}

/** Shared Chinese 8-ball (中式八球) table geometry: hardwood rail, metallic castings, rounded cushion jaws & high-contrast pockets. */
function drawChinese8BallTable(
  ctx: CanvasRenderingContext2D,
  theme: ClothTheme,
  s: number,
  options?: { detailed?: boolean }
) {
  const detailed = options?.detailed ?? true;
  const hl = HALF_LENGTH * s;
  const hw = HALF_WIDTH * s;
  const feltW = hl * 2;
  const feltH = hw * 2;
  const cw = CUSHION_W * s;
  const outerW = OUTER_HALF_L * 2 * s;
  const outerH = OUTER_HALF_W * 2 * s;
  const cornerRadius = Math.max(detailed ? 15 : 10, RAIL_W * s * 0.96);

  // 1. Soft studio drop shadow under the entire table
  ctx.save();
  ctx.shadowColor = detailed ? 'rgba(15, 23, 32, 0.3)' : 'rgba(15, 23, 32, 0.24)';
  ctx.shadowBlur = detailed ? Math.max(24, s * 0.14) : 18;
  ctx.shadowOffsetY = detailed ? Math.max(8, s * 0.045) : 6;
  ctx.beginPath();
  ctx.roundRect(-outerW / 2, -outerH / 2, outerW, outerH, cornerRadius);
  ctx.fillStyle = theme.railDark;
  ctx.fill();
  ctx.restore();

  // 2. Outer beveled hardwood frame
  const railGrad = ctx.createLinearGradient(-outerW / 2, -outerH / 2, outerW / 2, outerH / 2);
  railGrad.addColorStop(0, theme.railLight);
  railGrad.addColorStop(0.5, theme.railDark);
  railGrad.addColorStop(1, theme.railLight);
  ctx.beginPath();
  ctx.roundRect(-outerW / 2, -outerH / 2, outerW, outerH, cornerRadius);
  ctx.fillStyle = railGrad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawRailGrain(ctx, s);
  ctx.restore();

  // 3. Chinese 8-ball flush metallic corner castings & side pocket saddle plates
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-outerW / 2, -outerH / 2, outerW, outerH, cornerRadius);
  ctx.clip();

  const cornerArm = (FRAME_W + 0.088) * s;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x0 = sx > 0 ? outerW / 2 - cornerArm : -outerW / 2;
      const z0 = sz > 0 ? outerH / 2 - cornerArm : -outerH / 2;
      const metalGrad = ctx.createLinearGradient(
        sx * (outerW / 2 - cornerArm),
        sz * (outerH / 2 - cornerArm),
        sx * (outerW / 2),
        sz * (outerH / 2)
      );
      // Brushed metal: narrow specular band between darker shoulders
      metalGrad.addColorStop(0, '#6f5228');
      metalGrad.addColorStop(0.24, theme.trim);
      metalGrad.addColorStop(0.5, theme.trim);
      metalGrad.addColorStop(0.6, '#fdf6e2');
      metalGrad.addColorStop(0.7, theme.trim);
      metalGrad.addColorStop(1, '#54391a');
      ctx.fillStyle = metalGrad;
      ctx.fillRect(x0, z0, cornerArm, cornerArm);
      const screwR = Math.max(1.6, s * 0.0105);
      drawScrew(ctx, sx * (outerW / 2 - cornerArm * 0.86), sz * (outerH / 2 - RAIL_W * s * 0.4), screwR, 0.6 * sx * sz);
      drawScrew(ctx, sx * (outerW / 2 - RAIL_W * s * 0.4), sz * (outerH / 2 - cornerArm * 0.86), screwR, 1.9 * sx * sz);

      // Crisp seam where metallic corner casting meets the hardwood rail
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.52)';
      ctx.lineWidth = Math.max(1, s * 0.004);
      ctx.beginPath();
      ctx.moveTo(sx * (outerW / 2 - cornerArm), sz * (outerH / 2));
      ctx.lineTo(sx * (outerW / 2 - cornerArm), sz * (hw + cw));
      ctx.moveTo(sx * (outerW / 2), sz * (outerH / 2 - cornerArm));
      ctx.lineTo(sx * (hl + cw), sz * (outerH / 2 - cornerArm));
      ctx.stroke();

      // Subtle inner metallic edge highlight along seam
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = Math.max(0.8, s * 0.0028);
      ctx.beginPath();
      ctx.moveTo(sx * (outerW / 2 - cornerArm + 1.5), sz * (outerH / 2));
      ctx.lineTo(sx * (outerW / 2 - cornerArm + 1.5), sz * (hw + cw));
      ctx.moveTo(sx * (outerW / 2), sz * (outerH / 2 - cornerArm + 1.5));
      ctx.lineTo(sx * (hl + cw), sz * (outerH / 2 - cornerArm + 1.5));
      ctx.stroke();
    }
  }

  // Side pocket metallic saddle plates
  const sidePlateHalfW = 0.118 * s;
  for (const sz of [-1, 1]) {
    const zStart = sz > 0 ? hw + cw - 2 : -outerH / 2;
    const plateH = outerH / 2 - (hw + cw) + 2;
    const sideGrad = ctx.createLinearGradient(-sidePlateHalfW, 0, sidePlateHalfW, 0);
    sideGrad.addColorStop(0, '#6f5228');
    sideGrad.addColorStop(0.22, theme.trim);
    sideGrad.addColorStop(0.42, theme.trim);
    sideGrad.addColorStop(0.5, '#fdf6e2');
    sideGrad.addColorStop(0.58, theme.trim);
    sideGrad.addColorStop(0.78, theme.trim);
    sideGrad.addColorStop(1, '#6f5228');
    ctx.fillStyle = sideGrad;
    ctx.fillRect(-sidePlateHalfW, zStart, sidePlateHalfW * 2, plateH);
    for (const side of [-1, 1]) {
      drawScrew(ctx, side * sidePlateHalfW * 0.82, sz * (outerH / 2 - RAIL_W * s * 0.4), Math.max(1.6, s * 0.0105), 0.9 * side);
    }

    // Seam lines against hardwood rail
    ctx.strokeStyle = 'rgba(18, 12, 8, 0.5)';
    ctx.lineWidth = Math.max(1, s * 0.004);
    ctx.beginPath();
    ctx.moveTo(-sidePlateHalfW, zStart);
    ctx.lineTo(-sidePlateHalfW, zStart + plateH);
    ctx.moveTo(sidePlateHalfW, zStart);
    ctx.lineTo(sidePlateHalfW, zStart + plateH);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle top bevel highlight on outer frame
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-outerW / 2 + 1.5, -outerH / 2 + 1.5, outerW - 3, outerH - 3, Math.max(8, cornerRadius - 1.5));
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.28)';
  ctx.lineWidth = detailed ? 2 : 1.2;
  ctx.stroke();
  ctx.restore();

  // 4. Recessed inner rail trim groove
  const innerBedW = feltW + cw * 2;
  const innerBedH = feltH + cw * 2;
  ctx.beginPath();
  ctx.roundRect(-innerBedW / 2 - 2.5, -innerBedH / 2 - 2.5, innerBedW + 5, innerBedH + 5, Math.max(6, cw * 0.55));
  ctx.fillStyle = 'rgba(8, 10, 12, 0.42)';
  ctx.fill();

  // 5. Continuous bright playing felt (extends cleanly into the 6 pocket throats)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-innerBedW / 2, -innerBedH / 2, innerBedW, innerBedH, Math.max(5, cw * 0.42));
  ctx.clip();

  const feltGrad = ctx.createRadialGradient(0, -feltH * 0.04, feltH * 0.08, 0, 0, feltW * 0.65);
  feltGrad.addColorStop(0, theme.feltCenter);
  feltGrad.addColorStop(0.7, theme.feltCenter);
  feltGrad.addColorStop(1, theme.feltEdge);
  ctx.fillStyle = feltGrad;
  ctx.fillRect(-innerBedW / 2, -innerBedH / 2, innerBedW, innerBedH);

  if (detailed) {
    // Woven wool nap: deterministic fine speckle batched into two fills
    const rand = seededRandom(1337);
    const count = Math.min(6000, Math.round((innerBedW * innerBedH) / 55));
    const light = new Path2D();
    const dark = new Path2D();
    for (let i = 0; i < count; i += 1) {
      const x = -innerBedW / 2 + rand() * innerBedW;
      const y = -innerBedH / 2 + rand() * innerBedH;
      (rand() > 0.5 ? light : dark).rect(x, y, 1, 1);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.fill(light);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.fill(dark);

    // Overhead lamp pool: warm elongated light falloff toward the cushions
    ctx.save();
    const aspect = feltH / feltW;
    ctx.scale(1, aspect * 1.5);
    const lamp = ctx.createRadialGradient(0, 0, feltW * 0.04, 0, 0, feltW * 0.62);
    lamp.addColorStop(0, 'rgba(255, 250, 225, 0.12)');
    lamp.addColorStop(0.5, 'rgba(255, 250, 225, 0.04)');
    lamp.addColorStop(0.82, 'rgba(0, 0, 0, 0.06)');
    lamp.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    ctx.fillStyle = lamp;
    const span = innerBedH / (aspect * 1.5);
    ctx.fillRect(-innerBedW / 2, -span / 2, innerBedW, span);
    ctx.restore();
  }

  // 6. Six segmented Chinese 8-ball cushions with smooth rounded pocket jaws
  const cj = CORNER_JAW_GAP * s;
  const sj = SIDE_JAW_GAP * s;
  const drawCushionShape = (buildPath: () => void, shadowX: number, shadowY: number, gradStart: [number, number], gradEnd: [number, number]) => {
    // Cast shadow onto playing felt
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
    ctx.shadowBlur = Math.max(4, s * 0.02);
    ctx.shadowOffsetX = shadowX;
    ctx.shadowOffsetY = shadowY;
    buildPath();
    const cushGrad = ctx.createLinearGradient(gradStart[0], gradStart[1], gradEnd[0], gradEnd[1]);
    cushGrad.addColorStop(0, theme.feltEdge);
    cushGrad.addColorStop(0.28, theme.cushion);
    cushGrad.addColorStop(1, theme.feltEdge);
    ctx.fillStyle = cushGrad;
    ctx.fill();
    ctx.restore();

    // Subtle crisp ridge highlight along the cushion nose
    ctx.save();
    buildPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(0.9, s * 0.0032);
    ctx.stroke();
    ctx.restore();
  };

  // 4 Long cushions
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const zBack = sz * (hw + cw);
      const zNose = sz * hw;
      const xSideBack = sx * (sj + 0.022 * s);
      const xSideNose = sx * (sj + 0.03 * s);
      const xCornerNose = sx * (hl - cj - 0.026 * s);
      const xCornerBack = sx * (hl - cj + 0.044 * s);

      drawCushionShape(
        () => {
          ctx.beginPath();
          ctx.moveTo(xSideBack, zBack);
          ctx.quadraticCurveTo(sx * (sj + 0.02 * s), zNose, xSideNose, zNose);
          ctx.lineTo(xCornerNose, zNose);
          ctx.quadraticCurveTo(sx * (hl - cj + 0.006 * s), zNose, xCornerBack, zBack);
          ctx.closePath();
        },
        0,
        -sz * Math.max(2, s * 0.01),
        [0, zBack],
        [0, zNose]
      );
    }
  }

  // 2 Short end cushions
  for (const sx of [-1, 1]) {
    const xBack = sx * (hl + cw);
    const xNose = sx * hl;
    const zTopNose = -(hw - cj - 0.026 * s);
    const zBotNose = hw - cj - 0.026 * s;
    const zTopBack = -(hw - cj + 0.044 * s);
    const zBotBack = hw - cj + 0.044 * s;

    drawCushionShape(
      () => {
        ctx.beginPath();
        ctx.moveTo(xBack, zTopBack);
        ctx.quadraticCurveTo(xNose, -(hw - cj + 0.006 * s), xNose, zTopNose);
        ctx.lineTo(xNose, zBotNose);
        ctx.quadraticCurveTo(xNose, hw - cj + 0.006 * s, xBack, zBotBack);
        ctx.closePath();
      },
      -sx * Math.max(2, s * 0.01),
      0,
      [xBack, 0],
      [xNose, 0]
    );
  }

  // 7. Felt markings: Head-string (开球线) & table spots
  const kitchenX = KITCHEN_LINE * s;
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = Math.max(1.1, s * 0.0048);
  ctx.beginPath();
  ctx.moveTo(kitchenX, -hw + 2);
  ctx.lineTo(kitchenX, hw - 2);
  ctx.stroke();

  if (detailed) {
    ctx.fillStyle = theme.line;
    for (const spotX of [HALF_LENGTH - 0.635, 0, KITCHEN_LINE]) {
      ctx.beginPath();
      ctx.arc(spotX * s, 0, Math.max(2.4, s * 0.0105), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 8. Authentic Chinese 8-ball pockets: outer leather hood, metallic collar lip & deep high-contrast drop wells
  for (const p of POCKET_POSITIONS) {
    const px = p.x * s;
    const pz = p.z * s;
    const pr = p.r * s;
    const outAngle = p.kind === 'corner' ? Math.atan2(p.sz, p.sx) : p.sz > 0 ? Math.PI / 2 : -Math.PI / 2;
    const hoodSpan = p.kind === 'corner' ? Math.PI * 0.5 : Math.PI * 0.46;

    // 8a. Rail-side molded dark leather pocket hood (wraps the outer arc without covering the felt throat)
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, pz, pr * 1.26, outAngle - hoodSpan, outAngle + hoodSpan);
    ctx.arc(px, pz, pr * 0.88, outAngle + hoodSpan, outAngle - hoodSpan, true);
    ctx.closePath();
    const leatherGrad = ctx.createRadialGradient(px, pz, pr * 0.85, px, pz, pr * 1.3);
    leatherGrad.addColorStop(0, '#120e0c');
    leatherGrad.addColorStop(0.55, '#2b211c');
    leatherGrad.addColorStop(1, '#191310');
    ctx.fillStyle = leatherGrad;
    ctx.fill();

    // Crisp outer metallic trim lip framing the leather hood against the casting
    ctx.beginPath();
    ctx.arc(px, pz, pr * 1.26, outAngle - hoodSpan, outAngle + hoodSpan);
    ctx.strokeStyle = theme.trim;
    ctx.lineWidth = Math.max(1.4, s * 0.006);
    ctx.stroke();
    ctx.restore();

    // 8b. High-contrast slate drop lip where felt meets the pocket well
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, pz, pr * 1.03, 0, Math.PI * 2);
    ctx.fillStyle = '#070a0b';
    ctx.fill();

    // Subtle crisp felt-edge highlight arc on the table-facing drop line so the hole stands out sharply
    ctx.beginPath();
    ctx.arc(px, pz, pr * 1.04, outAngle + hoodSpan, outAngle + Math.PI * 2 - hoodSpan);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = Math.max(1.1, s * 0.0042);
    ctx.stroke();

    // 8c. Deep pitch-black pocket well with 3D inner chute depth
    const wellGrad = ctx.createRadialGradient(
      px - pr * 0.16,
      pz - pr * 0.16,
      pr * 0.08,
      px,
      pz,
      pr * 0.98
    );
    wellGrad.addColorStop(0, '#020304');
    wellGrad.addColorStop(0.68, '#060809');
    wellGrad.addColorStop(0.92, '#141a1d');
    wellGrad.addColorStop(1, '#1f262a');
    ctx.beginPath();
    ctx.arc(px, pz, pr * 0.96, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // Subtle inner drop-chute rim for realistic depth
    if (detailed) {
      ctx.beginPath();
      ctx.arc(px, pz, pr * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Inner metallic/leather contrast rim on the rail-facing side
      ctx.beginPath();
      ctx.arc(px, pz, pr * 0.98, outAngle - hoodSpan * 0.85, outAngle + hoodSpan * 0.85);
      ctx.strokeStyle = 'rgba(255, 244, 218, 0.22)';
      ctx.lineWidth = Math.max(1, s * 0.0036);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 9. Inlaid mother-of-pearl diamond sights on the wood rails
  if (detailed) {
    const sightRailZ = (HALF_WIDTH + CUSHION_W + RAIL_W * 0.5) * s;
    const sightRailX = (HALF_LENGTH + CUSHION_W + RAIL_W * 0.5) * s;
    const sightR = Math.max(2.4, s * 0.011);
    ctx.fillStyle = 'rgba(255, 251, 240, 0.86)';
    for (const dx of [-0.9525, -0.635, -0.3175, 0.3175, 0.635, 0.9525]) {
      for (const side of [-1, 1]) {
        drawDiamondMark(ctx, dx * s, side * sightRailZ, sightR);
      }
    }
    for (const dz of [-0.3175, 0, 0.3175]) {
      for (const side of [-1, 1]) {
        drawDiamondMark(ctx, side * sightRailX, dz * s, sightR);
      }
    }
  }
}

function normalizeAngle(angle: number) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Rotate a 3D vector (vx, vy, vz) by unit quaternion (qx, qy, qz, qw). */
function rotateVecByQuat(
  vx: number,
  vy: number,
  vz: number,
  qx: number,
  qy: number,
  qz: number,
  qw: number
): [number, number, number] {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx)
  ];
}

function isLegalTarget(game: GameState, targetId: number): boolean {
  if (game.practice) return true;
  if (game.isBreak) return true;
  const group = game.groups[game.current];
  if (game.open || group == null) return targetId !== 8;
  const remainingOwn = game.balls.some(
    b => !b.pocketed && (group === 'solid' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15)
  );
  if (!remainingOwn) return targetId === 8;
  return group === 'solid' ? targetId >= 1 && targetId <= 7 : targetId >= 9 && targetId <= 15;
}

/** Analytical raycast for instant, razor-sharp 60fps aiming guide. */
function computeAimHit(balls: Ball[], cue: Ball, angle: number): AimHit {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const minX = -HALF_LENGTH + R;
  const maxX = HALF_LENGTH - R;
  const minZ = -HALF_WIDTH + R;
  const maxZ = HALF_WIDTH - R;

  // Cushion intersection
  let bestT = Infinity;
  let normalX = 0;
  let normalZ = 0;

  if (Math.abs(dx) > 1e-6) {
    const t = ((dx > 0 ? maxX : minX) - cue.x) / dx;
    if (t > 0 && t < bestT) {
      bestT = t;
      normalX = dx > 0 ? -1 : 1;
      normalZ = 0;
    }
  }
  if (Math.abs(dz) > 1e-6) {
    const t = ((dz > 0 ? maxZ : minZ) - cue.z) / dz;
    if (t > 0 && t < bestT) {
      bestT = t;
      normalX = 0;
      normalZ = dz > 0 ? -1 : 1;
    }
  }

  let hit: AimHit = {
    kind: 'cushion',
    ghostX: cue.x + dx * bestT,
    ghostZ: cue.z + dz * bestT,
    normalX,
    normalZ,
    dist: bestT
  };

  // Ball intersections (sphere of radius 2R around each object ball)
  const radSum = R * 2;
  const radSumSq = radSum * radSum;
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    const ox = ball.x - cue.x;
    const oz = ball.z - cue.z;
    const proj = ox * dx + oz * dz;
    if (proj <= 0) continue;
    const perpSq = ox * ox + oz * oz - proj * proj;
    if (perpSq >= radSumSq) continue;
    const t = proj - Math.sqrt(Math.max(0, radSumSq - perpSq));
    if (t >= 0 && t < hit.dist) {
      const gx = cue.x + dx * t;
      const gz = cue.z + dz * t;
      const nx = ball.x - gx;
      const nz = ball.z - gz;
      const len = Math.hypot(nx, nz) || 1;
      hit = {
        kind: 'ball',
        ghostX: gx,
        ghostZ: gz,
        targetId: ball.id,
        targetX: ball.x,
        targetZ: ball.z,
        normalX: nx / len,
        normalZ: nz / len,
        dist: t
      };
    }
  }

  return hit;
}

/** Predict the pocket the object ball drops into, using the exact pocket-acceptance rule from physics.js. */
function predictPocket(balls: Ball[], hit: AimHit) {
  if (hit.kind !== 'ball' || hit.targetX == null || hit.targetZ == null) return null;
  const ox = hit.targetX;
  const oz = hit.targetZ;
  const nx = hit.normalX;
  const nz = hit.normalZ;
  const limitX = HALF_LENGTH - R;
  const limitZ = HALF_WIDTH - R;
  const tx = Math.abs(nx) > 1e-6 ? ((nx > 0 ? limitX : -limitX) - ox) / nx : Infinity;
  const tz = Math.abs(nz) > 1e-6 ? ((nz > 0 ? limitZ : -limitZ) - oz) / nz : Infinity;
  const t = Math.min(tx, tz);
  if (!Number.isFinite(t) || t <= 0) return null;
  const px = ox + nx * t;
  const pz = oz + nz * t;
  const ax = Math.abs(px);
  const az = Math.abs(pz);
  const drops = tz <= tx
    ? ax <= SIDE_GAP || ax >= HALF_LENGTH - CORNER_GAP
    : az >= HALF_WIDTH - CORNER_GAP;
  if (!drops) return null;
  const blocked = balls.some(b => {
    if (b.pocketed || b.id === 0 || b.id === hit.targetId) return false;
    const bx = b.x - ox;
    const bz = b.z - oz;
    const proj = bx * nx + bz * nz;
    if (proj <= 0 || proj >= t) return false;
    return Math.abs(bx * nz - bz * nx) < R * 2;
  });
  return blocked ? null : nearestPocket(px, pz);
}

/** Find nearest legal cue placement to (tx, tz) when dragging ball-in-hand. */
function findNearestPlacement(game: GameState, tx: number, tz: number): { x: number; z: number } | null {
  const minX = -HALF_LENGTH + R + 0.002;
  const maxX = game.ballInHand === 'kitchen' ? KITCHEN_LINE - 0.002 : HALF_LENGTH - R - 0.002;
  const minZ = -HALF_WIDTH + R + 0.002;
  const maxZ = HALF_WIDTH - R - 0.002;
  const cx = clamp(tx, minX, maxX);
  const cz = clamp(tz, minZ, maxZ);
  if (canPlace(game, cx, cz)) return { x: cx, z: cz };

  // Spiral search out to avoid other balls smoothly
  for (let radius = R * 0.5; radius <= R * 5; radius += R * 0.45) {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const px = clamp(cx + Math.cos(a) * radius, minX, maxX);
      const pz = clamp(cz + Math.sin(a) * radius, minZ, maxZ);
      if (canPlace(game, px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

export class PoolCanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private tableCache: HTMLCanvasElement | null = null;
  private cacheKey = '';
  private width = 1;
  private height = 1;
  private dpr = 1;
  private portrait = false;
  private scale = 200;
  private centerX = 0;
  private centerY = 0;

  private game: GameState | null = null;
  private options: RendererOptions = {
    cueId: 'maple',
    clothId: 'emerald',
    spinX: 0,
    spinY: 0,
    pullPower: 0,
    guideMode: 'long',
    interactive: true
  };
  private aim = 0;
  private displayedBalls: DisplayBall[] = [];
  private pocketAnims = new Map<number, PocketAnim>();
  private knownPocketed = new Set<number>();
  private effects: Effect[] = [];
  private trails = new Map<number, Array<{ x: number; z: number }>>();
  private strikeOrigin: { x: number; z: number } | null = null;
  private strikeFired = false;

  // Playback state
  private playing = false;
  private playStart = 0;
  private playPower = 0.6;
  private samples: Simulation['samples'] = [];
  private soundEvents: SoundEvent[] = [];
  private soundCursor = 0;
  private playDone: (() => void) | null = null;
  private strikeAnimMs = 110;

  // Pointer drag state
  private dragMode: 'none' | 'aim-direct' | 'aim-cue' | 'place' = 'none';
  private activePointerId: number | null = null;
  private lastPointerAngle = 0;
  private hoveringCue = false;
  private resizeObserver: ResizeObserver | null = null;
  private rafId = 0;
  private disposed = false;

  constructor(private readonly host: HTMLElement, private readonly handlers: RendererHandlers) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    host.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;

    this.bindEvents();
    this.resize();
    this.rafId = requestAnimationFrame(this.loop);
  }

  sync(game: GameState, options: RendererOptions) {
    this.game = game;
    this.options = options;
    if (!this.playing) {
      this.displayedBalls = game.balls.map(b => ({
        id: b.id,
        x: b.x,
        z: b.z,
        pocketed: b.pocketed,
        qx: b.qx || 0,
        qy: b.qy || 0,
        qz: b.qz || 0,
        qw: b.qw ?? 1
      }));
      // Balls restored to the table (respotted 8, replaced cue ball) drop their pocket animation
      for (const ball of game.balls) {
        if (!ball.pocketed) this.pocketAnims.delete(ball.id);
      }
    }
  }

  getAim() {
    return this.aim;
  }

  setAim(angle: number) {
    this.aim = angle;
    this.handlers.onAimChange?.(angle);
  }

  nudgeAim(delta: number) {
    this.aim += delta;
    this.handlers.onAimChange?.(this.aim);
  }

  resetAim(angle = 0) {
    this.aim = angle;
    this.handlers.onAimChange?.(angle);
  }

  isPlaying() {
    return this.playing;
  }

  play(simulation: Simulation, power: number, onDone: () => void) {
    this.playing = true;
    this.playStart = 0; // Initialized on first rAF frame so elapsed is guaranteed >= 0
    this.playPower = power;
    this.samples = simulation.samples;
    this.soundEvents = simulation.soundEvents || [];
    this.soundCursor = 0;
    this.playDone = onDone;
    this.dragMode = 'none';
    this.hoveringCue = false;
    this.strikeFired = false;
    this.trails.clear();
    this.knownPocketed = new Set(this.displayedBalls.filter(b => b.pocketed).map(b => b.id));
    const cue = this.displayedBalls.find(b => b.id === 0);
    this.strikeOrigin = cue && !cue.pocketed ? { x: cue.x, z: cue.z } : null;
    // Faster strokes travel quicker: shorter thrust for power shots
    this.strikeAnimMs = Math.round(150 - power * 70);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.remove();
  }

  // --- Coordinate transforms ---

  private worldToScreen(wx: number, wz: number): [number, number] {
    if (this.portrait) {
      return [this.centerX + wz * this.scale, this.centerY - wx * this.scale];
    }
    return [this.centerX + wx * this.scale, this.centerY + wz * this.scale];
  }

  private screenToWorld(sx: number, sy: number): { x: number; z: number } {
    if (this.portrait) {
      return {
        x: -(sy - this.centerY) / this.scale,
        z: (sx - this.centerX) / this.scale
      };
    }
    return {
      x: (sx - this.centerX) / this.scale,
      z: (sy - this.centerY) / this.scale
    };
  }

  private bindEvents() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
  }

  private resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.portrait = h > w * 1.06;

    // Guaranteed breathing margin on all edges so rails, brass corners & pockets never clip
    const padX = Math.max(12, Math.min(28, w * 0.025));
    const padY = Math.max(12, Math.min(28, h * 0.025));
    const availW = Math.max(80, w - padX * 2);
    const availH = Math.max(80, h - padY * 2);

    const tableW = this.portrait ? OUTER_HALF_W * 2 : OUTER_HALF_L * 2;
    const tableH = this.portrait ? OUTER_HALF_L * 2 : OUTER_HALF_W * 2;
    this.scale = Math.min(availW / tableW, availH / tableH);
    this.centerX = w / 2;
    this.centerY = h / 2;
    this.cacheKey = '';
  }

  private pointerToScreen(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }

  /** Check whether a screen point lies on or near the cue stick for unobstructed drag-aiming. */
  private isPointNearCueStick(sx: number, sy: number, cue: { x: number; z: number }): boolean {
    const [cx, cy] = this.worldToScreen(cue.x, cue.z);
    const [ax, ay] = this.worldToScreen(cue.x + Math.cos(this.aim), cue.z + Math.sin(this.aim));
    const aimScreenAngle = Math.atan2(ay - cy, ax - cx);
    // Unit vector pointing along the cue stick (behind the cue ball)
    const ux = -Math.cos(aimScreenAngle);
    const uy = -Math.sin(aimScreenAngle);
    const vx = sx - cx;
    const vy = sy - cy;
    const along = vx * ux + vy * uy;
    const perp = Math.abs(vx * -uy + vy * ux);

    const safePower = Number.isFinite(this.options.pullPower) ? Math.max(0, this.options.pullPower) : 0;
    const gap = (R + 0.022 + safePower * 0.26) * this.scale;
    const cueLen = 1.18 * this.scale;
    const minAlong = Math.max(R * this.scale * 0.85, gap - 18);
    const maxAlong = gap + cueLen + 36;
    const maxPerp = Math.max(32, 0.0155 * this.scale * 3.4);

    return along >= minAlong && along <= maxAlong && perp <= maxPerp;
  }

  private updateCursor(sx: number, sy: number, world: { x: number; z: number }) {
    if (this.playing || !this.game || this.game.phase !== 'aim' || !this.options.interactive) {
      this.hoveringCue = false;
      this.canvas.style.cursor = 'default';
      return;
    }
    const cue = this.game.balls.find(b => b.id === 0);
    if (this.game.ballInHand && cue && !cue.pocketed) {
      const grabRadius = Math.max(R * 2.8, 30 / this.scale);
      if (Math.hypot(world.x - cue.x, world.z - cue.z) <= grabRadius) {
        this.hoveringCue = false;
        this.canvas.style.cursor = 'move';
        return;
      }
    }
    if (cue && !cue.pocketed && this.isPointNearCueStick(sx, sy, cue)) {
      this.hoveringCue = true;
      this.canvas.style.cursor = 'grab';
      return;
    }
    this.hoveringCue = false;
    this.canvas.style.cursor = 'crosshair';
  }

  private onPointerDown = (event: PointerEvent) => {
    if (this.playing || !this.game || this.game.phase !== 'aim' || !this.options.interactive) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.canvas.setPointerCapture(event.pointerId);
    this.activePointerId = event.pointerId;
    const screen = this.pointerToScreen(event);
    const world = this.screenToWorld(screen.x, screen.y);
    const cue = this.game.balls.find(b => b.id === 0);

    // If cue ball is pocketed and player has ball-in-hand, place immediately
    if (this.game.ballInHand && (!cue || cue.pocketed)) {
      const pos = findNearestPlacement(this.game, world.x, world.z);
      if (pos) this.handlers.onPlace(pos.x, pos.z);
      this.dragMode = 'place';
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    // If player has ball-in-hand and grabs near the cue ball, drag the cue ball!
    if (this.game.ballInHand && cue && !cue.pocketed) {
      const grabRadius = Math.max(R * 2.8, 30 / this.scale);
      if (Math.hypot(world.x - cue.x, world.z - cue.z) <= grabRadius) {
        this.dragMode = 'place';
        this.canvas.style.cursor = 'grabbing';
        return;
      }
    }

    // Grabbing the cue stick rotates aim smoothly around the cue ball without blocking target balls
    if (cue && !cue.pocketed && this.isPointNearCueStick(screen.x, screen.y, cue)) {
      this.dragMode = 'aim-cue';
      this.hoveringCue = true;
      this.lastPointerAngle = Math.atan2(world.z - cue.z, world.x - cue.x);
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    // Otherwise, tap/drag on the table to point aim directly toward pointer
    this.dragMode = 'aim-direct';
    this.hoveringCue = false;
    this.aimToward(world.x, world.z);
  };

  private onPointerMove = (event: PointerEvent) => {
    const screen = this.pointerToScreen(event);
    const world = this.screenToWorld(screen.x, screen.y);

    if (this.dragMode === 'none') {
      if (event.pointerType === 'mouse') {
        this.updateCursor(screen.x, screen.y, world);
      }
      return;
    }

    if (this.activePointerId !== event.pointerId) return;
    if (this.playing || !this.game || this.game.phase !== 'aim' || !this.options.interactive) return;

    if (this.dragMode === 'place') {
      const pos = findNearestPlacement(this.game, world.x, world.z);
      if (pos) this.handlers.onPlace(pos.x, pos.z);
      return;
    }

    if (this.dragMode === 'aim-cue') {
      const cue = this.game.balls.find(b => b.id === 0);
      if (!cue || cue.pocketed) return;
      const dx = world.x - cue.x;
      const dz = world.z - cue.z;
      if (Math.hypot(dx, dz) < R * 0.75) return;
      const curAngle = Math.atan2(dz, dx);
      const delta = normalizeAngle(curAngle - this.lastPointerAngle);
      this.lastPointerAngle = curAngle;
      this.aim = normalizeAngle(this.aim + delta);
      this.handlers.onAimChange?.(this.aim);
      return;
    }

    if (this.dragMode === 'aim-direct') {
      this.aimToward(world.x, world.z);
    }
  };

  private onPointerUp = (event: PointerEvent) => {
    if (this.activePointerId !== event.pointerId) return;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.activePointerId = null;
    this.dragMode = 'none';
    const screen = this.pointerToScreen(event);
    const world = this.screenToWorld(screen.x, screen.y);
    if (event.pointerType === 'mouse') {
      this.updateCursor(screen.x, screen.y, world);
    } else {
      this.hoveringCue = false;
    }
  };

  private onPointerLeave = () => {
    if (this.dragMode === 'none') {
      this.hoveringCue = false;
      this.canvas.style.cursor = 'default';
    }
  };

  private aimToward(wx: number, wz: number) {
    const cue = this.game?.balls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;
    const dx = wx - cue.x;
    const dz = wz - cue.z;
    if (Math.hypot(dx, dz) < R * 0.45) return;
    this.aim = Math.atan2(dz, dx);
    this.handlers.onAimChange?.(this.aim);
  }

  // --- Animation Loop ---

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.playing) {
      this.advancePlayback(now);
    }
    this.render(now);
  };

  private advancePlayback(now: number) {
    if (this.playStart === 0) {
      this.playStart = now;
    }
    const elapsed = Math.max(0, now - this.playStart);
    if (elapsed < this.strikeAnimMs) return;

    if (!this.strikeFired) {
      this.strikeFired = true;
      poolAudio.cueStrike(this.playPower);
      if (this.strikeOrigin) {
        this.spawn('strike', this.strikeOrigin.x, this.strikeOrigin.z, now, 280, 0.5 + this.playPower * 0.5, '#ffffff');
      }
    }

    const simTime = (elapsed - this.strikeAnimMs) / 1000;
    const samples = this.samples;
    const endT = samples.length ? samples[samples.length - 1].t : 0;

    if (!samples.length || simTime >= endT) {
      if (samples.length) this.applySample(samples[samples.length - 1].balls, samples[samples.length - 1].balls, 1, now);
      this.flushSounds(Infinity, now);
      // Let in-flight pocket drops finish before handing control back
      const pending = [...this.pocketAnims.values()].some(a => now - a.t0 < POCKET_ANIM_MS);
      if (pending) return;
      this.playing = false;
      this.trails.clear();
      const done = this.playDone;
      this.playDone = null;
      done?.();
      return;
    }

    let idx = 1;
    while (idx < samples.length - 1 && samples[idx].t < simTime) idx += 1;
    const next = samples[Math.min(idx, samples.length - 1)];
    const prev = samples[Math.max(0, idx - 1)];
    const span = Math.max(0.0001, next.t - prev.t);
    const mix = clamp((simTime - prev.t) / span, 0, 1);
    this.applySample(prev.balls, next.balls, mix, now);
    this.flushSounds(simTime, now);
  }

  private applySample(prevBalls: Simulation['samples'][number]['balls'], nextBalls: Simulation['samples'][number]['balls'], mix: number, now: number) {
    const before = new Map(this.displayedBalls.map(b => [b.id, b]));
    this.displayedBalls = nextBalls.map(ball => {
      const from = prevBalls.find(b => b.id === ball.id) || ball;
      const qx = from.qx + (ball.qx - from.qx) * mix;
      const qy = from.qy + (ball.qy - from.qy) * mix;
      const qz = from.qz + (ball.qz - from.qz) * mix;
      const qw = from.qw + (ball.qw - from.qw) * mix;
      const qLen = Math.hypot(qx, qy, qz, qw) || 1;
      return {
        id: ball.id,
        x: from.x + (ball.x - from.x) * mix,
        z: from.z + (ball.z - from.z) * mix,
        pocketed: ball.pocketed,
        qx: qx / qLen,
        qy: qy / qLen,
        qz: qz / qLen,
        qw: qw / qLen
      };
    });

    for (const ball of this.displayedBalls) {
      if (ball.pocketed) {
        if (this.knownPocketed.has(ball.id)) continue;
        this.knownPocketed.add(ball.id);
        const last = before.get(ball.id);
        const fromX = last && !last.pocketed ? last.x : ball.x;
        const fromZ = last && !last.pocketed ? last.z : ball.z;
        const pocket = nearestPocket(fromX, fromZ);
        // Off-table jumps (far from any pocket) simply vanish without a pocket flourish
        if (Math.hypot(pocket.x - fromX, pocket.z - fromZ) < 0.2) {
          this.pocketAnims.set(ball.id, { fromX, fromZ, px: pocket.x, pz: pocket.z, t0: now });
          this.spawn('pocket', pocket.x, pocket.z, now, 720, 1, ball.id === 0 ? '#ffffff' : ballColor(ball.id));
        }
        this.trails.delete(ball.id);
        this.handlers.onPocket?.(ball.id);
        continue;
      }
      const trail = this.trails.get(ball.id) ?? [];
      const tail = trail[trail.length - 1];
      if (!tail || Math.hypot(tail.x - ball.x, tail.z - ball.z) > 0.004) {
        trail.push({ x: ball.x, z: ball.z });
        if (trail.length > TRAIL_POINTS) trail.shift();
      } else if (trail.length > 0) {
        trail.shift(); // Decelerating ball: let the trail catch up and fade
      }
      this.trails.set(ball.id, trail);
    }
  }

  private flushSounds(simTime: number, now: number) {
    while (this.soundCursor < this.soundEvents.length && this.soundEvents[this.soundCursor].t <= simTime) {
      const ev = this.soundEvents[this.soundCursor];
      this.soundCursor += 1;
      if (ev.kind === 'ball') {
        poolAudio.ballHit(ev.intensity);
        this.spawnImpact(now, ev.intensity);
      } else if (ev.kind === 'cushion') {
        poolAudio.cushionHit(ev.intensity);
        this.spawnCushion(now, ev.intensity);
      } else if (ev.kind === 'pocket') {
        poolAudio.pocketDrop();
      }
    }
  }

  private spawn(kind: Effect['kind'], x: number, z: number, now: number, life: number, intensity: number, color: string) {
    this.effects.push({ kind, x, z, t0: now, life, intensity, color });
    if (this.effects.length > 40) this.effects.shift();
  }

  /** Ball-ball clack flash at the closest touching pair. */
  private spawnImpact(now: number, intensity: number) {
    const live = this.displayedBalls.filter(b => !b.pocketed);
    let best: [DisplayBall, DisplayBall] | null = null;
    let bestD = R * 2.6;
    for (let i = 0; i < live.length; i += 1) {
      for (let j = i + 1; j < live.length; j += 1) {
        const d = Math.hypot(live[i].x - live[j].x, live[i].z - live[j].z);
        if (d < bestD) {
          bestD = d;
          best = [live[i], live[j]];
        }
      }
    }
    if (!best) return;
    this.spawn('impact', (best[0].x + best[1].x) / 2, (best[0].z + best[1].z) / 2, now, 300, clamp(intensity, 0.2, 1), '#ffffff');
  }

  /** Soft cushion flash where the nearest ball meets the rail nose. */
  private spawnCushion(now: number, intensity: number) {
    let best: { x: number; z: number } | null = null;
    let bestGap = R * 1.6;
    for (const b of this.displayedBalls) {
      if (b.pocketed) continue;
      const gaps: Array<[number, number, number]> = [
        [HALF_LENGTH - b.x, HALF_LENGTH, b.z],
        [b.x + HALF_LENGTH, -HALF_LENGTH, b.z],
        [HALF_WIDTH - b.z, b.x, HALF_WIDTH],
        [b.z + HALF_WIDTH, b.x, -HALF_WIDTH]
      ];
      for (const [gap, x, z] of gaps) {
        if (gap < bestGap) {
          bestGap = gap;
          best = { x, z };
        }
      }
    }
    if (best) this.spawn('cushion', best.x, best.z, now, 260, clamp(intensity, 0.2, 1), '#ffffff');
  }

  // --- Static Table Cache ---

  private ensureTableCache(theme: ClothTheme) {
    const key = `${this.width}x${this.height}@${this.dpr}|${this.portrait ? 'P' : 'L'}|${theme.id}`;
    if (this.tableCache && this.cacheKey === key) return;
    this.cacheKey = key;

    const off = document.createElement('canvas');
    off.width = Math.round(this.width * this.dpr);
    off.height = Math.round(this.height * this.dpr);
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    this.drawStaticTable(ctx, theme);
    ctx.restore();
    this.tableCache = off;
  }

  private drawStaticTable(ctx: CanvasRenderingContext2D, theme: ClothTheme) {
    ctx.save();
    ctx.translate(this.centerX, this.centerY);
    if (this.portrait) {
      ctx.rotate(-Math.PI / 2);
    }
    drawChinese8BallTable(ctx, theme, this.scale, { detailed: true });
    ctx.restore();
  }

  // --- Frame Render ---

  private render(now: number) {
    const ctx = this.ctx;
    const theme = clothTheme(this.options.clothId);
    this.ensureTableCache(theme);

    // Always reset transform cleanly at frame start so a transform can never leak across frames
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Draw cached static table
    if (this.tableCache) {
      ctx.drawImage(this.tableCache, 0, 0, this.width, this.height);
    }

    const game = this.game;
    if (!game) return;

    // 2. Ball-in-hand placement highlight zone
    if (!this.playing && game.phase === 'aim' && game.ballInHand && this.options.interactive) {
      this.drawPlacementZone(ctx, game, now);
    }

    // 3. Aiming state
    const cueBall = this.displayedBalls.find(b => b.id === 0);
    const showAim = !this.playing && game.phase === 'aim' && cueBall && !cueBall.pocketed;
    const aimHit = showAim && cueBall ? computeAimHit(game.balls, cueBall as Ball, this.aim) : null;
    const aimPocket = aimHit ? predictPocket(game.balls, aimHit) : null;
    const aimLegal = aimHit?.kind === 'ball' && aimHit.targetId != null ? isLegalTarget(game, aimHit.targetId) : true;

    // 4. Pocket glow for a predicted pot (under the balls so drops still read clearly)
    if (aimPocket && aimLegal) {
      this.drawPocketTarget(ctx, aimPocket, now);
    }

    // 5. Motion trails while rolling
    if (this.playing) this.drawTrails(ctx);

    // 6. Balls on the table (shadows first, then spheres) + balls mid-drop into pockets
    const onTable = this.displayedBalls.filter(b => !b.pocketed);
    for (const ball of onTable) this.drawBallShadow(ctx, ball);
    for (const ball of this.displayedBalls) {
      if (!ball.pocketed) continue;
      const anim = this.pocketAnims.get(ball.id);
      if (!anim) continue;
      const k = clamp((now - anim.t0) / POCKET_ANIM_MS, 0, 1);
      if (k >= 1) continue;
      const e = easeOutCubic(k);
      this.drawBall(ctx, theme, {
        ...ball,
        x: anim.fromX + (anim.px - anim.fromX) * e,
        z: anim.fromZ + (anim.pz - anim.fromZ) * e
      }, k);
    }
    for (const ball of onTable) this.drawBall(ctx, theme, ball, 0);

    // 7. Target ball focus ring
    if (aimHit?.kind === 'ball' && aimHit.targetX != null && aimHit.targetZ != null) {
      const [tx, ty] = this.worldToScreen(aimHit.targetX, aimHit.targetZ);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, R * this.scale * (1.22 + pulse * 0.08), 0, Math.PI * 2);
      ctx.strokeStyle = aimLegal ? `rgba(255, 255, 255, ${0.45 + pulse * 0.3})` : 'rgba(248, 113, 113, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // 8. Ball-in-hand pulsing halo around cue ball
    if (!this.playing && game.phase === 'aim' && game.ballInHand && cueBall && !cueBall.pocketed && this.options.interactive) {
      const [cx, cy] = this.worldToScreen(cueBall.x, cueBall.z);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R * this.scale * (1.42 + pulse * 0.25), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -now * 0.01;
      ctx.stroke();
      ctx.restore();
    }

    // 9. Aiming laser, ghost ball & trajectory vectors
    if (showAim && cueBall && aimHit) {
      this.drawAimGuides(ctx, cueBall, aimHit, aimPocket, aimLegal, now);
    }

    // 10. Transient effects (impacts, cushion kisses, pocket bursts)
    this.drawEffects(ctx, now);

    // 11. Cue stick: aiming, thrust, then a short follow-through that fades out
    if (showAim && cueBall) {
      const idle = this.options.interactive && this.options.pullPower <= 0.001 && this.dragMode === 'none'
        ? (0.5 + 0.5 * Math.sin(now * 0.0032)) * 0.012
        : 0;
      this.drawCueStick(ctx, cueBall, this.options.pullPower + idle, 1);
    } else if (this.playing && this.strikeOrigin) {
      const elapsed = this.playStart === 0 ? 0 : Math.max(0, now - this.playStart);
      if (elapsed < this.strikeAnimMs) {
        const t = clamp(elapsed / this.strikeAnimMs, 0, 1);
        const accel = t * t * t; // cue accelerates through the ball
        this.drawCueStick(ctx, this.strikeOrigin, this.playPower * (1 - accel) - accel * 0.02, 1);
      } else {
        const follow = elapsed - this.strikeAnimMs;
        const FOLLOW_MS = 320;
        if (follow < FOLLOW_MS) {
          const k = follow / FOLLOW_MS;
          const through = -0.02 - 0.05 * this.playPower * easeOutCubic(Math.min(1, k * 2.4));
          this.drawCueStick(ctx, this.strikeOrigin, through, 1 - easeOutCubic(k));
        }
      }
    }
    this.fadeEdges(ctx);
  }

  /** A long cue leaves the canvas: dissolve it in the empty margin instead of cutting it off hard. */
  private fadeEdges(ctx: CanvasRenderingContext2D) {
    const m = 12; // never exceeds the minimum table margin in resize()
    const w = this.width;
    const h = this.height;
    const strips: Array<[number, number, number, number, number, number, number, number]> = [
      [0, 0, m, h, 0, 0, m, 0],
      [w - m, 0, m, h, w, 0, w - m, 0],
      [0, 0, w, m, 0, 0, 0, m],
      [0, h - m, w, m, 0, h, 0, h - m]
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (const [x, y, sw, sh, x0, y0, x1, y1] of strips) {
      const fade = ctx.createLinearGradient(x0, y0, x1, y1);
      fade.addColorStop(0, '#000000');
      fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fade;
      ctx.fillRect(x, y, sw, sh);
    }
    ctx.restore();
  }

  private drawTrails(ctx: CanvasRenderingContext2D) {
    const rPx = R * this.scale;
    ctx.save();
    ctx.lineCap = 'round';
    for (const [id, trail] of this.trails) {
      if (trail.length < 3) continue;
      const color = id === 0 ? '#ffffff' : ballColor(id);
      for (let i = 1; i < trail.length; i += 1) {
        const k = i / trail.length;
        const [x0, y0] = this.worldToScreen(trail[i - 1].x, trail[i - 1].z);
        const [x1, y1] = this.worldToScreen(trail[i].x, trail[i].z);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = hexToRgba(color, k * (id === 0 ? 0.16 : 0.12));
        ctx.lineWidth = rPx * 1.3 * k;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPocketTarget(ctx: CanvasRenderingContext2D, pocket: (typeof POCKET_POSITIONS)[number], now: number) {
    const [px, py] = this.worldToScreen(pocket.x, pocket.z);
    const pr = pocket.r * this.scale;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.007);
    ctx.save();
    const glow = ctx.createRadialGradient(px, py, pr * 0.4, px, py, pr * 1.9);
    glow.addColorStop(0, `rgba(134, 239, 172, ${0.28 + pulse * 0.12})`);
    glow.addColorStop(1, 'rgba(134, 239, 172, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, pr * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, pr * (1.08 + pulse * 0.08), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(187, 247, 208, ${0.6 + pulse * 0.3})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawEffects(ctx: CanvasRenderingContext2D, now: number) {
    if (!this.effects.length) return;
    const rPx = R * this.scale;
    this.effects = this.effects.filter(fx => now - fx.t0 < fx.life);
    ctx.save();
    for (const fx of this.effects) {
      const k = clamp((now - fx.t0) / fx.life, 0, 1);
      const e = easeOutCubic(k);
      const fade = 1 - k;
      const [x, y] = this.worldToScreen(fx.x, fx.z);
      if (fx.kind === 'pocket') {
        const pocket = nearestPocket(fx.x, fx.z);
        const pr = pocket.r * this.scale;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, pr * (1.2 + e * 1.2));
        glow.addColorStop(0, hexToRgba(fx.color, 0.55 * fade));
        glow.addColorStop(1, hexToRgba(fx.color, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, pr * (1.2 + e * 1.2), 0, Math.PI * 2);
        ctx.fill();
        for (const delay of [0, 0.22]) {
          const kk = clamp((k - delay) / (1 - delay), 0, 1);
          if (kk <= 0 || kk >= 1) continue;
          ctx.beginPath();
          ctx.arc(x, y, pr * (0.9 + easeOutCubic(kk) * 1.5), 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(fx.color === '#ffffff' ? '#ffffff' : fx.color, 0.85 * (1 - kk));
          ctx.lineWidth = 2.4 * (1 - kk) + 0.6;
          ctx.stroke();
        }
        continue;
      }
      const base = fx.kind === 'impact' ? 0.35 : fx.kind === 'strike' ? 0.5 : 0.25;
      const grow = fx.kind === 'impact' ? 1.5 : fx.kind === 'strike' ? 1.4 : 1.1;
      const alpha = (fx.kind === 'cushion' ? 0.45 : 0.75) * fx.intensity * fade;
      if (fx.kind !== 'cushion') {
        const core = ctx.createRadialGradient(x, y, 0, x, y, rPx * (0.5 + e * 0.6));
        core.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.8})`);
        core.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(x, y, rPx * (0.5 + e * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, rPx * (base + e * grow), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 1.6 * fade + 0.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlacementZone(ctx: CanvasRenderingContext2D, game: GameState, now: number) {
    const pulse = 0.08 + 0.04 * Math.sin(now * 0.004);
    const minX = -HALF_LENGTH;
    const maxX = game.ballInHand === 'kitchen' ? KITCHEN_LINE : HALF_LENGTH;
    const minZ = -HALF_WIDTH;
    const maxZ = HALF_WIDTH;

    const [x1, y1] = this.worldToScreen(minX, minZ);
    const [x2, y2] = this.worldToScreen(maxX, maxZ);
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);

    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
    ctx.restore();
  }

  private drawBallShadow(ctx: CanvasRenderingContext2D, ball: { x: number; z: number }) {
    const [sx, sy] = this.worldToScreen(ball.x, ball.z);
    const rPx = R * this.scale;
    // Overhead lamp sits above table centre: shadows lean outward from the middle
    const [cx, cy] = this.worldToScreen(0, 0);
    const lean = (rPx * 0.45) / Math.max(1, Math.hypot(this.width, this.height) / 2);
    const ox = (sx - cx) * lean + rPx * 0.1;
    const oy = (sy - cy) * lean + rPx * 0.18;
    ctx.save();
    const grad = ctx.createRadialGradient(sx + ox, sy + oy, rPx * 0.2, sx + ox, sy + oy, rPx * 1.18);
    grad.addColorStop(0, 'rgba(4, 12, 8, 0.42)');
    grad.addColorStop(0.65, 'rgba(4, 12, 8, 0.22)');
    grad.addColorStop(1, 'rgba(4, 12, 8, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx + ox, sy + oy, rPx * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D, theme: ClothTheme, ball: DisplayBall, drop: number) {
    const [sx, sy] = this.worldToScreen(ball.x, ball.z);
    const scaleDrop = 1 - drop * 0.42;
    const rPx = Math.max(3, R * this.scale * scaleDrop);
    const color = ballColor(ball.id);
    const isStripe = ball.id >= 9 && ball.id <= 15;

    ctx.save();
    if (drop > 0) {
      ctx.globalAlpha = drop < 0.55 ? 1 : Math.max(0, 1 - (drop - 0.55) / 0.45);
    }

    // Clip to sphere
    ctx.beginPath();
    ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
    ctx.clip();

    // Base coat (ivory for cue & stripes, ball color for solids & 8)
    ctx.fillStyle = isStripe || ball.id === 0 ? '#fbfaf5' : color;
    ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);

    // 3D quaternion projection for stripe band & number badge
    // Physics world: x=right (or up in portrait), y=up (towards viewer!), z=down (or right in portrait)
    const { qx, qy, qz, qw } = ball;

    const toLocal2D = (vx: number, vy: number, vz: number): [number, number, number] => {
      // Returns [screenOffsetX_unit, screenOffsetY_unit, facingViewer_unit]
      if (this.portrait) {
        return [vz, -vx, vy];
      }
      return [vx, vz, vy];
    };

    if (isStripe) {
      // Draw colored equatorial band perpendicular to rotated pole axis (0, 0, 1)
      const [px, py, pz] = rotateVecByQuat(0, 0, 1, qx, qy, qz, qw);
      const [u2x, u2y, uz] = toLocal2D(px, py, pz);
      const bandAngle = Math.atan2(u2y, u2x);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(bandAngle);
      // Band thickness narrows slightly as pole tilts toward viewer
      const bandHalf = rPx * (0.58 + 0.14 * (1 - Math.abs(uz)));
      ctx.fillStyle = color;
      ctx.fillRect(-bandHalf, -rPx * 1.2, bandHalf * 2, rPx * 2.4);
      ctx.restore();
    }

    if (ball.id === 0) {
      // Cue ball training red dot (projected on +Y / -Y poles so spin is visibly readable)
      for (const sign of [1, -1]) {
        const [rx, ry, rz] = rotateVecByQuat(0, sign, 0, qx, qy, qz, qw);
        const [u2x, u2y, facing] = toLocal2D(rx, ry, rz);
        if (facing > 0.1) {
          ctx.beginPath();
          ctx.arc(sx + u2x * rPx * 0.72, sy + u2y * rPx * 0.72, Math.max(1.5, rPx * 0.16 * facing), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(220, 48, 48, 0.78)';
          ctx.fill();
        }
      }
    } else {
      // Two opposite number medallions on +Y and -Y local poles (so top-down always shows crisp numbers at rest!)
      for (const sign of [1, -1]) {
        const [rx, ry, rz] = rotateVecByQuat(0, sign, 0, qx, qy, qz, qw);
        const [u2x, u2y, facing] = toLocal2D(rx, ry, rz);
        if (facing > 0.15) {
          const cx = sx + u2x * rPx * 0.74;
          const cy = sy + u2y * rPx * 0.74;
          const tiltAngle = Math.atan2(u2y, u2x);
          const badgeR = rPx * 0.45;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(tiltAngle);
          ctx.scale(Math.max(0.25, facing), 1);
          ctx.rotate(-tiltAngle);
          ctx.beginPath();
          ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = '#fcfbf7';
          ctx.fill();
          if (rPx >= 8) {
            ctx.fillStyle = '#181a1e';
            ctx.font = `700 ${Math.max(7, Math.round(rPx * 0.62))}px system-ui, -apple-system, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(ball.id), 0, 0.5);
          }
          ctx.restore();
        }
      }
    }

    // 3D Spherical shading (overhead studio light from top-left)
    const shadeGrad = ctx.createRadialGradient(
      sx - rPx * 0.34,
      sy - rPx * 0.34,
      rPx * 0.06,
      sx,
      sy,
      rPx * 1.05
    );
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    shadeGrad.addColorStop(0.38, 'rgba(255, 255, 255, 0.02)');
    shadeGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
    shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);

    // Glossy specular highlight
    ctx.beginPath();
    ctx.ellipse(sx - rPx * 0.32, sy - rPx * 0.34, rPx * 0.28, rPx * 0.17, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fill();

    // Felt bounce light along the lower rim
    const bounce = ctx.createRadialGradient(sx + rPx * 0.45, sy + rPx * 0.55, rPx * 0.1, sx + rPx * 0.45, sy + rPx * 0.55, rPx * 0.9);
    bounce.addColorStop(0, hexToRgba(theme.feltCenter, 0.28));
    bounce.addColorStop(1, hexToRgba(theme.feltCenter, 0));
    ctx.fillStyle = bounce;
    ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);

    // Sinking into the pocket well: darken as it falls
    if (drop > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.75, drop * 0.9)})`;
      ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);
    }

    ctx.restore();

    // Subtle crisp anti-aliased edge ring
    ctx.save();
    if (drop > 0) ctx.globalAlpha = Math.max(0, 1 - drop);
    ctx.beginPath();
    ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  private drawAimGuides(
    ctx: CanvasRenderingContext2D,
    cue: { x: number; z: number },
    hit: AimHit,
    pocket: (typeof POCKET_POSITIONS)[number] | null,
    legal: boolean,
    now: number
  ) {
    const [cx, cy] = this.worldToScreen(cue.x, cue.z);
    const [gx, gy] = this.worldToScreen(hit.ghostX, hit.ghostZ);
    const rPx = R * this.scale;
    const guideColor = legal ? 'rgba(255, 255, 255, 0.92)' : 'rgba(248, 113, 113, 0.92)';

    ctx.save();

    // Main cue-to-ghost aiming line: soft glow underlay + marching dashes
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(gx, gy);
    ctx.strokeStyle = legal ? 'rgba(255, 255, 255, 0.14)' : 'rgba(248, 113, 113, 0.16)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = guideColor;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -now * 0.018;
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost ball impact circle
    ctx.beginPath();
    ctx.arc(gx, gy, rPx, 0, Math.PI * 2);
    ctx.fillStyle = legal ? 'rgba(255, 255, 255, 0.18)' : 'rgba(248, 113, 113, 0.2)';
    ctx.fill();
    ctx.strokeStyle = guideColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, gy, Math.max(1.4, rPx * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = guideColor;
    ctx.fill();

    if (!legal) {
      // Warning cross on illegal target
      const cross = rPx * 0.42;
      ctx.beginPath();
      ctx.moveTo(gx - cross, gy - cross);
      ctx.lineTo(gx + cross, gy + cross);
      ctx.moveTo(gx + cross, gy - cross);
      ctx.lineTo(gx - cross, gy + cross);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const guideScale = this.options.guideMode === 'long' ? 1 : 0.48;

    if (hit.kind === 'ball' && hit.targetX != null && hit.targetZ != null) {
      // Target ball trajectory line
      const [tx, ty] = this.worldToScreen(hit.targetX, hit.targetZ);
      let objLen = 0.56 * guideScale;
      if (pocket && this.options.guideMode === 'long') {
        // Run the object line all the way into the predicted pocket
        objLen = Math.max(0, (pocket.x - hit.targetX) * hit.normalX + (pocket.z - hit.targetZ) * hit.normalZ);
      }
      const [ox2, oy2] = this.worldToScreen(hit.targetX + hit.normalX * objLen, hit.targetZ + hit.normalZ * objLen);
      const objGrad = ctx.createLinearGradient(tx, ty, ox2, oy2);
      const objColor = pocket ? '187, 247, 208' : '255, 245, 200';
      objGrad.addColorStop(0, `rgba(${objColor}, 0.98)`);
      objGrad.addColorStop(1, `rgba(${objColor}, ${pocket ? 0.85 : 0.15})`);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(ox2, oy2);
      ctx.strokeStyle = objGrad;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Cue ball post-contact deflection vector (tangent line + subtle high/low spin hint)
      const dx = Math.cos(this.aim);
      const dz = Math.sin(this.aim);
      const dot = dx * hit.normalX + dz * hit.normalZ;
      let defX = dx - dot * hit.normalX;
      let defZ = dz - dot * hit.normalZ;
      const defLen = Math.hypot(defX, defZ);
      if (defLen > 0.04) {
        defX /= defLen;
        defZ /= defLen;
        // Blend slightly with forward/backward spin for visual intuition
        const spinBias = this.options.spinY * 0.35;
        const bx = defX + dx * spinBias;
        const bz = defZ + dz * spinBias;
        const blen = Math.hypot(bx, bz) || 1;
        const cueOutLen = 0.24 * guideScale * Math.min(1, defLen * 1.35 + Math.abs(spinBias));
        const [cx2, cy2] = this.worldToScreen(hit.ghostX + (bx / blen) * cueOutLen, hit.ghostZ + (bz / blen) * cueOutLen);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(cx2, cy2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      // Cushion rebound reflection hint
      const dx = Math.cos(this.aim);
      const dz = Math.sin(this.aim);
      const dot = dx * hit.normalX + dz * hit.normalZ;
      const rx = dx - 2 * dot * hit.normalX;
      const rz = dz - 2 * dot * hit.normalZ;
      const reboundLen = 0.26 * guideScale;
      const [rx2, ry2] = this.worldToScreen(hit.ghostX + rx * reboundLen, hit.ghostZ + rz * reboundLen);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(rx2, ry2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawCueStick(ctx: CanvasRenderingContext2D, cueBall: { x: number; z: number }, pullPower: number, alpha = 1) {
    const safePower = Number.isFinite(pullPower) ? pullPower : 0;
    const style = cueStyle(this.options.cueId);
    const [cx, cy] = this.worldToScreen(cueBall.x, cueBall.z);
    // Compute screen-space aim angle
    const [ax, ay] = this.worldToScreen(cueBall.x + Math.cos(this.aim), cueBall.z + Math.sin(this.aim));
    const screenAngle = Math.atan2(ay - cy, ax - cx);

    const s = this.scale;
    const gap = (R + 0.022 + Math.max(-0.02, safePower) * 0.26) * s;
    const cueLen = 1.18 * s;
    const tipHalf = Math.max(2.2, 0.0068 * s);
    const buttHalf = Math.max(5.2, 0.0155 * s);
    const tipLen = Math.max(5, 0.016 * s);
    const ferruleLen = Math.max(7, 0.024 * s);
    const shaftLen = cueLen * 0.56;
    const wrapLen = cueLen * 0.24;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(cx, cy);
    ctx.rotate(screenAngle + Math.PI); // +X now points away from cue ball along the cue stick

    // Drop shadow under cue stick
    ctx.save();
    // The context is rotated with the cue: undo that so the shadow always falls down-right on screen
    const shadowAngle = -(screenAngle + Math.PI);
    ctx.translate(
      4 * Math.cos(shadowAngle) - 7 * Math.sin(shadowAngle),
      4 * Math.sin(shadowAngle) + 7 * Math.cos(shadowAngle)
    );
    ctx.beginPath();
    ctx.moveTo(gap, -tipHalf);
    ctx.lineTo(gap + cueLen, -buttHalf);
    ctx.lineTo(gap + cueLen, buttHalf);
    ctx.lineTo(gap, tipHalf);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();
    ctx.restore();

    // Subtle tactile highlight when hovering or dragging the cue stick to aim
    const cueActive = !this.playing && this.options.interactive && (this.dragMode === 'aim-cue' || this.hoveringCue);
    if (cueActive) {
      const grabbing = this.dragMode === 'aim-cue';
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(gap - 2, -(tipHalf + 2.5));
      ctx.lineTo(gap + cueLen + 2, -(buttHalf + 3));
      ctx.lineTo(gap + cueLen + 2, buttHalf + 3);
      ctx.lineTo(gap - 2, tipHalf + 2.5);
      ctx.closePath();
      ctx.strokeStyle = grabbing ? 'rgba(255, 245, 210, 0.72)' : 'rgba(255, 248, 224, 0.38)';
      ctx.lineWidth = grabbing ? 2.5 : 1.8;
      ctx.shadowColor = grabbing ? 'rgba(255, 232, 168, 0.55)' : 'rgba(255, 240, 195, 0.32)';
      ctx.shadowBlur = grabbing ? 10 : 6;
      ctx.stroke();
      ctx.restore();
    }

    const widthAt = (d: number) => tipHalf + (buttHalf - tipHalf) * clamp(d / cueLen, 0, 1);

    const drawSegment = (d0: number, d1: number, fill: string | CanvasGradient) => {
      const w0 = widthAt(d0);
      const w1 = widthAt(d1);
      ctx.beginPath();
      ctx.moveTo(gap + d0, -w0);
      ctx.lineTo(gap + d1, -w1);
      ctx.lineTo(gap + d1, w1);
      ctx.lineTo(gap + d0, w0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    // 1. Chalked blue leather tip
    drawSegment(0, tipLen, style.tip);
    // 2. Ivory ferrule
    drawSegment(tipLen, tipLen + ferruleLen, style.ferrule);
    // 3. Tapered wood shaft
    const shaftStart = tipLen + ferruleLen;
    const shaftEnd = shaftStart + shaftLen;
    const shaftGrad = ctx.createLinearGradient(gap + shaftStart, 0, gap + shaftEnd, 0);
    shaftGrad.addColorStop(0, style.shaft);
    shaftGrad.addColorStop(1, style.shaftMid);
    drawSegment(shaftStart, shaftEnd, shaftGrad);

    // 4. Decorative metallic joint ring
    const ringLen = Math.max(4, 0.012 * s);
    drawSegment(shaftEnd, shaftEnd + ringLen, style.ring);

    // 5. Textured wrap grip
    const wrapStart = shaftEnd + ringLen;
    const wrapEnd = wrapStart + wrapLen;
    drawSegment(wrapStart, wrapEnd, style.wrap);

    // 6. Butt sleeve & cap
    drawSegment(wrapEnd, cueLen, style.butt);
    drawSegment(cueLen - Math.max(5, 0.016 * s), cueLen, style.ring);

    // Rounded cylinder shading: darker flanks across the whole taper
    const flank = ctx.createLinearGradient(0, -buttHalf, 0, buttHalf);
    flank.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    flank.addColorStop(0.32, 'rgba(0, 0, 0, 0)');
    flank.addColorStop(0.62, 'rgba(0, 0, 0, 0)');
    flank.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    drawSegment(0, cueLen, flank);

    // Subtle cylindrical top highlight along entire cue length
    ctx.beginPath();
    ctx.moveTo(gap + tipLen, -tipHalf * 0.42);
    ctx.lineTo(gap + cueLen, -buttHalf * 0.42);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = Math.max(1, tipHalf * 0.42);
    ctx.stroke();

    ctx.restore();
  }
}

const lobbyTableCache = new WeakMap<HTMLCanvasElement, { key: string; table: HTMLCanvasElement }>();

/** The static table (with a thick wooden body under it) only changes with cloth or size. */
function lobbyTable(canvas: HTMLCanvasElement, theme: ClothTheme, scale: number, dpr: number) {
  const key = `${canvas.width}x${canvas.height}|${theme.id}`;
  const cached = lobbyTableCache.get(canvas);
  if (cached?.key === key) return cached.table;
  const table = document.createElement('canvas');
  table.width = canvas.width;
  table.height = canvas.height;
  const ctx = table.getContext('2d');
  if (ctx) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(dpr, dpr);
    const bodyW = OUTER_HALF_L * 2 * scale;
    const bodyH = OUTER_HALF_W * 2 * scale;
    const depth = scale * 0.13;
    const body = ctx.createLinearGradient(0, bodyH / 2 - depth, 0, bodyH / 2 + depth);
    body.addColorStop(0, theme.railDark);
    body.addColorStop(1, '#1b0e07');
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = scale * 0.09 * dpr;
    ctx.shadowOffsetY = scale * 0.03 * dpr;
    ctx.beginPath();
    ctx.roundRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH + depth, RAIL_W * scale);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    drawChinese8BallTable(ctx, theme, scale, { detailed: true });
  }
  lobbyTableCache.set(canvas, { key, table });
  return table;
}

/** Lightweight miniature pool table preview for the Lobby hero. */
export function drawLobbyTablePreview(
  canvas: HTMLCanvasElement,
  clothId: string,
  cueId: string,
  time = 0
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 480;
  const h = canvas.clientHeight || 270;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  // Idle stroke rhythm: slow draw back, quick feather forward
  const cycle = (time % 2600) / 2600;
  const stroke = cycle < 0.78 ? easeOutCubic(cycle / 0.78) : 1 - Math.pow((cycle - 0.78) / 0.22, 2);
  const pull = 0.012 + stroke * 0.07;

  const theme = clothTheme(clothId);
  const cue = cueStyle(cueId);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  ctx.scale(dpr, dpr);

  // Leave room for the cue butt on the left and the table body plus its shadow below
  const scale = Math.min((w - 8) / ((OUTER_HALF_L + 0.14) * 2), (h - 8) / ((OUTER_HALF_W + 0.24) * 2));
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();
  ctx.translate(cx, cy);

  ctx.drawImage(lobbyTable(canvas, theme, scale, dpr), -w / 2, -h / 2, w, h);

  // Cue ball & 15-ball triangle preview
  const rPx = Math.max(4, R * scale);
  const drawMiniBall = (wx: number, wz: number, id: number) => {
    const bx = wx * scale;
    const by = wz * scale;
    ctx.beginPath();
    ctx.arc(bx + 1.5, by + 2, rPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, rPx, 0, Math.PI * 2);
    ctx.fillStyle = id >= 9 ? '#fbfaf5' : ballColor(id);
    ctx.fill();
    if (id >= 9) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, rPx, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = ballColor(id);
      ctx.fillRect(bx - rPx, by - rPx * 0.48, rPx * 2, rPx * 0.96);
      ctx.restore();
    }
    const shade = ctx.createRadialGradient(bx - rPx * 0.34, by - rPx * 0.36, rPx * 0.05, bx, by, rPx);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    shade.addColorStop(0.22, 'rgba(255, 255, 255, 0.22)');
    shade.addColorStop(0.55, 'rgba(0, 0, 0, 0.04)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    ctx.beginPath();
    ctx.arc(bx, by, rPx, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
  };

  // Dotted aim preview line
  const cueX = -0.82;
  const apexX = 0.56;
  ctx.beginPath();
  ctx.moveTo(cueX * scale, 0);
  ctx.lineTo((apexX - R * 2) * scale, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -time * 0.012;
  ctx.stroke();
  ctx.setLineDash([]);

  drawMiniBall(cueX, 0, 0);

  const rackIds = [[1], [9, 2], [10, 8, 3], [11, 4, 12, 5], [7, 13, 6, 14, 15]];
  const rowGap = Math.sqrt(3) * R * 1.04;
  rackIds.forEach((row, ri) => {
    row.forEach((id, ci) => {
      drawMiniBall(apexX + ri * rowGap, (ci - (row.length - 1) / 2) * R * 2.06, id);
    });
  });

  // Preview cue stick angled cleanly behind cue ball
  const tipX = (cueX - R - 0.012 - pull) * scale;
  const cueLen = 0.72 * scale;
  const shaftGrad = ctx.createLinearGradient(tipX, 0, tipX - cueLen, 0);
  shaftGrad.addColorStop(0, cue.tip);
  shaftGrad.addColorStop(0.06, cue.ferrule);
  shaftGrad.addColorStop(0.1, cue.shaft);
  shaftGrad.addColorStop(0.65, cue.shaftMid);
  shaftGrad.addColorStop(0.7, cue.ring);
  shaftGrad.addColorStop(0.88, cue.wrap);
  shaftGrad.addColorStop(1, cue.butt);
  ctx.beginPath();
  ctx.moveTo(tipX, -2);
  ctx.lineTo(tipX - cueLen, -4.5);
  ctx.lineTo(tipX - cueLen, 4.5);
  ctx.lineTo(tipX, 2);
  ctx.closePath();
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
