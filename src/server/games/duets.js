const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomInt } = require('node:crypto');
const { runFileExclusive, writeFileAtomic } = require('../storage/filePersistence');
const { GameScoreError } = require('./scoreRepository');

const LIFETIME = 48 * 60 * 60 * 1000;
const ROUNDS = 3;
const questionBank = require('../../app/games/voyage/questions.json');

function reject(message, status = 400) {
  throw new GameScoreError(message, 'DUET_INVALID', status);
}

function shuffle(values) {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function newPanel() {
  const rows = shuffle(Array.from({ length: 12 }, (_, index) => index)).slice(0, 4);
  const ports = shuffle([0, 1, 2, randomInt(3)]);
  return { signal: rows[randomInt(rows.length)], rows: rows.map((signal, index) => ({ signal, port: ports[index] })), sent: false, reply: null };
}

function view(room, user) {
  const seat = room.players.indexOf(user);
  if (seat < 0) reject('先加入这场游戏', 403);
  const base = { id: room.id, game: room.game, seat, paired: room.players.length === 2, revision: room.revision };
  if (room.game === 'radio') {
    const done = room.answers.every(answers => answers.length === ROUNDS);
    return { ...base, questions: room.questions, mine: room.answers[seat], partnerCount: room.answers[1 - seat].length, done, ...(done && { answers: room.answers }) };
  }
  const { signal, rows, sent, reply } = room.panel;
  return { ...base, round: room.round, lives: room.lives, done: room.round === ROUNDS || !room.lives,
    signal: seat === 0 || sent ? signal : null, sent, reply, ...(seat === 1 && { rows }) };
}

class DuetRepository {
  constructor({ dataFile = process.env.GAME_DUETS_DATA_FILE || path.join(path.dirname(process.env.SOUL_CHAT_DATA_FILE || '.data/soul-chat.json'), 'game-duets.json'), now = Date.now } = {}) {
    this.dataFile = dataFile;
    this.now = now;
  }

  async load() {
    try { return JSON.parse(await fs.readFile(this.dataFile, 'utf8')).filter(room => room.expires > this.now()); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  }

  async mutate(update) {
    return runFileExclusive(this.dataFile, async () => {
      const rooms = await this.load();
      const result = update(rooms);
      await writeFileAtomic(this.dataFile, JSON.stringify(rooms));
      return result;
    });
  }

  find(rooms, id, game) {
    const room = rooms.find(item => item.id === id && item.game === game);
    if (!room) reject('邀请已过期，可以重新开局', 404);
    return room;
  }

  async get(game, id, user) { return view(this.find(await this.load(), id, game), user); }

  create(game, user) {
    if (!['radio', 'repair'].includes(game)) reject('未知游戏');
    return this.mutate(rooms => {
      if (rooms.length >= 1500 || rooms.filter(room => room.players[0] === user && room.game === game && !view(room, user).done).length >= 12) reject('进行中的游戏太多，请稍后再试', 429);
      const room = { id: randomBytes(16).toString('hex'), game, players: [user], revision: 0, expires: this.now() + LIFETIME,
        ...(game === 'radio' ? { questions: shuffle(questionBank.map((_, index) => index)).slice(0, ROUNDS), answers: [[], []] }
          : { round: 0, lives: 3, panel: newPanel() }) };
      rooms.push(room);
      return view(room, user);
    });
  }

  act(game, id, user, action) {
    return this.mutate(rooms => {
      const room = this.find(rooms, id, game);
      const seat = room.players.indexOf(user);
      if (action.type === 'join') {
        if (seat < 0) {
          if (room.players.length === 2) reject('两个席位都有人啦', 409);
          room.players.push(user);
        }
      } else {
        const state = view(room, user);
        if (state.done) reject('本局已结束', 409);
        if (room.game === 'radio') {
          if (action.type !== 'pick' || ![0, 1].includes(action.value) || action.round !== state.mine.length || action.round >= ROUNDS) reject('请按顺序调频', 409);
          room.answers[seat].push(action.value);
        } else {
          if (!state.paired || action.round !== room.round || action.revision !== room.revision) reject('面板已更新，请再试一次', 409);
          if (seat === 0 && action.type === 'signal') room.panel.sent = true;
          else if (seat === 1 && action.type === 'relay' && [0, 1, 2].includes(action.value)) room.panel.reply = action.value;
          else if (seat === 0 && action.type === 'connect' && [0, 1, 2].includes(action.value)) {
            const target = room.panel.rows.find(row => row.signal === room.panel.signal);
            if (action.value === target.port) { room.round++; room.panel = newPanel(); }
            else room.lives--;
          } else reject('这个操作不属于你的工位');
        }
      }
      room.revision++;
      return view(room, user);
    });
  }
}

module.exports = { DuetRepository };
