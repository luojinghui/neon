import { WORLD, type GameEvent, type GameState } from './engine';
import type { HeroSkin, StickTheme } from './themes';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'star' | 'heart';
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface FloatingPop {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speedX: number;
  speedY: number;
  phase: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export class StickFxLayer {
  particles: Particle[] = [];
  ripples: Ripple[] = [];
  pops: FloatingPop[] = [];
  private motes: AmbientMote[] = [];
  private stars: StarDot[] = [];

  constructor() {
    for (let i = 0; i < 24; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random() * 0.78,
        r: 1.2 + Math.random() * 2.2,
        speedX: -0.012 - Math.random() * 0.018,
        speedY: 0.004 + Math.random() * 0.009,
        phase: Math.random() * Math.PI * 2
      });
    }
    for (let i = 0; i < 42; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.48,
        r: 0.7 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  reset() {
    this.particles = [];
    this.ripples = [];
    this.pops = [];
  }

  consumeEvents(events: GameEvent[], theme: StickTheme) {
    for (const ev of events) {
      if (ev.type === 'stick-land') {
        this.spawnBurst(ev.x, ev.y, ev.isBullseye ? 10 : 6, theme.pillarRim, 'circle', 95);
      } else if (ev.type === 'bullseye') {
        this.spawnBurst(ev.x, ev.y - 4, 16, theme.bullseyeColor, 'heart', 170);
        this.spawnBurst(ev.x, ev.y - 4, 10, '#fff5f5', 'star', 135);
        this.ripples.push({
          x: ev.x,
          y: ev.y,
          radius: 6,
          maxRadius: 68,
          alpha: 0.9,
          color: theme.bullseyeColor
        });
        this.pops.push({
          x: ev.x,
          y: ev.y - 26,
          vy: -68,
          text: '+2',
          subtext: ev.combo > 1 ? `×${ev.combo}` : undefined,
          color: theme.bullseyeColor,
          life: 0,
          maxLife: 0.95,
          scale: 1.18
        });
      } else if (ev.type === 'score') {
        this.pops.push({
          x: ev.x,
          y: ev.y - 22,
          vy: -52,
          text: '+1',
          color: theme.hudInk === 'light' ? '#ffffff' : '#2d1e1b',
          life: 0,
          maxLife: 0.72,
          scale: 0.95
        });
      } else if (ev.type === 'coin') {
        this.spawnBurst(ev.x, ev.y, 12, theme.coinFill, 'star', 145);
        this.ripples.push({
          x: ev.x,
          y: ev.y,
          radius: 4,
          maxRadius: 42,
          alpha: 0.85,
          color: theme.coinFill
        });
        this.pops.push({
          x: ev.x,
          y: ev.y + 12,
          vy: -48,
          text: '+1 ★',
          color: theme.coinFill,
          life: 0,
          maxLife: 0.8,
          scale: 1.0
        });
      } else if (ev.type === 'flip') {
        this.spawnBurst(ev.x, ev.y + (ev.inverted ? 10 : -10), 6, theme.pillarRim, 'circle', 80);
      } else if (ev.type === 'bonk') {
        this.spawnBurst(ev.x, ev.y, 14, theme.bullseyeColor, 'star', 165);
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    shape: Particle['shape'],
    speed: number
  ) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const mag = speed * (0.45 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 45,
        size: 2.5 + Math.random() * 3.5,
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        color,
        shape
      });
    }
  }

  step(dt: number) {
    const clamped = Math.min(Math.max(dt, 0), 0.05);

    for (const m of this.motes) {
      m.x += m.speedX * clamped;
      m.y += m.speedY * clamped;
      if (m.x < -0.05) m.x = 1.05;
      if (m.y > 0.85) m.y = -0.05;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += clamped;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 320 * clamped;
      p.x += p.vx * clamped;
      p.y += p.vy * clamped;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += (r.maxRadius - r.radius) * Math.min(1, clamped * 8.5);
      r.alpha -= clamped * 1.9;
      if (r.alpha <= 0.02) {
        this.ripples.splice(i, 1);
      }
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.life += clamped;
      if (pop.life >= pop.maxLife) {
        this.pops.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * clamped;
      pop.vy *= Math.max(0, 1 - clamped * 3.2);
    }
  }

  getMotes() {
    return this.motes;
  }

  getStars() {
    return this.stars;
  }
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawTinyHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.35, -size * 0.55, -size * 1.1, 0, -size * 0.42);
  ctx.bezierCurveTo(size * 0.55, -size * 1.1, size, -size * 0.35, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawParallaxHills(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  cameraX: number,
  color: string,
  baseY: number,
  amp: number,
  freq: number,
  parallax: number,
  seed: number
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height);
  const step = 28;
  const offset = cameraX * parallax;
  for (let x = 0; x <= viewW + step; x += step) {
    const wx = x + offset;
    const y =
      baseY +
      Math.sin(wx * freq + seed) * amp +
      Math.cos(wx * freq * 0.48 - seed * 1.7) * (amp * 0.55);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(viewW + step, WORLD.height);
  ctx.closePath();
  ctx.fill();
}

function drawHero(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  skin: HeroSkin,
  theme: StickTheme
) {
  const { hero, time, phase, combo } = state;
  const isWalking = phase === 'walking';
  const bounce = isWalking ? Math.abs(Math.sin(hero.walkCycle)) * 4.5 : Math.sin(time * 3.1) * 1.2;
  const flipScaleY = Math.abs(hero.flipAnim) < 0.08 ? (hero.flipAnim >= 0 ? 0.08 : -0.08) : hero.flipAnim;
  const sx = 1 + hero.squash * 0.55;
  const sy = 1 - hero.squash * 0.45;

  ctx.save();
  ctx.translate(hero.x, hero.y);
  if (hero.rotation !== 0) {
    ctx.rotate(hero.rotation);
  }
  // Flip cleanly across the bridge surface
  ctx.scale(sx, flipScaleY * sy);
  ctx.translate(0, -bounce);

  // Subtle combo aura when on a hot streak (>= 2 bullseyes)
  if (combo >= 2 && phase !== 'dying' && phase !== 'gameover') {
    const aura = ctx.createRadialGradient(0, -16, 4, 0, -16, 26);
    aura.addColorStop(0, theme.bullseyeGlow);
    aura.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -16, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated legs (for non-spirit skins)
  if (skin.id !== 'spirit') {
    const legSwing = isWalking ? Math.sin(hero.walkCycle) * 5.5 : 0;
    ctx.strokeStyle = skin.body;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.5, -8);
    ctx.lineTo(-3.5 - legSwing, -1);
    ctx.moveTo(3.5, -8);
    ctx.lineTo(3.5 + legSwing, -1);
    ctx.stroke();
  }

  // Flowing scarf / tail / thruster behind the hero
  const flutter = Math.sin(time * (isWalking ? 18 : 6.5)) * 3.2;
  if (skin.id === 'wanderer') {
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -21);
    ctx.quadraticCurveTo(-15, -23 + flutter * 0.6, -23, -18 + flutter);
    ctx.stroke();
  } else if (skin.id === 'cat') {
    ctx.strokeStyle = skin.body;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -11);
    ctx.quadraticCurveTo(-17, -15 + flutter, -14, -24 + flutter * 0.6);
    ctx.stroke();
  } else if (skin.id === 'mecha') {
    // Antenna & neon thruster spark
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(0, -36);
    ctx.stroke();
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.arc(0, -37, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (isWalking) {
      ctx.fillStyle = 'rgba(0, 245, 212, 0.7)';
      ctx.beginPath();
      ctx.ellipse(-11, -14, 5 + Math.abs(flutter), 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skin.id === 'spirit') {
    // Soft floating wisp tail
    ctx.fillStyle = 'rgba(247, 244, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(-11, -13 + flutter * 0.5, 4.5, 0, Math.PI * 2);
    ctx.arc(-17, -11 + flutter * 0.8, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main torso / capsule silhouette
  ctx.fillStyle = skin.body;
  ctx.beginPath();
  if (skin.id === 'spirit') {
    // Teardrop ghost/star-spirit body
    ctx.arc(0, -18, 10.5, Math.PI, 0, false);
    ctx.lineTo(10.5, -6);
    ctx.quadraticCurveTo(5, -2 + flutter * 0.3, 0, -6);
    ctx.quadraticCurveTo(-5, -2 - flutter * 0.3, -10.5, -6);
    ctx.closePath();
  } else if (skin.id === 'mecha') {
    ctx.roundRect(-9.5, -29, 19, 22, 5);
  } else {
    ctx.roundRect(-8.5, -28, 17, 21, 7.5);
  }
  ctx.fill();

  // Skin-specific details
  if (skin.id === 'wanderer') {
    // Crisp crimson headband
    ctx.fillStyle = skin.accent;
    ctx.fillRect(-8.5, -24, 17, 3.6);
  } else if (skin.id === 'cat') {
    // Perked cat ears
    ctx.fillStyle = skin.body;
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(-9, -34);
    ctx.lineTo(-2, -27);
    ctx.moveTo(8, -24);
    ctx.lineTo(9, -34);
    ctx.lineTo(2, -27);
    ctx.fill();
    // Tiny collar bell
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.arc(3, -15, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.id === 'spirit') {
    // Tiny warm crown
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.moveTo(-5, -28);
    ctx.lineTo(-6, -34);
    ctx.lineTo(-2, -31);
    ctx.lineTo(0, -36);
    ctx.lineTo(2, -31);
    ctx.lineTo(6, -34);
    ctx.lineTo(5, -28);
    ctx.closePath();
    ctx.fill();
  }

  // Expressive eye(s) with occasional natural blink
  const isBlinking = Math.sin(time * 0.9) > 0.985 && !isWalking;
  if (skin.id === 'mecha') {
    // Glowing visor bar
    ctx.fillStyle = skin.eye;
    ctx.shadowColor = skin.eye;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(0.5, -23.5, 7.5, isBlinking ? 1.2 : 3.6, 1.8);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = skin.eye;
    if (isBlinking) {
      ctx.fillRect(2, -21, 4.2, 1.2);
    } else {
      ctx.beginPath();
      ctx.arc(4.2, -21, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function renderStickScene(
  canvas: HTMLCanvasElement,
  state: GameState,
  theme: StickTheme,
  skin: HeroSkin,
  fx: StickFxLayer
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelW = Math.round(rect.width * dpr);
  const pixelH = Math.round(rect.height * dpr);
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  const scale = rect.height / WORLD.height;
  const viewW = rect.width / scale;
  // Center the action gracefully on wide desktop viewports while staying crisp on mobile
  const leftPad = Math.max(0, (viewW - 460) * 0.28);

  ctx.save();
  ctx.scale(dpr * scale, dpr * scale);

  // Subtle screen shake
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 1.4 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 1.4 : 0;
  ctx.translate(shakeX, shakeY);

  // 1. Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  skyGrad.addColorStop(0, theme.sky[0]);
  skyGrad.addColorStop(0.54, theme.sky[1]);
  skyGrad.addColorStop(1, theme.sky[2]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-16, -16, viewW + 32, WORLD.height + 32);

  // 2. Stars
  if (theme.stars) {
    for (const s of fx.getStars()) {
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.4 + s.phase));
      ctx.fillStyle = `rgba(255, 255, 255, ${(twinkle * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * viewW, s.y * WORLD.height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Aurora Ribbons (aurora theme)
  if (theme.auroraRibbons) {
    theme.auroraRibbons.forEach((ribbonColor, idx) => {
      ctx.save();
      ctx.fillStyle = ribbonColor;
      ctx.beginPath();
      const baseY = 140 + idx * 65;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= viewW + 40; x += 40) {
        const wave = Math.sin(x * 0.008 + state.time * (0.55 + idx * 0.25) + idx * 2) * 34;
        ctx.lineTo(x, baseY + wave);
      }
      for (let x = viewW + 40; x >= 0; x -= 40) {
        const wave = Math.sin(x * 0.008 + state.time * (0.55 + idx * 0.25) + idx * 2) * 34;
        ctx.lineTo(x, baseY + wave + 56);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  // 4. Celestial Body (Sun / Moon)
  const celX = viewW * theme.celestial.xRatio;
  const celY = WORLD.height * theme.celestial.yRatio;
  const glowGrad = ctx.createRadialGradient(
    celX,
    celY,
    theme.celestial.radius * 0.4,
    celX,
    celY,
    theme.celestial.radius * 2.5
  );
  glowGrad.addColorStop(0, theme.celestial.glow);
  glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(celX, celY, theme.celestial.radius * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(celX, celY, theme.celestial.radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = theme.celestial.color;
  ctx.fillRect(
    celX - theme.celestial.radius,
    celY - theme.celestial.radius,
    theme.celestial.radius * 2,
    theme.celestial.radius * 2
  );
  if (theme.celestial.striped) {
    ctx.fillStyle = theme.sky[1];
    for (let i = 0; i < 5; i++) {
      const sy = celY + 6 + i * 11;
      ctx.fillRect(celX - theme.celestial.radius, sy, theme.celestial.radius * 2, 2.2 + i * 0.85);
    }
  }
  ctx.restore();

  // 5. Parallax Hills
  drawParallaxHills(ctx, viewW, state.cameraX, theme.hills[0], 455, 36, 0.0055, 0.08, 1.2);
  drawParallaxHills(ctx, viewW, state.cameraX, theme.hills[1], 505, 26, 0.0085, 0.16, 3.7);

  // 6. Cyber Synthwave Grid (cyber theme)
  if (theme.cyberGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.14)';
    ctx.lineWidth = 1;
    const horizon = WORLD.platformTop - 22;
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const y = horizon + t * t * (WORLD.height - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y);
      ctx.stroke();
    }
    const spacing = 56;
    const shift = (state.cameraX * 0.35) % spacing;
    const centerX = viewW * 0.5;
    for (let x = -viewW; x <= viewW * 2; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(centerX + (x - shift - centerX) * 0.18, horizon);
      ctx.lineTo(x - shift, WORLD.height);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Ambient Drifting Motes
  ctx.fillStyle = theme.ambientColor;
  for (const m of fx.getMotes()) {
    const mx = m.x * viewW;
    const my = m.y * WORLD.height + Math.sin(state.time * 1.8 + m.phase) * 8;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- WORLD SPACE ----
  ctx.save();
  ctx.translate(leftPad - state.cameraX, 0);

  // 8. Platforms & Red Heart Bullseyes
  const pillarHeight = WORLD.height - WORLD.platformTop + 40;
  for (let i = 0; i < state.platforms.length; i++) {
    const p = state.platforms[i];
    const isTarget = i === state.currentIndex + 1;

    // Moving platform rail indicator (visual affordance — zero text needed!)
    if (p.moveRange > 0) {
      const railLeft = p.baseX - p.moveRange + p.w * 0.5;
      const railRight = p.baseX + p.moveRange + p.w * 0.5;
      const railY = WORLD.platformTop + 26;
      ctx.save();
      ctx.strokeStyle = theme.pillarRail;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(railLeft, railY);
      ctx.lineTo(railRight, railY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = theme.pillarRim;
      ctx.beginPath();
      ctx.arc(railLeft, railY, 2.8, 0, Math.PI * 2);
      ctx.arc(railRight, railY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pillar body
    const pGrad = ctx.createLinearGradient(p.x, WORLD.platformTop, p.x, WORLD.height);
    pGrad.addColorStop(0, theme.pillarTop);
    pGrad.addColorStop(1, theme.pillarBottom);
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.roundRect(p.x, WORLD.platformTop, p.w, pillarHeight, [5, 5, 0, 0]);
    ctx.fill();

    // Crisp side/top silhouette stroke for dark atmospheric themes
    if (theme.pillarEdge) {
      ctx.save();
      ctx.strokeStyle = theme.pillarEdge;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(p.x + 0.625, WORLD.platformTop + 0.625, p.w - 1.25, pillarHeight, [5, 5, 0, 0]);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle top rim edge highlight
    ctx.fillStyle = theme.pillarRim;
    ctx.beginPath();
    ctx.roundRect(p.x + 1, WORLD.platformTop, p.w - 2, 3, 1.5);
    ctx.fill();

    // Red Heart Bullseye on target platform (and glowing faintly when hit)
    if (isTarget || p.bullseyeHit) {
      const cx = p.x + p.w / 2;
      const pulse = 1 + Math.sin(state.time * 5.2) * 0.14;
      ctx.save();
      ctx.fillStyle = theme.bullseyeColor;
      ctx.shadowColor = theme.bullseyeGlow;
      ctx.shadowBlur = p.bullseyeHit ? 16 : 10;
      // Glowing red zone strip on top lip
      ctx.beginPath();
      ctx.roundRect(
        cx - WORLD.bullseyeHalfWidth,
        WORLD.platformTop,
        WORLD.bullseyeHalfWidth * 2,
        4.5,
        2
      );
      ctx.fill();
      // Tiny iconic red heart floating just above the center
      if (!p.bullseyeHit) {
        drawTinyHeart(ctx, cx, WORLD.platformTop - 9 - Math.sin(state.time * 4) * 1.8, 5.2 * pulse);
      }
      ctx.restore();
    }
  }

  // 9. Hanging Star Coins (under the bridge gap)
  for (const coin of state.coins) {
    if (coin.collected) continue;
    const bobY = coin.y + Math.sin(state.time * 3.8 + coin.bobPhase) * 3.2;

    ctx.save();
    // Delicate vertical light filament connecting coin to bridge height
    ctx.strokeStyle = theme.coinGlow;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(coin.x, WORLD.platformTop + 3);
    ctx.lineTo(coin.x, bobY - 10);
    ctx.stroke();

    // Outer halo
    ctx.fillStyle = theme.coinGlow;
    ctx.beginPath();
    ctx.arc(coin.x, bobY, 13, 0, Math.PI * 2);
    ctx.fill();

    // Coin body
    ctx.fillStyle = theme.coinFill;
    ctx.beginPath();
    ctx.arc(coin.x, bobY, 8.8, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright 4-point star
    ctx.fillStyle = theme.coinRim;
    drawFourPointStar(ctx, coin.x, bobY, 5.4);
    ctx.restore();
  }

  // 10. Bridge Stick
  if (state.stick.length > 0) {
    ctx.save();
    ctx.translate(state.stick.originX, WORLD.platformTop + 1.5);
    ctx.rotate(state.stick.angle);

    if (theme.stickGlow) {
      ctx.shadowColor = theme.stickGlow;
      ctx.shadowBlur = state.phase === 'growing' ? 14 : 8;
    }

    ctx.strokeStyle = theme.stickColor;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -state.stick.length);
    ctx.stroke();

    // Growing tip spark for juicy tactile feedback
    if (state.phase === 'growing') {
      ctx.fillStyle = theme.bullseyeColor;
      ctx.beginPath();
      ctx.arc(0, -state.stick.length, 4.2 + Math.sin(state.time * 24) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 11. Hero
  drawHero(ctx, state, skin, theme);

  // 12. Ripples
  for (const r of fx.ripples) {
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = Math.max(0, r.alpha);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 13. Particles
  for (const p of fx.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    if (p.shape === 'heart') {
      drawTinyHeart(ctx, p.x, p.y, p.size * 1.25);
    } else if (p.shape === 'star') {
      drawFourPointStar(ctx, p.x, p.y, p.size * 1.35);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 14. Floating Score Popups
  for (const pop of fx.pops) {
    const progress = pop.life / pop.maxLife;
    const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `700 ${Math.round(22 * pop.scale)}px var(--font-sans, sans-serif)`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pop.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 6;
    ctx.fillText(pop.text, pop.x, pop.y);
    if (pop.subtext) {
      ctx.font = `700 13px var(--font-sans, sans-serif)`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pop.subtext, pop.x, pop.y - 20);
    }
    ctx.restore();
  }

  ctx.restore(); // end world space
  ctx.restore(); // end dpr/scale
}
