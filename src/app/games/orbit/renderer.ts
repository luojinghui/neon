import {
  getLaneRadius,
  getTrackRadii,
  PLAYER_RADIUS,
  type OrbitEngine,
  type OrbitEntity
} from './engine';

export interface OrbitPalette {
  primary: string;
  accent: string;
  danger: string;
  warning: string;
  success: string;
  info: string;
  foreground: string;
  foregroundMuted: string;
  surface: string;
  surfaceInset: string;
  border: string;
  isDark: boolean;
}

interface StarFieldDot {
  angle: number;
  dist: number;
  size: number;
  phase: number;
  speed: number;
}

const STARFIELD: StarFieldDot[] = Array.from({ length: 44 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
  const s3 = Math.sin(i * 39.425 + 4.1) * 19532.1142;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  return {
    angle: r1 * Math.PI * 2,
    dist: 0.16 + r2 * 0.96,
    size: 0.9 + r3 * 1.8,
    phase: r1 * Math.PI * 2,
    speed: 0.04 + r3 * 0.08
  };
});

function readHslToken(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const raw = style.getPropertyValue(name).trim();
  return raw || fallback;
}

function hsl(channels: string, alpha?: number): string {
  if (alpha === undefined) return `hsl(${channels})`;
  return `hsl(${channels} / ${alpha})`;
}

export function resolveOrbitPalette(el: HTMLElement): OrbitPalette {
  const style = getComputedStyle(el);
  const isDark = document.documentElement.classList.contains('dark') || el.closest('.dark') !== null;
  return {
    primary: readHslToken(style, '--primary', '23 78% 60%'),
    accent: readHslToken(style, '--accent', '8 62% 64%'),
    danger: readHslToken(style, '--danger', '4 58% 57%'),
    warning: readHslToken(style, '--warning', '42 78% 54%'),
    success: readHslToken(style, '--success', '152 42% 46%'),
    info: readHslToken(style, '--info', '204 58% 54%'),
    foreground: readHslToken(style, '--foreground', isDark ? '30 10% 92%' : '24 18% 19%'),
    foregroundMuted: readHslToken(style, '--foreground-muted', isDark ? '26 6% 76%' : '24 7% 45%'),
    surface: readHslToken(style, '--surface', isDark ? '28 7% 23%' : '34 40% 100%'),
    surfaceInset: readHslToken(style, '--surface-inset', isDark ? '28 6% 30%' : '32 24% 94.5%'),
    border: readHslToken(style, '--border', isDark ? '28 6% 31%' : '30 16% 90%'),
    isDark
  };
}

