/**
 * 卧底词：同房间多人社交推理。所有人拿到同一个词，卧底拿到另一个词或只知道类别。
 * 轮流用一句话描述，然后投票，票数最多者出局。卧底全部出局平民胜；卧底人数追平平民则卧底胜。
 * 公开状态写在消息 game 字段，身份、词语与具体投票只保存在 _gamePrivate。
 */

const { randomInt } = require('node:crypto');

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 10;
const CLUE_MAX = 12;
const GUESS_MAX = 8;

const WORD_PAIRS = [
  ['美食', '饺子', '馄饨'], ['美食', '火锅', '麻辣烫'], ['美食', '包子', '馒头'], ['美食', '汉堡', '三明治'],
  ['美食', '蛋糕', '面包'], ['美食', '寿司', '饭团'], ['美食', '薯条', '薯片'], ['美食', '月饼', '汤圆'],
  ['饮品', '奶茶', '咖啡'], ['饮品', '可乐', '雪碧'], ['饮品', '豆浆', '牛奶'], ['饮品', '果汁', '冰沙'],
  ['水果', '草莓', '樱桃'], ['水果', '西瓜', '哈密瓜'], ['水果', '橙子', '橘子'], ['水果', '芒果', '菠萝'],
  ['动物', '猫', '老虎'], ['动物', '狗', '狼'], ['动物', '兔子', '仓鼠'], ['动物', '企鹅', '海豹'],
  ['动物', '蝴蝶', '蜜蜂'], ['动物', '海豚', '鲸鱼'], ['日常', '牙刷', '牙膏'], ['日常', '雨伞', '雨衣'],
  ['日常', '枕头', '抱枕'], ['日常', '口红', '唇膏'], ['日常', '眼镜', '墨镜'], ['日常', '拖鞋', '凉鞋'],
  ['地点', '图书馆', '书店'], ['地点', '电影院', '剧场'], ['地点', '海边', '湖边'], ['地点', '游乐园', '动物园'],
  ['地点', '健身房', '游泳馆'], ['地点', '机场', '火车站'], ['出行', '地铁', '公交'], ['出行', '自行车', '电动车'],
  ['出行', '飞机', '火箭'], ['娱乐', '吉他', '尤克里里'], ['娱乐', '演唱会', '音乐节'], ['娱乐', '剧本杀', '密室逃脱'],
  ['娱乐', '跳舞', '健身操'], ['娱乐', '围棋', '五子棋'], ['数码', '耳机', '音箱'], ['数码', '手机', '平板'],
  ['数码', '相机', '摄像机'], ['数码', '充电宝', '充电器'], ['自然', '月亮', '星星'], ['自然', '彩虹', '极光'],
  ['自然', '雪花', '冰雹'], ['自然', '向日葵', '玫瑰'], ['职业', '医生', '护士'], ['职业', '老师', '教练'],
  ['职业', '厨师', '面包师'], ['职业', '警察', '保安'], ['节日', '春节', '元宵'], ['节日', '圣诞节', '万圣节'],
  ['校园', '班长', '学委'], ['校园', '考试', '作业'], ['恋爱', '约会', '相亲'], ['恋爱', '情书', '告白']
];

class ImposterError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function normalize(value) {
  return typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/gu, '').toLowerCase() : '';
}

function publicPlayer(user) {
  return { userId: user.userId, publicKey: user.publicKey, name: user.name, ...(user.avatarUrl ? { avatar: user.avatarUrl } : {}), alive: true };
}

function imposterCount(players) {
  return players >= 7 ? 2 : 1;
}

function createImposter(host, input = {}) {
  const mode = input.mode === 'similar' ? 'similar' : 'blank';
  const game = { kind: 'imposter', status: 'lobby', mode, round: 0, players: [publicPlayer(host)], clues: [], voted: [], turn: null, history: [] };
  const privateState = { hostId: host.id, ids: { [host.publicKey]: host.id }, votes: {} };
  return { game, privateState };
}

function indexOfActor(game, privateState, actor) {
  const index = game.players.findIndex((player) => player.publicKey === actor.publicKey);
  if (index < 0) return -1;
  return privateState.ids?.[actor.publicKey] === actor.id ? index : -1;
}

function alivePlayers(game) {
  return game.players.filter((player) => player.alive);
}

