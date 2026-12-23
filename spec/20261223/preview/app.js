const $ = (selector, from = document) => from.querySelector(selector);
const world = $('.world');
const stage = $('.stage');
const card = {
  enabled: true, occasion: 'christmas', gift: 'kitten', set: 'snow', frame: 'booth', paper: 'checks', layout: 'left', air: 'snow', palette: 'strawberry', type: 'pop',
  to: '小婷', from: '小初', title: '', body: '', photo: '', date: formatDay(today()), time: '', dateStyle: 'solar', calendar: ''
};
// 用户改过的文案和日期在切换场合时保留，未改过的跟随场合。日历日期默认跟随卡片日期。
const edited = new Set();
let phase = '';
let timer = 0;
let muted = false;
let tint = {};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

world.innerHTML = `<div class="backdrop"></div><div class="card"><div class="paper"><div class="win"></div></div><div class="copy"><h2 data-text="title"></h2><span data-text="greeting"></span><p data-text="body"></p><footer><span data-text="from"></span><div class="dates"></div></footer></div></div>
  <canvas class="sky" aria-label="烟花夜空"></canvas><div class="front"></div><div class="slot"></div><canvas class="weather"></canvas><div class="hint"></div><div class="actions"></div>`;
const sky = $('.sky');
const sound = new Engine.Sound();
const show = Engine.player(sky, sound, (time) => {
  if (time === 30 && phase === 'show') setPhase('end');
});
const gift = () => gifts[card.gift];
const occasion = () => occasions[card.occasion];
const program = () => ({
  text: occasion().show.sequence[0], outlines: [], beats: [], duration: 30, emoji: '💖',
  sign: card.from.trim(), ...occasion().show
});

/* ---------- 声音：纸声与铃音都由 Web Audio 合成 ---------- */
function chime() {
  const c = sound.unlock();
  if (!c || muted) return;
  const now = c.currentTime;
  const length = Math.floor(c.sampleRate * 0.5);
  const noise = c.createBuffer(1, length, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * Math.random() ** 6) * Math.sin((i / length) * Math.PI) ** 2;
  const paper = c.createBufferSource();
  const band = c.createBiquadFilter();
  const level = c.createGain();
  paper.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = 3400;
  band.Q.value = 0.6;
  level.gain.value = 0.16;
  paper.connect(band).connect(level).connect(c.destination);
  paper.start(now + 0.05);
  [[74, 0.75], [78, 0.9], [81, 1.05], [86, 1.25]].forEach(([pitch, at]) => {
    const tone = c.createOscillator();
    const gain = c.createGain();
    tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(0.05, now + at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 2.2);
    tone.connect(gain).connect(c.destination);
    tone.start(now + at);
    tone.stop(now + at + 2.3);
  });
}

