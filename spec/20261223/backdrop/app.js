/* ---------- 预览交互：创作面板、播放控制与照片取景 ---------- */
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const device = $('.device'), canvas = $('.sky'), sheet = $('.sheet');
const themes = {
  birthday: { words: ['今天的星光', '都来为你许愿', '生日快乐 🎂'], color: '#ffc078', scene: 'park', ending: 'emoji', emoji: '🎂', sign: '又长大一岁啦' },
  anniversary: { words: ['遇见你以后', '所有平凡的夜晚', '都亮了起来 ✨'], color: '#ff9eb0', scene: 'lake', ending: 'heart', emoji: '💖', sign: '小婷和小初' },
  newyear: { words: ['烟火向星辰', '所愿皆成真', '新年快乐 🎆'], color: '#79ceff', scene: 'snow', ending: 'rain', emoji: '✨', sign: '新的一年也一起' }
};
const LENGTH = 30;
let theme = 'anniversary', show, mode = '', page = '', picked = false, muted = false, paused = false, hiding = 0;
// 每个场景各自记住上次用过的天色。
const toneOf = Object.fromEntries(Object.entries(scenes).map(([key, scene]) => [key, scene.tone]));

const audio = new Engine.Sound();
const engine = Engine.player(canvas, audio, (time) => {
  if (mode !== 'play' || time === null) return;
  $('#seek').value = Math.max(0, time);
  $('.dock time').textContent = '0:' + String(Math.floor(Math.max(0, time))).padStart(2, '0');
  if (time >= LENGTH) device.removeAttribute('data-clear');
});

function thumbnail(key) {
  const out = document.createElement('canvas');
  const width = 234, height = 300, scale = 0.8;
  out.width = width * scale;
  out.height = height * scale;
  const c = out.getContext('2d');
  c.scale(scale, scale);
  const view = paintBackdrop(width, height, scale, key, toneOf[key]);
  view.back(c, 0, 0, 6.5);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  view.front(c, 0, 0, 6.5);
  return out;
}
function refreshTile(key) {
  if (key === 'photo' && !backdrop.photo) return;
  $(`[data-scene='${key}'] .pic`).replaceChildren(thumbnail(key));
}

// 切换时把旧画面叠在上面淡出，避免硬切。
function repaint(fade = true) {
  if (fade && canvas.width) {
    const ghost = $('.ghost');
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    ghost.getContext('2d').drawImage(canvas, 0, 0);
    ghost.getAnimations().forEach((item) => item.cancel());
    ghost.animate({ opacity: [1, 0] }, { duration: still.matches ? 0 : 380, easing: 'ease-out' });
  }
  engine.repaint();
}
function sync() {
  for (const [selector, value, key] of [['.tiles button', backdrop.key, 'scene'], ['.tones button', backdrop.tone, 'tone'], ['.bases button', backdrop.photo?.base, 'base'], ['#themes button', theme, 'theme'], ['#views button', $('.bench').dataset.view, 'view']])
    for (const item of $$(selector)) item.setAttribute('aria-pressed', item.dataset[key] === value);
  const photo = backdrop.key === 'photo';
  $('.tones').hidden = photo;
  $('.photo').hidden = $('#replace').hidden = !photo;
  const value = $('#open-scene .value');
  value.replaceChildren(thumbnail(backdrop.key), scenes[backdrop.key].name + (photo ? '' : ' · ' + tones[backdrop.tone].name));
  history.replaceState(null, '', '#' + backdrop.key + '.' + backdrop.tone);
  measure();
}
function choose(key, tone = toneOf[key]) {
  toneOf[key] = tone;
  Object.assign(backdrop, { key, tone });
  refreshTile(key);
  repaint();
  sync();
  if (mode === 'edit' && page === 'scene') $(`[data-scene='${key}']`).scrollIntoView({ block: 'nearest', inline: 'center' });
}
function measure() {
  const beside = device.clientWidth >= 720;
  device.style.setProperty('--sheet', beside ? '20px' : sheet.offsetHeight + 'px');
}
new ResizeObserver(measure).observe(sheet);

