import { drawSky, drawTrail } from './sky';
import type { Trail } from './journey';
import { canvasFont } from '../canvasFont';
import { diveTargetAhead, WORLD, type FailureCause, type GameEvent, type GameState, type Hazard } from './engine';
import { mixScenes, toScene, type HeroSkin, type StickScene, type StickTheme } from './themes';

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

/** 站点换景的渐变时长（秒）。 */
const SCENE_FADE = .8;
/** 重开时旧画面淡出的时长（秒）。 */
const RESTART_FADE = 0.3;

export class StickFxLayer {
  reducedMotion = false;
  weather = true;
  footprint: Trail = 'none';
  ghost: { state: GameState; skin: HeroSkin; trail: Trail } | null = null;
  finish = 0;
  celebration = 0;
  /** 镜头构图，见 frameCamera。zoom 为 0 表示下一帧直接就位。 */
  view = { zoom: 0, offset: 0 };
  private theme: StickTheme | null = null;
  private sceneFrom: StickScene | null = null;
  private sceneTo: StickScene | null = null;
  private sceneT = 1;
  private sceneNow: StickScene | null = null;
  particles: Particle[] = [];
  ripples: Ripple[] = [];
  pops: FloatingPop[] = [];
  private motes: AmbientMote[] = [];
  private stars: StarDot[] = [];
  /** 重开前的最后一帧，盖在新画面上淡出。 */
  private lastFrame: HTMLCanvasElement | null = null;
  private fade = 0;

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
    this.view.zoom = 0;
    this.finish = this.celebration = 0;
  }

  /** 记下当前画面，接下来的重开就能淡入而不是硬切。 */
  captureFrame(canvas: HTMLCanvasElement) {
    if (!canvas.width || !canvas.height) return;
    this.lastFrame ??= document.createElement('canvas');
    this.lastFrame.width = canvas.width;
    this.lastFrame.height = canvas.height;
    this.lastFrame.getContext('2d')?.drawImage(canvas, 0, 0);
    this.fade = 1;
  }

  drawFade(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (this.fade <= 0 || !this.lastFrame) return;
    ctx.save();
    ctx.globalAlpha = this.fade;
    ctx.drawImage(this.lastFrame, 0, 0, width, height);
    ctx.restore();
  }

  setTheme(theme: StickTheme) {
    if (this.theme === theme) return;
    // 渐变途中再次切换时，从当前画面继续过渡
    this.sceneFrom = this.sceneNow;
    this.sceneTo = toScene(theme);
    this.sceneT = this.sceneFrom ? 0 : 1;
    this.sceneNow = this.sceneFrom ?? this.sceneTo;
    this.theme = theme;
  }

  getScene(): StickScene {
    return this.sceneNow as StickScene;
  }

  consumeEvents(events: GameEvent[], theme: StickScene) {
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
          text: `+${ev.points}`,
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
      } else if (ev.type === 'climb') {
        this.addRipple(ev.x, ev.y, 8, 52, theme.pillarRim);
      } else if (ev.type === 'hazard-hit') {
        this.spawnBurst(ev.x + 10, ev.y, 16, theme.hazardEdge, 'star', 185);
      } else if (ev.type === 'hazard-pass') {
        this.spawnBurst(ev.x, ev.y - 14, 6, theme.hazardEdge, 'circle', 60);
      } else if (ev.type === 'shield-ready') {
        this.spawnBurst(ev.x, ev.y - 16, 14, theme.coinFill, 'star', 150);
        this.addRipple(ev.x, ev.y - 16, 10, 58, theme.coinFill);
      } else if (ev.type === 'rescue') {
        this.spawnBurst(ev.x, ev.y, 20, theme.coinFill, 'star', 190);
        this.addRipple(ev.x, ev.y, 14, 96, theme.coinFill);
        this.addRipple(ev.x, ev.y, 6, 60, theme.coinRim);
        this.pops.push({
          x: ev.x,
          y: ev.y + 44,
          vy: 26,
          text: '护盾',
          color: theme.coinFill,
          life: 0,
          maxLife: 1.1,
          scale: 1
        });
      } else if (ev.type === 'station') {
        this.spawnBurst(ev.x, ev.y - 30, 18, theme.coinFill, 'star', 210);
        this.spawnBurst(ev.x, ev.y - 30, 12, theme.pillarRim, 'circle', 150);
      }
    }
  }

  /** 护盾救回途中的星光尾迹。 */
  trail(x: number, y: number, color: string) {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 36,
      vy: -20 + Math.random() * 30,
      size: 1.8 + Math.random() * 2.6,
      alpha: 1,
      life: 0,
      maxLife: 0.4 + Math.random() * 0.35,
      color,
      shape: 'star'
    });
  }

  private addRipple(x: number, y: number, radius: number, maxRadius: number, color: string) {
    this.ripples.push({ x, y, radius, maxRadius, alpha: 0.9, color });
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
    this.fade = Math.max(0, this.fade - clamped / RESTART_FADE);

    this.finish = Math.max(0, this.finish - clamped);
    this.celebration = Math.max(0, this.celebration - clamped);
    if (this.sceneFrom && this.sceneTo) {
      this.sceneT = this.reducedMotion ? 1 : Math.min(1, this.sceneT + clamped / SCENE_FADE);
      if (this.sceneT >= 1) {
        this.sceneNow = this.sceneTo;
        this.sceneFrom = null;
      } else {
        this.sceneNow = mixScenes(this.sceneFrom, this.sceneTo, this.sceneT);
      }
    }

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

interface HeroPose {
  x: number;
  y: number;
  flipAnim: number;
  squash: number;
  rotation: number;
  walkCycle: number;
  walking: boolean;
  time: number;
  /** 连击光晕颜色，null 表示不画。 */
  aura: string | null;
}

/** 没有腿、悬浮行走的角色。 */
const FLOATING_SKINS = new Set(['spirit', 'jelly']);

function drawHero(ctx: CanvasRenderingContext2D, pose: HeroPose, skin: HeroSkin, rim?: string) {
  const { time, walking: isWalking } = pose;
  const bounce = isWalking ? Math.abs(Math.sin(pose.walkCycle)) * 4.5 : Math.sin(time * 3.1) * 1.2;
  const flipScaleY = Math.abs(pose.flipAnim) < 0.08 ? (pose.flipAnim >= 0 ? 0.08 : -0.08) : pose.flipAnim;
  const sx = 1 + pose.squash * 0.55;
  const sy = 1 - pose.squash * 0.45;

  ctx.save();
  ctx.translate(pose.x, pose.y);
  if (pose.rotation !== 0) {
    ctx.rotate(pose.rotation);
  }
  // Flip cleanly across the bridge surface
  ctx.scale(sx, flipScaleY * sy);
  ctx.translate(0, -bounce);

  // Subtle combo aura when on a hot streak (>= 2 bullseyes)
  if (pose.aura) {
    const aura = ctx.createRadialGradient(0, -16, 4, 0, -16, 26);
    aura.addColorStop(0, pose.aura);
    aura.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -16, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated legs (for non-spirit skins)
  if (!FLOATING_SKINS.has(skin.id)) {
    const legSwing = isWalking ? Math.sin(pose.walkCycle) * 5.5 : 0;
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
  } else if (skin.id === 'fox') {
    // 蓬松的大尾巴，尾尖浅色
    ctx.fillStyle = skin.body;
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.quadraticCurveTo(-18, -4 + flutter * 0.4, -24, -19 + flutter);
    ctx.quadraticCurveTo(-14, -24 + flutter * 0.6, -6, -16);
    ctx.fill();
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.moveTo(-24, -19 + flutter);
    ctx.quadraticCurveTo(-22, -11 + flutter * 0.8, -17.5, -10.5 + flutter * 0.6);
    ctx.quadraticCurveTo(-16, -17 + flutter * 0.7, -17, -21.5 + flutter * 0.8);
    ctx.fill();
  } else if (skin.id === 'astro') {
    // 背包与喷气
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.roundRect(-13, -20, 6, 12, 2.5);
    ctx.fill();
    if (isWalking) {
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.ellipse(-10, -5 + Math.abs(flutter) * 0.5, 2, 3 + Math.abs(flutter), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (skin.id === 'jelly') {
    // 发光触须
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const tx = -7 + i * 4.7;
      const sway = Math.sin(time * (isWalking ? 9 : 4) + i * 1.1) * 2.6;
      ctx.moveTo(tx, -12);
      ctx.quadraticCurveTo(tx + sway, -7, tx - sway - (isWalking ? 2 : 0), -1.5);
    }
    ctx.stroke();
  } else if (skin.id === 'phoenix') {
    // 三根尾羽
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 1 ? skin.accent : skin.body;
      ctx.beginPath();
      ctx.moveTo(-6, -12 - i * 2);
      ctx.quadraticCurveTo(-15, -12 - i * 5 + flutter * 0.5, -23 + i * 2, -9 - i * 8 + flutter);
      ctx.stroke();
    }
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
  } else if (skin.id === 'jelly') {
    ctx.arc(0, -19, 11.5, Math.PI, 0, false);
    ctx.quadraticCurveTo(11.5, -10, 6, -11.5);
    ctx.quadraticCurveTo(0, -9, -6, -11.5);
    ctx.quadraticCurveTo(-11.5, -10, -11.5, -19);
    ctx.closePath();
  } else {
    ctx.roundRect(-8.5, -28, 17, 21, 7.5);
  }
  ctx.fill();
  if (rim) {
    // 细轮廓光，深色角色在深色山影前也能看清
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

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
  } else if (skin.id === 'fox') {
    ctx.beginPath();
    ctx.moveTo(-8.2, -23);
    ctx.lineTo(-8.5, -36);
    ctx.lineTo(-0.8, -27.5);
    ctx.moveTo(8.2, -23);
    ctx.lineTo(8.5, -36);
    ctx.lineTo(0.8, -27.5);
    ctx.fill();
    // 浅色脸颊与胸口
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    ctx.ellipse(3.6, -15.5, 4.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.id === 'astro') {
    // 圆头盔和深色面罩
    ctx.beginPath();
    ctx.arc(0, -22, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d2a4a';
    ctx.beginPath();
    ctx.ellipse(2.4, -22, 7, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin.accent;
    ctx.fillRect(-5, -11.5, 10, 2.4);
  } else if (skin.id === 'jelly') {
    ctx.fillStyle = skin.accent;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(-4.5, -25, 1.8, 0, Math.PI * 2);
    ctx.arc(-0.5, -27.5, 1.2, 0, Math.PI * 2);
    ctx.arc(-7.5, -21, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (skin.id === 'phoenix') {
    ctx.fillStyle = skin.accent;
    ctx.beginPath();
    // 冠羽
    ctx.moveTo(-3, -27);
    ctx.quadraticCurveTo(-8, -32, -9, -37);
    ctx.quadraticCurveTo(-2, -35, 0, -28);
    ctx.moveTo(0, -27.5);
    ctx.quadraticCurveTo(-1, -33, 1, -38.5);
    ctx.quadraticCurveTo(5, -34, 4, -27.5);
    // 喙
    ctx.moveTo(8, -21.5);
    ctx.lineTo(14, -18.8);
    ctx.lineTo(8, -16.8);
    ctx.fill();
    // 翅膀
    ctx.beginPath();
    ctx.ellipse(-2.5, -14, 5.6, 3.4, -0.35 + (isWalking ? flutter * 0.06 : 0), 0, Math.PI * 2);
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

/** 衣橱里的角色预览；locked 时只画剪影。 */
export function renderHeroPreview(canvas: HTMLCanvasElement, skin: HeroSkin, locked: string | null) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 44;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.scale(dpr, dpr);
  drawHero(ctx, {
    x: 25, y: 42, flipAnim: 1, squash: 0, rotation: 0, walkCycle: 0, walking: false, time: 0.4, aura: null
  }, skin);
  if (locked) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = locked;
    ctx.fillRect(0, 0, size, size);
  }
}

function drawShield(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, scene: StickScene, strong: boolean) {
  const r = strong ? 25 : 22;
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(1, scene.coinGlow);
  ctx.globalAlpha = strong ? 0.95 : 0.5;
  ctx.fillStyle = glow;
  ctx.strokeStyle = scene.coinFill;
  ctx.lineWidth = strong ? 2 : 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 绕行的小星点，待机时也能一眼看出护盾在身
  ctx.globalAlpha = 1;
  ctx.fillStyle = scene.coinFill;
  for (let i = 0; i < 3; i++) {
    const a = time * (strong ? 7 : 1.7) + (i * Math.PI * 2) / 3;
    drawFourPointStar(ctx, Math.cos(a) * r, Math.sin(a) * r, strong ? 4.6 : 3.4);
  }
  ctx.restore();
}

/** 悬在桥面高度的带刺陨石。 */
function drawHazard(ctx: CanvasRenderingContext2D, hazard: Hazard, time: number, scene: StickScene) {
  const y = WORLD.platformTop - 17 + Math.sin(time * 2.4 + hazard.phase) * 1.6;
  ctx.save();
  ctx.translate(hazard.x, y);
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 27);
  glow.addColorStop(0, scene.hazardEdge);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.globalAlpha = hazard.cleared ? 0.12 : 0.34 + Math.sin(time * 5 + hazard.phase) * 0.08;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = hazard.cleared ? 0.4 : 1;
  ctx.rotate(time * 0.7 + hazard.phase);
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const rad = i % 2 === 0 ? 15.5 : 9.2;
    const a = (i * Math.PI) / 9;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = scene.hazardFill;
  ctx.fill();
  ctx.strokeStyle = scene.hazardEdge;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = scene.hazardEdge;
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 站台上的路灯和站牌。 */
function drawStation(ctx: CanvasRenderingContext2D, x: number, station: number, time: number, scene: StickScene) {
  const top = WORLD.platformTop;
  ctx.save();
  ctx.translate(x, top);
  ctx.strokeStyle = scene.pillarTop;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -66);
  ctx.quadraticCurveTo(0, -76, 11, -76);
  ctx.stroke();

  const pulse = 0.85 + Math.sin(time * 2.2) * 0.15;
  const glow = ctx.createRadialGradient(13, -67, 2, 13, -67, 34);
  glow.addColorStop(0, scene.coinGlow);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.globalAlpha = pulse;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(13, -67, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = scene.coinFill;
  ctx.beginPath();
  ctx.roundRect(8, -74, 10, 13, 4);
  ctx.fill();

  ctx.fillStyle = scene.pillarTop;
  ctx.strokeStyle = scene.pillarRim;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-13, -50, 26, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = scene.coinFill;
  ctx.font = canvasFont(13, 600);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(station), 0, -39.5);
  ctx.restore();
}

interface LabelView {
  /** 1 个 CSS 像素对应的场景长度，文字按它换算，任何缩放下都一样大。 */
  px: number;
  left: number;
  right: number;
}

/** 场景内的说明文字，不会超出画面左右边缘。 */
function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, view: LabelView, scene: StickScene) {
  const { px } = view;
  ctx.save();
  ctx.font = canvasFont(100, 600);
  const size = 14 * px;
  const width = (ctx.measureText(text).width / 100) * size + 24 * px;
  const height = 30 * px;
  const half = width / 2 + 10 * px;
  const cx = Math.max(view.left + half, Math.min(view.right - half, x));
  const light = scene.hudInk === 'light';
  ctx.fillStyle = light ? 'rgba(14, 10, 26, 0.74)' : 'rgba(255, 255, 255, 0.86)';
  ctx.beginPath();
  ctx.roundRect(cx - width / 2, y - height / 2, width, height, height / 2);
  ctx.fill();
  ctx.translate(cx, y);
  ctx.scale(size / 100, size / 100);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = light ? '#ffffff' : '#2d1e1b';
  ctx.fillText(text, 0, 4);
  ctx.restore();
}

function drawTapRing(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, color: string, still: boolean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y, 21, 0, Math.PI * 2);
  ctx.stroke();
  if (!still) {
    const t = (time * 0.9) % 1;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(x, y, 21 + t * 17, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** 开局演示：虚线桥升到合适长度后放下。 */
function drawBuildDemo(ctx: CanvasRenderingContext2D, state: GameState, view: LabelView, scene: StickScene, still: boolean) {
  const current = state.platforms[state.currentIndex];
  const next = state.platforms[state.currentIndex + 1];
  const edge = current.x + current.w;
  const full = next.x + next.w / 2 - edge;
  const t = still ? 0.8 : (state.time / 2.8) % 1;
  const grow = Math.min(1, t / 0.42);
  const drop = Math.min(1, Math.max(0, (t - 0.5) / 0.16));

  ctx.save();
  ctx.translate(edge, WORLD.platformTop + 1.5);
  ctx.rotate(drop * drop * (Math.PI / 2));
  ctx.globalAlpha = t > 0.88 ? (1 - t) / 0.12 : 0.8;
  ctx.strokeStyle = scene.hudInk === 'light' ? '#ffffff' : scene.stickColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -full * grow);
  ctx.stroke();
  ctx.restore();

  drawLabel(ctx, '按住搭桥，松手放下', state.hero.x, WORLD.platformTop + 36 * view.px, view, scene);
}

function drawFlipLesson(ctx: CanvasRenderingContext2D, state: GameState, view: LabelView, scene: StickScene, still: boolean) {
  const down = state.teachWait === 'down';
  const { x } = state.hero;
  if (down) {
    const coin = state.coins.find(c => !c.collected);
    if (coin) drawTapRing(ctx, coin.x, coin.y, state.time, scene.coinFill, still);
  } else {
    drawTapRing(ctx, x, WORLD.platformTop - 18, state.time, scene.coinFill, still);
  }
  drawLabel(ctx, down ? '点一下，翻到桥下' : '再点一下，翻回桥上', x, WORLD.platformTop - 66 * Math.max(1, view.px), view, scene);
}

/** 该翻回来了：对岸边缘亮起，直到玩家翻回桥上。 */
function drawReturnCue(ctx: CanvasRenderingContext2D, x: number, time: number, scene: StickScene, still: boolean) {
  const pulse = still ? 1 : 0.7 + Math.sin(time * 16) * 0.3;
  const top = WORLD.platformTop;
  ctx.save();
  ctx.globalAlpha = pulse;
  const glow = ctx.createLinearGradient(x - 26, 0, x, 0);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(1, scene.bullseyeGlow);
  ctx.fillStyle = glow;
  ctx.fillRect(x - 26, top + 5, 26, 46);
  ctx.fillStyle = scene.bullseyeColor;
  ctx.beginPath();
  ctx.roundRect(x - 2, top + 3, 4.5, 50, 2);
  ctx.fill();
  // 向上的箭头，提示翻回桥面
  ctx.strokeStyle = scene.bullseyeColor;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 7, top - 12);
  ctx.lineTo(x, top - 19);
  ctx.lineTo(x + 7, top - 12);
  ctx.stroke();
  ctx.restore();
}

/** 失误时差得不多，值得告诉玩家“就差一点”。 */
const NEAR_MISS = 16;

export function failureLabel(cause: FailureCause, miss: number) {
  if (cause === 'bonk') return '倒挂撞墙，到对岸前要翻回来';
  if (cause === 'hazard') return '撞上障碍，要从桥下绕过去';
  const near = miss <= NEAR_MISS ? '一点' : '';
  return cause === 'short' ? `桥短了${near}` : `桥长了${near}`;
}

/** 结算时留在失误现场的标记：桥差了多少，或人物撞在哪里。 */
function drawFailure(ctx: CanvasRenderingContext2D, state: GameState, view: LabelView, scene: StickScene, skin: HeroSkin) {
  const { failure } = state;
  if (!failure) return;
  const { cause, x, miss } = failure;
  const top = WORLD.platformTop;
  const missed = cause === 'short' || cause === 'long';

  if (missed) {
    const from = cause === 'short' ? x : x - miss;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([6, 7]);
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = scene.hudInk === 'light' ? '#ffffff' : scene.stickColor;
    ctx.beginPath();
    ctx.moveTo(state.stick.originX, top + 1.5);
    ctx.lineTo(from, top + 1.5);
    ctx.stroke();
    // 差的那一段用实线和两端刻度标出
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = scene.bullseyeColor;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(from, top + 1.5);
    ctx.lineTo(from + miss, top + 1.5);
    ctx.moveTo(from, top - 7);
    ctx.lineTo(from, top + 10);
    ctx.moveTo(from + miss, top - 7);
    ctx.lineTo(from + miss, top + 10);
    ctx.stroke();
    ctx.restore();
  }

  // 人物已经掉出画面，在失误处留一个淡影
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawHero(ctx, {
    x, y: top, flipAnim: cause === 'bonk' ? -1 : 1, squash: 0, rotation: 0, walkCycle: 0, walking: false, time: 0.4, aura: null
  }, skin, scene.pillarRim);
  ctx.restore();
  drawLabel(ctx, failureLabel(cause, miss), missed && cause === 'long' ? x - miss / 2 : x, top - 66 * Math.max(1, view.px), view, scene);
}

/**
 * 竖屏手机的可视宽度放不下最宽的间隙，目标平台会露不全甚至在屏外。
 * 先把镜头右移，仍不够再缩小；矮屏（横屏手机）则放大一些，角色不至于太小。
 */
function frameCamera(state: GameState, fx: StickFxLayer, viewW: number, scale: number, leftPad: number, dt: number) {
  const current = state.platforms[state.currentIndex];
  const next = state.platforms[state.currentIndex + 1];
  let zoom = Math.min(1.4, Math.max(1, 0.68 / scale));
  let start = leftPad + WORLD.anchorLeft * zoom;
  const right = next.baseX + next.moveRange + next.w + 18;
  const overflow = start + (right - current.x) * zoom - viewW;
  if (overflow > 0) {
    const heroPad = 56;
    start -= overflow;
    if (start + current.w * zoom < heroPad) {
      zoom = Math.min(zoom, (viewW - heroPad) / (right - current.x - current.w));
      start = heroPad - current.w * zoom;
    }
  }
  const offset = start - WORLD.anchorLeft * zoom;
  const k = fx.view.zoom === 0 ? 1 : Math.min(1, dt * 7);
  fx.view.zoom += (zoom - fx.view.zoom) * k;
  fx.view.offset += (offset - fx.view.offset) * k;
  return fx.view;
}

export function renderStickScene(
  canvas: HTMLCanvasElement,
  state: GameState,
  skin: HeroSkin,
  fx: StickFxLayer,
  dt: number
) {
  const theme = fx.getScene();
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
  const shaking = state.shake > 0 && !fx.reducedMotion;
  const shakeX = shaking ? (Math.random() - 0.5) * state.shake * 1.4 : 0;
  const shakeY = shaking ? (Math.random() - 0.5) * state.shake * 1.4 : 0;
  ctx.translate(shakeX, shakeY);

  // 1. Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  skyGrad.addColorStop(0, theme.sky[0]);
  skyGrad.addColorStop(0.54, theme.sky[1]);
  skyGrad.addColorStop(1, theme.sky[2]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-16, -16, viewW + 32, WORLD.height + 32);

  // 2. Stars
  if (theme.starsAlpha > 0) {
    for (const s of fx.getStars()) {
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.4 + s.phase));
      ctx.fillStyle = `rgba(255, 255, 255, ${(twinkle * 0.72 * theme.starsAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * viewW, s.y * WORLD.height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Aurora Ribbons (aurora theme)
  if (theme.auroraRibbons && theme.auroraAlpha > 0) {
    theme.auroraRibbons.forEach((ribbonColor, idx) => {
      ctx.save();
      ctx.globalAlpha = theme.auroraAlpha;
      ctx.fillStyle = ribbonColor;
      ctx.beginPath();
      const baseY = 140 + idx * 65;
      const steps = Math.ceil(viewW / 40) + 1;
      for (let i = 0; i <= steps; i++) {
        const x = i * 40;
        const wave = Math.sin(x * 0.008 + state.time * (0.55 + idx * 0.25) + idx * 2) * 34;
        ctx.lineTo(x, baseY + wave);
      }
      for (let i = steps; i >= 0; i--) {
        const x = i * 40;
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
  if (theme.stripeAlpha > 0) {
    ctx.globalAlpha = theme.stripeAlpha;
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
  if (theme.gridAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = theme.gridAlpha;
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
  if (fx.weather && !fx.reducedMotion) for (const m of fx.getMotes()) {
    const mx = m.x * viewW;
    const my = m.y * WORLD.height + Math.sin(state.time * 1.8 + m.phase) * 8;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawSky(ctx, state, viewW, theme.id, fx.weather, fx.reducedMotion, fx.finish, fx.celebration);

  // ---- WORLD SPACE ----
  ctx.save();
  const view = frameCamera(state, fx, viewW, scale, leftPad, dt);
  // 以桥面为基准缩放，桥面高度始终不变
  ctx.translate(view.offset, WORLD.platformTop * (1 - view.zoom));
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-state.cameraX, 0);

  const labels: LabelView = {
    px: 1 / (scale * view.zoom),
    left: state.cameraX - view.offset / view.zoom,
    right: state.cameraX + (viewW - view.offset) / view.zoom
  };

  // 8. Platforms & Red Heart Bullseyes
  const pillarHeight = (WORLD.height - WORLD.platformTop + 40) / Math.min(1, view.zoom);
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

    if (p.station > 0) {
      drawStation(ctx, p.x + 18, p.station, state.time, theme);
    }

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
    if (coin.gate) {
      ctx.strokeStyle = '#b6f6ff';
      ctx.lineWidth = 2;
      for (const r of [16, 21]) {
        ctx.beginPath();
        ctx.arc(coin.x, bobY, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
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

  for (const hazard of state.hazards) {
    drawHazard(ctx, hazard, state.time, theme);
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
    // 桥身描一条亮边，深色桥在深色背景上也清楚
    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.pillarRim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1.5, 0);
    ctx.lineTo(-1.5, -state.stick.length);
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

  const ghost = fx.ghost;
  if (ghost && ghost.state.bridges === state.bridges && state.bridges < 10) {
    const g = ghost.state;
    const origin = (s: GameState) => s.platforms[s.currentIndex].x + s.platforms[s.currentIndex].w;
    const offset = origin(state) - origin(g);
    ctx.save();
    ctx.translate(offset, 0);
    ctx.globalAlpha = .38;
    if (g.stick.length && g.phase !== 'sliding') {
      ctx.save();
      ctx.translate(g.stick.originX, WORLD.platformTop);
      ctx.rotate(g.stick.angle);
      ctx.strokeStyle = '#b1f6ff';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -g.stick.length);
      ctx.stroke();
      ctx.restore();
    }
    if (Math.abs(g.hero.x + offset - state.hero.x) > 13 || g.hero.inverted !== state.hero.inverted) {
      drawHero(ctx, { ...g.hero, walking: g.phase === 'walking', time: g.time, aura: '#b1f6ff' }, ghost.skin, '#b1f6ff');
      if (!fx.reducedMotion && g.phase === 'walking') drawTrail(ctx, ghost.trail, g.hero.x, g.hero.y, g.hero.flipAnim, g.time);
    }
    ctx.restore();
  }

  // 11. Hero
  const { hero } = state;
  const alive = state.phase !== 'dying' && state.phase !== 'gameover';
  if (!fx.reducedMotion && state.phase === 'walking') drawTrail(ctx, fx.footprint, hero.x, hero.y, hero.flipAnim, state.time);
  const shieldY = hero.y - 16 * hero.flipAnim;
  drawHero(ctx, {
    x: hero.x,
    y: hero.y,
    flipAnim: hero.flipAnim,
    squash: hero.squash,
    rotation: hero.rotation,
    walkCycle: hero.walkCycle,
    walking: state.phase === 'walking' && !state.teachWait,
    time: state.time,
    aura: state.combo >= 2 && alive ? theme.bullseyeGlow : null
  }, skin, theme.pillarRim);
  if (state.shield || state.phase === 'rescuing') {
    drawShield(ctx, hero.x, shieldY, state.time, theme, state.phase === 'rescuing');
  }

  if (state.phase === 'walking' && hero.inverted && !diveTargetAhead(state)) {
    drawReturnCue(ctx, state.platforms[state.currentIndex + 1].x, state.time, theme, fx.reducedMotion);
  }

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
    ctx.font = canvasFont(22 * pop.scale, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pop.color;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 6;
    ctx.fillText(pop.text, pop.x, pop.y);
    if (pop.subtext) {
      ctx.font = canvasFont(13, 600);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pop.subtext, pop.x, pop.y - 20);
    }
    ctx.restore();
  }

  // 15. 场景内的说明：开局演示、翻身教学、失误标记
  if (state.explore && state.phase === 'idle' && state.bridges === 0) drawBuildDemo(ctx, state, labels, theme, fx.reducedMotion);
  else if (state.teachWait) drawFlipLesson(ctx, state, labels, theme, fx.reducedMotion);
  else if (state.phase === 'gameover') drawFailure(ctx, state, labels, theme, skin);

  ctx.restore(); // end world space
  ctx.restore(); // end dpr/scale
  fx.drawFade(ctx, canvas.width, canvas.height);
}
