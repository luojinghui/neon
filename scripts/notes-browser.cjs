// Use a disposable local test instance. Creates a temporary profile and five private notes.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin = new URL(process.env.NOTES_QA_URL).origin;
assert(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname));
const out = '.cache/notes';
fs.mkdirSync(out, { recursive: true });
const files = [
  [
    '夏夜观星指南.html',
    '<html><head><style>h1{letter-spacing:1px}</style></head><body><h1>夏夜观星指南</h1><p>给眼睛二十分钟，等银河慢慢浮现。</p><img alt="夜空" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFgAI/ScL5WQAAAABJRU5ErkJggg==" width="80" height="45"><table><tr><th>星座</th><td>天鹅座</td></tr></table></body></html>'
  ],
  ['京都手记与夏季旅行路线规划（修订稿）.md', '# 京都\n\n|地点|日期|\n|---|---|\n|鸭川||\n\n**星光**'],
  ['主题配置.json', '{ "radius": 10, "night": true }'],
  ['旅行清单.txt', '帐篷\r\n雨衣']
].map(([name, text]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) }));
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  const p = await browser.newPage({ viewport: { width: 1320, height: 980 } });
  const errors = [];
  p.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.setDefaultTimeout(7000);
  const btn = (name) => p.getByRole('button', { name, exact: true }).last();
  const header = '.note-view header.app-sticky-header';
  const bar = p.locator(header);
  const edit = () => bar.getByRole('button', { name: '编辑', exact: true }).click();
  const close = () => bar.getByRole('button', { name: '关闭', exact: true }).click();
  const snap = async (name) => {
    await p.waitForTimeout(400);
    await p.screenshot({ path: out + '/' + name + '.png' });
  };
  const frame = p.frameLocator('iframe[title="文档内容"]');
  const toggle = p.getByRole('switch', { name: '分享', exact: true });
  const linkField = p.getByRole('textbox', { name: '链接', exact: true });
  const checkShare = async (guest, file, expectedCell, lastPage) => {
    assert.equal(await toggle.isChecked(), false);
    await toggle.click({ force: true });
    const link = new URL(await linkField.inputValue());
    assert.equal(link.origin, origin);
    assert.match(link.pathname, /^\/notes\/[^/]+$/);
    assert.ok(await toggle.isChecked());
    assert.ok(!(await linkField.isEditable()));
    if (file === files[0]) await snap('share');
    await guest.goto(link.href);
    const guestBar = guest.locator(header);
    await guestBar.getByTitle(file.name).waitFor();
    await guestBar.getByText('仅查看').waitFor();
    assert.equal(await guestBar.getByRole('button', { name: /^(编辑|更多|分享|下载|存入云记)$/ }).count(), 0);
    const guestFrame = guest.frameLocator('iframe[title="文档内容"]');
    if (lastPage) {
      const pageNumber = guest.getByRole('textbox', { name: '页码' });
      await pageNumber.fill(String(lastPage));
      await pageNumber.press('Enter');
      assert.ok(await guest.getByRole('button', { name: '下一页' }).isDisabled());
    }
    assert.equal(await guestFrame.locator('td').first().innerText(), expectedCell);
    assert.equal(await guestFrame.locator('body').evaluate((body) => [body, ...body.querySelectorAll('*')].some((el) => el.isContentEditable)), false);
    await guest.getByRole('button', { name: '缩小', exact: true }).click();
    assert.equal(await guest.locator('.note-zoom output').innerText(), '95%');
    await toggle.click({ force: true });
    await linkField.waitFor({ state: 'detached' });
    assert.equal(await toggle.isChecked(), false);
    if (lastPage) {
      await guest.getByRole('button', { name: '上一页' }).click();
      await guest.getByText('文档不存在或链接已失效').waitFor();
    }
    await guest.reload();
    await guest.getByText('文档不存在或链接已失效').waitFor();
    assert.equal(await guest.locator('iframe[title="文档内容"]').count(), 0);
    await p.keyboard.press('Escape');
    await toggle.waitFor({ state: 'detached' });
  };
  const open = async (i) => {
    await p.locator('.notes button[title="' + files[i].name + '"]').click();
    await bar.getByTitle(files[i].name).waitFor();
    assert.equal(await p.locator('.note-zoom output').innerText(), '100%');
    assert.equal(await bar.getByRole('button', { name: '返回', exact: true }).count(), 0);
  };
  try {
    await p.goto(origin + '/profile');
    const notesTab = p.getByRole('tab', { name: '云记' });
    await notesTab.waitFor();
    // Hold lazy chunks so even a fast local server exercises the first-click loading state.
    const chunks = '**/_next/static/chunks/**';
    const gate = Promise.withResolvers();
    await p.route(chunks, async (route) => {
      await gate.promise;
      await route.continue();
    });
    try {
      await notesTab.click();
      await p.getByRole('tabpanel', { name: '云记' }).waitFor();
      assert.ok(await notesTab.isVisible());
    } finally {
      gate.resolve();
      await p.unrouteAll({ behavior: 'wait' });
    }
    await btn('上传').waitFor();

    await p.goto(origin + '/profile?section=notes');
    const notes = p.locator('.notes');
    await notes.getByText('还没有文档', { exact: true }).waitFor();
    const dataTransfer = await p.evaluateHandle(
      (items) => {
        const data = new DataTransfer();
        for (const { name, text } of items) data.items.add(new File([text], name));
        return data;
      },
      files.slice(0, 2).map(({ name, buffer }) => ({ name, text: buffer.toString() }))
    );
    try {
      await notes.dispatchEvent('dragover', { dataTransfer });
      await p.locator('.notes[data-over="true"]').waitFor();
      await notes.dispatchEvent('drop', { dataTransfer });
      await p.locator('.notes[data-over="false"]').waitFor();
    } finally {
      await dataTransfer.dispose();
    }
    await btn(files[0].name).waitFor();
    await btn(files[1].name).waitFor();
    await notes.locator('input[type=file]').setInputFiles(files.slice(2));
    await btn(files[3].name).waitFor();
    const profile = p.url();
    await snap('library');
    await btn('更多 ' + files[0].name).click();
    await p.getByRole('menuitem', { name: '分享', exact: true }).click();
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(), false);
    await p.keyboard.press('Escape');
    await toggle.waitFor({ state: 'detached' });
    await open(0);
    await frame.locator('td').waitFor();
    await snap('read');
    assert.deepEqual(await p.locator('.note-view .ui-modal-container').boundingBox(), { x: 0, y: 0, ...p.viewportSize() });
    assert.equal((await p.locator('.note-scroll').boundingBox()).width, 1208);
    const plus = btn('放大');
    const minus = btn('缩小');
    const zoom = p.locator('.note-zoom output');
    const initialWidth = await frame.locator('body').evaluate((el) => el.clientWidth);
    await plus.press('Enter');
    assert.equal(await zoom.innerText(), '105%');
    for (let i = 1; i < 10; i++) await plus.click();
    assert.equal(await zoom.innerText(), '150%');
    assert.ok(await plus.isDisabled());
    assert.ok(Math.abs((await frame.locator('body').evaluate((el) => el.clientWidth)) * 1.5 - initialWidth) < 1);
    for (let i = 0; i < 20; i++) await minus.click();
    assert.equal(await zoom.innerText(), '50%');
    assert.ok(await minus.isDisabled());
    await p.keyboard.press('Escape');
    await open(0);
    await edit();
    await frame.locator('td').fill('天琴座');
    await p.getByText('已自动保存', { exact: true }).waitFor();
    await frame.locator('img').click();
    await btn('删除图片').click();
    await btn('撤销删除').click();
    await frame.locator('img').waitFor();
    await btn('返回阅读').click();
    await bar.getByRole('button', { name: '更多' }).click();
    await p.getByRole('menuitem', { name: '分享', exact: true }).click();
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    guest.on('pageerror', (e) => errors.push(e.message));
    guest.setDefaultTimeout(7000);
    await guest.goto(profile);
    await guest.getByRole('tab', { name: '资料' }).waitFor();
    assert.equal(await guest.getByText('云记', { exact: true }).count(), 0);
    await checkShare(guest, files[0], '天琴座');
    await close();
    await btn('分享 ' + files[1].name).click();
    await checkShare(guest, files[1], '鸭川');
    const large = { name: '分页测试.html' };
    const part = Buffer.alloc(128 * 1024, ' ');
    part.write('<h1>first</h1>');
    part[part.length - 1] = 10;
    const buffer = Buffer.concat([...Array(64).fill(part), Buffer.from('<table><tr><td>末页</td></tr></table>')]);
    await notes.locator('input[type=file]').setInputFiles({ ...large, mimeType: 'text/html', buffer });
    await btn(large.name).click();
    await frame.getByText('first', { exact: true }).waitFor();
    await bar.getByRole('button', { name: '分享', exact: true }).click();
    await checkShare(guest, large, '末页', 65);
    await close();
    await guest.close();
    await p.setViewportSize({ width: 390, height: 844 });
    await snap('mobile');
    await p.evaluate(() => {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
    });
    await snap('night');
    await open(1);
    await snap('night-view');
    await p.setViewportSize({ width: 320, height: 640 });
    const more = bar.getByRole('button', { name: '更多' });
    const pen = bar.getByRole('button', { name: '编辑' });
    // Wait for Chromium to apply the viewport change before comparing positions.
    await p.waitForFunction(() => window.innerWidth === 320 && document.querySelector('.note-view header')?.clientWidth === 320);
    const title = await bar.getByTitle(files[1].name).boundingBox();
    const actions = await pen.boundingBox();
    assert.ok(title && actions && title.x + title.width <= actions.x);
    await more.press('Enter');
    await p.getByRole('menuitem', { name: '分享', exact: true }).waitFor();
    assert.equal(await p.getByRole('menuitem', { name: '全屏', exact: true }).count(), 0);
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 390, height: 844 });
    await edit();
    await frame.locator('td').first().locator('span').fill('岚山');
    await frame.locator('td').last().locator('span').fill('七月');
    await close();
    await open(1);
    assert.equal(await frame.locator('td').first().innerText(), '岚山');
    await close();
    await open(2);
    await edit();
    await p.getByLabel('radius', { exact: true }).fill('18');
    await close();
    await open(3);
    assert.equal(await p.locator('.note-paper [data-ui-textarea]').evaluate((el) => getComputedStyle(el).borderWidth), '0px');
    await edit();
    await p.getByRole('textbox', { name: '文档内容' }).fill('背包\n水壶');
    await close();
    await p.reload();
    await open(3);
    assert.equal(await p.getByRole('textbox', { name: '文档内容' }).inputValue(), '背包\n水壶');
    await close();
    const identity = await p.evaluate(() => JSON.parse(localStorage.getItem('neon:browser-identity:v1')));
    const headers = { 'x-neon-user-uuid': identity.uuid };
    const list = await (await p.request.get(origin + '/api/notes', { headers })).json();
    const texts = await Promise.all(
      files.map(async (file) => (await (await p.request.get(origin + '/api/notes/' + list.find((n) => n.name === file.name).id, { headers })).json()).content)
    );
    assert.equal(texts[0], files[0].buffer.toString().replace('天鹅座', '天琴座'));
    assert.equal(texts[1], files[1].buffer.toString().replace('鸭川||', '岚山|七月|'));
    assert.equal(texts[2], files[2].buffer.toString().replace('10', '18'));
    assert.equal(texts[3], '背包\r\n水壶');
    await p.goto(origin + '/cloud');
    const cloud = p.locator('[data-cloud-view="cloud"]');
    await cloud.locator('input[type=file]').first().setInputFiles(files[3]);
    if (await cloud.getByRole('button', { name: '展开', exact: true }).isVisible()) await cloud.getByRole('button', { name: '展开', exact: true }).click();
    const attached = cloud.getByRole('button', { name: '预览 旅行清单.txt' });
    await attached.click();
    await edit();
    await p.getByRole('textbox', { name: '文档内容' }).fill('待发送内容');
    await close();
    await attached.click();
    assert.equal(await p.getByRole('textbox', { name: '文档内容' }).inputValue(), '待发送内容');
    assert.deepEqual(errors, []);
    console.log('PASS HTML/Markdown drag and drop, read-only sharing and revocation, four-format round trip, immediate close and image undo');
  } catch (e) {
    await snap('failure');
    console.log((await p.locator('body').innerText()).slice(-350));
    throw e;
  } finally {
    await browser.close();
  }
})();