function setTheme(next) {
  theme = next;
  const { words, color, ending, emoji, sign } = themes[theme];
  show = { theme, text: words[0], sequence: words, color, ending, emoji, sign, outlines: [], beats: [], duration: LENGTH };
  backdrop.color = color;
  engine.set(show, true);
  $('.cues').replaceChildren(...words.map((word, i) => Object.assign(document.createElement('li'), { textContent: word })));
  $$('.cues li').forEach((item, i) => (item.dataset.n = '第 ' + (i + 1)));
}
function setMode(next, target = page || 'scene') {
  mode = next;
  device.dataset.mode = mode;
  device.removeAttribute('data-clear');
  clearTimeout(hiding);
  if (mode !== 'play') engine.stop();
  if (mode === 'edit') {
    page = target;
    $('.sheet h1').textContent = page === 'main' ? '创作' : '背景';
    for (const item of $$('[data-page]')) item.hidden = item.dataset.page !== page;
    $('#up').style.visibility = page === 'main' ? 'hidden' : '';
    engine.center();
    if (page === 'scene') $(`[data-scene='${backdrop.key}']`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  measure();
}
function wake() {
  device.removeAttribute('data-clear');
  clearTimeout(hiding);
  hiding = setTimeout(() => mode === 'play' && !paused && device.setAttribute('data-clear', ''), 4200);
}
function pause(value) {
  paused = value;
  $('.dock').toggleAttribute('data-paused', paused);
  $('#pause').setAttribute('aria-label', paused ? '继续' : '暂停');
}
function play(offset = 0) {
  audio.unlock();
  setMode('play');
  pause(false);
  engine.play(offset);
  wake();
}
function toast(text) {
  const node = $('.toast');
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (node.hidden = true), 2600);
}

/* ---------- 背景照片：只在本机读取与压暗 ---------- */
async function loadPhoto(file) {
  if (!file) return;
  if (file.size > 10 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) return toast('请选 10 MB 以内的 PNG、JPEG 或 WebP');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const ratio = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const image = surface(img.naturalWidth * ratio, img.naturalHeight * ratio);
    image.drawImage(img, 0, 0, image.canvas.width, image.canvas.height);
    // 取较亮的四分位作为亮度，避免大片暗部把高光藏起来。
    const probe = surface(32, 32);
    probe.drawImage(image.canvas, 0, 0, 32, 32);
    const { data } = probe.getImageData(0, 0, 32, 32);
    const values = Array.from({ length: 1024 }, (_, i) => (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255).sort((a, b) => a - b);
    const mean = '#' + [0, 1, 2].map((ch) => Math.round(data.reduce((sum, v, i) => sum + (i % 4 === ch ? v : 0), 0) / 1024).toString(16).padStart(2, '0')).join('');
    // 换照片时保留已选的底部轮廓。
    backdrop.photo = { image: image.canvas, x: 0.5, y: 0.5, zoom: 1, light: 0.45, level: values[768], mean, base: backdrop.photo?.base ?? 'lake' };
    $('#light').value = 45;
    $('#zoom').value = 100;
    picked = true;
    choose('photo');
  } catch {
    toast('图片无法读取，换一张试试');
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
let queued = 0;
function adjust(change) {
  Object.assign(backdrop.photo, change);
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame(() => {
    engine.repaint();
    refreshTile('photo');
  });
}

/* ---------- 事件 ---------- */
for (const [key, scene] of Object.entries(scenes)) {
  const tile = document.createElement('button');
  tile.dataset.scene = key;
  tile.title = scene.note;
  tile.innerHTML = `<span class="pic">${key === 'photo' ? '<svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4"/><circle cx="15.5" cy="9" r="1.4"/></svg>' : ''}</span>${scene.name}`;
  tile.onclick = () => {
    if (key === 'photo' && !backdrop.photo) return $('#file').click();
    picked = true;
    choose(key);
  };
  $('.tiles').append(tile);
}
for (const [key, tone] of Object.entries(tones)) {
  const chip = document.createElement('button');
  chip.dataset.tone = key;
  chip.innerHTML = `<i style="background:linear-gradient(${tone.chip})"></i>${tone.name}`;
  chip.onclick = () => ((picked = true), choose(backdrop.key, key));
  $('.tones').append(chip);
}
$('#file').onchange = (e) => {
  void loadPhoto(e.target.files[0]);
  e.target.value = '';
};
$('#replace').onclick = () => $('#file').click();
$('#light').oninput = (e) => adjust({ light: e.target.value / 100 });
$('#zoom').oninput = (e) => adjust({ zoom: e.target.value / 100 });
$('.bases').onclick = (e) => {
  if (!e.target.dataset.base) return;
  adjust({ base: e.target.dataset.base });
  sync();
};
$('#create').onclick = () => setMode('edit', 'main');
$('#open-scene').onclick = () => setMode('edit', 'scene');
$('#up').onclick = $('#done').onclick = () => (sync(), setMode('edit', 'main'));
$('#close').onclick = () => setMode('home');
$('#back').onclick = () => setMode('edit');
$('#again').onclick = () => play();
for (const button of $$('[data-play]')) button.onclick = () => play();
$('#pause').onclick = () => {
  engine.toggle();
  pause(!paused);
  wake();
};
$('#seek').oninput = (e) => {
  engine.seek(e.target.valueAsNumber);
  wake();
};
$('#mute').onclick = (e) => {
  muted = !muted;
  audio.settings(!muted, !muted);
  e.currentTarget.setAttribute('aria-pressed', muted);
  e.currentTarget.setAttribute('aria-label', muted ? '开启声音' : '静音');
};
$('#themes').onclick = (e) => {
  const next = e.target.dataset.theme;
  if (!next) return;
  setTheme(next);
  // 没有手动选过背景时，跟随主题换成推荐场景。
  if (!picked) choose(themes[next].scene);
  else sync();
  if (mode === 'play') play();
};
$('#views').onclick = (e) => {
  if (!e.target.dataset.view) return;
  $('.bench').dataset.view = e.target.dataset.view;
  sync();
};
let drag = null;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, moved: false };
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  Object.assign(drag, { x: e.clientX, y: e.clientY, moved: true });
  if (mode === 'edit' && backdrop.key === 'photo') {
    const { image, x, y, zoom, base } = backdrop.photo;
    const w = canvas.clientWidth * 1.24, h = canvas.clientHeight * 1.24 * (base === 'none' ? 1 : shore);
    const fit = Math.max(w / image.width, h / image.height) * zoom;
    const clamp = (n) => Math.max(0, Math.min(1, n));
    const slackX = image.width * fit - w, slackY = image.height * fit - h;
    adjust({ x: slackX > 1 ? clamp(x - dx / slackX) : x, y: slackY > 1 ? clamp(y - dy / slackY) : y });
  } else engine.pan(dx / canvas.clientWidth, dy / canvas.clientHeight);
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  const tapped = drag && !drag.moved && e.type === 'pointerup';
  drag = null;
  if (tapped && mode === 'play') device.hasAttribute('data-clear') ? wake() : device.setAttribute('data-clear', '');
};
canvas.onkeydown = (e) => {
  if (e.key === 'Enter' && mode === 'play') wake();
};

// 地址记录场景与天色；#rooftop.night/play 可直达播放，/scene、/main、/home 直达对应页面。
const [code, step] = location.hash.slice(1).split('/');
const [firstScene, firstTone] = code.split('.');
const known = Object.hasOwn(scenes, firstScene) && firstScene !== 'photo';
setTheme('anniversary');
for (const key of Object.keys(scenes)) refreshTile(key);
choose(known ? firstScene : 'rooftop', known && Object.hasOwn(tones, firstTone) ? firstTone : undefined);
if (step === 'play') play();
else if (step === 'home') setMode('home');
else setMode('edit', step === 'main' ? 'main' : 'scene');
