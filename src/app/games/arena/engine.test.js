import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { botInput } from './bot.ts';
import { ArenaEngine, OVERDRIVE_COST, UPGRADES, bossName, gradeRun, isBossWave, saveCheckpoint } from './engine.ts';

const { mergeProgress } = createRequire(import.meta.url)('../../../lib/gameProgress.js');
const STILL = { moveX: 0, moveY: 0 };

// 固定随机序列，出生位置和三选一每次运行都相同
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function create(wave, upgrades, callbacks) {
  const engine = new ArenaEngine(callbacks);
  engine.random = seeded(42);
  engine.start(wave, upgrades);
  return engine;
}

function advance(engine, seconds, input = STILL) {
  for (let t = 0; t < seconds; t += 1 / 60) engine.step(1 / 60, input);
}

/** 只留下指定敌人，关掉后续出生。 */
function isolate(engine) {
  engine.enemies = [];
  engine.portals = [];
  engine.waveSpawned = engine.waveQuota;
}

function addEnemy(engine, kind, dx, dy = 0) {
  engine.spawnEnemy(kind, engine.player.x + dx, engine.player.y + dy);
  return engine.enemies.at(-1);
}

function addEnemyBullet(engine, dx, vx) {
  const { x, y } = engine.player;
  engine.bullets.push({ id: 9e6 + dx, friendly: false, tone: 'danger', x: x + dx, y, vx, vy: 0, radius: 6, damage: 1, life: 5, pierceLeft: 0, hitIds: new Set() });
}

test('不用瞄准和开火输入，也会自动锁定并击杀敌人', () => {
  const engine = create();
  isolate(engine);
  addEnemy(engine, 'chaser', 200);
  advance(engine, 1.2);
  assert.equal(engine.kills, 1);
  assert.equal(engine.combo, 2);
  assert.ok(engine.score > 0);
});

test('敌人先出预警圈，时间到了才出现', () => {
  const engine = create();
  advance(engine, 0.5);
  assert.equal(engine.enemies.length, 0);
  assert.ok(engine.portals.length > 0);
  advance(engine, 1);
  assert.ok(engine.enemies.length > 0);
});

test('冲刺撞伤敌人、撞碎子弹且不掉血', () => {
  const engine = create();
  isolate(engine);
  engine.player.fireCooldown = 9;
  engine.items = [];
  const enemy = addEnemy(engine, 'charger', 60);
  addEnemyBullet(engine, 50, 0);
  assert.equal(engine.triggerDash(1, 0), true);
  advance(engine, 0.19, { moveX: 1, moveY: 0 });
  assert.ok(enemy.hp < enemy.maxHp);
  assert.equal(engine.bullets.filter(b => !b.friendly).length, 0);
  assert.equal(engine.player.hp, 5);
});

test('冲刺冷却快好时提前按，会在冷却结束后补发', () => {
  const engine = create();
  isolate(engine);
  engine.clearTimer = 9;
  engine.player.dashCooldown = 0.1;
  assert.equal(engine.triggerDash(1, 0), false);
  advance(engine, 0.15);
  assert.ok(engine.player.dashTimer > 0);
});

test('受击扣一格、清空连击，并有短暂无敌', () => {
  const engine = create();
  isolate(engine);
  engine.items = [];
  addEnemy(engine, 'spinner', 480);
  engine.streak = 9;
  addEnemyBullet(engine, 6, 0);
  addEnemyBullet(engine, 8, 0);
  advance(engine, 0.1);
  assert.equal(engine.player.hp, 4);
  assert.equal(engine.streak, 0);
});

test('震荡波自动反弹近身子弹', () => {
  let reflected = 0;
  const engine = create(1, [], { onPulse: count => { reflected = count; } });
  isolate(engine);
  addEnemy(engine, 'spinner', 300);
  engine.items[0].cooldown = 0;
  for (const dx of [50, 60, 70]) addEnemyBullet(engine, dx, 0);
  advance(engine, 0.05);
  assert.equal(reflected, 3);
  assert.equal(engine.player.hp, 5);
});

test('存档里的 equip-* 代表已拥有，可以同时持有，重复则升级', () => {
  const engine = create(6, ['equip-slow', 'equip-beam', 'equip-turret', 'equip-beam', 'repair']);
  assert.deepEqual(engine.items.map(item => [item.id, item.level]), [['pulse', 1], ['slow', 1], ['beam', 2], ['turret', 1]]);
  assert.equal(engine.player.maxHp, 6);
  assert.equal(engine.player.hp, 6);
});

