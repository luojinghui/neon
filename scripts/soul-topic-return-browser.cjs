// Run against a local app server with the built-in opening topics.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const base = process.env.SOUL_QA_URL || 'http://127.0.0.1:3000';

async function checkCachedTabs(browser, options) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const refreshes = new Map();
    await page.routeWebSocket(/\/im\/\?.*transport=websocket/, client => {
      const server = client.connectToServer();
      const events = new Map();
      client.onMessage(message => {
        const packet = typeof message === 'string' && /^42(\d+)(\[.*)/.exec(message);
        if (packet) events.set(packet[1], JSON.parse(packet[2])[0]);
        server.send(message);
      });
      server.onMessage(message => {
        const packet = typeof message === 'string' && /^43(\d+)(\[.*)/.exec(message);
        const event = packet && events.get(packet[1]);
        if (packet) events.delete(packet[1]);
        const refresh = refreshes.get(event);
        if (refresh) {
          refreshes.delete(event);
          const [response] = JSON.parse(packet[2]);
          assert.equal(response.ok, true);
          refresh(data => client.send(`43${packet[1]}${JSON.stringify([{ ok: true, data: data(response.data) }])}`));
        } else client.send(message);
      });
    });

    const browse = page.getByRole('link', { name: '逛逛', exact: true });
    const mine = page.getByRole('link', { name: '我的星球', exact: true });
    const topic = page.locator('a[href="/soul?topic=opening-soul-harbor"]');
    const planet = page.getByRole('button', { name: '进入星球：随便聊聊', exact: true });
    const selectMine = async () => {
      if (options.isMobile) await mine.tap();
      else {
        await browse.focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await mine.evaluate(link => document.activeElement === link), true);
        await page.keyboard.press('Enter');
      }
    };

    await page.goto(new URL('/soul', base).href, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await topic.waitFor({ timeout: 60000 });
    const routeRequests = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.pathname === '/soul' && request.headers().rsc && !url.searchParams.has('topic')) routeRequests.push(request.url());
    });
    await selectMine();
    await planet.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('view'), 'mine');
    await page.goBack();
    await topic.waitFor();
    assert.deepEqual(routeRequests, []);

    const feedRefresh = new Promise(resolve => refreshes.set('topics:list', resolve));
    const roomsRefresh = new Promise(resolve => refreshes.set('rooms:list', resolve));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await topic.waitFor();
    await selectMine();
    await planet.waitFor();
    assert.equal(await page.getByText('正在加载…', { exact: true }).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    let timer;
    try {
      const [updateFeed, updateRooms] = await Promise.race([
        Promise.all([feedRefresh, roomsRefresh]),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Expected both background requests after reload')), 10000); })
      ]);
      updateRooms(rooms => rooms.map(room => room.name === '随便聊聊' ? { ...room, name: '已更新星球' } : room));
      await page.getByRole('button', { name: '进入星球：已更新星球', exact: true }).waitFor();
      updateFeed(topics => topics.map(topic => topic.id === 'opening-soul-harbor' ? { ...topic, title: '已更新话题' } : topic));
    } finally {
      clearTimeout(timer);
    }
    await browse.click();
    await page.getByRole('link', { name: '已更新话题', exact: true }).waitFor();
    assert.deepEqual(routeRequests, []);
  } finally {
    await context.close();
  }
}

async function checkReturn(browser, options) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const topic = page.locator('a[href="/soul?topic=opening-soul-harbor"]');
    const enter = page.getByRole('link', { name: '前往星球' });
    const back = page.getByRole('link', { name: '返回星球', exact: true });
    const room = page.getByRole('button', { name: '查看随便聊聊信息' });
    await page.goto(new URL('/soul', base).href);

    await topic.click();
    await enter.click();
    await room.waitFor();
    if (options.isMobile) await back.tap();
    else await back.press('Enter');
    await topic.waitFor();
    assert.equal(new URL(page.url()).pathname, '/soul');
    await page.getByRole('button', { name: '话题提醒' }).click();
    await page.getByText('暂无未读提醒。').waitFor();
    await page.keyboard.press('Escape');

    await topic.click();
    await enter.click();
    await room.waitFor();
    await page.goBack();
    await enter.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('topic'), 'opening-soul-harbor');
    await page.getByRole('button', { name: '发起下一期' }).and(page.locator(':enabled')).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
  try {
    for (const options of [
      { viewport: { width: 1280, height: 800 }, colorScheme: 'light' },
      { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true }
    ]) {
      await checkCachedTabs(browser, options);
      await checkReturn(browser, options);
    }
    console.log('Cached tab navigation, background refresh, and room return passed on desktop and mobile.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
