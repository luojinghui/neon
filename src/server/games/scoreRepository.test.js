const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { GameScoreRepository } = require('./scoreRepository');
const { RoomRepository } = require('../chat/roomRepository');

const alice = { id: 'guest-alice', userId: 'Alice01', publicKey: 'alice-pub', name: '爱丽丝', avatarUrl: '' };
const bob = { id: 'guest-bob', userId: 'Bob02', publicKey: 'bob-pub', name: '鲍勃', avatarUrl: '' };
const carol = { id: 'guest-carol', userId: 'Carol03', publicKey: 'carol-pub', name: '卡罗尔', avatarUrl: '' };

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-game-scores-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('global leaderboard ranks high-score games descending and keeps each user best', async (t) => {
  const dir = makeTempDir(t);
  const dataFile = path.join(dir, 'scores.json');
  const repo = new GameScoreRepository({ dataFile });

  const r1 = repo.submitScore(alice, 'stick', { score: 25 });
  assert.equal(r1.isNewBest, true);
  assert.equal(r1.rank, 1);

  const r2 = repo.submitScore(bob, 'stick', { score: 42 });
  assert.equal(r2.isNewBest, true);
  assert.equal(r2.rank, 1);

  // Lower score does not overwrite personal best
  const r3 = repo.submitScore(bob, 'stick', { score: 12 });
  assert.equal(r3.isNewBest, false);
  assert.equal(r3.best.score, 42);
  assert.equal(r3.rank, 1);

  repo.submitScore(carol, 'stick', { score: 30 });

  const board = repo.getLeaderboard('stick', { userId: alice.userId, limit: 20 });
  assert.equal(board.totalPlayers, 3);
  assert.deepEqual(board.entries.map((e) => [e.userId, e.score, e.rank]), [
    ['Bob02', 42, 1],
    ['Carol03', 30, 2],
    ['Alice01', 25, 3]
  ]);
  assert.equal(board.me?.rank, 3);

  await repo.writeQueue;
  const reloaded = new GameScoreRepository({ dataFile });
  const reloadedBoard = reloaded.getLeaderboard('stick', { userId: alice.userId });
  assert.equal(reloadedBoard.entries.length, 3);
  assert.equal(reloadedBoard.entries[0].userId, 'Bob02');
});

test('meow leaderboard ranks by higher level first, then shorter time', async (t) => {
  const dir = makeTempDir(t);
  const repo = new GameScoreRepository({ dataFile: path.join(dir, 'scores.json') });

  repo.submitScore(alice, 'meow', { level: 5, seconds: 48 });
  repo.submitScore(bob, 'meow', { level: 5, seconds: 32 });
  repo.submitScore(carol, 'meow', { level: 6, seconds: 90 });

  const board = repo.getLeaderboard('meow', { userId: alice.userId });
  assert.deepEqual(board.entries.map((e) => [e.userId, e.level, e.seconds]), [
    ['Carol03', 6, 90],
    ['Bob02', 5, 32],
    ['Alice01', 5, 48]
  ]);
  await repo.writeQueue;
});

test('roomRepository allows sharing all 5 arcade game cards to planets and directs with permission checks', async (t) => {
  const dir = makeTempDir(t);
  const profiles = new Map([
    [alice.publicKey, alice],
    [bob.publicKey, bob],
    [carol.publicKey, carol]
  ]);
  const repo = new RoomRepository({
    dataFile: path.join(dir, 'chat.json'),
    resolveProfile: ({ publicKey }) => profiles.get(publicKey) || null
  });
  t.after(async () => {
    await repo.writeQueue;
  });

  const planet = repo.createRoom({ name: '公开星', tags: [] }, alice);
  const privatePlanet = repo.createRoom({ name: '私密星', tags: [], isPrivate: true }, alice);
  const dm = repo.openDirect(alice, bob.publicKey);

  assert.equal(repo.canPostToRoom(planet, bob), true);
  assert.equal(repo.canPostToRoom(privatePlanet, bob), false);
  assert.equal(repo.canPostToRoom(dm, bob), true);
  assert.equal(repo.canPostToRoom(dm, carol), false);

  const stickMsg = repo.createGame(planet.id, alice, { kind: 'score', game: 'stick', score: 88, rank: 2 });
  assert.equal(stickMsg.game.kind, 'score');
  assert.equal(stickMsg.game.game, 'stick');
  assert.equal(stickMsg.game.rank, 2);

  const poolMsg = repo.createGame(
    dm.id,
    alice,
    { kind: 'score', game: 'pool', mode: 'ai', outcome: 'win', scoreText: '黑八进袋' },
    { skipRateLimit: true }
  );
  assert.equal(poolMsg.game.game, 'pool');
  assert.equal(poolMsg.game.outcome, 'win');
  assert.equal(poolMsg.game.scoreText, '黑八进袋');
});

