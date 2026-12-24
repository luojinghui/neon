const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.FIREWORKS_QA_URL || 'http://localhost:3088';
const origin = base + '/games/fireworks';
const errors = [];
async function load(p, url) {
  p.setDefaultTimeout(12000);
  if (!p.listenerCount('pageerror')) {
    p.on('pageerror', (e) => {
      console.log('problem', e.message);
      errors.push(e.message);
    });
  }
  await p.goto(url, { timeout: 60000 });
  // The dev server's own badge covers the bottom left corner.
  await p.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  await p.waitForFunction(() => document.querySelector('canvas')?.width > 300);
}
function btn(p, name) {
  return p.getByRole('button', { name, exact: true });
}
function click(p, name) {
  return btn(p, name).click();
}
const topBar = (p) => p.locator('header.app-topbar');
async function clickAction(p, name) {
  const bar = topBar(p);
  const direct = btn(bar, name);
  await direct.or(btn(bar, '更多')).first().waitFor();
  if (await direct.isVisible()) return direct.click();
  // The extra pan reset action can push controls into a portal on narrow screens.
  await click(bar, '更多');
  await click(p, name);
}
const tab = (p, name) => p.getByRole('tab', { name, exact: true });
const order = (p) => p.getByRole('list', { name: '出场顺序' });
async function setDuration(p, seconds) {
  const choice = p.getByRole('combobox', { name: '演出时长' });
  await choice.click();
  await p.getByRole('option', { name: seconds + ' 秒', exact: true }).click();
  assert.equal(await choice.innerText(), seconds + ' 秒');
}
async function returnToOrder(p) {
  if (await tab(p, '烟火').isVisible()) await tab(p, '烟火').click();
  const main = p.getByRole('group', { name: '烟花编排', exact: true });
  await main.or(btn(p, '完成')).first().waitFor();
  if (!(await main.isVisible())) await click(p, '完成');
  await main.waitFor();
}
const sky = (p) => p.locator('main > canvas');
const timeline = (p) => p.getByLabel('播放进度', { exact: true });
// Skip to the last second, so the end of a show is reached by playing.
const nearEnd = (p) => timeline(p).evaluate((e) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, e.max - 1);
  e.dispatchEvent(new Event('input', { bubbles: true }));
});
async function waitForTime(p, at, timeout = 22000) {
  await p.waitForFunction((t) => Number(document.querySelector('[aria-label="播放进度"]')?.value) >= t, at, { timeout });
}
async function reveal(p, name) {
  if (!(await btn(p, name).isVisible())) await sky(p).click();
  await btn(p, name).waitFor();
}
const shot = async (p, name) => {
  if (process.env.FIREWORKS_SCREEN_DIR)
    await p.screenshot({ path: require('node:path').join(process.env.FIREWORKS_SCREEN_DIR, name + '.png') });
};
function pulseTrack() {
  const samples = 8000 * 20,
    data = Buffer.alloc(44 + samples * 4);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples * 4, 40);
  // A right-only track catches regressions to first-channel beat detection.
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.round(12000 * Math.sin(i * 0.24) * Math.exp(-(i % 4000) * 0.003)), 46 + i * 4);
  return { name: 'pulse.wav', mimeType: 'audio/wav', buffer: data };
}
const world = (p) => p.locator('.gift-scene .world');
const phase = (p, name, timeout = 9000) => p.locator(`.gift-scene .world[data-phase="${name}"]`).waitFor({ state: name === 'gone' ? 'attached' : 'visible', timeout });
async function unwrap(p) {
  await phase(p, 'sealed');
  await p.locator('.gift-scene .slot').focus();
  await p.keyboard.press('Enter');
  await phase(p, 'card');
}
// The sender is away: open the card, then watch without waiting.
async function watchAlone(p) {
  await unwrap(p);
  await click(p, '看烟花');
  await timeline(p).waitFor();
}
// Real touch input goes through the browser's own scroll and gesture handling.
async function swipe(p, dx, dy, end = 'touchEnd') {
  const box = await world(p).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await p.context().newCDPSession(p);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [{ x, y }]);
  for (let i = 1; i <= 6; i++) await send('touchMove', [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }]);
  await send(end, []);
  await cdp.detach();
}
// The clipped sky must sit exactly in the card's window.
async function aligned(p) {
  await p.waitForTimeout(80);
  const gap = await p.evaluate(() => {
    const canvas = document.querySelector('main > canvas');
    const box = document.querySelector('.gift-scene .world .win').getBoundingClientRect();
    const all = canvas.getBoundingClientRect();
    const scale = all.width / canvas.offsetWidth;
    // Browsers drop repeated sides when serialising inset().
    const [top, right, bottom, left = right] = canvas.style.clipPath.slice(6).split(' round')[0].split(' ').map((v) => parseFloat(v) * scale);
    return Math.max(
      Math.abs(all.top + top - box.top),
      Math.abs(all.left + left - box.left),
      Math.abs(all.right - right - box.right),
      Math.abs(all.bottom - bottom - box.bottom)
    );
  });
  assert.ok(gap < 1.5, 'The sky is ' + gap + 'px away from the card window');
}
// The stamp on a finished card never covers a word.
async function stampClear(p) {
  const covered = await p.evaluate(() => {
    const stamp = [...document.querySelectorAll('.gift-scene .world .kept *')].find((e) => /已收好/.test(e.textContent) && e.offsetWidth).getBoundingClientRect();
    const walker = document.createTreeWalker(document.querySelector('.gift-scene .world .copy'), NodeFilter.SHOW_TEXT);
    const middle = [stamp.x + stamp.width / 2, stamp.y + stamp.height / 2], radius = Math.min(stamp.width, stamp.height) / 2;
    for (let node; (node = walker.nextNode()); ) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of node.textContent.trim() ? range.getClientRects() : []) {
        const dx = Math.max(box.left - middle[0], 0, middle[0] - box.right), dy = Math.max(box.top - middle[1], 0, middle[1] - box.bottom);
        if (Math.hypot(dx, dy) < radius - 2) return node.textContent;
      }
    }
    return '';
  });
  assert.equal(covered, '', 'The stamp covers text');
}
async function contained(p) {
  const problem = await p.evaluate(() => {
    const over = (e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1;
    const copy = document.querySelector('.gift-scene .world .copy');
    const button = document.querySelector('.gift-scene .bar button')?.getBoundingClientRect();
    if (over(copy) || over(copy.querySelector('p'))) return 'text';
    if (document.documentElement.scrollWidth > innerWidth) return 'page';
    if (button && (button.bottom > innerHeight || button.height < 44)) return 'button';
    return '';
  });
  assert.equal(problem, '', await world(p).getAttribute('class'));
}

// What was typed and chosen survives a reload and a created link, until it is cleared.
async function checkDraft(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await context.newPage();
  const title = p.getByLabel('标题', { exact: true });
  await load(p, origin);
  await click(p, '创作');
  const first = await title.inputValue();
  await title.fill('存下来啦');
  await click(p, '分享');
  await click(p, '生成链接');
  await p.getByLabel('分享链接').waitFor();
  await p.waitForTimeout(600);
  await load(p, origin);
  await click(p, '创作');
  assert.equal(await title.inputValue(), '存下来啦');
  await click(p, '全部清空');
  await click(p, '确认清空');
  await p.waitForFunction((text) => document.querySelector('input[aria-label="标题"]')?.value === text, first);
  await load(p, origin);
  await click(p, '创作');
  assert.equal(await title.inputValue(), first);
  await context.close();
  console.log('draft kept and cleared OK');
}

async function checkSteps(browser) {
  for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
    const phone = width < 741;
    const p = await browser.newPage({
      viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
      colorScheme: width === 390 ? 'dark' : 'light'
    });
    await load(p, origin);
    await click(p, '创作');
    await phase(p, 'card');
    await aligned(p);
    const panel = p.locator('[data-sheet]');
    const title = p.getByLabel('标题', { exact: true });
    await title.fill('给你的烟火');
    await p.locator('.world .copy h2').getByText('给你的烟火').waitFor();
    if (phone) {
      const h = (await panel.boundingBox()).height;
      assert.ok(h >= height * 0.65, 'The editor uses at least 65% of the phone viewport');
      await click(p, '收起编辑面板');
      assert.ok((await panel.boundingBox()).height < h / 2);
      await aligned(p);
      await click(p, '恢复编辑面板');
      await aligned(p);
      await click(p, '卡片样式');
      const suites = p.getByRole('group', { name: '成套方案' });
      await suites.waitFor();
      const visible = await suites.evaluate((grid) => {
        const bounds = grid.parentElement.getBoundingClientRect();
        return [...grid.querySelectorAll('button')].filter((tile) => {
          const rect = tile.getBoundingClientRect();
          return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
        }).length;
      });
      assert.ok(visible >= (width === 320 ? 3 : 6), 'Show complete rows of card styles including labels');
      await click(p, '完成');
      await aligned(p);
    } else {
      assert.ok((await panel.boundingBox()).x > width / 2);
    }
    await shot(p, 'steps-' + width + '-card');
    const next = p.getByRole('button', { name: /^下一步/ });
    await next.click();
    await order(p).waitFor();
    const box = await sky(p).boundingBox();
    if (phone) assert.ok(box.height > height * 0.25, 'Keep the live preview visible above the editor');
    if (!phone) assert.ok(box.width + box.x <= (await panel.boundingBox()).x);
    await click(p, '添加文字');
    await p.getByLabel('想说的话').fill('我们一起看');
    await click(p, '完成');
    assert.equal(await order(p).getByRole('listitem').count(), 4);
    if (width !== 320) assert.ok(await order(p).evaluate((list) => list.scrollHeight <= list.clientHeight + 1));
    await shot(p, 'steps-' + width + '-sequence');
    await next.click();
    await click(p, '心动');
    if (width === 390) {
      await p.getByLabel('落款', { exact: true }).fill('愿'.repeat(13));
      assert.ok(await btn(p, '完整预览').isDisabled());
      await click(p, '无');
      assert.ok(await btn(p, '完整预览').isEnabled(), 'A hidden signature cannot block preview');
      await click(p, '心动');
    }
    await p.getByLabel('落款', { exact: true }).fill('相约明年');
    await tab(p, '卡片').click();
    assert.equal(await title.inputValue(), '给你的烟火');
    await tab(p, '收尾').click();
    assert.equal(await p.getByLabel('落款', { exact: true }).inputValue(), '相约明年');
    await shot(p, 'steps-' + width + '-finale');
    await click(p, '完整预览');
    await phase(p, 'sealed');
    await click(p, '返回编辑');
    await btn(p, '完整预览').waitFor();
    await tab(p, '烟火').click();
    await click(p, '分享');
    await btn(p, '生成链接').waitFor();
    assert.equal(await p.getByRole('dialog', { name: '分享' }).getByRole('switch').count(), 0, 'Every gift plays independently');
    await p.context().close();
    console.log('three-step editing OK', width, height);
  }
}