/* ---------- 天气：雪、花瓣、微尘与拆封时的金屑 ---------- */
const weather = $('.weather');
const flakes = [];
let sparks = [];
{
  const c = weather.getContext('2d');
  for (let i = 0; i < 64; i++) flakes.push({ x: Math.random(), y: Math.random(), z: Math.random() ** 1.6, p: Math.random() * 6.3 });
  const shapes = { heart: new Path2D(heartPath), star: new Path2D(starPath) };
  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    if (weather.width !== Math.round(w * ratio) || weather.height !== Math.round(h * ratio)) {
      weather.width = Math.round(w * ratio);
      weather.height = Math.round(h * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    if (!card.enabled || phase === 'show' || phase === 'end') return;
    const kind = calm.matches ? 'none' : card.air;
    if (kind !== 'none') {
      const count = { petal: 20, leaf: 16, foil: 30, dust: 34, heart: 16, star: 18, bubble: 18, pixel: 26 }[kind] || 64;
      for (const [i, f] of flakes.slice(0, count).entries()) {
        const speed = kind === 'dust' ? -0.018 : kind === 'bubble' ? -0.03 - f.z * 0.04 : 0.035 + f.z * 0.075;
        f.y = (f.y + speed * dt + 1) % 1;
        const x = (f.x + Math.sin(now / 2600 + f.p) * 0.025) * w;
        const y = f.y * (h + 40) - 20;
        c.save();
        c.translate(x, y);
        if (kind === 'petal' || kind === 'leaf' || kind === 'foil') {
          c.rotate(now / 1500 + f.p);
          c.scale(1, 0.55 + 0.4 * Math.sin(now / 900 + f.p));
          c.fillStyle = tint[kind][i % tint[kind].length];
          c.globalAlpha = kind === 'foil' ? 0.45 + 0.5 * Math.abs(Math.sin(now / 700 + f.p)) : 0.85;
          c.beginPath();
          if (kind === 'petal') c.ellipse(0, 0, 3.4 + f.z * 3, 2.6 + f.z * 2, 0, 0, 7);
          else if (kind === 'foil') c.rect(-1.4 - f.z * 1.6, -1 - f.z, 2.8 + f.z * 3.2, 2 + f.z * 2);
          else {
            const l = 6 + f.z * 5;
            c.moveTo(-l, 0);
            c.quadraticCurveTo(0, -l * 0.72, l, 0);
            c.quadraticCurveTo(0, l * 0.72, -l, 0);
          }
        } else if (shapes[kind]) {
          const size = (kind === 'heart' ? 0.28 : 0.24) + f.z * 0.3;
          c.rotate(Math.sin(now / 1400 + f.p) * 0.5);
          c.scale(size, size);
          c.fillStyle = tint.pop[i % 3];
          c.globalAlpha = 0.92;
          c.fill(shapes[kind]);
          c.beginPath();
        } else if (kind === 'pixel') {
          const size = [4, 6, 8][i % 3];
          c.fillStyle = tint.pop[i % 3];
          c.globalAlpha = 0.9;
          c.beginPath();
          c.rect(-size / 2, -size / 2, size, size);
        } else if (kind === 'bubble') {
          const size = 5 + f.z * 13;
          c.strokeStyle = '#fff';
          c.lineWidth = 1.4;
          c.globalAlpha = 0.75;
          c.beginPath();
          c.arc(0, 0, size, 0, 7);
          c.stroke();
          c.fillStyle = 'rgb(255 255 255 / .22)';
          c.fill();
          c.beginPath();
          c.arc(-size * 0.36, -size * 0.36, size * 0.17, 0, 7);
          c.fillStyle = '#fff';
        } else {
          c.fillStyle = kind === 'dust' ? '#ffe2ae' : '#fffdf6';
          c.globalAlpha = kind === 'dust' ? 0.2 + 0.35 * Math.abs(Math.sin(now / 1300 + f.p)) : 0.5 + f.z * 0.45;
          c.beginPath();
          c.arc(0, 0, kind === 'dust' ? 0.8 + f.z * 1.4 : 0.9 + f.z * 2.8, 0, 7);
        }
        c.fill();
        c.restore();
      }
    }
    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) {
      s.vy += 340 * dt;
      s.vx *= 1 - dt * 1.4;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.age * s.spin);
      c.scale(1, Math.cos(s.age * s.spin * 1.7));
      c.globalAlpha = Math.min(1, (s.life - s.age) * 2);
      c.fillStyle = s.color;
      c.fillRect(-s.r, -s.r * 0.6, s.r * 2, s.r * 1.2);
      c.restore();
    }
  }
  requestAnimationFrame(tick);
}
function scatter() {
  if (calm.matches) return;
  const style = getComputedStyle(world);
  const colors = ['--foil', '--accent', '--paper'].map((name) => style.getPropertyValue(name));
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  for (let i = 0; i < 54; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2;
    const v = 150 + Math.random() * 320;
    sparks.push({ x: w / 2, y: h * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 2.6, age: 0, life: 1.3 + Math.random() * 1.1, spin: 4 + Math.random() * 9, color: colors[i % 3] });
  }
}

