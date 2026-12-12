// Run against an isolated production-mode server. No cloud upload or external fixtures.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')[process.env.PLAYWRIGHT_BROWSER || 'chromium'];
const url = new URL('/cloud?tab=relay', process.env.CLOUD_QA_URL || 'http://127.0.0.1:3000');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Use a local QA server');
const output = '.cache/relay';
fs.mkdirSync(output, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const view = (p) => p.locator('[data-cloud-view=relay]');
const wait = (p, text) => view(p).getByText(text, { exact: false }).first().waitFor({ timeout: 25000 });
const write = async (p, text) => {
  await p.getByRole('textbox', { name: '接力内容' }).fill(text);
  await button(p, '发送').click();
};
const errors = [];
(async () => {
  const browser = await engine.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
  const pages = [];
  async function device(width, dark = false) {
    const ctx = await browser.newContext({ viewport: { width, height: 880 }, colorScheme: dark ? 'dark' : 'light', acceptDownloads: true });
    await ctx.addInitScript(() => localStorage.setItem('neon:push-prompt-snoozed-until', String(Date.now() + 60000)));
    const p = await ctx.newPage();
    p.setDefaultTimeout(8500);
    p.on('pageerror', (e) => errors.push(e.message));
    pages.push(p);
    await p.goto(url.href, { waitUntil: 'domcontentloaded' });
    await view(p).getByRole('heading').first().waitFor({ timeout: 15000 });
    return p;
  }
  async function shot(p, name) {
    await p.screenshot({ path: path.join(output, name + '.png') });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('[data-cloud-view=relay] button,.cloud-tabs a')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1)
      )
    );
  }
  try {
    const a = await device(1280);
    await wait(a, '同一局域网');
    await shot(a, 'lobby');
    assert.equal(await view(a).evaluate((el) => el.offsetWidth === el.querySelector('section').offsetWidth), true);
    assert.deepEqual(
      await a.evaluate(() => {
        const send = (event) => !document.dispatchEvent(event);
        return [
          send(new Event('gesturestart', { cancelable: true })),
          send(new WheelEvent('wheel', { cancelable: true, ctrlKey: true })),
          send(new WheelEvent('wheel', { cancelable: true })),
          send(new KeyboardEvent('keydown', { cancelable: true, metaKey: true, key: '+' })),
          send(new KeyboardEvent('keydown', { cancelable: true, key: '+' }))
        ];
      }),
      [true, true, false, true, false]
    );
    await view(a)
      .getByRole('button', { name: /修改本机名称/ })
      .click();
    const name = a.getByRole('textbox', { name: '本机名称' });
    await name.fill('   ');
    assert(await button(a, '保存').isDisabled());
    await name.fill('工作电脑');
    await name.press('Enter');
    await a.reload();
    await wait(a, '本机 · 工作电脑');
    const b = await device(390, true);
    await Promise.all([a, b].map((p) => wait(p, '已直连 1 / 1')));
    const devices = view(b).getByRole('button', { name: /连接设备/ });
    assert.equal(await devices.getAttribute('aria-expanded'), 'false');
    assert(await view(a).getByText('暂无共享内容').isVisible());
    assert(await button(b, '发送').isDisabled());
    await devices.press('Enter');
    await wait(b, '工作电脑');
    await view(b)
      .getByRole('button', { name: /修改本机名称/ })
      .click();
    await b.getByRole('textbox', { name: '本机名称' }).fill('随身手机');
    await button(b, '保存').click();
    await wait(a, '随身手机');
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await shot(b, 'room-devices');
    await devices.click();
    assert.equal(await devices.getAttribute('aria-expanded'), 'false');
    await write(a, 'history before join');
    await wait(b, 'history before join');
    const c = await device(320);
    await Promise.all(pages.map((p) => wait(p, '已直连 2 / 2')));
    await wait(c, 'history before join');
    await write(b, '链接 https://example.org/test?q=1，和 example.com。javascript:alert(1)');
    await wait(c, '链接');
    assert.deepEqual(
      await view(c)
        .locator('a')
        .evaluateAll((links) => links.map((a) => [a.href, a.target, a.rel])),
      [
        ['https://example.org/test?q=1', '_blank', 'noopener noreferrer'],
        ['https://example.com/', '_blank', 'noopener noreferrer']
      ]
    );
    await c.getByRole('textbox', { name: '接力内容' }).evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', '剪贴板接力');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      if (el.dispatchEvent(event)) throw Error('Paste handler not active');
    });
    await wait(a, '剪贴板接力');
    await write(c, 'hello from phone');
    await Promise.all([a, b].map((p) => wait(p, 'hello from phone')));
    const payload = Buffer.alloc(8 * 1024 * 1024 + 77, 17);
    await view(a).locator('input[type=file]').first().setInputFiles({ name: 'sample.bin', mimeType: 'application/octet-stream', buffer: payload });
    await wait(b, 'sample.bin');
    const dl = b.waitForEvent('download');
    // A loopback transfer may finish before the next automation round trip.
    await button(b, '保存').evaluate((button) => {
      const observer = new MutationObserver(() => {
        if (button.getAttribute('aria-label') !== '暂停') return;
        observer.disconnect();
        button.click();
      });
      observer.observe(button, { attributes: true, attributeFilter: ['aria-label'] });
      button.click();
    });
    await button(b, '继续').click();
    assert(fs.readFileSync(await (await dl).path()).equals(payload), 'File did not match after resuming');
    const folder = path.resolve(output, 'relay-folder');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'hello.txt'), 'folder contents');
    await view(a).locator('input[webkitdirectory]').setInputFiles(folder);
    await wait(c, 'relay-folder.zip');
    const zip = c.waitForEvent('download');
    await button(c, '保存').first().click();
    const contents = require('fflate').unzipSync(fs.readFileSync(await (await zip).path()));
    assert.equal(Buffer.from(contents['relay-folder/hello.txt']).toString(), 'folder contents');
    const png = fs.readFileSync('public/icons/favicon-32.png');
    await view(a).locator('input[type=file]').first().setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: png });
    await wait(c, 'photo.png');
    const preview = button(c, '预览图片：photo.png');
    await preview.locator('img').waitFor();
    await preview.click();
    await c.locator('dialog img[src^="blob:"]').first().waitFor();
    await c.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth > 0);
    await shot(c, 'preview');
    await c.keyboard.press('Escape');
    await c.locator('dialog').waitFor({ state: 'detached' });
    for (const p of pages) {
      const rows = await view(p)
        .getByRole('article')
        .evaluateAll((items) => items.map((e) => e.getBoundingClientRect().top));
      assert(rows.length >= 7 && rows.every((y, i) => !i || y > rows[i - 1]), 'History must remain a single ordered list');
      const panel = await view(p).getByRole('region', { name: '局域网接力' }).boundingBox();
      const sender = await view(p).getByRole('region', { name: '发送内容' }).boundingBox();
      assert(p === a ? panel.x + panel.width <= sender.x && Math.abs(panel.y - sender.y) < 1 : panel.y + panel.height <= sender.y);
    }
    await shot(a, 'room');
    await shot(b, 'room-mobile');
    await shot(c, 'room-narrow');
    assert(Math.abs((await button(c, '发送').boundingBox()).y - (await button(c, '文件').boundingBox()).y) < 5);
    const original = view(a).getByRole('article').filter({ hasText: 'history before join' });
    await button(original, '更多操作').click();
    await a.getByRole('menuitem', { name: '置顶', exact: true }).click();
    await view(c).getByRole('article').first().getByText('history before join').waitFor();
    await button(original, '更多操作').click();
    await a.getByRole('menuitem', { name: '移除', exact: true }).click();
    await view(c).getByText('history before join').waitFor({ state: 'detached' });
    const longName = '很长的文件名称'.repeat(12) + '.txt';
    await view(a)
      .locator('input[type=file]')
      .first()
      .setInputFiles({ name: longName, mimeType: 'text/plain', buffer: Buffer.from('example') });
    await wait(c, longName);
    await write(b, 'https://example.com/' + 'a'.repeat(150));
    await wait(c, 'a'.repeat(150));
    const longLink = view(c).getByRole('link', { name: 'https://example.com/' + 'a'.repeat(150) });
    assert.equal(await longLink.getAttribute('href'), 'https://example.com/' + 'a'.repeat(150));
    assert((await longLink.boundingBox()).height < 32);
    assert((await view(c).getByText(longName).boundingBox()).height < 50);
    await shot(c, 'long-content');
    assert(
      await view(c)
        .getByRole('article')
        .evaluateAll((rows) => rows.every((row) => row.scrollWidth <= row.clientWidth + 1))
    );
    await a.close();
    await wait(c, '已直连 1 / 1');
    await write(b, 'still connected');
    await wait(c, 'still connected');
    await c.getByRole('link', { name: '广场', exact: true }).click();
    await wait(b, '等待同网设备');
    await button(b, '退出').click();
    await wait(b, '已断开');
    await button(b, '创建配对码').click();
    await wait(b, '等待其他设备输入配对码');
    const code = (await view(b).getByLabel('复制配对码').innerText()).match(/\d{6}/)[0];
    await c.getByRole('link', { name: '接力', exact: true }).click();
    await wait(c, '同一局域网');
    await shot(c, 'narrow');
    await button(c, '输入配对码').click();
    const input = c.getByRole('textbox', { name: '配对码' });
    await input.fill('000000');
    await button(c, '加入').click();
    await c.getByText('配对码无效或已过期').waitFor();
    await input.fill(code);
    await input.press('Enter');
    await Promise.all([b, c].map((p) => wait(p, '已直连 1 / 1')));
    assert.equal(await view(c).getByText('still connected').count(), 0);
    await write(b, 'code connection');
    await wait(c, 'code connection');
    assert.deepEqual(errors, []);
    console.log('PASS: automatic LAN, code isolation, rename, history, links, images, paste, binary pause/resume, ZIP, exit, zoom and desktop/390/320 layout');
  } catch (e) {
    for (const p of pages) if (!p.isClosed()) console.log((await p.locator('body').innerText()).slice(0, 350));
    console.log(errors);
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
