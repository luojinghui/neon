import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { botInput } from './bot.ts';
import { ArenaEngine, OVERDRIVE_COST, UPGRADES, bossName, chapterCount, chapterName, chapterOf, isBossWave, saveCheckpoint, starsForHits } from './engine.ts';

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

test('普通击杀保留计分与掉落，不产生飘字和扩散环', () => {
  const engine = create();
  isolate(engine);
  engine.damageEnemy(addEnemy(engine, 'chaser', 200), 1000, false);
  assert.equal(engine.score, 50);
  assert.equal(engine.pickups[0].kind, 'shard');
  assert.equal(engine.texts.length, 0);
  assert.equal(engine.shockwaves.length, 0);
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
  advance(engine, 0.7);
  addEnemyBullet(engine, 6, 0);
  advance(engine, 0.05);
  assert.equal(engine.player.hp, 4);
  advance(engine, 0.3);
  addEnemyBullet(engine, 6, 0);
  advance(engine, 0.05);
  assert.equal(engine.player.hp, 3);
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
  assert.equal(engine.bullets.filter(b => b.friendly && b.tone === 'beam').length, 3);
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
  // 冲锋兵现在会拉开蓄力距离，改用贴身追击兵触发近防技能。
  for (let i = 0; i < 6; i++) addEnemy(engine, 'chaser', Math.cos(i) * 150, Math.sin(i) * 150).hp = 1e6;
  advance(engine, 1.4);
  assert.deepEqual([...fired].sort(), ['beam', 'pulse', 'slow', 'turret']);
});