// Keep the invitation pending long enough to inspect the very first frame.
async function loadGift(p, url, api) {
  const { promise, resolve } = Promise.withResolvers();
  await p.route(api, async (route) => {
    await promise;
    await route.continue();
  }, { times: 1 });
  try {
    await load(p, url);
    const status = p.getByText('礼物正在准备中…', { exact: true });
    await status.waitFor();
    await status.evaluate((el) => {
      const cover = el.parentElement;
      window.giftFrames = [];
      function sample() {
        const style = getComputedStyle(cover);
        const sealed = !!document.querySelector('.gift-scene .world[data-phase="sealed"]');
        window.giftFrames.push({ opacity: Number(style.opacity), sealed });
        if (style.visibility !== 'hidden' && cover.isConnected) requestAnimationFrame(sample);
      }
      sample();
    });
  } finally {
    resolve();
  }
  await phase(p, 'sealed');
  await p.waitForFunction(() => window.giftFrames.at(-1).opacity === 0);
  const frames = await p.evaluate(() => window.giftFrames);
  assert.ok(frames.some((f) => !f.sealed));
  assert.ok(frames.every((f) => f.sealed || f.opacity === 1), 'The scene stays covered until the gift mounts');
  const reduced = await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  assert.equal(frames.some((f) => f.opacity > 0 && f.opacity < 1), !reduced);
}

async function checkSolo(browser) {
  const p = await browser.newPage({ colorScheme: 'light' });
  const q = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce' });
  await load(p, origin);
  await click(p, '创作');
  await click(p, '分享');
  await click(p, '生成链接');
  const url = await p.getByLabel('分享链接').inputValue();
  assert.equal(await btn(p, '等待对方').count(), 0);
  await click(p, '二维码');
  await p.getByAltText('二维码卡片，扫码打开这份烟花').waitFor();
  assert.ok(await btn(p, '保存图片').isEnabled());
  const api = base + '/api/fireworks/' + new URL(url).searchParams.get('invite');
  assert.equal((await (await p.request.get(api)).json()).kind, 'show');
  await loadGift(q, url, api);
  await watchAlone(q);
  await click(q, '暂停');
  const paused = await timeline(q).inputValue();
  await loadGift(p, url, api);
  await watchAlone(p);
  await waitForTime(p, 1);
  assert.equal(await timeline(q).inputValue(), paused);
  await p.context().close();
  await click(q, '继续');
  await nearEnd(q);
  await btn(q, '回赠一张').waitFor();
  await click(q, '再看一次');
  await waitForTime(q, 1);
  await q.context().close();
  console.log('independent gift playback OK');
}

