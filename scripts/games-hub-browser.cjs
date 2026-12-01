const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const origin = process.env.GAMES_HUB_QA_URL || 'http://127.0.0.1:3000';

async function checkReturn(page, id, { back = false, reload = false, resize } = {}) {
  const card = page.locator(`#game-${id}`);
  const top = await card.evaluate(node => {
    const list = node.closest('.app-scroll-main');
    list.scrollTop += node.getBoundingClientRect().top - 180;
    node.focus({ preventScroll: true });
    return node.getBoundingClientRect().top;
  });
  await page.keyboard.press('Enter');
  await page.waitForURL(url => url.pathname === `/games/${id}`);
  if (reload) await page.reload();
  if (resize) await page.setViewportSize(resize);
  if (back) await page.goBack();
  else await page.getByRole('link', { name: '返回星游' }).click();
  await page.waitForFunction(id => document.activeElement?.id === `game-${id}`, id);
  const returned = await card.boundingBox();
  assert.ok(Math.abs(returned.y - top) <= 2, `${id} moved from ${top} to ${returned.y}`);
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce'
    });
    page.setDefaultTimeout(90000);
    await page.goto(origin + '/games');
    await page.locator('#games-view [data-indicator]').waitFor({ state: 'attached' });
    await checkReturn(page, 'meow', { back: true });
    await checkReturn(page, 'stick', { reload: true });
    await checkReturn(page, 'pool', { resize: { width: 320, height: 640 } });

    await page.goto(origin);
    await page.locator('a[href="/games"]').first().click();
    await page.getByRole('heading', { name: '游戏库' }).waitFor();
    assert.equal(await page.locator('.app-scroll-main').evaluate(node => node.scrollTop), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('tab', { name: /小游戏/ }).focus();
    await page.keyboard.press('ArrowRight');
    const party = page.getByRole('button', { name: '你画我猜', exact: true });
    let showRooms;
    const roomsReady = new Promise(resolve => { showRooms = resolve; });
    await page.route('**/api/games/rooms', async route => {
      await roomsReady;
      await route.fulfill({ json: { rooms: [{ id: 'games-hub-qa', name: '测试星球', kind: 'planet' }] } });
    });
    await party.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('img', { name: '正在加载星球' }).waitFor();
    showRooms();
    await dialog.getByRole('button', { name: '测试星球' }).click();
    await page.waitForURL(url => url.pathname === '/soul/games-hub-qa');
    await page.goBack();
    await page.waitForFunction(() => document.activeElement?.id === 'party-draw');
    assert.equal(await page.getByRole('tab', { name: /一起玩/ }).getAttribute('aria-selected'), 'true');
    assert.equal(await dialog.count(), 0);
    console.log('Verified game and party returns, keyboard focus, viewport changes and fresh entry.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