/* ---------- 阶段 ---------- */
// 夜景整幅缩小后嵌进画窗，开场时缩放与裁切同步放开，像走近一扇窗。
function frameSky(full = false) {
  if (full) {
    sky.style.transform = 'translate(0px, 0px) scale(1)';
    sky.style.clipPath = 'inset(0px 0px 0px 0px round 0px 0px 0px 0px / 0px 0px 0px 0px)';
    return;
  }
  const box = $('.win').getBoundingClientRect();
  const all = stage.getBoundingClientRect();
  const { width: w, height: h } = all;
  const scale = Math.max(box.width / w, box.height / (h * 0.66));
  const left = (w - box.width / scale) / 2;
  // 窗的下沿落在湖面上，山影、灯火和水中倒影都留在画面里。
  const top = h * 0.79 - box.height / scale;
  const style = getComputedStyle($('.win'));
  const radii = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'].map((corner) => {
    const [x, y = x] = style.getPropertyValue(corner).split(' ');
    const size = (value, side) => (value.endsWith('%') ? (parseFloat(value) / 100) * side : Math.min(parseFloat(value), box.width / 2, box.height)) / scale + 'px';
    return [size(x, box.width), size(y, box.height)];
  });
  sky.style.transform = `translate(${box.left - all.left - left * scale}px, ${box.top - all.top - top * scale}px) scale(${scale})`;
  sky.style.clipPath = `inset(${top}px ${left}px ${h - top - box.height / scale}px ${left}px round ${radii.map((r) => r[0]).join(' ')} / ${radii.map((r) => r[1]).join(' ')})`;
}
function actions(items) {
  const host = $('.actions');
  host.replaceChildren();
  if (!items.length) return;
  const bar = document.createElement('div');
  bar.className = 'bar';
  for (const [label, run, quiet] of items) {
    const button = document.createElement('button');
    button.className = 'pill' + (quiet ? ' quiet' : '');
    button.textContent = label;
    button.onclick = run;
    bar.append(button);
  }
  host.append(bar);
}
function setPhase(next) {
  clearTimeout(timer);
  phase = next;
  world.dataset.phase = next;
  world.style.setProperty('--pull', 0);
  delete world.dataset.dragging;
  $('.plain')?.remove();
  sky.setAttribute('tabindex', next === 'show' ? '0' : '-1');
  const model = program();
  if (next === 'sealed') {
    show.stop();
    show.set(model, true, true);
    frameSky(true);
    actions([]);
    if (!card.enabled) {
      const plain = document.createElement('div');
      plain.className = 'plain';
      plain.innerHTML = '<h2>为你，放一场烟花</h2><button class="pill">开始观看</button>';
      plain.lastChild.onclick = play;
      world.append(plain);
    }
  } else if (next === 'opening') {
    actions([]);
    timer = setTimeout(() => setPhase('card'), calm.matches ? 250 : gift().open);
  } else if (next === 'card') {
    show.stop();
    // 读卡时窗内是安静的远景烟花，不发声。
    show.set(model, true, false);
    frameSky();
    actions([['看烟花', play]]);
  } else if (next === 'end') {
    actions([['再看一次', play, true], ...(card.enabled ? [['看卡片', back, true]] : [])]);
  } else if (next === 'closing') {
    actions([]);
    timer = setTimeout(() => setPhase('card'), calm.matches ? 250 : 1500);
  } else actions([]);
  const step = { opening: 'sealed', closing: 'card', end: 'show' }[next] || next;
  for (const button of document.querySelectorAll('#steps button')) {
    button.setAttribute('aria-pressed', button.dataset.step === step);
    button.disabled = !card.enabled && button.dataset.step === 'card';
  }
}
function open() {
  if (phase !== 'sealed' || !card.enabled) return;
  chime();
  navigator.vibrate?.(18);
  setPhase('opening');
  setTimeout(() => phase === 'opening' && scatter(), gift().spark);
}
function play() {
  sound.unlock();
  if (card.enabled) {
    frameSky();
    void sky.offsetWidth;
  }
  setPhase('show');
  frameSky(true);
  show.set(program(), true, false);
  show.play(0);
}
function back() {
  show.stop();
  setPhase('closing');
  // 画窗位置只取决于布局，读卡层没有位移，可直接测量。
  frameSky();
}