test('每次给三个不重复的强化，首次必有新技能，选完进入下一关', () => {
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

test('没选强化就离开，续玩时先补选且不跳关', () => {
  const engine = create(4, ['multishot', 'pierce']);
  assert.equal(engine.phase, 'upgrade');
  engine.selectUpgrade(engine.choices[0].id);
  assert.equal(engine.wave, 4);
  assert.equal(engine.upgrades.length, 3);
});

test('重玩旧关不动存档，超过存档后才整体替换', () => {
  const record = { bestWave: 4, upgrades: ['repair', 'pierce', 'multishot'], best: 10 };
  assert.equal(saveCheckpoint(record, 2, ['fire-rate']), record);
  assert.equal(saveCheckpoint(record, 4, ['fire-rate', 'fire-rate', 'pierce']), record);
  const next = saveCheckpoint(record, 5, ['fire-rate', 'fire-rate', 'pierce', 'repair']);
  assert.equal(next.bestWave, 5);
  assert.equal(next.upgrades.length, 4);
  assert.equal(next.best, 10);
});

test('第 5 关是 Boss，先预警再登场，击败后全场清空', () => {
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

test('按受伤次数给星，每关满血重新计', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(starsForHits), [3, 3, 2, 2, 1]);
  const cleared = [];
  const engine = create(1, [], { onWaveClear: (wave, stars) => cleared.push([wave, stars]) });
  isolate(engine);
  engine.hits = 2;
  engine.player.hp = 1;
  advance(engine, 1.3);
  assert.deepEqual(cleared, [[1, 2]]);
  assert.equal(engine.getSnapshot().stars, 2);
  engine.selectUpgrade(engine.choices[0].id);
  assert.equal(engine.player.hp, engine.player.maxHp);
  assert.deepEqual([engine.hits, engine.getSnapshot().stars], [0, 0]);
});

test('重玩旧关带着全部强化，不重复领取，结算后可以接着打下一关', () => {
  const build = ['equip-beam', 'damage-up', 'multishot', 'repair'];
  const engine = create(2, build);
  assert.equal(engine.phase, 'playing');
  assert.deepEqual(engine.upgrades, build);
  isolate(engine);
  advance(engine, 1.3);
  assert.equal(engine.phase, 'cleared');
  const { score } = engine;
  engine.nextWave();
  assert.deepEqual([engine.phase, engine.wave, engine.score], ['playing', 3, score]);
  engine.nextWave();
  assert.equal(engine.wave, 3);
});

test('不选任何伤害强化，普通敌人也不会越打越硬', () => {
  for (const wave of [1, 5, 10, 15, 20, 29]) {
    const engine = create(wave, Array(wave - 1).fill('move-dash'));
    isolate(engine);
    const enemy = addEnemy(engine, 'chaser', 200);
    const shots = Math.ceil(enemy.maxHp / engine.player.bulletDamage);
    assert.ok(shots <= 8, `第 ${wave} 关要打 ${shots} 发`);
  }
});

test('同时蓄力的敌人有上限，后面的关卡才逐步放开', () => {
  const peak = wave => {
    const engine = create(wave, Array(wave - 1).fill('move-dash'));
    isolate(engine);
    engine.items = [];
    engine.player.fireCooldown = 99;
    for (let i = 0; i < 12; i++) addEnemy(engine, 'sniper', Math.cos(i) * 300, Math.sin(i) * 300);
    let most = 0;
    for (let i = 0; i < 140; i++) {
      engine.step(1 / 60, STILL);
      most = Math.max(most, engine.enemies.filter(e => e.state === 'windup').length);
    }
    return most;
  };
  assert.equal(peak(3), 1);
  assert.equal(peak(12), 2);
  assert.equal(peak(22), 3);
});

test('原地久留先预警，走位和冲刺都能避开，暂停不推进倒计时', () => {
  for (const dash of [false, true]) {
    const engine = create();
    advance(engine, 2);
    assert.equal(engine.getSnapshot().interference, null);
    advance(engine, 0.5);
    assert.equal(engine.getSnapshot().interference, 'warning');
    const { x, y, timer } = engine.zones[0];
    const frozenTime = engine.time;
    engine.togglePause();
    advance(engine, 2);
    assert.equal(engine.time, frozenTime);
    assert.equal(engine.zones[0].timer, timer);
    engine.togglePause();
    if (dash) engine.triggerDash(1, 0);
    advance(engine, 0.5, { moveX: 1, moveY: 0 });
    assert.deepEqual([engine.zones[0].x, engine.zones[0].y], [x, y]);
    advance(engine, 0.65);
    assert.equal(engine.zones.length, 0);
    assert.equal(engine.hits, 0);
  }
});

test('干扰区只爆炸一次，离开即恢复自动开火，重开清除干扰', () => {
  let shots = 0;
  const engine = create(1, [], { onShoot: () => shots++ });
  isolate(engine);
  addEnemy(engine, 'sniper', 320).hp = 1e6;
  // 仅测试地面干扰，避免狙击蓄力抢占预警。
  engine.enemies[0].stateTimer = 30;
  advance(engine, 3.8);
  assert.equal(engine.getSnapshot().interference, 'active');
  const before = shots;
  assert.ok(before > 0);
  advance(engine, 1.8);
  assert.equal(shots, before);
  assert.equal(engine.hits, 1);
  advance(engine, 0.65, { moveX: 0, moveY: 1 });
  assert.ok(shots > before);
  assert.equal(engine.getSnapshot().interference, null);
  advance(engine, 4);
  assert.equal(engine.getSnapshot().interference, 'active');
  engine.start();
  assert.equal(engine.getSnapshot().interference, null);
});

test('第 22 关持续走位时有交错火力，积压的怪物和子弹仍有上限', () => {
  const engine = create(22, Array(21).fill('move-dash'));
  // 关闭反击和受伤，测量没有清场时的压力上限。
  engine.items = [];
  engine.player.fireCooldown = 99;
  engine.player.invulnTimer = 99;
  let enemies = 0, bullets = 0;
  for (let i = 0; i < 15 * 60; i++) {
    const angle = i / 60 * 1.4;
    engine.step(1 / 60, { moveX: Math.sin(angle), moveY: Math.cos(angle) });
    enemies = Math.max(enemies, engine.enemies.length + engine.portals.length);
    bullets = Math.max(bullets, engine.bullets.filter(b => !b.friendly).length);
  }
  assert.ok(enemies > 12 && enemies <= 20, `敌人峰值 ${enemies}`);
  assert.ok(bullets > 12 && bullets <= 24, `敌弹峰值 ${bullets}`);
});

test('高等级装备重玩和第 22 关都不能只靠挂机，怪物与弹幕数量受限', () => {
  const build = ['equip-turret', 'equip-beam', 'equip-slow', 'multishot', 'pierce', 'repair', 'repair', 'repair',
    'fire-rate', 'item-cd', 'item-cd', 'item-cd', 'equip-slow', 'equip-slow', 'equip-turret', 'equip-turret',
    'damage-up', 'damage-up', 'damage-up', 'multishot', 'pierce'];
  for (const wave of [1, 5, 22]) {
    const engine = create(wave, build);
    for (let i = 0; i < 30 * 60 && engine.phase === 'playing'; i++) {
      engine.step(1 / 60, STILL);
      assert.ok(engine.enemies.length + engine.portals.length <= (wave === 22 ? 20 : 4));
      assert.ok(engine.bullets.filter(b => !b.friendly).length <= (wave === 5 ? 32 : 24));
    }
    assert.equal(engine.phase, 'gameover', '第 ' + wave + ' 关');
  }
});

test('五关一章，命名章节之后进入无尽', () => {
  assert.deepEqual([1, 5, 6, 30, 31].map(chapterOf), [0, 0, 1, 5, 6]);
  assert.equal(chapterName(6), '无尽 1');
  assert.deepEqual([chapterCount(1), chapterCount(31)], [6, 7]);
});

test('星级合并取最好成绩，丢掉无效数据', () => {
  const merged = mergeProgress({ arena: { stars: { 1: 3, 2: 1, 0: 3, x: 2 } } }, { arena: { stars: { 1: 1, 2: 2, 3: 9 } } });
  assert.deepEqual(merged.arena.stars, { 1: 3, 2: 2 });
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
      assert.ok(engine.bullets.length < 400 && engine.particles.length <= 96);
    }
    reached = Math.max(reached, engine.wave);
  }
  assert.ok(reached > 10, `最远只到第 ${reached} 关`);
});
