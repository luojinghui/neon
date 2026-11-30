import { ARENA_SIZE, PLAYER_RADIUS, type ArenaEngine } from './engine';

export interface ArenaPalette {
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

export interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  radius: number;
}

function readToken(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = style.getPropertyValue(name).trim();
  return v || fallback;
}

function hsl(channels: string, alpha?: number): string {
  if (alpha === undefined) return `hsl(${channels})`;
  return `hsl(${channels} / ${alpha})`;
}

export function resolveArenaPalette(el: HTMLElement): ArenaPalette {
  const style = getComputedStyle(el);
  const isDark =
    document.documentElement.classList.contains('dark') || el.closest('.dark') !== null;
  return {
    primary: readToken(style, '--primary', '23 78% 60%'),
    accent: readToken(style, '--accent', '8 62% 64%'),
    danger: readToken(style, '--danger', '4 58% 57%'),
    warning: readToken(style, '--warning', '42 78% 54%'),
    success: readToken(style, '--success', '152 42% 46%'),
    info: readToken(style, '--info', '204 58% 54%'),
    foreground: readToken(style, '--foreground', isDark ? '30 10% 92%' : '24 18% 19%'),
    foregroundMuted: readToken(style, '--foreground-muted', isDark ? '26 6% 76%' : '24 7% 45%'),
    surface: readToken(style, '--surface', isDark ? '28 7% 23%' : '34 40% 100%'),
    surfaceInset: readToken(style, '--surface-inset', isDark ? '28 6% 30%' : '32 24% 94.5%'),
    border: readToken(style, '--border', isDark ? '28 6% 31%' : '30 16% 90%'),
    isDark
  };
}

function toneToChannels(
  palette: ArenaPalette,
  tone: 'primary' | 'accent' | 'danger' | 'info' | 'success' | 'warning' | 'foreground'
): string {
  return palette[tone];
}