test('progress survives restarts, stale clients and display ID changes without leaking into other profiles', async t => {
  const dataFile = path.join(makeTempDir(t), 'scores.json');
  const repo = new GameScoreRepository({ dataFile });
  assert.throws(() => repo.syncProgress(null, {}), { code: 'USER_INVALID' });
  repo.syncProgress(alice, {
    meow: { best: { 1: 22, 2: 43 } },
    arena: { bestWave: 3, upgrades: ['multishot', 'damage-up'], best: 1200 },
    orbit: { tier: 4, best: 400 },
    stick: { coins: 8, best: 12 },
    pool: { aiWins: 5 }
  });
  repo.syncProgress(bob, { meow: { best: { 2: 30 } } });
  await repo.writeQueue;
  const reloaded = new GameScoreRepository({ dataFile });
  const renamed = { ...alice, userId: 'AliceNew' };
  const { progress, ranks } = reloaded.syncProgress(renamed, {
    meow: { unlocked: 2, best: { 1: 15, 2: 50 } }, arena: { bestWave: 2 }, orbit: { tier: 2 }
  });
  assert.deepEqual(progress.meow, { unlocked: 3, best: { 1: 15, 2: 43 } });
  assert.equal(progress.arena.bestWave, 3);
  assert.deepEqual(progress.arena.upgrades, ['multishot', 'damage-up']);
  assert.equal(progress.orbit.tier, 4);
  assert.equal(progress.pool.aiWins, 5);
  assert.equal(progress.stick.coins, 8);
  assert.equal(ranks.meow, 2);
  assert.equal(reloaded.getLeaderboard('meow', { publicKey: alice.publicKey }).me.rank, 2);
  assert.equal(reloaded.getLeaderboard('meow').totalPlayers, 2);
  assert.equal(reloaded.syncProgress({ ...carol, userId: alice.userId }, {}).progress.meow.unlocked, 1);
  assert.equal(reloaded.syncProgress(bob, {}).progress.pool.aiWins, 0);
  await reloaded.writeQueue;
});

test('old leaderboard restores the next puzzle and orbit tier even without a local save', async t => {
  const dataFile = path.join(makeTempDir(t), 'scores.json');
  fs.writeFileSync(dataFile, JSON.stringify({ version: 1, games: {
    meow: [{ ...alice, level: 6, seconds: 20 }], orbit: [{ ...alice, score: 650 }]
  } }));
  const repo = new GameScoreRepository({ dataFile });
  const { progress } = repo.syncProgress(alice, {
    meow: { unlocked: -1, best: { 8: -2, 99999: 12 } },
    arena: { bestWave: 2, upgrades: ['unknown'] }, orbit: { tier: 9999 }
  });
  assert.deepEqual(progress.meow, { unlocked: 7, best: { 6: 20 } });
  assert.deepEqual(progress.arena.upgrades, []);
  assert.equal(progress.orbit.tier, 3);
  await repo.writeQueue;
});

test('resumed games restore difficulty and equipment with no free points', () => {
  const { ArenaEngine } = require('../../app/games/arena/engine.ts');
  const { OrbitEngine } = require('../../app/games/orbit/engine.ts');
  const arena = new ArenaEngine();
  arena.start(4, ['repair', 'multishot', 'equip-beam']);
  assert.equal(arena.wave, 4);
  assert.equal(arena.waveQuota, 24);
  assert.equal(arena.player.multishot, 2);
  assert.equal(arena.items[1].id, 'beam');
  assert.equal(arena.score, 0);
  const orbit = new OrbitEngine();
  orbit.start();
  const initialSpeed = orbit.speed;
  orbit.start(3);
  assert.ok(orbit.speed > initialSpeed);
  assert.equal(orbit.tier, 3);
  assert.equal(orbit.score, 0);
});

test('a removed score stays off the board when saves replay it, and later results still rank', async t => {
  const dataFile = path.join(makeTempDir(t), 'scores.json');
  let repo = new GameScoreRepository({ dataFile });
  const cheat = { stick: { best: 9999999, coins: 3 } };
  repo.syncProgress(alice, cheat);
  repo.submitScore(bob, 'stick', { score: 20 });

  await repo.removeScore('stick', alice.publicKey);
  await assert.rejects(repo.removeScore('stick', alice.publicKey), { code: 'SCORE_NOT_FOUND', status: 404 });
  await assert.rejects(repo.removeScore('pool', alice.publicKey), { code: 'SCORE_NOT_FOUND' });

  repo = new GameScoreRepository({ dataFile });
  assert.equal(repo.syncProgress(alice, cheat).ranks.stick, undefined);
  assert.throws(() => repo.submitScore(alice, 'stick', { score: 9999999 }), { code: 'SCORE_REMOVED' });
  assert.deepEqual(repo.getLeaderboard('stick').entries.map(e => e.userId), ['Bob02']);

  // An honest result ranks again, and removing that one as well does not bring the first back.
  assert.equal(repo.submitScore(alice, 'stick', { score: 30 }).rank, 1);
  assert.equal(repo.syncProgress(alice, cheat).ranks.stick, 1);
  assert.equal(repo.getLeaderboard('stick').entries[0].score, 30);
  await repo.removeScore('stick', alice.publicKey);
  repo.syncProgress(alice, cheat);
  assert.equal(repo.getLeaderboard('stick').totalPlayers, 1);
  await repo.writeQueue;
});

