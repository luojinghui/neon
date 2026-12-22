import type { ArenaEngine, ArenaInput } from './engine';

const DIRECTIONS = 12;

/**
 * 简单的走位电脑：试探各方向，选未来最安全的一个。
 * 开始界面的演示画面和难度测试共用；skill 越低，看到的危险越少。
 */
export function botInput(engine: ArenaEngine, skill = 1): ArenaInput & { dash: boolean } {
  const p = engine.player, size = engine.arenaSize;
  let best = -Infinity, move = { moveX: 0, moveY: 0 }, stay = 0;
  for (let i = -1; i < DIRECTIONS; i++) {
    const a = (i / DIRECTIONS) * Math.PI * 2;
    const dx = i < 0 ? 0 : Math.cos(a), dy = i < 0 ? 0 : Math.sin(a);
    let value = 0;
    for (const t of [0.12, 0.28, 0.5]) {
      const x = p.x + dx * p.moveSpeed * t, y = p.y + dy * p.moveSpeed * t;
      const wall = Math.min(x, y, size - x, size - y);
      if (wall < 140) value -= (140 - wall) * 0.012;
      for (const e of engine.enemies) {
        const d = Math.hypot(e.x + e.vx * t - x, e.y + e.vy * t - y) - e.radius - 16;
        if (d < 110) value -= (110 - Math.max(d, -20)) * 0.03;
        if (d < 8) value -= 8;
        if (e.state === 'windup') {
          const off = Math.abs((x - e.x) * Math.sin(e.attackAngle) - (y - e.y) * Math.cos(e.attackAngle));
          if (off < 34) value -= 1.2 * skill;
        }
      }
      for (const b of engine.bullets) {
        if (b.friendly) continue;
        const d = Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y);
        if (d < 34) value -= (34 - d) * 0.4 * skill;
      }
      for (const z of engine.zones) {
        const d = Math.hypot(z.x - x, z.y - y) - z.radius - 8;
        if (d < 0) value -= (1.4 - z.timer) * 7 * skill;
      }
      for (const pk of engine.pickups) {
        const d = Math.hypot(pk.x - x, pk.y - y);
        if (d < 260) value += (260 - d) * (pk.kind === 'heal' ? 0.006 : 0.0006);
      }
    }
    if (i < 0) stay = value;
    if (value > best) {
      best = value;
      move = { moveX: dx, moveY: dy };
    }
  }
  return { ...move, dash: p.dashCooldown <= 0 && best < -7 * (2 - skill) && stay < -7 };
}