function startRound(game, privateState) {
  const alive = game.players.map((player, index) => (player.alive ? index : -1)).filter((index) => index >= 0);
  game.round += 1;
  game.status = 'clue';
  // 每轮从不同玩家开始描述。
  const offset = (game.round - 1) % alive.length;
  game.order = [...alive.slice(offset), ...alive.slice(0, offset)].map((index) => game.players[index].publicKey);
  game.turn = game.order[0];
  game.voted = [];
  privateState.votes = {};
}

function aliveCounts(game, privateState) {
  const imposters = new Set(privateState.imposters || []);
  const alive = alivePlayers(game);
  const bad = alive.filter((player) => imposters.has(player.publicKey)).length;
  return { imposters: bad, civilians: alive.length - bad };
}

function finish(game, privateState, winner, reason) {
  game.status = 'completed';
  game.turn = null;
  game.winner = winner;
  game.reason = reason;
  game.reveal = {
    category: privateState.category,
    word: privateState.word,
    imposterWord: privateState.mode === 'similar' ? privateState.imposterWord : '',
    imposters: [...(privateState.imposters || [])]
  };
}

function advanceAfterClue(game, privateState) {
  const position = game.order.indexOf(game.turn);
  const next = game.order.slice(position + 1).find((key) => game.players.find((player) => player.publicKey === key)?.alive);
  if (next) { game.turn = next; return; }
  game.turn = null;
  game.status = 'vote';
  game.voted = [];
  privateState.votes = {};
}

