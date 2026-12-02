// Run against a local app server with the built-in opening topics.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const base = process.env.SOUL_QA_URL || 'http://127.0.0.1:3000';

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
    assert.ok(await page.getByRole('button', { name: '发起下一期' }).isEnabled());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
  try {
    await checkReturn(browser, { viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
    await checkReturn(browser, { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true });
    console.log('Topic and room return navigation passed on desktop and mobile.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