async function checkCards(browser) {
  const phones = [[390, 844], [375, 667], [844, 390]];
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await context.newPage();
  await load(p, origin);
  await click(p, '创作');
  const row = btn(p, '卡片样式');
  await phase(p, 'card');
  await aligned(p);
  assert.equal(await tab(p, '卡片').getAttribute('aria-selected'), 'true');
  await p.getByLabel('收件人', { exact: true }).waitFor();
  assert.match(await row.innerText(), /单曲循环/);
  await tab(p, '烟火').click();
  await click(p, '主题与配色');
  await tab(p, '生日').click();
  await click(p, '完成');
  await tab(p, '卡片').click();
  assert.match(await row.innerText(), /好运扭蛋/);
  await row.click();
  await phase(p, 'sealed');
  await p.waitForTimeout(600);
  await shot(p, 'card-suites');
  await swipe(p, 0, 90);
  await phase(p, 'card');
  await aligned(p);
  await click(p, '试拆');
  await phase(p, 'sealed');
  await p.waitForTimeout(400);
  await shot(p, 'card-trial');
  await swipe(p, 70, 20);
  await phase(p, 'card');
  await click(p, '看烟花');
  await phase(p, 'gone');
  await timeline(p).waitFor();
  await click(p, '返回编辑');
  await phase(p, 'sealed');
  await tab(p, '搭配').click();
  for (const part of ['布景', '画窗', '信纸', '排版', '飘落', '配色', '字体', '礼物']) {
    await click(p, part);
    await p.waitForTimeout(120);
    await shot(p, 'card-part-' + part);
  }
  await click(p, '日历');
  assert.match(await world(p).getAttribute('class'), /g-calendar/);
  await click(p, '锁定礼物');
  await click(p, '随机搭配');
  assert.match(await world(p).getAttribute('class'), /g-calendar/);
  const random = await world(p).getAttribute('class');
  await click(p, '上一套');
  assert.notEqual(await world(p).getAttribute('class'), random);
  await tab(p, '照片与文字').click();
  await phase(p, 'card');
  assert.equal(await p.getByLabel('收件人', { exact: true }).inputValue(), '小婷');
  assert.equal(await p.getByLabel('落款', { exact: true }).inputValue(), '小初');
  await p.getByLabel('收件人', { exact: true }).fill('👨‍👩‍👧‍👦'.repeat(13));
  assert.equal(await p.getByLabel('收件人', { exact: true }).inputValue(), '👨‍👩‍👧‍👦'.repeat(12));
  await p.getByLabel('收件人', { exact: true }).fill('<b>小婷</b>');
  await p.getByLabel('正文', { exact: true }).fill('改过的正文');
  await p.getByLabel('日期', { exact: true }).fill('2027-02-06');
  await p.getByLabel('时间', { exact: true }).fill('20:30');
  await p.getByRole('combobox', { name: '日期写法' }).click();
  await p.getByRole('option', { name: '公历与农历' }).click();
  await click(p, '考试');
  assert.equal(await p.getByLabel('标题', { exact: true }).inputValue(), '逢考必过');
  assert.equal(await p.getByLabel('正文', { exact: true }).inputValue(), '改过的正文');
  assert.equal(await p.getByLabel('日期', { exact: true }).inputValue(), '2027-02-06');
  assert.match(await world(p).innerText(), /2027年2月6日 20:30\s+丁未年正月初一/);
  assert.equal(await world(p).locator('.copy b').count(), 0);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.ui-modal-body input, .ui-modal-body textarea')].every((e) => parseFloat(getComputedStyle(e).fontSize) >= 16)));
  await shot(p, 'card-words');
  // Android 键盘弹出相当于可视区变矮，正在填写的一项要留在可见范围。
  await p.getByLabel('正文', { exact: true }).focus();
  await p.setViewportSize({ width: 390, height: 460 });
  await p.waitForTimeout(500);
  const field = await p.getByLabel('正文', { exact: true }).boundingBox();
  assert.ok(field.y >= 0 && field.y + field.height <= 460, 'The focused field stays visible above the keyboard');
  await shot(p, 'card-keyboard');
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, '完成');
  assert.match(await row.innerText(), /自由搭配/);
  await tab(p, '烟火').click();
  await click(p, '主题与配色');
  await tab(p, '跨年').click();
  await click(p, '完成');
  await tab(p, '卡片').click();
  assert.match(await row.innerText(), /自由搭配/, 'A picked look is not replaced by a theme');
  await click(p, '分享');
  await click(p, '生成链接');
  const url = await p.getByLabel('分享链接').inputValue();
  const api = base + '/api/fireworks/';
  const { card, show } = await (await p.request.get(api + new URL(url).searchParams.get('invite'))).json();
  assert.equal(card.to, '<b>小婷</b>');
  assert.equal(card.look.gift, 'calendar');
  assert.equal(show.sign, '与你 · 岁岁年年');
  console.log('card editor, trial and share OK');

  const invite = async (body) => {
    const response = await p.request.post(api, { data: { kind: 'show', show, ...body } });
    assert.equal(response.status(), 201);
    return origin + '?invite=' + (await response.json()).id;
  };
  const longest = { ...card, to: '小'.repeat(12), title: '生日快乐呀呀', body: '愿'.repeat(70), from: '初'.repeat(12), time: '20:30' };
  const looks = [
    { gift: 'gacha', set: 'checker', frame: 'heart', paper: 'dots', layout: 'center', air: 'star', palette: 'dopamine', type: 'pop' },
    { gift: 'envelope', set: 'stickers', frame: 'bubble', paper: 'lines', layout: 'left', air: 'heart', palette: 'peach', type: 'hand' },
    { gift: 'pouch', set: 'moon', frame: 'moongate', paper: 'night', layout: 'vertical', air: 'foil', palette: 'indigo', type: 'classic' }
  ];
  const links = await Promise.all(looks.map((look) => invite({ card: { ...longest, look } })));
  for (const [width, height] of [...phones, [1440, 900]]) {
    const touch = width !== 1440;
    const device = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const q = await device.newPage();
    // iPhone 和多数 App 内浏览器没有这个接口。
    if (width === 375) await q.addInitScript(() => delete Element.prototype.requestFullscreen);
    for (const [i, link] of links.entries()) {
      const name = ['card', width, height, i].join('-');
      await load(q, link);
      await phase(q, 'sealed');
      await q.waitForTimeout(700);
      await shot(q, name + '-gift');
      if (touch && !i) {
        await swipe(q, 0, 160, 'touchCancel');
        await q.waitForTimeout(450);
        assert.equal(await world(q).getAttribute('data-phase'), 'sealed');
        assert.equal(await world(q).evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--pull'))), 0);
      }
      if (touch) await swipe(q, [70, 40, -30][i], [10, -60, 70][i]);
      else if (i) {
        await q.locator('.gift-scene .slot').focus();
        await q.keyboard.press('Enter');
      } else {
        await q.mouse.move(720, 450);
        await q.mouse.down();
        await q.mouse.move(800, 460, { steps: 6 });
        await q.mouse.up();
      }
      await phase(q, 'card');
      await q.waitForLoadState('networkidle');
      await q.waitForTimeout(900);
      await aligned(q);
      await contained(q);
      await shot(q, name + '-read');
      await click(q, '看烟花');
      await phase(q, 'gone');
      await waitForTime(q, 3);
      const [skyBox, view] = [await sky(q).boundingBox(), q.viewportSize()];
      assert.deepEqual([skyBox.x, skyBox.y, skyBox.width, skyBox.height], [0, 0, view.width, view.height]);
      if (!i) await shot(q, name + '-sky');
      await sky(q).click({ position: { x: 60, y: height / 2 } });
      if (!(await btn(q, '看卡片').isVisible())) await clickAction(q, '看卡片').catch(async () => {
        await sky(q).click({ position: { x: 60, y: height / 2 } });
        await clickAction(q, '看卡片');
      });
      else await click(q, '看卡片');
      await phase(q, 'card');
      await aligned(q);
      await click(q, '看烟花');
      await phase(q, 'gone');
      assert.ok(Number(await timeline(q).inputValue()) >= 3, 'The show resumes where it was left');
    }
    if (touch) {
      await load(q, links[0]);
      await swipe(q, 0, 0);
      await phase(q, 'card');
      await q.setViewportSize({ width: height, height: width });
      await q.waitForTimeout(250);
      await aligned(q);
      await contained(q);
    }
    await device.close();
    console.log('gift, card and fireworks OK at ' + width + 'x' + height);
  }

  const calm = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const q = await calm.newPage();
  await load(q, links[0]);
  await swipe(q, 0, 0);
  await phase(q, 'card', 900);
  await click(q, '看烟花');
  await phase(q, 'gone', 900);
  const plain = await invite({});
  await load(q, plain);
  await q.getByRole('heading', { name: '为你，放一场烟花', exact: true }).waitFor();
  assert.equal(await world(q).count(), 0);
  await load(q, await invite({ show: { color: '#ff2175', text: '旧链接', beats: [1], outline: [[0, 1]] } }));
  await click(q, '开始观看');
  await timeline(q).waitFor();
  console.log('reduced motion, disabled card and old links OK');

  await context.close();
  await calm.close();
}