test('技能全部会自己释放', () => {
  const fired = new Set();
  const engine = create(6, ['equip-slow', 'equip-beam', 'equip-turret', 'repair', 'repair'], {
    onPulse: () => fired.add('pulse'), onSlowField: () => fired.add('slow'), onBeam: () => fired.add('beam'), onTurret: () => fired.add('turret')
  });
  isolate(engine);
  for (let i = 0; i < 6; i++) addEnemy(engine, 'charger', Math.cos(i) * 90, Math.sin(i) * 90);
  advance(engine, 1.4);
  assert.deepEqual([...fired].sort(), ['beam', 'pulse', 'slow', 'turret']);
});

test('每次给三个不重复的强化，首次必有新技能，选完进入下一波', () => {
  const engine = create();
  isolate(engine);
  advance(engine, 1.3);
  assert.equal(engine.phase, 'upgrade');
  const ids = engine.choices.map(option => option.id);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.some(id => id.startsWith('equip-')));
  assert.equal(engine.selectUpgrade('nope'), false);
  assert.equal(engine.selectUpgrade(ids[0]), true);
  assert.equal(engine.wave, 2);
  assert.deepEqual(engine.upgrades, [ids[0]]);
});

test('所有强化 id 都被服务端存档校验接受', () => {
  const ids = Object.keys(UPGRADES);
  const merged = mergeProgress({ arena: { bestWave: ids.length + 1, upgrades: ids } }, {});
  assert.deepEqual(merged.arena.upgrades, ids);
});

test('没选强化就离开，续玩时先补选且不跳波', () => {
  const engine = create(4, ['multishot', 'pierce']);
  assert.equal(engine.phase, 'upgrade');
  engine.selectUpgrade(engine.choices[0].id);
  assert.equal(engine.wave, 4);
  assert.equal(engine.upgrades.length, 3);
});

test('从第 1 波重玩不动存档，超过存档后才整体替换', () => {
  const record = { bestWave: 4, upgrades: ['repair', 'pierce', 'multishot'], best: 10 };
  assert.equal(saveCheckpoint(record, 2, ['fire-rate']), record);
  assert.equal(saveCheckpoint(record, 4, ['fire-rate', 'fire-rate', 'pierce']), record);
  const next = saveCheckpoint(record, 5, ['fire-rate', 'fire-rate', 'pierce', 'repair']);
  assert.equal(next.bestWave, 5);
  assert.equal(next.upgrades.length, 4);
  assert.equal(next.best, 10);
});

test('第 5 波是 Boss，先预警再登场，击败后全场清空', () => {
  const engine = create(5, ['repair', 'repair', 'repair', 'repair']);
  assert.ok(isBossWave(5) && !isBossWave(6));
  assert.equal(engine.portals[0].kind, 'boss');
  advance(engine, 2.1);
  assert.equal(engine.getSnapshot().boss.name, bossName(5));
  addEnemy(engine, 'chaser', 300);
  addEnemyBullet(engine, 300, 0);
  engine.damageEnemy(engine.boss.body, 1e6, true);
  assert.equal(engine.boss, null);
  assert.equal(engine.enemies.length, 0);
  assert.equal(engine.bullets.filter(b => !b.friendly).length, 0);
  advance(engine, 4);
  assert.equal(engine.phase, 'upgrade');
});

test('光屑攒满触发过载', () => {
  let count = 0;
  const engine = create(1, [], { onOverdrive: () => count++ });
  isolate(engine);
  addEnemy(engine, 'charger', 450).hp = 1e6;
  engine.dropShards(engine.player.x, engine.player.y, OVERDRIVE_COST);
  advance(engine, 1.5);
  assert.equal(count, 1);
  assert.ok(engine.getSnapshot().overdriveOn);
});

test('评级随清波数和连击上升，刚续玩就倒下不给高分', () => {
  assert.equal(gradeRun(12, 12, 1), 'D');
  assert.equal(gradeRun(1, 3, 5), 'C');
  assert.equal(gradeRun(1, 6, 40), 'A');
  assert.equal(gradeRun(1, 12, 60), 'S');
});

test('会躲的电脑能打过前两个 Boss，状态始终有限', () => {
  let reached = 0;
  for (let run = 0; run < 3; run++) {
    const engine = create();
    engine.random = seeded(100 + run);
    engine.setViewport(860, 510);
    for (let t = 0; t < 420 && engine.phase !== 'gameover' && engine.wave <= 10; t += 1 / 60) {
      if (engine.phase === 'upgrade') engine.selectUpgrade(engine.choices[0].id);
      const input = botInput(engine);
      if (input.dash) engine.triggerDash(input.moveX, input.moveY);
      engine.step(1 / 60, input);
      assert.ok(Number.isFinite(engine.player.x + engine.player.y + engine.score + engine.camX));
      assert.ok(engine.bullets.length < 400 && engine.particles.length <= 240);
    }
    reached = Math.max(reached, engine.wave);
  }
  assert.ok(reached > 10, `最远只到第 ${reached} 波`);
});