/* ---------- 渲染配置 ---------- */
let serial = 0;
// 同一素材会同时出现在舞台和缩略图里，渐变与裁切的 id 必须各自独立。
function unique(html) {
  const mark = '-' + ++serial;
  return html.replace(/ id="([\w-]+)"/g, ` id="$1${mark}"`).replace(/url\(#([\w-]+)\)/g, `url(#$1${mark})`);
}
const classes = (c) => `g-${c.gift} s-${c.set} f-${c.frame} p-${c.paper} l-${c.layout} t-${c.type}`;
const colors = (c) => paint(c.palette, sets[c.set].surface, c.paper);
function backdrop(c) {
  const g = gifts[c.gift];
  const plinth = g.stands && !sets[c.set].floor ? `<div class="plinth" style="--stands: calc(var(--u) * ${g.stands})"><i></i></div>` : '';
  return unique(sets[c.set].draw() + plinth);
}
function wrap(c) {
  const g = gifts[c.gift];
  if (!g.layered) return unique(g.draw(c));
  const over = unique(g.draw(c)).replace('class="gift ', 'class="gift layered ');
  return unique(g.draw(c)).replace('class="gift ', 'aria-hidden="true" class="gift under ') + over;
}
function fill() {
  const to = card.to.trim();
  const values = { to: to ? '给 ' + to : '给你', title: card.title.trim(), body: card.body.trim(), greeting: to ? to + '：' : '', from: card.from.trim() };
  for (const node of world.querySelectorAll('[data-text]')) node.textContent = values[node.dataset.text];
  // 贴纸字逐字微微歪斜；整句仍作为一个标题朗读。
  if (card.type === 'pop') {
    const heading = $('.copy h2');
    heading.setAttribute('aria-label', values.title);
    heading.replaceChildren(...[...values.title].map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  } else $('.copy h2').removeAttribute('aria-label');
  const copy = $('.copy');
  $('.dates').replaceChildren(...stampText(card).map((text) => Object.assign(document.createElement('time'), { textContent: text })));
  // 内容偏多时整体缩小一到三档，先保证完整显示。
  const vertical = card.layout === 'vertical';
  for (let level = 0; level < 4; level++) {
    copy.dataset.fit = level;
    const body = $('p', copy);
    if (vertical ? copy.scrollWidth <= copy.clientWidth + 1 && body.scrollWidth <= body.clientWidth + 1 && body.scrollHeight <= body.clientHeight + 1 : body.scrollHeight <= body.clientHeight + 1 && copy.scrollHeight <= copy.clientHeight + 1) break;
  }
}
function render() {
  const g = gift();
  const current = phase || 'sealed';
  world.className = 'world ' + classes(card);
  world.style.cssText = colors(card) + `;--open:${g.open}ms`;
  world.dataset.card = card.enabled ? 'on' : 'off';
  world.toggleAttribute('data-photo', !!card.photo);
  $('.backdrop').innerHTML = backdrop(card);
  $('.slot').innerHTML = wrap(card);
  $('.front').innerHTML = unique(frames[card.frame].draw(card));
  $('.copy').classList.toggle('upright', card.layout === 'vertical');
  $('.flecks, .paper > .fill')?.remove();
  if (papers[card.paper].draw) $('.paper').insertAdjacentHTML('afterbegin', unique(papers[card.paper].draw()));
  $('.win').innerHTML = card.photo ? `<img src="${card.photo}" alt="卡片照片">` : '';
  const newYear = card.gift === 'calendar' && (card.calendar || card.date).endsWith('-01-01');
  $('.hint').textContent = newYear ? '撕下最后一页' : card.gift === 'envelope' && card.type !== 'classic' ? '揭开贴纸' : g.hint;
  const style = getComputedStyle(world);
  const tone = (name) => style.getPropertyValue('--' + name);
  tint = { pop: [tone('accent'), tone('foil'), tone('flag2')], petal: [tone('bloom1'), tone('bloom2')], foil: [tone('foil')], leaf: [tone('foil'), tone('flag2'), tone('leaf1')] };
  const node = $('.slot .gift:not(.under)');
  node.tabIndex = 0;
  node.setAttribute('role', 'button');
  node.setAttribute('aria-label', '拆开礼物：' + $('.hint').textContent);
  node.onkeydown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    open();
  };
  fill();
  setPhase(!card.enabled || current === 'sealed' || current === 'opening' ? 'sealed' : 'card');
}

// 拖动时礼物跟手松动，松手超过三成或直接轻点都会拆开。
let grip = null;
world.addEventListener('pointerdown', (e) => {
  if (phase !== 'sealed' || !card.enabled || !e.isPrimary || e.target.closest('button')) return;
  grip = { x: e.clientX, y: e.clientY, pull: 0, id: e.pointerId };
  world.setPointerCapture(e.pointerId);
  world.dataset.dragging = '';
});
world.addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.id) return;
  const [ax, ay] = gift().axis;
  const dx = e.clientX - grip.x;
  const dy = e.clientY - grip.y;
  const travel = Math.hypot(dx, dy);
  // 单手拇指划动常带弧度：顺着提示方向最灵敏，其他方向多划一点也能拆开。
  const along = Math.max(ax ? Math.abs(dx) : dy * ay, travel * 0.6);
  grip.moved = Math.max(grip.moved || 0, travel);
  grip.pull = Math.min(1, along / 130);
  world.style.setProperty('--pull', grip.pull);
});
function release(e) {
  if (!grip) return;
  const { pull, moved = 0 } = grip;
  grip = null;
  delete world.dataset.dragging;
  if (e.type === 'pointerup' && (pull > 0.3 || moved < 6)) open();
  else world.style.setProperty('--pull', 0);
}
world.addEventListener('pointerup', release);
world.addEventListener('pointercancel', release);
sky.addEventListener('click', () => {
  if (phase === 'show' && !$('.bar')) {
    actions([['从头播放', play, true], ...(card.enabled ? [['看卡片', back, true]] : [])]);
    timer = setTimeout(() => phase === 'show' && actions([]), 3200);
  } else if (phase === 'show') actions([]);
});
new ResizeObserver(() => {
  fill();
  if (phase === 'card') frameSky();
}).observe(stage);

