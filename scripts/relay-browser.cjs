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
  await button(p, '共享').click();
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
    await button(p, '创建房间').waitFor();
    await p.waitForFunction(() => !document.querySelector('[data-cloud-view=relay]').innerText.includes('正在连接'));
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
    const a = await device(1280),
      b = await device(390, true),
      c = await device(320);
    await wait(a, '局域网设备 · 2');
    await shot(a, 'lobby');
    await shot(b, 'mobile');
    await shot(c, 'narrow');
    const target = (
      await view(b)
        .getByText(/本机 ·/)
        .first()
        .innerText()
    ).split('本机 · ')[1];
    await view(a).getByText(target, { exact: true }).first().click();
    await button(b, '同意配对').click();
    await Promise.all([a, b].map((p) => wait(p, '已直连 1 / 1')));
    await write(a, 'history before join');
    await wait(b, 'history before join');
    const code = (await view(a).getByLabel('复制配对码').innerText()).match(/\d{6}/)[0];
    await button(c, '输入配对码').click();
    await c.getByRole('textbox', { name: '配对码' }).fill(code);
    await button(c, '加入房间').click();
    await Promise.all(pages.map((p) => wait(p, '已直连 2 / 2')));
    await wait(c, 'history before join');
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
    await button(b, '保存').click();
    await button(b, '暂停').click();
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
    await shot(a, 'room');
    await shot(b, 'room-mobile');
    await shot(c, 'room-narrow');
    for (const p of [b, c]) {
      await view(p)
        .getByRole('button', { name: /电脑 ·/ })
        .last()
        .click();
      await p.getByText('信任此设备', { exact: true }).click();
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('relay.trust') || '[]').length === 1);
    }
    await a.close();
    await wait(c, '2 台在线');
    await write(b, 'still connected');
    await wait(c, 'still connected');
    await c.getByRole('link', { name: '广场', exact: true }).click();
    await wait(b, '1 台在线');
    await button(b, '退出').click();
    await button(b, '创建房间').waitFor();
    await c.getByRole('link', { name: '接力', exact: true }).click();
    await Promise.all([b, c].map((p) => wait(p, '已直连 1 / 1')));
    assert.equal(await view(c).getByText('still connected').count(), 0);
    await write(b, 'trusted reconnect');
    await wait(c, 'trusted reconnect');
    assert.deepEqual(errors, []);
    console.log(
      'PASS: discovery, consent, code join, 3-peer DTLS, text history, paste, pause/resume, binary integrity, ZIP, page close, tab exit, mutual trust, reconnect and desktop/390/320 layout'
    );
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