// A photo in the card window, and the card a recipient sends back.
async function checkReply(browser) {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const sender = await browser.newContext(phone);
  const p = await sender.newPage();
  await load(p, origin);
  await click(p, '创作');
  await click(p, '照片与日期');
  await phase(p, 'card');
  await shot(p, 'photo-empty');
  const file = p.getByLabel('选择卡片照片', { exact: true });
  await file.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await p.getByText('图片无法读取，换一张试试').waitFor();
  // A tall photo: red above, green below, so the framing is visible in the pixels.
  const png = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1800;
    const c = canvas.getContext('2d');
    const sky = c.createLinearGradient(0, 0, 0, 1800);
    ['#ff4d6d', '#ffd166', '#06d6a0'].forEach((color, i) => sky.addColorStop(i / 2, color));
    c.fillStyle = sky;
    c.fillRect(0, 0, 900, 1800);
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(450, 700, 220, 0, 7);
    c.fill();
    return canvas.toDataURL().split(',')[1];
  });
  await file.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await photo(p).waitFor();
  assert.equal(await p.getByRole('alert').filter({ hasText: '图片' }).count(), 0);
  const position = (q) => photo(q).evaluate((e) => e.style.objectPosition);
  assert.equal(await position(p), '50% 35%');
  assert.equal(await veil(p), 0);
  const box = await photo(p).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 30, { steps: 5 });
  await p.mouse.up();
  await p.waitForTimeout(100);
  const dragged = parseFloat((await position(p)).split(' ')[1]);
  const travel = await photo(p).evaluate((e) => {
    const box = e.getBoundingClientRect();
    return Math.max(box.width / e.naturalWidth, box.height / e.naturalHeight) * e.naturalHeight - box.height;
  });
  assert.ok(Math.abs(dragged - (35 - 3000 / travel)) < 0.5, 'The photo follows the whole drag');
  await p.getByRole('group', { name: '照片取景，用方向键移动' }).focus();
  await p.keyboard.press('ArrowUp');
  assert.ok(Math.abs(parseFloat((await position(p)).split(' ')[1]) - dragged - 5) < 0.01, 'Arrow keys move the photo like a drag');
  await shot(p, 'photo-picked');
  await click(p, '移除照片');
  await btn(p, '添加照片').waitFor();
  assert.equal(await photo(p).count(), 0);
  await p.waitForFunction(() => getComputedStyle(document.querySelector('main > canvas')).opacity === '1');
  await file.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await photo(p).waitFor();
  await click(p, '完成');
  await click(p, '分享');
  await p.getByText('照片会随链接上传，持有链接的人可以看到。').waitFor();
  await click(p, '生成链接');
  const url = await p.getByLabel('分享链接').inputValue();
  const id = new URL(url).searchParams.get('invite');
  const api = base + '/api/fireworks/';
  const { card } = await (await p.request.get(api + id)).json();
  assert.deepEqual(card.photo, { x: 0.5, y: 0.35 });
  const stored = await p.request.get(api + id + '/card/photo');
  assert.match(stored.headers()['content-type'], /^image\/(webp|jpeg)$/);
  assert.ok((await stored.body()).length < 160 * 1024);
  console.log('card photo, framing and upload OK');

  await Promise.all([answerCard(browser, phone, p, url, card), missingPhoto(browser, url)]);
  await sender.close();
}
const photo = (p) => p.getByRole('img', { name: '卡片照片' });
const veil = (p) => sky(p).evaluate((e) => Number(getComputedStyle(e).opacity));
async function answerCard(browser, phone, p, url, card) {
  const api = base + '/api/fireworks/';
  const recipient = await browser.newContext(phone);
  const q = await recipient.newPage();
  await load(q, url);
  await phase(q, 'sealed');
  await swipe(q, 0, 0);
  await phase(q, 'card');
  await q.waitForTimeout(900);
  assert.equal(await veil(q), 0);
  assert.ok(await photo(q).evaluate((e) => e.complete && e.naturalWidth > 0));
  await aligned(q);
  await contained(q);
  await shot(q, 'photo-read');
  // Sample during the fade itself, even if the click returns after a slow frame.
  await Promise.all([
    q.waitForFunction(() => {
      const canvas = document.querySelector('main > canvas[data-gift="leaving"]');
      const opacity = canvas && Number(getComputedStyle(canvas).opacity);
      return opacity > 0 && opacity < 1;
    }),
    click(q, '看烟花')
  ]);
  await shot(q, 'photo-leaving');
  await phase(q, 'gone');
  assert.equal(await btn(q, '回赠一张').count(), 0);
  await timeline(q).waitFor();
  await nearEnd(q);
  // The card returns on its own, stamped, with the photo back in its window.
  await phase(q, 'card', 12000);
  await btn(q, '回赠一张').waitFor();
  await q.getByText('已收好').waitFor();
  await q.waitForTimeout(1200);
  await shot(q, 'reply-offer');
  assert.equal(await veil(q), 0);
  await aligned(q);
  await contained(q);
  await stampClear(q);
  await click(q, '再看一次');
  await phase(q, 'gone');
  assert.ok(Number(await timeline(q).inputValue()) < 5, 'Watching again starts from the beginning');
  await nearEnd(q);
  await phase(q, 'card', 12000);
  await btn(q, '回赠一张').click();
  await phase(q, 'card');
  await btn(q, '下一步').waitFor();
  assert.equal(new URL(q.url()).search, '');
  assert.equal(await q.getByLabel('收件人', { exact: true }).inputValue(), card.from);
  assert.equal(await q.getByLabel('落款', { exact: true }).inputValue(), card.to);
  assert.equal(await q.getByLabel('标题', { exact: true }).inputValue(), '收到啦');
  assert.equal(await photo(q).count(), 0, 'The received photo is not reused');
  await q.waitForTimeout(700);
  await aligned(q);
  await shot(q, 'reply-edit');
  await click(q, '下一步');
  await q.waitForTimeout(400);
  assert.equal(await world(q).count(), 0, 'Sharing starts over the open sky');
  await shot(q, 'reply-share');
  await click(q, '生成链接');
  const back = await q.getByLabel('分享链接').inputValue();
  const answer = await (await q.request.get(api + new URL(back).searchParams.get('invite'))).json();
  assert.deepEqual(answer.card.look, card.look);
  assert.equal(answer.card.photo, undefined);
  assert.equal(answer.show.text, '收到你的烟花');
  await q.keyboard.press('Escape');
  await q.goBack();
  await phase(q, 'sealed');
  await load(p, url);
  await watchAlone(p);
  await nearEnd(p);
  await phase(p, 'card', 12000);
  assert.equal(await btn(p, '回赠一张').count(), 0, 'The sender is not asked to answer their own card');
  console.log('reply OK');
  await recipient.close();
}
async function missingPhoto(browser, url) {
  // Without the photo file the card still opens on the distant lake.
  const wide = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const w = await wide.newPage();
  await w.route('**/card/photo', (route) => route.abort());
  await load(w, url);
  await swipe(w, 0, 0);
  await phase(w, 'card');
  await w.waitForTimeout(900);
  assert.equal(await photo(w).count(), 0);
  assert.ok((await veil(w)) > 0.99);
  await w.unroute('**/card/photo');
  await load(w, url);
  await swipe(w, 0, 0);
  await phase(w, 'card');
  await photo(w).waitFor();
  await w.waitForTimeout(400);
  await aligned(w);
  await contained(w);
  await shot(w, 'photo-wide');
  await click(w, '看烟花');
  await phase(w, 'gone');
  await timeline(w).waitFor();
  await nearEnd(w);
  await btn(w, '回赠一张').waitFor({ timeout: 8000 });
  await w.waitForTimeout(600);
  await shot(w, 'reply-wide');
  console.log('landscape and missing photo OK');
  await wide.close();
}