function toneChannels(
  palette: OrbitPalette,
  tone: 'primary' | 'accent' | 'danger' | 'foreground' | 'warning' | 'success' | 'info'
): string {
  if (tone === 'primary') return palette.primary;
  if (tone === 'accent') return palette.accent;
  if (tone === 'danger') return palette.danger;
  if (tone === 'warning') return palette.warning;
  if (tone === 'success') return palette.success;
  if (tone === 'info') return palette.info;
  return palette.foreground;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.36;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHexagon(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function renderOrbitFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: OrbitEngine,
  palette: OrbitPalette,
  reducedMotion: boolean
) {
  const size = Math.min(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const unit = size * 0.46;

  ctx.clearRect(0, 0, width, height);

  // Cosmic nebula vignette + theme-tinted core aura
  const feverBoost = Math.min(0.1, Math.max(0, engine.combo - 2) * 0.014);
  const bgGrad = ctx.createRadialGradient(cx, cy, unit * 0.06, cx, cy, unit * 1.18);
  const auraAlpha = (palette.isDark ? 0.18 : 0.12) + feverBoost + engine.ringPulse * 0.09;
  bgGrad.addColorStop(0, hsl(engine.dashTimer > 0 ? palette.accent : palette.primary, auraAlpha));
  bgGrad.addColorStop(0.52, hsl(engine.combo >= 4 ? palette.accent : palette.primary, palette.isDark ? 0.06 : 0.04));
  bgGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Brief luminous flash on Dash / Shatter / Shield / Magnet / Comet
  if (!reducedMotion && engine.flashAlpha > 0.01) {
    const flashCh = toneChannels(palette, engine.flashTone);
    const flashGrad = ctx.createRadialGradient(cx, cy, unit * 0.15, cx, cy, unit * 1.15);
    flashGrad.addColorStop(0, hsl(flashCh, engine.flashAlpha * 0.28));
    flashGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = flashGrad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  if (!reducedMotion && engine.shake > 0.01) {
    const mag = engine.shake * size * 0.012;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  drawStarfield(ctx, cx, cy, unit, engine, palette, reducedMotion);
  drawAstrolabe(ctx, cx, cy, unit, engine, palette, reducedMotion);

  for (const tr of engine.tapRipples) {
    ctx.beginPath();
    ctx.arc(cx + tr.x * unit, cy + tr.y * unit, tr.radius * unit, 0, Math.PI * 2);
    ctx.strokeStyle = hsl(palette.primary, Math.max(0, tr.alpha * 0.45));
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  drawTracks(ctx, cx, cy, unit, engine, palette);

  if (engine.phase === 'playing' || engine.phase === 'paused') {
    drawCenterDial(ctx, cx, cy, unit, engine, palette);
  }

  for (const sw of engine.shockwaves) {
    const ch = toneChannels(palette, sw.tone);
    ctx.beginPath();
    ctx.arc(cx + sw.x * unit, cy + sw.y * unit, sw.radius * unit, 0, Math.PI * 2);
    ctx.strokeStyle = hsl(ch, Math.max(0, sw.alpha * 0.72));
    ctx.lineWidth = sw.lineWidth;
    ctx.stroke();
  }

  drawJumpFX(ctx, cx, cy, unit, engine, palette);

  for (const entity of engine.entities) {
    drawEntity(ctx, cx, cy, unit, entity, engine, palette);
  }

  if (engine.phase !== 'over') {
    drawPlayerTrail(ctx, cx, cy, unit, engine, palette);
    drawPlayerOrb(ctx, cx, cy, unit, engine, palette, reducedMotion);
  }

  drawParticles(ctx, cx, cy, unit, engine, palette);
  drawPopups(ctx, cx, cy, unit, engine, palette);

  ctx.restore();
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette,
  reducedMotion: boolean
) {
  const dashing = engine.dashTimer > 0;
  const speedBoost = dashing ? 3.2 : 1 + (engine.tier - 1) * 0.28;

  for (const s of STARFIELD) {
    const rot = reducedMotion ? 0 : engine.idleTime * s.speed * speedBoost;
    const a = s.angle + rot;
    const r = s.dist * unit;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(engine.idleTime * 1.9 + s.phase));
    const alpha = twinkle * (palette.isDark ? 0.55 : 0.34);

    if (dashing && !reducedMotion) {
      const prevA = a - 0.085;
      const x0 = cx + Math.cos(prevA) * r;
      const y0 = cy + Math.sin(prevA) * r;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x, y);
      ctx.strokeStyle = hsl(palette.accent, alpha * 0.9);
      ctx.lineWidth = s.size * 0.85;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      ctx.fillStyle = hsl(s.phase > 3.2 ? palette.primary : palette.foreground, alpha);
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawAstrolabe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette,
  reducedMotion: boolean
) {
  const outerHalo = unit * 0.95;
  const rot = reducedMotion ? 0 : engine.idleTime * (engine.dashTimer > 0 ? 0.28 : 0.09);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  const tickCount = 48;
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const major = i % 12 === 0;
    const medium = i % 4 === 0;
    const r1 = outerHalo - (major ? unit * 0.036 : medium ? unit * 0.022 : unit * 0.012);
    const r2 = outerHalo;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.strokeStyle = hsl(
      major && engine.combo >= 4 ? palette.primary : palette.foreground,
      major ? (palette.isDark ? 0.26 : 0.2) : (palette.isDark ? 0.09 : 0.075)
    );
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.stroke();
  }

  const radii = getTrackRadii(engine.trackCount);
  ctx.setLineDash([3, 7]);
  ctx.strokeStyle = hsl(palette.foreground, palette.isDark ? 0.1 : 0.08);
  ctx.lineWidth = 1;
  for (let i = 0; i < radii.length - 1; i++) {
    const mid = ((radii[i] + radii[i + 1]) / 2) * unit;
    ctx.beginPath();
    ctx.arc(0, 0, mid, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.restore();
}

function drawTracks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  const radii = getTrackRadii(engine.trackCount);
  const innerR = radii[0];
  const outerR = radii[radii.length - 1];

  ctx.beginPath();
  ctx.arc(cx, cy, ((innerR + outerR) / 2) * unit, 0, Math.PI * 2);
  ctx.strokeStyle = hsl(palette.surface, palette.isDark ? 0.22 : 0.44);
  ctx.lineWidth = (outerR - innerR) * unit;
  ctx.stroke();

  radii.forEach((normR, idx) => {
    const r = normR * unit;
    const active = engine.lane === idx;
    const pulse = engine.lanePulses[idx] || 0;
    const accentTone = engine.dashTimer > 0 ? palette.accent : palette.primary;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = active
      ? hsl(accentTone, palette.isDark ? 0.66 : 0.56)
      : hsl(palette.foreground, (palette.isDark ? 0.18 : 0.14) + pulse * 0.22);
    ctx.lineWidth = active ? 2.5 + pulse * 0.9 : 1.45;
    ctx.stroke();

    if (active || pulse > 0.05) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = hsl(accentTone, (active ? 0.16 : 0) + pulse * 0.22 + engine.ringPulse * 0.1);
      ctx.lineWidth = active ? 9 + pulse * 5 : 6 * pulse;
      ctx.stroke();
    }
  });
}

function drawJumpFX(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  for (const b of engine.jumpBeams) {
    const x0 = cx + Math.cos(b.angle) * b.fromRadius * unit;
    const y0 = cy + Math.sin(b.angle) * b.fromRadius * unit;
    const x1 = cx + Math.cos(b.angle) * b.toRadius * unit;
    const y1 = cy + Math.sin(b.angle) * b.toRadius * unit;

    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    const ch = b.wrap ? palette.accent : palette.primary;
    grad.addColorStop(0, hsl(ch, 0));
    grad.addColorStop(0.5, hsl(ch, b.alpha * 0.85));
    grad.addColorStop(1, hsl('0 0% 100%', b.alpha * 0.9));

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = grad;
    ctx.lineWidth = (b.wrap ? 5.2 : 3.4) * b.alpha;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  for (const g of engine.afterimages) {
    const x = cx + Math.cos(g.angle) * g.radius * unit;
    const y = cy + Math.sin(g.angle) * g.radius * unit;
    const r = PLAYER_RADIUS * unit * g.scale;
    const ch = g.dash ? palette.accent : palette.primary;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = hsl(ch, Math.max(0, g.alpha * 0.48));
    ctx.fill();
  }
}

function drawCenterDial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  const minTrackR = getTrackRadii(engine.trackCount)[0];
  const gaugeR = minTrackR * unit * 0.72;
  const startA = -Math.PI / 2;

  ctx.beginPath();
  ctx.arc(cx, cy, gaugeR, 0, Math.PI * 2);
  ctx.strokeStyle = hsl(palette.foreground, palette.isDark ? 0.1 : 0.08);
  ctx.lineWidth = 3;
  ctx.stroke();

  const fillRatio = engine.dashTimer > 0 ? engine.dashTimer / 0.44 : engine.dashEnergy;
  if (fillRatio > 0.005) {
    const ready = engine.dashEnergy >= 0.999 && engine.dashTimer <= 0;
    const pulse = ready ? 0.78 + Math.sin(engine.idleTime * 6.5) * 0.22 : 0.88;
    const ch = engine.dashTimer > 0 || ready ? palette.accent : palette.primary;
    ctx.beginPath();
    ctx.arc(cx, cy, gaugeR, startA, startA + Math.PI * 2 * fillRatio);
    ctx.strokeStyle = hsl(ch, pulse);
    ctx.lineCap = 'round';
    ctx.lineWidth = ready || engine.dashTimer > 0 ? 4.2 : 3;
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Magnet countdown inner ring when active
  if (engine.magnetTimer > 0) {
    const magR = gaugeR * 0.86;
    const magRatio = Math.min(1, engine.magnetTimer / 5.5);
    ctx.beginPath();
    ctx.arc(cx, cy, magR, startA, startA + Math.PI * 2 * magRatio);
    ctx.strokeStyle = hsl(palette.info, 0.85);
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  const dialScale = engine.trackCount === 3 ? 0.86 : 1;
  const scale = (1 + engine.scorePop * 0.14) * dialScale;
  ctx.save();
  ctx.translate(cx, cy - unit * 0.025 * dialScale);
  ctx.scale(scale, scale);
  ctx.fillStyle = hsl(palette.foreground, palette.isDark ? 0.94 : 0.88);
  ctx.font = `600 ${Math.round(unit * 0.27)}px var(--font-sans, system-ui, sans-serif)`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(engine.score), 0, 0);
  ctx.restore();

  if (engine.combo >= 2) {
    ctx.fillStyle = hsl(engine.combo >= 5 ? palette.accent : palette.primary, 0.95);
    ctx.font = `600 ${Math.round(unit * 0.092 * dialScale)}px var(--font-sans, system-ui, sans-serif)`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${engine.combo}`, cx, cy + unit * 0.125 * dialScale);
  }

  const dotY = cy + unit * 0.215 * dialScale;
  const dotGap = unit * 0.05 * dialScale;
  for (let i = 0; i < 5; i++) {
    const dx = cx + (i - 2) * dotGap;
    const active = i < engine.tier;
    ctx.beginPath();
    ctx.arc(dx, dotY, active ? 2.6 : 1.8, 0, Math.PI * 2);
    ctx.fillStyle = active ? hsl(palette.primary, 0.92) : hsl(palette.foreground, 0.2);
    ctx.fill();
  }
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  e: OrbitEntity,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  const normR = e.radiusOverride ?? getLaneRadius(e.lane, engine.trackCount);
  const r = normR * unit;
  const alpha = Math.min(1, e.spawnProgress);

  // Crisp contracting telegraph warning bracket before entity solidifies
  if (e.spawnProgress < 1) {
    const spread = 1 + (1 - e.spawnProgress) * 0.85;
    const ch =
      e.kind === 'fragile' || e.kind === 'solid'
        ? palette.danger
        : e.kind === 'coin' || e.kind === 'comet'
          ? palette.warning
          : e.kind === 'shield'
            ? palette.success
            : e.kind === 'magnet'
              ? palette.info
              : palette.primary;
    ctx.beginPath();
    ctx.arc(cx, cy, r, e.angle - e.arcHalf * spread, e.angle + e.arcHalf * spread);
    ctx.strokeStyle = hsl(ch, (1 - e.spawnProgress) * 0.72);
    ctx.lineWidth = e.kind === 'solid' || e.kind === 'fragile' ? 3 : 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 1. SOLID OBSTACLE — High-Contrast Armored Hazard Gate (Unmistakable!)
  if (e.kind === 'solid') {
    const thickness = unit * (engine.trackCount === 3 ? 0.072 : 0.084) * (0.72 + 0.28 * alpha);
    const pulse = 0.75 + Math.sin(engine.idleTime * 7 + e.id) * 0.25;

    ctx.save();
    // Outer warning halo so peripheral vision spots it immediately
    ctx.beginPath();
    ctx.arc(cx, cy, r, e.angle - e.arcHalf * 1.04, e.angle + e.arcHalf * 1.04);
    ctx.strokeStyle = hsl(palette.danger, alpha * 0.32 * pulse);
    ctx.lineWidth = thickness * 1.55;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Solid dark obsidian/ink core body
    ctx.beginPath();
    ctx.arc(cx, cy, r, e.angle - e.arcHalf, e.angle + e.arcHalf);
    ctx.strokeStyle = palette.isDark
      ? hsl('24 14% 12%', alpha * 0.96)
      : hsl('24 22% 16%', alpha * 0.94);
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Bright warning-amber & coral inner hazard chevrons
    const stripeCount = 5;
    for (let i = 0; i < stripeCount; i++) {
      const frac = -0.7 + (i / (stripeCount - 1)) * 1.4;
      const a = e.angle + frac * e.arcHalf;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.strokeStyle = i % 2 === 0 ? hsl(palette.warning, alpha * 0.95) : hsl(palette.danger, alpha * 0.92);
      ctx.lineWidth = Math.max(2, thickness * 0.18);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-thickness * 0.28, -thickness * 0.14);
      ctx.lineTo(thickness * 0.28, thickness * 0.14);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp outer rim borders (inner & outer arc edges)
    const edgeOffset = thickness * 0.46;
    ctx.strokeStyle = hsl(palette.warning, alpha * 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - edgeOffset, e.angle - e.arcHalf * 0.92, e.angle + e.arcHalf * 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r + edgeOffset, e.angle - e.arcHalf * 0.92, e.angle + e.arcHalf * 0.92);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // 2. FRAGILE OBSTACLE — Spiked Crimson Crystal Cluster (Smashable with Dash!)
  if (e.kind === 'fragile') {
    const dashReady = engine.dashEnergy >= 0.999 || engine.dashTimer > 0;
    const pulse = dashReady ? 1 + Math.sin(engine.idleTime * 9 + e.id) * 0.11 : 1 + Math.sin(engine.idleTime * 4 + e.id) * 0.04;
    const x = cx + Math.cos(e.angle) * r;
    const y = cy + Math.sin(e.angle) * r;
    const rad = unit * (engine.trackCount === 3 ? 0.062 : 0.07) * alpha * pulse;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(e.angle + Math.PI / 2);

    // Intense crimson danger bloom
    const glow = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad * 2.5);
    glow.addColorStop(0, hsl(palette.danger, alpha * (dashReady ? 0.62 : 0.38)));
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Target lock-on reticle when player's Dash is ready!
    if (dashReady) {
      ctx.save();
      ctx.rotate(engine.idleTime * 2.4);
      ctx.strokeStyle = hsl(palette.accent, alpha * 0.85);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Spiked 3-crystal ruby formation
    ctx.beginPath();
    ctx.moveTo(0, -rad * 1.4);
    ctx.lineTo(rad * 0.72, -rad * 0.55);
    ctx.lineTo(rad * 1.48, -rad * 0.32);
    ctx.lineTo(rad * 0.95, rad * 0.72);
    ctx.lineTo(0, rad * 1.25);
    ctx.lineTo(-rad * 0.95, rad * 0.72);
    ctx.lineTo(-rad * 1.48, -rad * 0.32);
    ctx.lineTo(-rad * 0.72, -rad * 0.55);
    ctx.closePath();
    ctx.fillStyle = hsl(palette.danger, alpha * 0.96);
    ctx.fill();
    ctx.strokeStyle = hsl('0 0% 100%', alpha * 0.55);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Bright internal fracture lightning lines
    ctx.strokeStyle = hsl('0 0% 100%', alpha * 0.92);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rad * 0.58, -rad * 0.42);
    ctx.lineTo(0, 0.08 * rad);
    ctx.lineTo(rad * 0.55, -rad * 0.36);
    ctx.moveTo(0, 0.08 * rad);
    ctx.lineTo(-rad * 0.16, rad * 0.75);
    ctx.stroke();

    ctx.restore();
    return;
  }

  const x = cx + Math.cos(e.angle) * r;
  const y = cy + Math.sin(e.angle) * r;

  // 3. GOLDEN STAR COIN ('coin') — 3D Spinning Gold Coin with Embossed Star!
  if (e.kind === 'coin') {
    const rad = unit * 0.048 * alpha;
    const spinScale = 0.42 + 0.58 * Math.abs(Math.cos(e.spin * 0.85));

    ctx.save();
    ctx.translate(x, y);

    // Warm golden glow
    const glow = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad * 2.5);
    glow.addColorStop(0, hsl(palette.warning, alpha * 0.52));
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 3D Coin disc
    ctx.scale(spinScale, 1);
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fillStyle = hsl(palette.warning, alpha);
    ctx.fill();
    ctx.strokeStyle = hsl('48 100% 88%', alpha * 0.95);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Embossed bright 4-point star inside coin
    ctx.fillStyle = hsl('48 100% 94%', alpha * 0.95);
    drawFourPointStar(ctx, rad * 0.62);

    ctx.restore();
    return;
  }

  // 4. ENERGY SHIELD BUBBLE ('shield') — Emerald/Cyan Hexagonal Halo!
  if (e.kind === 'shield') {
    const rad = unit * 0.056 * alpha * (0.94 + Math.sin(e.age * 5.5) * 0.08);
    ctx.save();
    ctx.translate(x, y);

    const glow = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad * 2.6);
    glow.addColorStop(0, hsl(palette.success, alpha * 0.5));
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Translucent hex bubble
    drawHexagon(ctx, rad * 1.08);
    ctx.fillStyle = hsl(palette.success, alpha * 0.28);
    ctx.fill();
    ctx.strokeStyle = hsl(palette.success, alpha * 0.95);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Crisp inner shield crest
    ctx.beginPath();
    ctx.moveTo(0, -rad * 0.56);
    ctx.lineTo(rad * 0.46, -rad * 0.34);
    ctx.lineTo(rad * 0.38, rad * 0.22);
    ctx.lineTo(0, rad * 0.58);
    ctx.lineTo(-rad * 0.38, rad * 0.22);
    ctx.lineTo(-rad * 0.46, -rad * 0.34);
    ctx.closePath();
    ctx.fillStyle = hsl('0 0% 100%', alpha * 0.92);
    ctx.fill();

    ctx.restore();
    return;
  }

  // 5. STAR MAGNET ('magnet') — Luminous Cyan-Blue Pulsar with Field Arcs!
  if (e.kind === 'magnet') {
    const rad = unit * 0.054 * alpha * (0.95 + Math.sin(e.age * 6.5) * 0.08);
    ctx.save();
    ctx.translate(x, y);

    const glow = ctx.createRadialGradient(0, 0, rad * 0.2, 0, 0, rad * 2.7);
    glow.addColorStop(0, hsl(palette.info, alpha * 0.52));
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Rotating magnetic field wave arcs
    ctx.save();
    ctx.rotate(e.spin * 0.9);
    ctx.strokeStyle = hsl(palette.info, alpha * 0.9);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.15, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.15, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
    ctx.restore();

    // Bright pulsar core
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = hsl(palette.info, alpha * 0.95);
    ctx.fill();
    ctx.fillStyle = hsl('0 0% 100%', alpha * 0.95);
    drawFourPointStar(ctx, rad * 0.55);

    ctx.restore();
    return;
  }

  // 6. GOLDEN SHOOTING COMET ('comet') — Gliding Bonus Star with Blazing Tail!
  if (e.kind === 'comet') {
    const rad = unit * 0.058 * alpha;
    ctx.save();

    // Glowing comet tail arcing behind its motion (counter-clockwise)
    for (let i = 1; i <= 7; i++) {
      const tailA = e.angle + i * 0.052;
      const tx = cx + Math.cos(tailA) * r;
      const ty = cy + Math.sin(tailA) * r;
      const t = 1 - i / 8;
      ctx.beginPath();
      ctx.arc(tx, ty, rad * 0.85 * t, 0, Math.PI * 2);
      ctx.fillStyle = hsl(i % 2 === 0 ? palette.accent : palette.warning, alpha * t * 0.65);
      ctx.fill();
    }

    ctx.translate(x, y);
    ctx.rotate(e.spin * 1.2);
    const glow = ctx.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad * 2.8);
    glow.addColorStop(0, hsl(palette.warning, alpha * 0.7));
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hsl(palette.warning, alpha);
    drawFourPointStar(ctx, rad * 1.45);
    ctx.fillStyle = hsl('0 0% 100%', alpha * 0.96);
    drawFourPointStar(ctx, rad * 0.75);

    ctx.restore();
    return;
  }

  // 7. ENERGY STAR ('orb') — Rotating 4-Point Luminous Star
  const rad = unit * 0.044 * alpha * (0.94 + Math.sin(e.age * 6) * 0.09);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(e.spin * 0.65);

  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, rad * 2.6);
  glow.addColorStop(0, hsl(palette.primary, alpha * 0.48));
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, rad * 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hsl(palette.primary, alpha);
  drawFourPointStar(ctx, rad * 1.35);
  ctx.fillStyle = hsl('0 0% 100%', alpha * 0.88);
  drawFourPointStar(ctx, rad * 0.62);

  ctx.restore();
}

function drawPlayerTrail(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  const pts = engine.trail;
  if (pts.length < 2) return;

  const fever = engine.combo >= 4;

  for (let i = 1; i < pts.length; i++) {
    const t = i / pts.length;
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const x0 = cx + Math.cos(p0.angle) * p0.radius * unit;
    const y0 = cy + Math.sin(p0.angle) * p0.radius * unit;
    const x1 = cx + Math.cos(p1.angle) * p1.radius * unit;
    const y1 = cy + Math.sin(p1.angle) * p1.radius * unit;

    const ch = p1.dash || (fever && i % 2 === 0) ? palette.accent : palette.primary;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = hsl(ch, t * t * (p1.dash ? 0.9 : fever ? 0.68 : 0.56));
    ctx.lineWidth = Math.max(1.5, PLAYER_RADIUS * unit * 1.75 * t * (p1.dash ? 1.32 : fever ? 1.08 : 0.92));
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawPlayerOrb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette,
  reducedMotion: boolean
) {
  const px = cx + Math.cos(engine.angle) * engine.radius * unit;
  const py = cy + Math.sin(engine.angle) * engine.radius * unit;
  const r = PLAYER_RADIUS * unit;
  const dashing = engine.dashTimer > 0;
  const ch = dashing ? palette.accent : palette.primary;

  // Active Star Magnet field rings pulsing around the player!
  if (engine.magnetTimer > 0) {
    const wave = (engine.idleTime * 2.2) % 1;
    const magR = r * (2.2 + wave * 3.2);
    ctx.beginPath();
    ctx.arc(px, py, magR, 0, Math.PI * 2);
    ctx.strokeStyle = hsl(palette.info, (1 - wave) * 0.55);
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Luminous aura
  const auraR = r * (dashing ? 4.1 : engine.combo >= 3 ? 3.2 : 2.6);
  const grad = ctx.createRadialGradient(px, py, r * 0.25, px, py, auraR);
  grad.addColorStop(0, hsl(ch, dashing ? 0.7 : 0.45));
  grad.addColorStop(0.5, hsl(ch, dashing ? 0.24 : 0.12));
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Active Energy Shield hexagonal barrier around the player!
  if (engine.shielded) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(reducedMotion ? 0 : engine.idleTime * 1.4);
    drawHexagon(ctx, r * 1.85);
    ctx.fillStyle = hsl(palette.success, 0.14);
    ctx.fill();
    ctx.strokeStyle = hsl(palette.success, 0.9);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  // Combo Fever orbiting mini-satellites
  if (!reducedMotion && engine.combo >= 3) {
    const satCount = engine.combo >= 6 ? 3 : 2;
    const satOrbit = r * 1.95;
    for (let i = 0; i < satCount; i++) {
      const sa = engine.idleTime * 5.2 + (i * Math.PI * 2) / satCount;
      const sx = px + Math.cos(sa) * satOrbit;
      const sy = py + Math.sin(sa) * satOrbit;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = hsl(palette.accent, 0.92);
      drawFourPointStar(ctx, r * 0.45);
      ctx.restore();
    }
  }

  // Dash kinetic shield ring + forward slicing chevron
  if (dashing) {
    ctx.beginPath();
    ctx.arc(px, py, r * 1.75, 0, Math.PI * 2);
    ctx.strokeStyle = hsl('0 0% 100%', 0.88);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    const tangent = engine.angle + Math.PI / 2;
    ctx.save();
    ctx.translate(px + Math.cos(tangent) * r * 1.7, py + Math.sin(tangent) * r * 1.7);
    ctx.rotate(tangent);
    ctx.beginPath();
    ctx.moveTo(r * 0.9, 0);
    ctx.lineTo(-r * 0.45, -r * 0.95);
    ctx.lineTo(-r * 0.1, 0);
    ctx.lineTo(-r * 0.45, r * 0.95);
    ctx.closePath();
    ctx.fillStyle = hsl('0 0% 100%', 0.92);
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = hsl(ch);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(px - r * 0.2, py - r * 0.2, r * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = hsl('0 0% 100%', dashing ? 0.98 : 0.84);
  ctx.fill();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  for (const p of engine.particles) {
    const x = cx + p.x * unit;
    const y = cy + p.y * unit;
    const r = p.size * unit;
    const ch = toneChannels(palette, p.tone);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.rot);
    ctx.fillStyle = hsl(ch, Math.max(0, p.alpha));

    if (p.shape === 'dot') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'star') {
      drawFourPointStar(ctx, r * 1.65);
    } else if (p.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.4);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineTo(0, r * 1.4);
      ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.4);
      ctx.lineTo(r * 1.1, r * 0.9);
      ctx.lineTo(-r * 0.9, r * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPopups(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  engine: OrbitEngine,
  palette: OrbitPalette
) {
  for (const pop of engine.popups) {
    const x = cx + pop.x * unit;
    const y = cy + pop.y * unit;
    const ch = toneChannels(palette, pop.tone);
    ctx.save();
    ctx.fillStyle = hsl(ch, Math.max(0, pop.alpha));
    ctx.font = `600 ${Math.round(unit * 0.088 * pop.scale)}px var(--font-sans, system-ui, sans-serif)`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pop.text, x, y);
    ctx.restore();
  }
}