function resolveVotes(game, privateState) {
  const tally = {};
  for (const target of Object.values(privateState.votes || {})) tally[target] = (tally[target] || 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((key) => tally[key] === max);
  const counts = game.players.filter((player) => tally[player.publicKey]).map((player) => ({ publicKey: player.publicKey, name: player.name, votes: tally[player.publicKey] }));
  counts.sort((a, b) => b.votes - a.votes);
  if (max === 0 || top.length !== 1) {
    game.history = [...game.history, { round: game.round, out: null, tally: counts }].slice(-12);
    game.lastOut = null;
    startRound(game, privateState);
    return;
  }
  const out = game.players.find((player) => player.publicKey === top[0]);
  out.alive = false;
  const wasImposter = (privateState.imposters || []).includes(out.publicKey);
  game.lastOut = { publicKey: out.publicKey, name: out.name, imposter: wasImposter };
  game.history = [...game.history, { round: game.round, out: game.lastOut, tally: counts }].slice(-12);
  const { imposters, civilians } = aliveCounts(game, privateState);
  if (imposters === 0) {
    // 无词模式：最后一名卧底出局时可以猜词翻盘。
    if (privateState.mode === 'blank' && wasImposter) {
      game.status = 'guess';
      game.turn = out.publicKey;
      game.voted = [];
      return;
    }
    finish(game, privateState, 'civilians', 'caught');
    return;
  }
  if (imposters >= civilians) { finish(game, privateState, 'imposters', 'outnumber'); return; }
  startRound(game, privateState);
}

function requireText(value, label, max) {
  const text = typeof value === 'string' ? value.trim().normalize('NFKC') : '';
  if (!text || Array.from(text).length > max || /[\u0000-\u001f\u007f]/.test(text)) {
    throw new ImposterError(`${label}需要 1–${max} 个字`, 'GAME_TEXT_INVALID');
  }
  return text;
}

function actImposter(source, privateSource, actor, input = {}) {
  const game = structuredClone(source);
  const privateState = structuredClone(privateSource || {});
  const isHost = privateState.hostId === actor.id;
  const index = indexOfActor(game, privateState, actor);
  const player = index >= 0 ? game.players[index] : null;
  const action = input.action;

  if (game.status === 'completed' || game.status === 'cancelled') throw new ImposterError('这局已经结束了', 'GAME_ENDED');

  if (action === 'finish') {
    if (!isHost) throw new ImposterError('只有房主可以结束', 'GAME_HOST_REQUIRED');
    if (game.status === 'lobby') { game.status = 'cancelled'; return { game, privateState }; }
    finish(game, privateState, null, 'ended');
    return { game, privateState };
  }

  if (game.status === 'lobby') {
    if (action === 'join') {
      if (player) throw new ImposterError('你已经在局里了', 'GAME_ALREADY_JOINED');
      if (game.players.some((item) => item.publicKey === actor.publicKey)) throw new ImposterError('这个身份已经在局里了', 'GAME_ALREADY_JOINED');
      if (game.players.length >= MAX_PLAYERS) throw new ImposterError(`最多 ${MAX_PLAYERS} 人`, 'GAME_FULL');
      game.players.push(publicPlayer(actor));
      privateState.ids = { ...privateState.ids, [actor.publicKey]: actor.id };
      return { game, privateState };
    }
    if (action === 'leave') {
      if (!player) throw new ImposterError('你不在局里', 'GAME_NOT_JOINED');
      if (isHost) throw new ImposterError('房主可以直接结束这局', 'GAME_HOST_LEAVE');
      game.players.splice(index, 1);
      delete privateState.ids[actor.publicKey];
      return { game, privateState };
    }
    if (action === 'mode') {
      if (!isHost) throw new ImposterError('只有房主可以切换模式', 'GAME_HOST_REQUIRED');
      game.mode = input.mode === 'similar' ? 'similar' : 'blank';
      return { game, privateState };
    }
    if (action === 'start') {
      if (!isHost) throw new ImposterError('只有房主可以开始', 'GAME_HOST_REQUIRED');
      if (game.players.length < MIN_PLAYERS) throw new ImposterError(`至少 ${MIN_PLAYERS} 人才能开始`, 'GAME_NOT_ENOUGH_PLAYERS');
      const [category, word, other] = WORD_PAIRS[randomInt(0, WORD_PAIRS.length)];
      const swap = randomInt(0, 2) === 1;
      const keys = game.players.map((item) => item.publicKey);
      const imposters = [];
      while (imposters.length < imposterCount(keys.length)) {
        const key = keys[randomInt(0, keys.length)];
        if (!imposters.includes(key)) imposters.push(key);
      }
      Object.assign(privateState, { category, word: swap ? other : word, imposterWord: swap ? word : other, imposters, mode: game.mode, votes: {} });
      game.imposterCount = imposters.length;
      game.category = game.mode === 'blank' ? category : undefined;
      startRound(game, privateState);
      return { game, privateState };
    }
    throw new ImposterError('等房主开始', 'GAME_ACTION_INVALID');
  }

  if (game.status === 'clue') {
    if (action === 'clue') {
      if (!player?.alive) throw new ImposterError('你不在本局或已出局', 'GAME_NOT_PLAYING');
      if (game.turn !== player.publicKey) throw new ImposterError('还没轮到你', 'GAME_NOT_YOUR_TURN');
      const clue = requireText(input.clue, '描述', CLUE_MAX);
      const mine = privateState.imposters.includes(player.publicKey) ? (privateState.mode === 'similar' ? privateState.imposterWord : '') : privateState.word;
      if (mine && normalize(clue).includes(normalize(mine))) throw new ImposterError('不能直接说出词语', 'GAME_CLUE_REVEALS');
      game.clues = [...game.clues, { round: game.round, publicKey: player.publicKey, name: player.name, text: clue }].slice(-80);
      advanceAfterClue(game, privateState);
      return { game, privateState };
    }
    if (action === 'skip') {
      if (!isHost) throw new ImposterError('只有房主可以跳过', 'GAME_HOST_REQUIRED');
      const current = game.players.find((item) => item.publicKey === game.turn);
      game.clues = [...game.clues, { round: game.round, publicKey: game.turn, name: current?.name || '星友', text: '', skipped: true }].slice(-80);
      advanceAfterClue(game, privateState);
      return { game, privateState };
    }
    throw new ImposterError('现在是描述环节', 'GAME_ACTION_INVALID');
  }

  if (game.status === 'vote') {
    if (action === 'vote') {
      if (!player?.alive) throw new ImposterError('你不在本局或已出局', 'GAME_NOT_PLAYING');
      if (game.voted.includes(player.publicKey)) throw new ImposterError('你已经投过了', 'GAME_ALREADY_VOTED');
      const target = game.players.find((item) => item.publicKey === input.target);
      if (!target?.alive) throw new ImposterError('请选择场上的玩家', 'GAME_VOTE_INVALID');
      if (target.publicKey === player.publicKey) throw new ImposterError('不能投自己', 'GAME_VOTE_SELF');
      privateState.votes = { ...privateState.votes, [player.publicKey]: target.publicKey };
      game.voted = [...game.voted, player.publicKey];
      if (alivePlayers(game).every((item) => game.voted.includes(item.publicKey))) resolveVotes(game, privateState);
      return { game, privateState };
    }
    if (action === 'tally') {
      if (!isHost) throw new ImposterError('只有房主可以提前计票', 'GAME_HOST_REQUIRED');
      if (!game.voted.length) throw new ImposterError('还没人投票', 'GAME_NO_VOTES');
      resolveVotes(game, privateState);
      return { game, privateState };
    }
    throw new ImposterError('现在是投票环节', 'GAME_ACTION_INVALID');
  }

  if (game.status === 'guess') {
    if (action === 'guess') {
      if (!player || game.turn !== player.publicKey) throw new ImposterError('只有出局的卧底可以猜词', 'GAME_NOT_YOUR_TURN');
      const guess = requireText(input.guess, '猜词', GUESS_MAX);
      const correct = normalize(guess) === normalize(privateState.word);
      game.guess = { name: player.name, text: guess, correct };
      finish(game, privateState, correct ? 'imposters' : 'civilians', correct ? 'guessed' : 'caught');
      return { game, privateState };
    }
    if (action === 'skip') {
      if (!isHost && game.turn !== player?.publicKey) throw new ImposterError('只有房主可以跳过', 'GAME_HOST_REQUIRED');
      finish(game, privateState, 'civilians', 'caught');
      return { game, privateState };
    }
    throw new ImposterError('等待卧底猜词', 'GAME_ACTION_INVALID');
  }

  throw new ImposterError('操作无效', 'GAME_ACTION_INVALID');
}

/** 仅返回给请求者本人的身份牌。 */
function peekImposter(game, privateState, actor) {
  const index = indexOfActor(game, privateState || {}, actor);
  if (index < 0) throw new ImposterError('你不在这局里', 'GAME_NOT_JOINED');
  if (game.status === 'lobby' || game.status === 'cancelled' || !privateState.word) throw new ImposterError('还没开始发词', 'GAME_NOT_STARTED');
  const key = game.players[index].publicKey;
  const imposter = privateState.imposters.includes(key);
  if (privateState.mode === 'similar') return { word: imposter ? privateState.imposterWord : privateState.word, imposter: false, category: '' };
  return imposter ? { word: '', imposter: true, category: privateState.category } : { word: privateState.word, imposter: false, category: privateState.category };
}

function publicImposter(game) {
  const output = {
    kind: 'imposter',
    status: game.status,
    mode: game.mode,
    round: game.round,
    players: game.players.map(({ userId, publicKey, name, avatar, alive }) => ({ userId, publicKey, name, ...(avatar ? { avatar } : {}), alive })),
    clues: (game.clues || []).map(({ round, publicKey, name, text, skipped }) => ({ round, publicKey, name, text, ...(skipped ? { skipped: true } : {}) })),
    voted: [...(game.voted || [])],
    turn: game.turn || null,
    order: [...(game.order || [])],
    history: (game.history || []).map(({ round, out, tally }) => ({ round, out: out ? { ...out } : null, tally: tally.map((item) => ({ ...item })) })),
    ...(game.imposterCount ? { imposterCount: game.imposterCount } : {}),
    ...(game.category ? { category: game.category } : {}),
    ...(game.lastOut !== undefined ? { lastOut: game.lastOut ? { ...game.lastOut } : null } : {})
  };
  if (game.status === 'completed') {
    output.winner = game.winner;
    output.reason = game.reason;
    output.reveal = game.reveal ? { ...game.reveal, imposters: [...game.reveal.imposters] } : undefined;
    if (game.guess) output.guess = { ...game.guess };
  }
  return output;
}

function summarizeImposter(game) {
  if (game.status === 'lobby') return '🕵️ 卧底词 · 等人加入';
  if (game.status === 'cancelled') return '🕵️ 卧底词已取消';
  if (game.status === 'completed') return game.winner === 'civilians' ? '🕵️ 卧底词 · 平民获胜' : game.winner === 'imposters' ? '🕵️ 卧底词 · 卧底获胜' : '🕵️ 卧底词已结束';
  return `🕵️ 卧底词 · 第 ${game.round} 轮`;
}

module.exports = { WORD_PAIRS, MIN_PLAYERS, MAX_PLAYERS, ImposterError, createImposter, actImposter, peekImposter, publicImposter, summarizeImposter };