// The lowest tenth of the opening frame, clear of the fireworks and their glow on the ground. With reduced motion the scenery there holds still,
// so equal works give equal pixels, apart from rounding.
async function openingFrame(p) {
  // Opening a scene may briefly cost some detail. Let it recover first.
  // The controls hide by themselves after a while, so look for them once that has settled.
  await p.waitForTimeout(5500);
  await reveal(p, '暂停');
  await click(p, '暂停');
  await timeline(p).fill('0');
  await p.waitForTimeout(500);
  return sky(p).evaluate((canvas) => {
    const part = document.createElement('canvas');
    part.width = canvas.width;
    part.height = Math.floor(canvas.height / 10);
    const c = part.getContext('2d');
    c.drawImage(canvas, 0, part.height - canvas.height);
    return Array.from(c.getImageData(0, 0, part.width, part.height).data);
  });
}
// The dithered light may round one step differently between two runs.
const alike = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 4);
async function checkBackdrops(browser) {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' };
  const context = await browser.newContext(phone);
  const p = await context.newPage();
  await load(p, origin);
  await click(p, '创作');
  await tab(p, '烟火').click();
  const row = btn(p, '背景');
  const theme = async (name) => {
    await click(p, '主题与配色');
    await tab(p, name).click();
    await click(p, '完成');
  };
  assert.match(await row.innerText(), /湖畔 · 余晖/);
  await theme('生日');
  assert.match(await row.innerText(), /游乐园 · 粉紫/);
  await theme('纪念日');
  assert.match(await row.innerText(), /湖畔 · 余晖/);
  await row.click();
  await click(p, '月球');
  await click(p, '完成');
  await theme('跨年');
  assert.match(await row.innerText(), /月球 · 深夜/, 'A picked backdrop is not replaced by a theme');
  await row.click();
  await click(p, '演唱会');
  await tab(p, '粉紫').click();
  await click(p, '雪镇');
  await click(p, '演唱会');
  assert.equal(await tab(p, '粉紫').getAttribute('aria-selected'), 'true', 'Each scene remembers its tone');
  await p.waitForTimeout(700);
  await shot(p, 'backdrop-picker');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click(p, '试看');
  const sent = await openingFrame(p);
  await click(p, '返回编辑');
  await btn(p, '演唱会').waitFor();
  await click(p, '完成');
  const publish = async () => {
    await click(p, '分享');
    const note = await p.getByText('照片会随链接上传').count();
    await click(p, '生成链接');
    const url = await p.getByLabel('分享链接').inputValue();
    const api = base + '/api/fireworks/' + new URL(url).searchParams.get('invite');
    await p.keyboard.press('Escape');
    await p.getByLabel('分享链接').waitFor({ state: 'hidden' });
    return { url, api, note, show: (await (await p.request.get(api)).json()).show };
  };
  const stage = await publish();
  assert.deepEqual(stage.show.backdrop, { scene: 'stage', tone: 'candy' });
  assert.equal(stage.note, 0);
  const guest = await browser.newContext(phone);
  const q = await guest.newPage();
  await load(q, stage.url);
  await watchAlone(q);
  assert.ok(alike(await openingFrame(q), sent), 'The recipient sees the backdrop of the preview');
  console.log('backdrop themes, tones and sharing OK');

  await click(p, '创作');
  await btn(p, '背景').click();
  const choosePhoto = (buffer) => p.getByLabel('选择背景照片').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer });
  await choosePhoto(Buffer.from('not an image'));
  await p.getByText('图片无法读取，换一张试试').waitFor();
  const png = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1800;
    canvas.height = 1200;
    const c = canvas.getContext('2d');
    for (let x = 0; x < 1800; x += 100) {
      c.fillStyle = `hsl(${x / 5} 80% 85%)`;
      c.fillRect(x, 0, 100, 1200);
    }
    return canvas.toDataURL().split(',')[1];
  });
  await choosePhoto(Buffer.from(png, 'base64'));
  await p.getByText('照片会随链接上传，持有链接的人可以看到。').waitFor();
  await p.getByRole('slider', { name: '亮度' }).fill('100');
  await p.getByRole('slider', { name: '放大' }).fill('150');
  await p.waitForTimeout(400);
  await p.mouse.move(200, 120);
  await p.mouse.down();
  await p.mouse.move(120, 150, { steps: 5 });
  await p.mouse.up();
  await p.getByRole('group', { name: '照片取景，用方向键移动' }).press('ArrowRight');
  for (const name of ['城市', '树影', '无', '湖岸']) {
    await tab(p, name).click();
    await p.waitForTimeout(250);
    await shot(p, 'backdrop-photo-' + name);
  }
  await tab(p, '无').click();
  await click(p, '完成');
  assert.match(await row.innerText(), /我的照片/);
  const own = await publish();
  assert.equal(own.note, 1);
  const { x, ...framing } = own.show.backdrop.photo;
  assert.ok(x > 0.5 && x < 1, 'Dragging left moves towards the right of the photo');
  assert.deepEqual({ ...framing, y: 0 }, { y: 0, zoom: 1.5, light: 1, base: 'none' });
  const picture = await p.request.get(own.api + '/photo');
  assert.match(picture.headers()['content-type'], /^image\/(webp|jpeg)$/);
  assert.ok((await picture.body()).length < 300 * 1024);
  await click(p, '创作');
  await click(p, '预览');
  const mine = await openingFrame(p);
  await load(q, own.url);
  await watchAlone(q);
  // toDataURL throws on a tainted canvas, which would also stop recording.
  assert.ok(!alike(mine, sent));
  assert.ok(alike(await openingFrame(q), mine), 'The recipient sees the framed photo');
  await click(q, '录制');
  await btn(q, '结束录制').waitFor();
  await q.waitForTimeout(1500);
  await click(q, '结束录制');
  await q.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
  console.log('backdrop photo, sharing and recording OK');

  await load(p, origin);
  await clickAction(p, '观赏设置');
  await click(p, '分享记录');
  await btn(p, '删除分享记录').first().click();
  await click(p, '确认删除');
  await btn(p, '确认删除').waitFor({ state: 'hidden' });
  assert.equal((await p.request.get(own.api + '/photo')).status(), 404);
  assert.equal((await p.request.get(stage.api)).status(), 200);
  console.log('backdrop photo revoked with its link OK');
  await context.close();
  await guest.close();
}

