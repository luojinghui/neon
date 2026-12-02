const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const { io } = require('socket.io-client');

const origin = process.env.VOYAGE_QA_URL || 'http://127.0.0.1:3146';
const output = path.resolve('.cache/voyage-qa');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const retired = {
  harbor: '星港挪挪船', radio: '默契电台', repair: '月背维修局',
  rally: '后备箱拉力赛', rover: '客厅远征队', nightbus: '顺路捎只怪'
};

async function checkWindow(page) {
  const identity = await page.evaluate(() => JSON.parse(localStorage.getItem('neon:browser-identity:v1')));
  const socket = io(origin, { path: '/im', auth: { user: identity }, reconnection: false });
  let room;
  try {
    const created = await socket.timeout(8000).emitWithAck('rooms:create', { name: '星游小窗测试' });
    assert.ok(created.ok, created.error);
    room = created.data;
    await page.goto(`${origin}/soul/${room.id}?game=beacon`, { waitUntil: 'domcontentloaded' });
    const dialog = page.getByRole('dialog').filter({ has: page.locator('[data-console="beacon"]') });
    await dialog.waitFor();
    const bounds = await dialog.boundingBox();
    assert.ok(Math.abs(bounds.height - page.viewportSize().height) <= 1, 'room game fills the phone');
    await button(dialog, '最小化游戏').click();
    const dock = page.getByRole('region', { name: /已暂停的星游/ });
    await dock.getByRole('button').first().click();
    await dialog.waitFor();

    await page.goto(`${origin}/soul/${room.id}?game=radio`, { waitUntil: 'domcontentloaded' });
    await button(page, '星游').click();
    const arcade = page.getByRole('group', { name: '星游', exact: true });
    await button(arcade, '守住最后一盏灯').waitFor();
    assert.equal(await button(arcade, '松手过弯').count(), 1);
    for (const title of Object.values(retired)) assert.equal(await button(arcade, title).count(), 0, title);
    assert.equal(await page.locator('[role="dialog"][data-game]').count(), 0);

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
      for (const id of Object.keys(retired)) assert.equal(await page.locator(`a[href="/games/${id}"]`).count(), 0, id);
      for (const id of ['beacon', 'sling']) assert.equal(await page.locator(`a[href="/games/${id}"]`).count(), 1, id);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      await page.goto(origin + '/games/beacon');
      const deck = page.locator('[data-console="beacon"]');
      await deck.waitFor();
      await button(deck, '迎接第 1 波').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const theme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
      assert.equal(theme, page === host ? 'light' : 'dark');
      await deck.screenshot({ path: path.join(output, 'beacon-' + theme + '.png') });
    }

    for (const id of Object.keys(retired)) {
      const response = await host.request.get(`${origin}/games/${id}`);
      assert.equal(response.status(), 404, id);
    }
    for (const id of ['radio', 'repair']) {
      const response = await host.request.post(`${origin}/api/games/duets/${id}`);
      assert.equal(response.status(), 404, id);
    }

    const start = button(host, '迎接第 1 波');
    assert.ok(await start.isDisabled());
    const pad = button(host, '选择 1 号灯座');
    await pad.focus();
    await host.keyboard.press('Enter');
    const closeMenu = button(host, '收起灯座菜单');
    await host.waitForFunction(node => document.activeElement === node, await closeMenu.elementHandle());
    await host.keyboard.press('Tab');
    const pulse = button(host, '脉冲');
    assert.ok(await pulse.evaluate(node => document.activeElement === node));
    await host.keyboard.press('Enter');
    assert.ok(await start.isEnabled());
    await start.click();
    await button(host, '暂停').click();
    await host.getByText('值守暂停', { exact: true }).waitFor();
    await button(host, '继续').click();

    await checkWindow(guest);
    assert.deepEqual(errors, []);
    console.log('Retired routes and invitations are unavailable; desktop, mobile and room games still work.');
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
