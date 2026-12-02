const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const { io } = require('socket.io-client');

const origin = process.env.VOYAGE_QA_URL || 'http://127.0.0.1:3146';
const output = path.resolve('.cache/voyage-qa');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const games = ['harbor', 'radio', 'repair', 'beacon'];

async function checkWindow(page) {
  const identity = await page.evaluate(() => JSON.parse(localStorage.getItem('neon:browser-identity:v1')));
  const socket = io(origin, { path: '/im', auth: { user: identity }, reconnection: false });
  let room;
  try {
    const created = await socket.timeout(8000).emitWithAck('rooms:create', { name: '星游小窗测试' });
    assert.ok(created.ok, created.error);
    room = created.data;
    for (const game of games) {
      await page.goto(`${origin}/soul/${room.id}?game=${game}`, { waitUntil: 'domcontentloaded' });
      const dialog = page.getByRole('dialog').filter({ has: page.locator(`[data-console="${game}"]`) });
      await dialog.waitFor();
      const bounds = await dialog.boundingBox();
      assert.ok(Math.abs(bounds.height - page.viewportSize().height) <= 1, 'room game fills the phone');
      await button(dialog, '最小化游戏').click();
      const dock = page.getByRole('region', { name: /已暂停的星游/ });
      await dock.getByRole('button').first().click();
      await dialog.waitFor();
    }
    await page.goto(`${origin}/soul/${room.id}?game=draw`, { waitUntil: 'domcontentloaded' });
    const canvas = page.getByLabel('画板，按住鼠标或用手指绘画');
    await canvas.waitFor();
    assert.ok(await button(page, '发起猜画').isDisabled());
    await button(page, '画笔设置').click();
    await button(page, '薄荷绿').click();
    await page.keyboard.press('Escape');
    await canvas.tap();
    assert.ok(await button(page, '发起猜画').isEnabled());
  } finally {
    if (room) await socket.timeout(8000).emitWithAck('rooms:delete', { roomId: room.id });
    socket.disconnect();
  }
}

async function check() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const desktop = await browser.newContext({ viewport: { width: 1250, height: 830 }, colorScheme: 'light' });
    const mobile = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce' });
    const host = await desktop.newPage();
    const guest = await mobile.newPage();
    const errors = [];
    for (const page of [host, guest]) {
      page.setDefaultNavigationTimeout(120000);
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/games');
      for (const game of games) assert.equal(await page.locator(`a[href="/games/${game}"]`).count(), 1);
      for (const game of games) {
        await page.goto(origin + '/games/' + game);
        const deck = page.locator('[data-console="' + game + '"]');
        await deck.waitFor();
        await deck.getByRole('button').first().waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow: ' + game);
        const theme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
        assert.equal(theme, page === host ? 'light' : 'dark');
        await deck.screenshot({ path: path.join(output, game + '-' + theme + '.png') });
      }
    }
    await host.goto(origin + '/games/harbor?chart=20261201');
    const ship = host.getByRole('button', { name: /行 .*列，向/ });
    await ship.first().waitFor();
    while (await ship.count()) {
      await button(host, '领航灯').click();
      const free = host.locator('[data-mark="hint"] button');
      await free.focus();
      assert.ok(await free.evaluate(node => node.matches(':focus')));
      await host.keyboard.press('Enter');
    }
    await host.getByRole('heading', { name: '星港已清空' }).waitFor();
    assert.ok(await button(host, '重开').evaluate(node => node.matches(':focus-visible')));
    await button(host, '重开').click();
    assert.equal(await ship.count(), 19);
    await host.goto(origin + '/games/beacon');
    const start = button(host, '迎接第 1 波');
    await start.waitFor();
    assert.equal(await start.isDisabled(), true);
    await button(host, '选择 1 号灯座').click();
    await button(host, '脉冲').click();
    await start.click();
    await button(host, '暂停').click();
    await host.getByText('值守暂停', { exact: true }).waitFor();
    await button(host, '继续').click();
    await host.goto(origin + '/games/radio');
    await button(host, '开启频道').click();
    await host.waitForURL(/duet=/);
    const invite = host.url();
    for (let round = 0; round < 3; round++) {
      const choice = host.getByRole('button', { name: /^A/ });
      await Promise.all([host.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/duets/radio/')), choice.click()]);
    }
    await host.reload();
    await host.getByRole('heading', { name: '信号已封存' }).waitFor();
    await guest.goto(invite);
    await button(guest, '加入频道').click();
    for (let round = 0; round < 3; round++) {
      await Promise.all([guest.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/duets/radio/')), guest.getByRole('button', { name: /^A/ }).click()]);
    }
    await host.getByRole('heading', { name: '同频 3 / 3' }).waitFor();
    await host.goto(origin + '/games/repair');
    await button(host, '开启频道').click();
    await host.waitForURL(/duet=/);
    await guest.goto(host.url());
    await button(guest, '加入频道').click();
    for (let round = 0; round < 3; round++) {
      await button(host, '发送面板信号').click();
      const signal = await host.locator('[role="img"][aria-label*="格"]').first().getAttribute('aria-label');
      const matching = guest.getByRole('img', { name: signal, exact: true });
      await matching.first().waitFor();
      await guest.waitForFunction(label => document.querySelectorAll('[role="img"][aria-label="' + label + '"]').length === 2, signal);
      const port = (await matching.last().locator('..').innerText()).match(/→ ([ABC])/)[1];
      await button(guest, '回传 ' + port + ' 口').click();
      await host.getByText('搭档建议接入 ' + port + ' 口').waitFor();
      await button(host, '连接 ' + port + ' 口').click();
    }
    await guest.getByRole('heading', { name: '月背已复电' }).waitFor();
    await checkWindow(guest);
    assert.deepEqual(errors, []);
    console.log('Four games verified across light desktop and dark mobile; radio and repair completed across two identities.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