export function renderArenaFrame(
  ctx: CanvasRenderingContext2D,
  engine: ArenaEngine,
  palette: ArenaPalette,
  width: number,
  height: number,
  options: {
    reducedMotion: boolean;
    reticleScreenX: number | null;
    reticleScreenY: number | null;
    joystick: JoystickVisual;
  }
) {
  ctx.save();

  // Base canvas background
  ctx.fillStyle = hsl(palette.isDark ? palette.surface : palette.surfaceInset);
  ctx.fillRect(0, 0, width, height);

  // Subtle radial vignette
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.12,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  bgGrad.addColorStop(0, hsl(palette.primary, palette.isDark ? 0.08 : 0.06));
  bgGrad.addColorStop(1, hsl(palette.foreground, palette.isDark ? 0.14 : 0.04));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Camera transform with micro-shake
  const shakeX =
    !options.reducedMotion && engine.shakeAmount > 0.2
      ? (Math.random() - 0.5) * 2 * engine.shakeAmount
      : 0;
  const shakeY =
    !options.reducedMotion && engine.shakeAmount > 0.2
      ? (Math.random() - 0.5) * 2 * engine.shakeAmount
      : 0;
  const offsetX = width / 2 - engine.camX + shakeX;
  const offsetY = height / 2 - engine.camY + shakeY;

  ctx.save();
  ctx.translate(offsetX, offsetY);

  // 1. Arena floor & grid
  ctx.fillStyle = hsl(palette.surface, palette.isDark ? 0.7 : 0.88);
  ctx.fillRect(0, 0, ARENA_SIZE, ARENA_SIZE);

  const gridStep = 70;
  const startX = Math.max(0, Math.floor((engine.camX - width / 2) / gridStep) * gridStep);
  const endX = Math.min(ARENA_SIZE, Math.ceil((engine.camX + width / 2) / gridStep) * gridStep);
  const startY = Math.max(0, Math.floor((engine.camY - height / 2) / gridStep) * gridStep);
  const endY = Math.min(ARENA_SIZE, Math.ceil((engine.camY + height / 2) / gridStep) * gridStep);

  ctx.strokeStyle = hsl(palette.border, palette.isDark ? 0.45 : 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = startX; gx <= endX; gx += gridStep) {
    ctx.moveTo(gx, startY);
    ctx.lineTo(gx, endY);
  }
  for (let gy = startY; gy <= endY; gy += gridStep) {
    ctx.moveTo(startX, gy);
    ctx.lineTo(endX, gy);
  }
  ctx.stroke();

  // Center tactical emblem on floor
  ctx.strokeStyle = hsl(palette.primary, 0.14);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ARENA_SIZE / 2, ARENA_SIZE / 2, 110, 0, Math.PI * 2);
  ctx.stroke();

  // Arena glowing border
  ctx.strokeStyle = hsl(palette.primary, 0.65);
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, ARENA_SIZE - 4, ARENA_SIZE - 4);

  // 2. Chrono slow fields
  for (const field of engine.slowFields) {
    const fade = Math.min(1, field.life / 0.8);
    const fill = ctx.createRadialGradient(
      field.x,
      field.y,
      10,
      field.x,
      field.y,
      field.radius
    );
    fill.addColorStop(0, hsl(palette.info, 0.06 * fade));
    fill.addColorStop(0.75, hsl(palette.info, 0.14 * fade));
    fill.addColorStop(1, hsl(palette.info, 0.28 * fade));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(field.x, field.y, field.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(field.x, field.y);
    ctx.rotate(engine.time * 0.45);
    ctx.strokeStyle = hsl(palette.info, 0.72 * fade);
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, field.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Shockwaves
  for (const sw of engine.shockwaves) {
    const alpha = Math.max(0, sw.life / sw.maxLife);
    const ch = toneToChannels(palette, sw.tone);
    ctx.strokeStyle = hsl(ch, alpha * 0.85);
    ctx.lineWidth = 4 + alpha * 6;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Piercing Rail Beams
  for (const bm of engine.beams) {
    const alpha = Math.max(0, bm.life / bm.maxLife);
    ctx.save();
    ctx.translate(bm.x, bm.y);
    ctx.rotate(bm.angle);

    // Outer glow
    ctx.fillStyle = hsl(palette.accent, alpha * 0.28);
    ctx.fillRect(0, -bm.width * 0.55 * alpha, bm.length, bm.width * 1.1 * alpha);
    // Mid beam
    ctx.fillStyle = hsl(palette.accent, alpha * 0.75);
    ctx.fillRect(0, -bm.width * 0.26 * alpha, bm.length, bm.width * 0.52 * alpha);
    // White-hot core
    ctx.fillStyle = `hsl(0 0% 100% / ${alpha * 0.9})`;
    ctx.fillRect(0, -bm.width * 0.1 * alpha, bm.length, bm.width * 0.2 * alpha);
    ctx.restore();
  }

  // 5. Pickups
  for (const pk of engine.pickups) {
    const bob = Math.sin(pk.bobPhase) * 3;
    const ch = pk.kind === 'heal' ? palette.success : palette.info;
    const blink = pk.life < 2.2 ? 0.45 + 0.55 * Math.abs(Math.sin(engine.time * 12)) : 1;

    ctx.save();
    ctx.translate(pk.x, pk.y + bob);
    ctx.globalAlpha = blink;
    ctx.fillStyle = hsl(ch, 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hsl(ch);
    if (pk.kind === 'heal') {
      ctx.fillRect(-3, -8, 6, 16);
      ctx.fillRect(-8, -3, 16, 6);
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Turrets
  for (const t of engine.turrets) {
    const ratio = Math.max(0, t.life / t.maxLife);
    ctx.save();
    ctx.translate(t.x, t.y);

    // Lifetime ring
    ctx.strokeStyle = hsl(palette.success, 0.35);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();

    // Base hex
    ctx.fillStyle = hsl(palette.surface);
    ctx.strokeStyle = hsl(palette.success);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Barrel
    ctx.rotate(t.angle);
    ctx.fillStyle = hsl(palette.success);
    ctx.fillRect(0, -3.5, 16, 7);
    ctx.restore();
  }

  // 7. Dash afterimages
  for (const img of engine.afterimages) {
    const alpha = Math.max(0, img.life / img.maxLife) * 0.38;
    ctx.save();
    ctx.translate(img.x, img.y);
    ctx.rotate(img.angle);
    ctx.fillStyle = hsl(palette.primary, alpha);
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_RADIUS * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 8. Sniper laser telegraphs (drawn under enemies)
  for (const e of engine.enemies) {
    if (e.kind === 'sniper' && e.state === 'windup') {
      const locked = e.stateTimer <= 0.2;
      ctx.save();
      ctx.strokeStyle = hsl(palette.danger, locked ? 0.92 : 0.48);
      ctx.lineWidth = locked ? 2.6 : 1.5;
      if (!locked) ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(
        e.x + Math.cos(e.attackAngle) * 650,
        e.y + Math.sin(e.attackAngle) * 650
      );
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'charger' && e.state === 'windup') {
      ctx.save();
      ctx.strokeStyle = hsl(palette.warning, 0.55);
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(
        e.x + Math.cos(e.attackAngle) * 280,
        e.y + Math.sin(e.attackAngle) * 280
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // 9. Enemies
  for (const e of engine.enemies) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);

    const flash = e.hitFlash > 0.1;
    let bodyColor = palette.danger;
    if (e.kind === 'sniper') bodyColor = palette.accent;
    else if (e.kind === 'charger') bodyColor = e.state === 'stunned' ? palette.foregroundMuted : palette.warning;
    else if (e.kind === 'spinner') bodyColor = palette.danger;

    // Glow halo
    ctx.fillStyle = hsl(bodyColor, e.state === 'windup' ? 0.34 : 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + (e.state === 'windup' ? 8 : 4), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flash ? 'hsl(0 0% 100%)' : hsl(bodyColor);
    ctx.strokeStyle = hsl(palette.surface, 0.85);
    ctx.lineWidth = 1.8;

    if (e.kind === 'chaser') {
      // Sharp chevron/diamond
      ctx.beginPath();
      ctx.moveTo(e.radius + 3, 0);
      ctx.lineTo(-e.radius * 0.4, e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.9, 0);
      ctx.lineTo(-e.radius * 0.4, -e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'sniper') {
      // Sleek triangle
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius, e.radius * 0.82);
      ctx.lineTo(-e.radius, -e.radius * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'charger') {
      // Armored hexagon
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Spinner octagon
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const r = k % 2 === 0 ? e.radius : e.radius * 0.72;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // HP arc if damaged
    if (e.hp < e.maxHp) {
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.strokeStyle = hsl(palette.foreground, 0.25);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hsl(palette.danger);
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }
  }

  // 10. Player
  const p = engine.player;
  const invulnBlink = p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(engine.time * 18) % 2 === 0;
  if (!invulnBlink) {
    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle aim sightline
    ctx.save();
    ctx.rotate(p.aimAngle);
    ctx.strokeStyle = hsl(palette.primary, 0.24);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(PLAYER_RADIUS + 8, 0);
    ctx.lineTo(PLAYER_RADIUS + 86, 0);
    ctx.stroke();
    ctx.restore();

    // Soft aura
    ctx.fillStyle = hsl(palette.primary, p.dashTimer > 0 ? 0.36 : 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_RADIUS + (p.dashTimer > 0 ? 10 : 6), 0, Math.PI * 2);
    ctx.fill();

    // Agent directional chassis
    ctx.rotate(p.aimAngle);
    // Cannon barrel
    ctx.fillStyle = hsl(palette.foreground);
    ctx.fillRect(6, -4, 15, 8);

    // Main circular hull
    ctx.fillStyle = hsl(palette.primary);
    ctx.strokeStyle = hsl(palette.surface);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright core
    ctx.fillStyle = 'hsl(0 0% 100% / 0.9)';
    ctx.beginPath();
    ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 11. Bullets
  for (const b of engine.bullets) {
    const ch = b.friendly ? (b.reflected ? palette.info : palette.primary) : palette.danger;
    ctx.fillStyle = hsl(ch, 0.28);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hsl(ch);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'hsl(0 0% 100% / 0.88)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // 12. Particles
  for (const pt of engine.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    const ch = toneToChannels(palette, pt.tone);
    ctx.fillStyle = hsl(ch, alpha);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
    ctx.fill();
  }

  // 13. Floating combat texts
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px var(--font-sans, sans-serif)';
  for (const t of engine.texts) {
    const alpha = Math.max(0, t.life / t.maxLife);
    const ch = toneToChannels(palette, t.tone);
    ctx.fillStyle = hsl(ch, alpha);
    ctx.fillText(t.text, t.x, t.y);
  }

  ctx.restore(); // End camera transform

  // 14. Off-screen enemy edge indicators (critical for mobile portrait!)
  const pad = 16;
  for (const e of engine.enemies) {
    const sx = e.x + offsetX;
    const sy = e.y + offsetY;
    if (sx >= 10 && sx <= width - 10 && sy >= 10 && sy <= height - 10) continue;

    const angle = Math.atan2(sy - height / 2, sx - width / 2);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const halfW = width / 2 - pad;
    const halfH = height / 2 - pad;
    const scale = Math.min(
      Math.abs(cos) > 1e-4 ? halfW / Math.abs(cos) : 9999,
      Math.abs(sin) > 1e-4 ? halfH / Math.abs(sin) : 9999
    );
    const ix = width / 2 + cos * scale;
    const iy = height / 2 + sin * scale;

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(angle);
    ctx.fillStyle = hsl(e.kind === 'sniper' ? palette.accent : palette.danger, 0.82);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 15. Desktop mouse crosshair reticle
  if (
    engine.phase === 'playing' &&
    options.reticleScreenX !== null &&
    options.reticleScreenY !== null
  ) {
    const rx = options.reticleScreenX;
    const ry = options.reticleScreenY;
    ctx.save();
    ctx.strokeStyle = hsl(palette.primary, 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - 14, ry);
    ctx.lineTo(rx - 6, ry);
    ctx.moveTo(rx + 6, ry);
    ctx.lineTo(rx + 14, ry);
    ctx.moveTo(rx, ry - 14);
    ctx.lineTo(rx, ry - 6);
    ctx.moveTo(rx, ry + 6);
    ctx.lineTo(rx, ry + 14);
    ctx.stroke();
    ctx.restore();
  }

  // 16. Mobile floating virtual joystick
  if (options.joystick.active) {
    const j = options.joystick;
    ctx.save();
    ctx.fillStyle = hsl(palette.foreground, 0.08);
    ctx.strokeStyle = hsl(palette.primary, 0.48);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(j.originX, j.originY, j.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hsl(palette.primary, 0.85);
    ctx.beginPath();
    ctx.arc(j.knobX, j.knobY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
