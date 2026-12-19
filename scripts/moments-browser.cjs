// Run against a local server with Playwright. Only fixture posts and profiles are used.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const origin = new URL(process.env.MOMENTS_QA_URL || 'http://127.0.0.1:3000').origin;
const author = { userId: 'reader', name: '星河读者', avatarUrl: '', publicKey: 'q'.repeat(18) };
const longText = Array.from({ length: 60 }, (_, index) => '星河长文第 ' + (index + 1) + ' 行').join('\n');
const items = [longText, longText, '短文'].map((text, index) => ({
  id: String(index + 1).repeat(16), text, author, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  media: [], attachments: [], comments: [], commentCount: 0, likeCount: 0
}));

async function check(browser, viewport, colorScheme) {
  const page = await browser.newPage({ viewport, colorScheme, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/user') return route.fulfill({ json: { profile: author } });
    if (path === '/api/moments') return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 12, hasMore: false } });
    if (path.endsWith('/like')) return route.fulfill({ json: { liked: true, likeCount: 1 } });
    const item = items.find(post => path === '/api/moments/' + post.id);
    return route.fulfill({ json: item ? { item } : {} });
  });

  await page.goto(origin + '/moments');
  const [first, second, short] = items.map(item => page.locator('#moment-' + item.id));
  const more = first.getByRole('button', { name: '查看更多' });
  const collapse = page.getByRole('button', { name: '收起', exact: true });
  const text = first.locator('.moment-card-text');
  await more.waitFor();
  assert.equal(await collapse.count(), 0);
  assert.equal(await short.getByRole('button', { name: '查看更多' }).count(), 0);
  await first.getByRole('button', { name: '点赞' }).click();
  await first.getByRole('button', { name: '取消点赞' }).waitFor();
  await text.evaluate(el => {
    window.getSelection().selectAllChildren(el);
    el.click();
    window.getSelection().removeAllRanges();
  });
  assert.ok(await more.isVisible(), '点赞和选择文字不展开卡片');
  if (viewport.width < 768) await text.tap();
  else await text.click();
  await collapse.waitFor();
  assert.equal(page.url(), origin + '/moments');
  assert.equal(await text.evaluate(el => el.clientHeight === el.scrollHeight), true);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('neon:moments-list-place')), null);

  if (viewport.width >= 768) {
    const other = second.getByRole('button', { name: '查看更多' });
    const otherId = await other.getAttribute('aria-controls');
    await other.click();
    await page.locator(`button[aria-expanded=true][aria-controls="${otherId}"]`).waitFor();
    await collapse.click();
    await other.waitFor();
    assert.equal(await more.count(), 0);
  }

  await page.locator('[data-moment-list]').evaluate(el => { el.scrollTop = 900; });
  const bounds = await collapse.boundingBox();
  assert.ok(bounds.y > viewport.height - 90 && bounds.y + bounds.height <= viewport.height);
  await collapse.click();
  await more.waitFor();
  await collapse.waitFor({ state: 'hidden' });
  await page.waitForFunction(id => document.getElementById(id).getBoundingClientRect().top >= 0, await first.getAttribute('id'));
  await more.press('Enter');
  await collapse.waitFor();
  assert.ok(await collapse.evaluate(button => button === document.activeElement));
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.activeElement?.textContent === '查看更多');
  await more.click();
  await collapse.waitFor();
  if (viewport.width < 768) await text.tap();
  else await text.click();
  await page.waitForURL(origin + '/moments/' + items[0].id);
  await page.locator('.moment-detail-post').waitFor();
  await page.goBack();
  await collapse.waitFor();
  await collapse.click();
  await more.waitFor();
  await short.locator('.moment-card-text').click();
  await page.waitForURL(origin + '/moments/' + items[2].id);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Passed moments card interactions', viewport.width, colorScheme);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  try {
    await check(browser, { width: 1280, height: 850 }, 'light');
    await check(browser, { width: 390, height: 844 }, 'dark');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