test('the admin list covers ranked players, removed scores and unranked saves', async t => {
  const repo = new GameScoreRepository({ dataFile: path.join(makeTempDir(t), 'scores.json') });
  repo.syncProgress(alice, { meow: { best: { 1: 30, 3: 50 } }, arena: { best: 40, games: 2, bestWave: 3, stars: { 1: 3, 2: 1 } }, pool: { aiWins: 2 } });
  repo.submitScore(bob, 'meow', { level: 5, seconds: 60 });
  await repo.removeScore('arena', alice.publicKey);

  const { games, totalPlayers } = repo.listAdmin();
  const of = id => games.find(game => game.id === id).items;
  assert.equal(totalPlayers, 2);
  assert.deepEqual(of('meow').map(i => [i.userId, i.rank, i.level, i.progress]), [
    ['Bob02', 1, 5, null],
    ['Alice01', 2, 3, { unlocked: 4, cleared: 2 }]
  ]);
  assert.deepEqual(of('arena').map(i => [i.key, i.rank, i.removed, i.progress]), [
    ['alice-pub', null, true, { best: 40, games: 2, bestWave: 3, stars: 4 }]
  ]);
  assert.deepEqual(of('pool').map(i => [i.rank, i.removed, i.progress.aiWins]), [[null, false, 2]]);
  assert.deepEqual(of('blocks'), []);
  await repo.writeQueue;
});

test('stick light counters merge across offline devices without replaying rewards on retry', async t => {
  const repo = new GameScoreRepository({ dataFile: path.join(makeTempDir(t), 'scores.json') });
  const a = '11111111-1111-4111-8111-111111111111';
  const b = '22222222-2222-4222-8222-222222222222';
  const sync = (id, n, path) => repo.syncProgress(alice, { stick: { lights: { [id]: n }, path } }).progress.stick;
  sync(a, 2, 2);
  sync(b, 1, 0);
  sync(b, 1, 1);
  const data = sync(a, 1, 0);
  assert.deepEqual(data.lights, { [a]: 2, [b]: 1 });
  assert.equal(data.path, 2);
  await repo.writeQueue;
});

test('only DM participants can load verified stick inputs until expiry or recall', async t => {
  const { newRace, advance, raceInput, ended, centis, COURSE, TTL } = require('../../app/games/stick/race.js');
  const run = newRace();
  while (!ended(run)) {
    const s = run.state;
    if (s.phase === 'idle') {
      const p = s.platforms[s.currentIndex + 1];
      raceInput(run, 1);
      advance(run, run.tick + Math.round((p.x + p.w / 2 - s.stick.originX) * 120 / 335));
      raceInput(run, 0);
    }
    advance(run, run.tick + 1);
  }
  const race = { course: COURSE, tick: run.tick, time: centis(run), inputs: run.inputs };
  const repo = new RoomRepository({ dataFile: path.join(makeTempDir(t), 'chat.json'),
    resolveProfile: ({publicKey}) => [alice, bob, carol].find(u => u.publicKey === publicKey) });
  const { id } = repo.openDirect(alice, bob.publicKey);
  const input = { kind: 'score', game: 'stick', score: 0, race };
  assert.throws(() => repo.createGame(repo.createRoom({ name: '公开星', tags: [] }, alice).id, alice, input));
  assert.throws(() => repo.createGame(id, alice, { ...input, race: { ...race, time: 2 } }));
  const card = repo.createGame(id, alice, input);
  assert.equal(card.game.raceTime, race.time);
  assert.ok(!JSON.stringify(card).includes('inputs'));
  assert.deepEqual(repo.readStickRace(id, card.id, bob).race.inputs, race.inputs);
  assert.throws(() => repo.readStickRace(id, card.id, carol));
  repo.recallMessage(id, card.id, alice);
  assert.throws(() => repo.readStickRace(id, card.id, bob));
  const next = repo.createGame(id, bob, input);
  repo.expireStickRaces(next.timestamp + TTL);
  assert.throws(() => repo.readStickRace(id, next.id, alice));
  await repo.writeQueue;
});