/* ---------- 配置面板 ---------- */
const catalog = { gift: ['礼物', gifts], set: ['布景', sets], frame: ['画窗', frames], paper: ['信纸', papers], layout: ['排版', layouts], air: ['飘落', airs], palette: ['配色', palettes], type: ['字体', types] };
// 年轻款随机只用高饱和配色；灰调配色单独选仍可用，混进随机会显旧。
const freshTones = new Set(['strawberry', 'dopamine', 'bubblegum', 'icy', 'klein', 'acid', 'neon', 'blueberry', 'peach', 'taro', 'soda', 'chocomint', 'tomato']);
const eraOf = (part, key) => (part === 'palette' ? (freshTones.has(key) ? 'fresh' : 'classic') : catalog[part][1][key].era);
const partKeys = Object.keys(catalog);
const locks = new Set();
const past = [];
const total = partKeys.reduce((n, key) => n * Object.keys(catalog[key][1]).length, 1);
const fields = [...document.querySelectorAll('.panel [name]')];
const sheet = (c, front) => `<div class="card"><div class="paper">${papers[c.paper].draw ? unique(papers[c.paper].draw()) : ''}<div class="win"></div></div></div>` + (front ? `<div class="front">${unique(frames[c.frame].draw(c))}</div>` : '');
const suiteParts = (key) => {
  const [, , occasion, gift, set, frame, paper, layout, air, palette, type] = suites[key];
  return { occasion, gift, set, frame, paper, layout, air, palette, type };
};
// 缩略图用真实素材缩小绘制，颜色跟随当前配色。
const previews = {
  suite: (key) => {
    const c = { ...suiteParts(key), date: formatDay(occasions[suites[key][2]].day()) };
    return `<div class="thumb"><div class="mini scene ${classes(c)}" style="${colors(c)}"><div class="backdrop">${backdrop(c)}</div>${wrap(c)}</div></div>${suites[key][1]}`;
  },
  gift: (key) => `<div class="thumb"><div class="mini g-${key}">${wrap({ ...card, gift: key })}</div></div>${gifts[key].name}`,
  set: (key) => `<div class="thumb"><div class="mini scene s-${key}"><div class="backdrop">${unique(sets[key].draw())}</div></div></div>${sets[key].name}`,
  frame: (key) => `<div class="thumb square"><div class="mini front-only f-${key}">${sheet({ ...card, frame: key, paper: 'plain' }, true)}</div></div>${frames[key].name}`,
  paper: (key) => `<div class="thumb square"><div class="mini sheet p-${key}" style="${paint(card.palette, 'bg3', key)}">${sheet({ ...card, paper: key }, false)}<div class="copy"><p></p></div></div></div>${papers[key].name}`,
  palette: (key) => {
    const [name, bg1, bg2, , accent, foil, paper] = palettes[key];
    return `<i class="swatch" style="background: linear-gradient(90deg, ${bg2} 0 46%, ${accent} 46% 70%, ${foil} 70% 82%, ${paper} 82%)"></i>${name}`;
  },
  layout: (key) => layouts[key].name, type: (key) => `<span class="t-${key} sample">${types[key].name}</span>`, air: (key) => airs[key].name, occasion: (key) => occasions[key].name
};
// 手机上一次只看一类部件，用横向分类切换，不必在八组里来回滚动。
$('#parts').innerHTML = `<div class="kinds" role="group" aria-label="部件">${partKeys.map((key) => `<button type="button" data-kind="${key}">${catalog[key][0]}</button>`).join('')}</div>` + partKeys.map((key) => `<div class="group" data-group="${key}"><header><h2>${catalog[key][0]}</h2><button type="button" class="lock" data-lock="${key}" aria-pressed="false" aria-label="锁定${catalog[key][0]}">锁定</button></header><div class="tiles ${['layout', 'air', 'type'].includes(key) ? 'chips' : ''}" data-part="${key}"></div></div>`).join('');
function showKind(name) {
  for (const button of $('.kinds').children) {
    button.setAttribute('aria-pressed', button.dataset.kind === name);
    if (button.dataset.kind === name) button.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  for (const group of document.querySelectorAll('[data-group]')) group.toggleAttribute('data-current', group.dataset.group === name);
}
$('.kinds').onclick = (e) => {
  if (!e.target.dataset.kind) return;
  showKind(e.target.dataset.kind);
  $('.panel').scrollTop = 0;
};
function build(part, source) {
  const host = $(`[data-part='${part}']`);
  host.setAttribute('role', 'group');
  host.innerHTML = Object.keys(source).map((key) => `<button type="button" data-key="${key}">${previews[part](key)}</button>`).join('');
}
for (const key of partKeys) build(key, catalog[key][1]);
build('suite', suites);
build('occasion', occasions);
let mood = '';
function showMood(name) {
  mood = name;
  for (const button of $("[data-part='suite']").children) button.hidden = !!mood && suites[button.dataset.key][0] !== mood;
  for (const button of $('#moods').children) button.setAttribute('aria-pressed', button.dataset.mood === mood);
}
$('#moods').innerHTML = [['', '全部'], ...Object.entries(moods)].map(([key, name]) => `<button type="button" data-mood="${key}">${name}</button>`).join('');
$('#moods').onclick = (e) => 'mood' in e.target.dataset && showMood(e.target.dataset.mood);
showMood('');
function syncPanel() {
  for (const field of fields) if (document.activeElement !== field) field.value = field.name === 'calendar' ? card.calendar || card.date : card[field.name];
  $('.count').textContent = [...card.body].length + ' / 70';
  $('#options').disabled = !card.enabled;
  $('#clear-photo').hidden = !card.photo;
  $('#pick').textContent = card.photo ? '更换' : '选择';
  $('#calendar-field').hidden = card.gift !== 'calendar';
  $('#undo').disabled = !past.length;
  for (const host of document.querySelectorAll('[data-part]')) {
    const { part } = host.dataset;
    for (const button of host.children) button.setAttribute('aria-pressed', part === 'suite' ? partKeys.every((key) => suiteParts(button.dataset.key)[key] === card[key]) : button.dataset.key === card[part]);
  }
  for (const button of document.querySelectorAll('.lock')) {
    const on = locks.has(button.dataset.lock);
    button.setAttribute('aria-pressed', on);
    button.textContent = on ? '已锁定' : '锁定';
  }
  $('#parts').style.cssText = colors(card);
  history.replaceState(null, '', '#' + [card.occasion, ...partKeys.map((key) => card[key])].join('.'));
}
function use(changes, { remember = true, keep = false } = {}) {
  if (remember) past.push(Object.fromEntries(['occasion', ...partKeys].map((key) => [key, card[key]])));
  if (past.length > 30) past.shift();
  Object.assign(card, changes);
  if ('occasion' in changes) {
    const o = occasion();
    const values = { title: o.title, body: o.body, date: formatDay(o.day()) };
    for (const key in values) if (!edited.has(key)) card[key] = values[key];
  }
  if (!keep) phase = 'sealed';
  if ('palette' in changes) for (const mini of document.querySelectorAll("[data-part='paper'] .mini")) mini.style.cssText = paint(card.palette, 'bg3', mini.closest('button').dataset.key);
  syncPanel();
  render();
}
// 只换卡面相关部件时停在读卡阶段，方便对比；换礼物和布景则回到礼物。
const onFace = new Set(['frame', 'paper', 'layout']);
$('.panel').addEventListener('click', (e) => {
  const lock = e.target.closest('.lock');
  if (lock) {
    const key = lock.dataset.lock;
    if (!locks.delete(key)) locks.add(key);
    return syncPanel();
  }
  const button = e.target.closest('[data-part] > button');
  if (!button) return;
  const { part } = button.parentElement.dataset;
  const { key } = button.dataset;
  if (part === 'suite') return use(suiteParts(key));
  if (onFace.has(part)) phase = 'card';
  else if (part === 'gift' || part === 'set') phase = 'sealed';
  use({ [part]: key }, { keep: true });
});
$('#shuffle').onclick = () => {
  const next = {};
  const pool = $('#pool').value;
  for (const key of partKeys) {
    if (locks.has(key)) continue;
    const options = Object.keys(catalog[key][1]).filter((option) => option !== card[key] && (pool === 'all' || [pool, 'any'].includes(eraOf(key, option))));
    if (options.length) next[key] = options[Math.floor(Math.random() * options.length)];
  }
  use(next, { keep: true });
};
$('#undo').onclick = () => past.length && use(past.pop(), { remember: false, keep: true });
function openTab(name) {
  for (const tab of document.querySelectorAll('[data-tab]')) {
    const on = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', on);
    tab.tabIndex = on ? 0 : -1;
    $('#' + tab.dataset.tab).hidden = !on;
  }
  $('.panel').scrollTop = 0;
}
$('.tabs').onclick = (e) => e.target.dataset.tab && openTab(e.target.dataset.tab);
$('.tabs').onkeydown = (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const tabs = [...e.currentTarget.children];
  const next = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length];
  openTab(next.dataset.tab);
  next.focus();
};
for (const field of fields)
  field.addEventListener('input', () => {
    if (field.name === 'date' && !field.value) return;
    card[field.name] = field.value;
    edited.add(field.name);
    $('.count').textContent = [...card.body].length + ' / 70';
    if (field.name === 'date' && !card.calendar) $("[name='calendar']").value = card.date;
    // 日历页与邮戳里也有日期，需要重画。
    if (field.type === 'date') render();
    else fill();
  });
