// 礼物与卡片。素材、配色和版式直接取自正式版 card/ 目录，这里是 GiftCard.tsx 的无框架版本，
// 另外多了两件事：窗里取景对准两个人；看完烟花后收回卡片，盖上「愿望已收好」。
const GiftCard = (() => {
  const { catalog: C, dates: D } = Repo.card;
  // 一套里同时定好礼物、场景、烟花配色和主角花型，也可以分开改。
  const suites = {
    cat: { name: '猫猫箱', scene: 'rooftop', palette: 'dream', motif: 'cat', look: { gift: 'kitten', set: 'stickers', frame: 'booth', paper: 'doodle', layout: 'left', air: 'heart', palette: 'strawberry', type: 'round' } },
    letter: { name: '草稿信', scene: 'rooftop', palette: 'peach', motif: 'heart', look: { gift: 'envelope', set: 'stickers', frame: 'bubble', paper: 'dots', layout: 'left', air: 'heart', palette: 'peach', type: 'round' } },
    flower: { name: '花束', scene: 'beach', palette: 'dream', motif: 'sakura', look: { gift: 'bouquet', set: 'garden', frame: 'polaroid', paper: 'plain', layout: 'center', air: 'petal', palette: 'sakura', type: 'round' } },
    live: { name: '演唱会', scene: 'stage', palette: 'ice', motif: 'bow', look: { gift: 'pack', set: 'live', frame: 'ticket', paper: 'night', layout: 'center', air: 'star', palette: 'neon', type: 'pop' } }
  };
  const ZOOM = 1500;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = document.getElementById('frame'), scene = document.getElementById('gift');
  scene.innerHTML = `<div class="world">
    <div class="backdrop"></div>
    <article class="card" aria-label="礼品卡"><div class="paper"><div class="pattern"></div><div class="win"></div></div>
      <div class="copy"><h2></h2><span data-text="greeting"></span><p></p><footer><span></span><time></time></footer></div>
      <div class="kept" aria-hidden="true"><b>愿望</b><b>已收好</b><small></small></div></article>
    <div class="front"></div>
    <div class="slot" role="button"></div>
    <canvas class="weather"></canvas>
    <div class="hint" aria-hidden="true"></div>
    <div class="bar"></div></div>`;
  const q = (s) => scene.querySelector(s);
  const [world, win, copy, slot, bar] = ['.world', '.win', '.copy', '.slot', '.bar'].map(q);
  let phase = 'sealed', gift, look, weather, timer, burst, grip, keyed = false, kept = false, on = {};

  function fit() {
    const body = copy.querySelector('p'), inside = (e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1;
    for (let level = 0; level < 4; level++) { copy.dataset.fit = level; if (inside(copy) && inside(body)) break; }
  }
  // 画窗取景：有人物的场景对准两个人，没有人物的沿用正式版的远景。
  function frameSky(open) {
    const w = frame.offsetWidth, h = frame.offsetHeight;
    if (!open) {
      frame.style.transform = 'translate(0px, 0px) scale(1)';
      frame.style.clipPath = 'inset(0px 0px 0px 0px round 0px 0px 0px 0px / 0px 0px 0px 0px)';
      return;
    }
    const box = win.getBoundingClientRect(), pair = Cast.spot(w, h);
    let scale = Math.max(box.width / w, box.height / (h * 0.66)), left, top;
    if (pair) {
      scale = Math.max(box.width / w, box.height / (pair.size * 1.5));
      left = Math.max(0, Math.min(w - box.width / scale, pair.x - box.width / scale / 2));
      top = Math.min(h, pair.foot + pair.size * 0.1) - box.height / scale;
    } else {
      left = (w - box.width / scale) / 2;
      top = h * 0.87 - box.height / scale;
    }
    const style = getComputedStyle(win);
    const radii = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((corner) => {
      const [x, y = x] = style.getPropertyValue(`border-${corner}-radius`).split(' ');
      const size = (v, side) => (v.endsWith('%') ? (parseFloat(v) / 100) * side : Math.min(parseFloat(v), box.width / 2, box.height)) / scale + 'px';
      return [size(x, box.width), size(y, box.height)];
    });
    frame.style.transform = `translate(${box.left - left * scale}px, ${box.top - top * scale}px) scale(${scale})`;
    frame.style.clipPath = `inset(${top}px ${w - left - box.width / scale}px ${h - top - box.height / scale}px ${left}px round ${radii.map((r) => r[0]).join(' ')} / ${radii.map((r) => r[1]).join(' ')})`;
  }
  function measure() {
    const w = innerWidth, h = innerHeight, wide = h <= 480 && w / h >= 1.3;
    world.toggleAttribute('data-wide', wide);
    world.style.width = w + 'px';
    world.style.height = h + 'px';
    world.style.setProperty('--u', (wide ? Math.min(h / 400, w / 760) : Math.min(w / 390, h / 720)) + 'px');
    world.style.setProperty('--mid', h / 2 + 'px');
    fit();
    if (phase === 'card' || phase === 'closing') frameSky(true);
  }
  function fill({ suite, to, from, title, body }) {
    ({ look } = suites[suite]);
    gift = C.gifts[look.gift];
    const date = D.formatDay(D.today()), card = { look, date, dateStyle: 'solar' }, colors = C.lookColors(look);
    world.className = 'world ' + C.lookClass(look);
    for (const [k, v] of Object.entries(colors)) world.style.setProperty(k, v);
    world.style.setProperty('--open', gift.open + 'ms');
    q('.backdrop').innerHTML = C.backdropHtml(look);
    q('.pattern').innerHTML = C.paperHtml(look.paper);
    q('.front').innerHTML = C.frameHtml(look.frame, { date });
    slot.innerHTML = C.giftHtml(look.gift, { date });
    for (const node of slot.querySelectorAll('[data-text="to"]')) node.textContent = to ? '给 ' + to : '给你';
    q('.hint').textContent = gift.hint;
    slot.setAttribute('aria-label', '拆开礼物：' + gift.hint);
    copy.className = 'copy';
    const heading = q('h2');
    heading.setAttribute('aria-label', title);
    heading.replaceChildren(...(look.type === 'pop' ? [...title].map((ch) => Object.assign(document.createElement('span'), { textContent: ch })) : [title]));
    q('[data-text="greeting"]').textContent = to && to + '：';
    q('.copy p').textContent = body;
    q('footer span').textContent = from;
    q('time').textContent = D.stampText(card)[0];
    q('.kept small').textContent = date.slice(5).replace('-', '.');
    weather?.dispose();
    weather = calm() ? null : Repo.card.createWeather(q('.weather'), look.air, colors);
    measure();
  }
  function buttons() {
    bar.replaceChildren();
    if (phase !== 'card') return;
    for (const [label, run, cls] of kept ? [['再看一次', on.watch, 'again'], ['回赠一张', on.reply, '']] : [['看烟花', on.watch, '']]) {
      const b = document.createElement('button');
      b.innerHTML = `<span class="pill ${cls}">${label}</span>`;
      b.onclick = () => run(b);
      bar.append(b);
    }
    if (keyed) bar.lastChild.focus({ preventScroll: true });
  }
  function change(next) {
    clearTimeout(timer);
    clearTimeout(burst);
    phase = next;
    if (next === 'closing') { frameSky(false); void frame.offsetWidth; }
    world.dataset.phase = frame.dataset.gift = document.body.dataset.phase = next;
    world.toggleAttribute('data-kept', kept);
    if (next === 'card' || next === 'closing') frameSky(true);
    else if (next === 'leaving') frameSky(false);
    else frame.style.transform = frame.style.clipPath = '';
    world.style.setProperty('--pull', '0');
    slot.tabIndex = next === 'sealed' ? 0 : -1;
    slot.setAttribute('aria-hidden', next !== 'sealed');
    buttons();
    const after = { opening: 'card', leaving: 'gone', closing: 'card' }[next];
    if (!after) return;
    timer = setTimeout(() => change(after), calm() ? 60 : next === 'opening' ? gift.open : ZOOM);
    if (next === 'opening') burst = setTimeout(() => weather?.scatter(), gift.spark);
  }
  function unwrap(byKey) {
    if (phase !== 'sealed') return;
    keyed = byKey;
    navigator.vibrate?.(18);
    on.open();
    change('opening');
  }
  world.addEventListener('pointerdown', (e) => {
    if (phase !== 'sealed' || !e.isPrimary || e.button !== 0) return;
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, pull: 0 };
    world.setPointerCapture(e.pointerId);
    world.dataset.dragging = '';
  });
  world.addEventListener('pointermove', (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    const [ax, ay] = gift.axis, dx = e.clientX - grip.x, dy = e.clientY - grip.y, travel = Math.hypot(dx, dy);
    grip.moved = Math.max(grip.moved, travel);
    grip.pull = Math.min(1, Math.max(ax ? Math.abs(dx) : dy * ay, travel * 0.6) / 130);
    world.style.setProperty('--pull', grip.pull);
  });
  for (const name of ['pointerup', 'pointercancel']) world.addEventListener(name, (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    const { pull, moved } = grip;
    grip = null;
    delete world.dataset.dragging;
    if (e.type === 'pointerup' && (pull > 0.3 || moved < 6)) unwrap(false);
    else world.style.setProperty('--pull', '0');
  });
  slot.addEventListener('click', (e) => e.detail === 0 && unwrap(true));
  slot.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unwrap(true); } });
  return {
    suites, fill, change, measure,
    bind(handlers) { on = handlers; },
    keep(value) { kept = value; },
    get kept() { return kept; },
    get phase() { return phase; }
  };
})();