(async () => {
  // Fireworks are drawn with WebGL. Without a GPU the scene sheds detail and frames stop matching.
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--ignore-gpu-blocklist', '--enable-gpu'] });
  const only = { solo: checkSolo, steps: checkSteps, card: checkCards, reply: checkReply, backdrop: checkBackdrops }[process.env.FIREWORKS_QA_ONLY];
  if (only) {
    await only(browser).catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
    assert.deepEqual(errors, []);
    return browser.close();
  }
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const q = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  try {
    await p.addInitScript(() => {
      window.soundStarts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.soundStarts++;
        return start.apply(this, args);
      };
    });
    await load(p, origin);
    await p.waitForTimeout(120);
    assert.equal(await p.title(), '烟花 · 星游');
    const bar = topBar(p);
    const title = bar.locator('.app-topbar-title');
    assert.equal(await title.innerText(), '烟花');
    const actions = bar.locator('.app-topbar-controls');
    for (const name of ['开启声音', '观赏设置', '清屏']) await btn(actions, name).waitFor();
    assert.ok(await title.evaluate((e) => {
      const box = e.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - innerWidth / 2) < 2 &&
        box.right <= document.querySelector('.app-topbar-controls button').getBoundingClientRect().left;
    }), 'The shared TopBar title stays centered and clear of actions');
    await shot(p, 'mobile');
    await p.mouse.move(125, 215);
    await p.mouse.down();
    await p.mouse.move(295, 540, { steps: 10 });
    await p.mouse.up();
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(() => window.soundStarts), 0);
    await shot(p, 'moved');
    await clickAction(p, '观赏设置');
    // New works are bright by default. The creator or a viewer can soften them.
    assert.equal(await p.getByRole('switch', { name: '减少闪烁' }).isChecked(), false);
    assert.equal(await p.getByText('静态观赏').count(), 0);
    await click(p, '视角回正');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(420);
    assert.equal(await bar.getByRole('link', { name: '返回星游' }).getAttribute('href'), '/games?from=fireworks');
    assert.equal(await btn(p, '预览').count(), 0);
    assert.equal(await btn(p, '玫瑰粉').count(), 0);
    await clickAction(p, '清屏');
    await btn(p, '创作').waitFor({ state: 'hidden' });
    await bar.waitFor({ state: 'hidden' });
    await sky(p).tap();
    await btn(p, '创作').waitFor();
    await clickAction(p, '开启声音');
    await sky(p).tap({ position: { x: 110, y: 150 } });
    await p.waitForFunction(() => window.soundStarts > 0);
    await click(p, '创作');
    await tab(p, '卡片').waitFor();
    await p.getByRole('button', { name: /^下一步/ }).click();
    await click(p, '预览');
    await btn(bar, '返回编辑').waitFor();
    await clickAction(p, '退出预览');
    await click(p, '创作');
    const sheet = p.locator('.ui-modal-wrap').filter({ has: p.getByRole('group', { name: '烟花编排', exact: true }) });
    assert.equal(
      await sheet.evaluate((e) => {
        e.scrollTop = 100;
        return e.scrollTop;
      }),
      0
    );
    await p.waitForTimeout(550);
    assert.equal(
      await sheet.evaluate((e) => e.querySelector('.ui-modal-container').getBoundingClientRect().bottom),
      844
    );
    assert.equal(await p.getByRole('combobox', { name: '演出时长' }).innerText(), '60 秒');
    assert.equal(await order(p).getByRole('listitem').count(), 3);
    await shot(p, 'editor');
    await click(p, '主题与配色');
    await tab(p, '生日').click();
    await tab(p, '纪念日').click();
    await click(p, '玫瑰粉');
    await click(p, '完成');
    await click(p, '编辑文字 1');
    assert.equal(await p.getByLabel('想说的话').inputValue(), '遇见你以后');
    await p.getByLabel('想说的话').fill('花'.repeat(25));
    assert.equal(await btn(p, '完成').isDisabled(), true);
    const family = '👨‍👩‍👧‍👦';
    await p.getByLabel('想说的话').fill(family.repeat(24));
    assert.equal(await btn(p, '完成').isEnabled(), true);
    await p.getByLabel('想说的话').fill('生日快乐🎂❤️');
    assert.equal(await p.getByLabel('想说的话').inputValue(), '生日快乐🎂❤️');
    await click(p, '完成');
    await click(p, '照片');
    const png = await p.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      const c = canvas.getContext('2d');
      c.beginPath();
      for (let i = 0; i < 629; i++) {
        const a = i / 100;
        c.lineTo(
          100 + 80 * Math.sin(a) ** 3,
          95 - 5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
        );
      }
      c.fill();
      const encode = () => canvas.toDataURL().split(',')[1];
      const heart = encode();
      c.clearRect(0, 0, 200, 200);
      c.beginPath();
      c.arc(100, 100, 75, 0, 2 * Math.PI);
      c.fill();
      const circle = encode();
      c.clearRect(0, 0, 200, 200);
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2,
          r = i % 2 ? 38 : 92;
        c.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r);
      }
      c.fill();
      return [heart, circle, encode()];
    });
    const files = png.map((data, i) => ({
      name: i + '.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64')
    }));
    const photos = p.getByLabel('添加照片', { exact: true });
    await photos.setInputFiles(files);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    const density = p.getByRole('slider', { name: '密度' });
    assert.equal(await density.inputValue(), '45');
    // Adding particles to this uniformly filled test image must raise its rendered brightness.
    const preview = p.getByRole('img', { name: '粒子预览 2' });
    const brightness = () => preview.evaluate(async (canvas) => {
      // Let the thumbnail redraw after React commits the new sample.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let light = 0;
      for (let i = 0; i < pixels.length; i += 4) light += pixels[i];
      return light;
    });
    const normal = await brightness();
    await density.fill('0');
    assert.ok((await brightness()) < normal);
    await density.fill('70');
    assert.ok((await brightness()) > normal);
    await click(p, '原图');
    await click(p, '粒子');
    await click(p, '照片 3');
    await click(p, '裁剪');
    await p.getByRole('slider', { name: '放大' }).fill('120');
    await p.getByLabel('拖动照片或用方向键调整位置').press('ArrowRight');
    await click(p, '应用');
    await click(p, '移除照片');
    await photos.setInputFiles(files[2]);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    assert.equal(await density.inputValue(), '70');
    await shot(p, 'photos');
    await click(p, '预览照片');
    await timeline(p).waitFor();
    // The second photo now follows three messages and one photo.
    const photoStart = Number(await timeline(p).inputValue());
    assert.ok(photoStart > 0 && photoStart < Number(await timeline(p).getAttribute('max')));
    await btn(p, '照片 2').waitFor();
    assert.equal(await density.inputValue(), '70');
    await photos.setInputFiles(files);
    await btn(p, '照片 6').waitFor();
    await click(p, '完成');
    assert.equal(await btn(p, '照片').isDisabled(), true);
    await click(p, '声音');
    const starts = await p.evaluate(() => window.soundStarts);
    await click(p, '试听升空声');
    await p.waitForFunction((before) => window.soundStarts > before, starts);
    await p.getByRole('switch', { name: '祝福旁白' }).locator('..').click();
    await click(p, '完成');
    await click(p, '编辑文字 1');
    await click(p, '播放祝福片段');
    await p.getByText('抬头，这一朵送给你。', { exact: true }).waitFor();
    await click(p, '返回编辑');
    await returnToOrder(p);
    const extra = ['晚风 🌙', '遇见美好', '永远爱你 🫶🏽'];
    for (const message of extra) {
      await click(p, '添加文字');
      await p.getByLabel('想说的话').fill(message);
      await click(p, '完成');
    }
    assert.equal(await btn(p, '添加文字').isDisabled(), true);
    assert.equal(await order(p).getByRole('listitem').count(), 12);
    await click(p, '排序 4');
    await click(p, '移到第 2 位');
    await click(p, '排序 12');
    await click(p, '移到第 7 位');
    const rows = order(p).getByRole('listitem');
    await rows.nth(1).getByRole('button', { name: '编辑照片 1', exact: true }).waitFor();
    assert.ok((await rows.nth(6).innerText()).includes(extra[2]));
    await shot(p, 'full-order');
    await tab(p, '收尾').click();
    for (const effect of ['无', '心动', '金雨', '流星', '翩蝶', '花开', '双环', 'Emoji']) {
      await click(p, effect);
      assert.equal(await btn(p, effect).getAttribute('aria-pressed'), 'true');
    }
    await p.getByLabel('输入一个表情').fill(family);
    await p.getByLabel('落款', { exact: true }).fill('一起看烟花 🎆');
    await shot(p, 'emoji-picker');
    await click(p, '试看收尾');
    await timeline(p).waitFor();
    assert.ok(Number(await timeline(p).inputValue()) > 0);
    await click(p, '返回编辑');
    await returnToOrder(p);
    await p.setViewportSize({ width: 320, height: 374 });
    await p.waitForTimeout(350);
    const geometry = await sheet.evaluate((e) => {
      const panel = e.querySelector('.ui-modal-container'),
        body = e.querySelector('.ui-modal-body');
      e.scrollTop = 100;
      body.scrollTop = 100;
      return [
        e.scrollTop,
        Math.round(panel.getBoundingClientRect().bottom),
        body.scrollHeight <= body.clientHeight || body.scrollTop > 0,
        body.scrollWidth <= body.clientWidth
      ];
    });
    assert.deepEqual(geometry, [0, 374, true, true]);
    await p.setViewportSize({ width: 390, height: 844 });
    await click(p, '声音');
    await p.getByLabel('本机音乐', { exact: true }).setInputFiles(pulseTrack());
    await p.getByRole('tab', { name: '本机原曲' }).waitFor();
    await click(p, '完成');
    // Switch after choosing local music to exercise both trimming and restoring beats.
    for (const duration of [30, 90]) {
      await setDuration(p, duration);
      await click(p, '预览');
      await timeline(p).waitFor();
      assert.equal(await timeline(p).getAttribute('max'), String(duration));
      await click(p, '跳至第 12 段');
      const last = Number(await timeline(p).inputValue());
      assert.ok(last > duration / 2 && last < duration);
      await click(p, '跳至第 1 段');
      assert.ok(Number(await timeline(p).inputValue()) < last);
      await click(p, '返回编辑');
    }
    await setDuration(p, 60);
    await sheet.getByRole('button', { name: '预览', exact: true }).click();
    await p.waitForTimeout(700);
    await shot(p, 'preview');
    await click(p, '暂停');
    await p.waitForTimeout(300);
    const pausedSky = () => sky(p).evaluate((canvas) => canvas.toDataURL());
    const frozen = await pausedSky();
    await p.waitForTimeout(600);
    assert.ok(frozen === await pausedSky(), 'Pausing freezes water, sparks and quality');
    await timeline(p).fill('4');
    assert.equal(Number(await timeline(p).inputValue()), 4);
    await click(p, '继续');
    assert.equal(await timeline(p).getAttribute('max'), '60');
    // Follow cue links, so the assertions do not rely on legacy fixed timings.
    let previous = -1;
    for (const [target, name] of [
      ['跳至第 1 段', 'letters'],
      ['跳至第 2 段', 'heart-preview'],
      ['跳至第 5 段', 'circle'],
      ['跳至第 6 段', 'star'],
      ['跳至第 7 段', 'extended'],
      ['跳至收尾', 'emoji']
    ]) {
      await reveal(p, target);
      await click(p, target);
      const start = Number(await timeline(p).inputValue());
      assert.ok(start > previous, target + ' should advance the playhead');
      previous = start;
      await waitForTime(p, start + 2.25);
      await shot(p, name);
    }
    await btn(p, '再看一次').waitFor();
    await click(p, '返回编辑');
    await click(p, '编辑照片 1');
    await btn(p, '照片 6').waitFor();
    await click(p, '完成');
    await setDuration(p, 120);
    await click(p, '预览');
    await timeline(p).waitFor();
    assert.equal(await timeline(p).getAttribute('max'), '120');
    await click(p, '跳至收尾');
    assert.ok(Number(await timeline(p).inputValue()) > 90);
    await click(p, '返回编辑');
    await click(p, '分享');
    await p.getByRole('img', { name: '分享轮廓 6' }).waitFor();
    assert.equal(await p.getByRole('img', { name: /分享轮廓/ }).count(), 6);
    await click(p, '生成链接');
    const url = await p.getByLabel('分享链接').inputValue();
    const snapshot = await (
      await p.request.get(base + '/api/fireworks/' + new URL(url).searchParams.get('invite'))
    ).json();
    assert.equal(snapshot.kind, 'show');
    assert.ok(snapshot.card);
    assert.equal(snapshot.show.outlines.length, 6);
    for (const points of snapshot.show.outlines) {
      assert.match(points, /^p1:[A-Za-z0-9+/]+$/);
      assert.equal((points.length - 3) % 4, 0);
      assert.ok((points.length - 3) / 4 <= 24576);
    }
    assert.equal(snapshot.show.theme, 'anniversary');
    assert.equal(snapshot.show.voice, true);
    assert.ok(snapshot.show.beats.at(-1) > 118 && snapshot.show.beats.at(-1) < 120);
    assert.equal(snapshot.show.text, '生日快乐🎂❤️');
    assert.equal(snapshot.show.duration, 120);
    assert.equal(snapshot.show.ending, 'emoji');
    assert.equal(snapshot.show.emoji, family);
    assert.equal(snapshot.show.sign, '一起看烟花 🎆');
    assert.deepEqual(snapshot.show.sequence, [
      '生日快乐🎂❤️', 0, '所有平凡的夜晚', '都亮了起来 ✨', 1, 2, extra[2], 3, 4, 5, extra[0], extra[1]
    ]);
    assert.equal(await btn(p, '复制').innerText(), '');
    console.log('4 durations, 6 + 6 mixed cues, emoji ending, preview, share OK');
    // Check decoded, actually scheduled sounds rather than just asset URLs.
    await q.addInitScript(() => {
      window.playedEffects = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer) window.playedEffects.push(this.buffer.duration);
        return start.apply(this, args);
      };
    });
    await load(q, url);
    await phase(q, 'sealed');
    assert.deepEqual(await q.evaluate(() => window.playedEffects), []);
    await shot(q, 'cover');
    await watchAlone(q);
    await q.waitForFunction(() => !!document.fullscreenElement);
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    await topBar(q).waitFor({ state: 'hidden' });
    await q.waitForTimeout(2100);
    const sounds = await q.evaluate(() => window.playedEffects);
    // The rendered ascent is just longer than the 0.9 s flight.
    assert.ok(sounds.some((seconds) => seconds > 1 && seconds < 1.3), 'synthesized ascent played on launch');
    assert.ok(
      sounds.some((seconds) => seconds > 2 && seconds < 3),
      'field recording decoded and played'
    );
    await shot(q, 'shared');
    await q.mouse.move(440, 330);
    await q.mouse.down();
    await q.mouse.move(70, 65, { steps: 6 });
    await q.mouse.up();
    assert.equal(await btn(q, '暂停').isVisible(), false);
    await sky(q).click();
    assert.equal(await btn(q, '观赏设置').count(), 0);
    assert.equal(await btn(q, '跳至收尾').count(), 0);
    assert.equal(await timeline(q).getAttribute('max'), '120');
    await clickAction(q, '视角回正');
    await click(q, '暂停');
    await timeline(q).fill('115');
    assert.equal(Number(await timeline(q).inputValue()), 115);
    await q.waitForTimeout(300);
    await shot(q, 'shared-emoji');
    await timeline(q).fill('0');
    await click(q, '继续');
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    await reveal(q, '退出全屏');
    await click(q, '退出全屏');
    await q.waitForFunction(() => !document.fullscreenElement);
    await q.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error('unsupported'));
    });
    await load(q, url);
    await watchAlone(q);
    await q.waitForFunction(() => window.playedEffects.length > 0);
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    console.log('recipient fullscreen, auto-hide and fallback OK');
    await q.setViewportSize({ width: 360, height: 760 });
    await q.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: ({ files }) => files[0] instanceof File });
      Object.defineProperty(navigator, 'share', {
        value: async ({ files }) => { window.sharedVideo = files[0].name; }
      });
    });
    await reveal(q, '录制');
    await q.mouse.move(120, 250);
    await q.mouse.down();
    await q.mouse.move(200, 380, { steps: 5 });
    await q.mouse.up();
    await clickAction(q, '视角回正');
    await click(q, '录制');
    await btn(q, '结束录制').waitFor();
    assert.equal(await btn(q, '暂停').isVisible(), false);
    assert.equal(await topBar(q).isVisible(), false);
    await q.waitForTimeout(2400);
    await click(q, '结束录制');
    await btn(q, '保存').waitFor();

    await q.waitForFunction(() => {
      const video = document.querySelector('video');
      return video?.videoWidth > 0 && video.videoHeight > 0;
    });
    await btn(q, '系统分享').waitFor();
    await q.waitForTimeout(400);
    await shot(q, 'recorded');
    const save = await btn(q, '保存').boundingBox();
    const share = await btn(q, '系统分享').boundingBox();
    assert.ok(save.x >= 0 && save.x + save.width <= share.x && share.x + share.width <= 360);
    await click(q, '系统分享');
    const [download] = await Promise.all([q.waitForEvent('download'), click(q, '保存')]);
    assert.equal(download.suggestedFilename(), await q.evaluate(() => window.sharedVideo));
    assert.match(download.suggestedFilename(), /^烟花-\d+\.(mp4|webm)$/i);
    assert.equal(await download.failure(), null);
    console.log('recipient recording and local download OK');
    await load(p, origin);
    await click(p, '创作');
    await tab(p, '烟火').click();
    await setDuration(p, 30);
    await click(p, '分享');
    await click(p, '生成链接');
    const secondLink = await p.getByLabel('分享链接').inputValue();
    await q.setViewportSize({ width: 752, height: 375 });
    await load(q, secondLink);
    await watchAlone(q);
    assert.equal(await btn(q, '暂停').isEnabled(), true);
    assert.equal(await timeline(q).getAttribute('max'), '30');
    await load(p, origin);
    await clickAction(p, '观赏设置');
    await click(p, '分享记录');
    await btn(p, '删除分享记录').first().click();
    await click(p, '取消');
    await btn(p, '确认删除').waitFor({ state: 'hidden' });
    assert.equal(await btn(p, '删除分享记录').count(), 2);
    await btn(p, '删除分享记录').first().click();
    await click(p, '确认删除');
    await btn(p, '确认删除').waitFor({ state: 'hidden' });
    await load(q, secondLink);
    await q.getByText('链接已过期或被撤销').waitFor();
    await click(p, '删除分享记录');
    await click(p, '确认删除');
    await p.getByText('暂无有效链接').waitFor();
    await load(q, url);
    await q.getByText('链接已过期或被撤销').waitFor();
    console.log('revoked ok');
    await q.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await q.setViewportSize({ width: 752, height: 375 });
    await load(q, origin);
    const frame = () => sky(q).evaluate((c) => c.toDataURL());
    const before = await frame();
    await q.waitForTimeout(450);
    assert.ok((await frame()) !== before, 'The sky stays animated when reduced motion is preferred');
    await clickAction(q, '观赏设置');
    assert.equal(await q.getByRole('switch', { name: '静态观赏' }).count(), 0);
    assert.equal(await q.getByRole('switch', { name: '减少闪烁' }).isChecked(), true);
    await q.keyboard.press('Escape');
    await q.waitForTimeout(420);
    await sky(q).focus();
    await q.keyboard.press('ArrowLeft');
    assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await topBar(q).getByRole('link', { name: '返回星游' }).click();
    await q.waitForURL((url) => url.pathname === '/games');
    await q.locator('#game-fireworks').getByRole('heading', { name: '烟花', exact: true }).waitFor();
    console.log('reduced motion and landscape OK');
    await checkDraft(browser);
    await checkSteps(browser);
    await checkSolo(browser);
    await checkCards(browser);
    await checkReply(browser);
    await checkBackdrops(browser);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(e);
    console.log(await p.locator('body').innerText(), await q.locator('body').innerText());
    await shot(p, 'err');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