$('#enabled').onchange = (e) => {
  card.enabled = e.target.checked;
  phase = 'sealed';
  syncPanel();
  render();
};
$('#pick').onclick = () => $('#photo').click();
$('#photo').onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (card.photo) URL.revokeObjectURL(card.photo);
  card.photo = URL.createObjectURL(file);
  phase = 'card';
  syncPanel();
  render();
};
$('#clear-photo').onclick = () => {
  URL.revokeObjectURL(card.photo);
  card.photo = '';
  syncPanel();
  render();
};
$('#steps').onclick = (e) => {
  const step = e.target.dataset.step;
  if (step === 'show') {
    if (phase === 'sealed' && card.enabled) setPhase('card');
    play();
  } else if (step) setPhase(step);
};
$('#views').onclick = (e) => {
  const view = e.target.dataset.view;
  if (!view) return;
  $('.bench').dataset.view = view;
  for (const button of e.currentTarget.children) button.setAttribute('aria-pressed', button === e.target);
};
$('#mute').onclick = (e) => {
  muted = !muted;
  sound.settings(!muted, !muted);
  e.target.setAttribute('aria-pressed', muted);
};
function openPanel(opened) {
  $('.panel').toggleAttribute('data-open', opened);
  $('.sheet-toggle').textContent = opened ? '完成' : '配置';
  $('.sheet-toggle').setAttribute('aria-expanded', opened);
}
$('.sheet-toggle').onclick = () => openPanel(!$('.panel').hasAttribute('data-open'));
// 拖把手向下收起面板；轻点把手也可以。
const handle = $('.handle');
let from = null;
handle.onpointerdown = (e) => {
  from = e.clientY;
  handle.setPointerCapture(e.pointerId);
  $('.panel').style.transition = 'none';
};
handle.onpointermove = (e) => from !== null && ($('.panel').style.translate = `0 ${Math.max(0, e.clientY - from)}px`);
handle.onpointerup = handle.onpointercancel = (e) => {
  if (from === null) return;
  const moved = e.clientY - from;
  from = null;
  $('.panel').style.transition = $('.panel').style.translate = '';
  if (e.type === 'pointerup' && (moved > 70 || Math.abs(moved) < 5)) openPanel(false);
};
// 键盘弹出时面板占满可见区域，正在填写的一项始终在键盘上方。
const view = window.visualViewport;
const typing = () => document.activeElement?.matches('.panel :is(input:not([type=checkbox], [type=file]), textarea)');
function fitKeyboard() {
  const on = !!view && typing() && innerHeight - view.height > 120;
  $('.panel').toggleAttribute('data-typing', on);
  $('.panel').style.setProperty('--visible', on ? view.height + 'px' : '');
  $('.panel').style.setProperty('--offset', on ? innerHeight - view.height - view.offsetTop + 'px' : '');
  if (on) document.activeElement.scrollIntoView({ block: 'center' });
}
view?.addEventListener('resize', fitKeyboard);

// 地址记录当前搭配，刷新或转发后仍是同一套；#spring/card 这类写法可直达成套方案和阶段。
const [code, step] = location.hash.slice(1).split('/');
const chosen = code.split('.');
// 上一版地址没有字体这一项。
if (chosen.length === 8) chosen.push('classic');
const valid = chosen.length === partKeys.length + 1 && occasions[chosen[0]] && partKeys.every((key, i) => Object.hasOwn(catalog[key][1], chosen[i + 1]));
openTab('suites');
showKind('gift');
use(valid ? { occasion: chosen[0], ...Object.fromEntries(partKeys.map((key, i) => [key, chosen[i + 1]])) } : suiteParts(Object.hasOwn(suites, code) ? code : 'catmas'), { remember: false });
if (step === 'card' || step === 'show') setPhase('card');
if (step === 'show') play();
