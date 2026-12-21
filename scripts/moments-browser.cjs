// Run against a local server with Playwright. Only fixture posts and profiles are used.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const origin = new URL(process.env.MOMENTS_QA_URL || 'http://127.0.0.1:3000').origin;
const author = { userId: 'reader', name: '星河读者', avatarUrl: '', publicKey: 'q'.repeat(18) };
const longText = Array.from({ length: 60 }, (_, index) => '星河长文第 ' + (index + 1) + ' 行').join('\n');
const items = [longText, longText, '短文', '竖图相册'].map((text, index) => ({
  id: String(index + 1).repeat(16), text, author, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  media: [], attachments: [], comments: [], commentCount: 0, likeCount: 0
}));

items[2].media = [192, 512].map(size => ({
  id: String(size), type: 'image', url: '/icons/soul-' + size + '.png', name: 'photo-' + size + '.png'
}));

items[3].media = Array.from({ length: 4 }, (_, i) => ({
  id: 'wallpaper-' + i, type: 'image', url: '/wallpaper.svg?' + i
}));

async function checkAlbum(page, post, expectedWidth) {
  const strip = post.locator('.star-strip');
  await strip.scrollIntoViewIfNeeded();
  await strip.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await page.waitForFunction(node => node.scrollWidth > node.clientWidth, await strip.elementHandle());
  const { width, slides, gap } = await strip.evaluate(node => ({
    width: node.clientWidth,
    slides: Array.from(node.children, slide => [slide.clientWidth, slide.clientHeight]),
    gap: getComputedStyle(node).columnGap
  }));
  assert.equal(gap, '4px');
  assert.equal(await post.getByRole('button', { name: '查看更多' }).count(), 0);
  for (const [w, h] of slides) {
    assert.ok(Math.abs(w / h - 0.46) < 0.01, '竖图保留原始比例');
    if (expectedWidth) assert.ok(Math.abs(w / width - expectedWidth) < 0.01, '手机首屏露出第二张图片');
  }
  const last = strip.getByRole('button').last();
  await last.focus();
  await last.scrollIntoViewIfNeeded();
  await page.waitForFunction(node => node.scrollLeft + node.clientWidth >= node.scrollWidth - 1, await strip.elementHandle());
}

async function checkPhotoSave(page, post, mobile) {
  const thumbnail = post.locator('.star-photo img').first();
  await thumbnail.click();
  const viewer = page.getByRole('dialog', { name: '星河影像' });
  const photo = viewer.locator('.image-viewer-slide:not([aria-hidden]) img');
  const save = viewer.getByRole('button', { name: '保存图片' });
  await photo.waitFor();
  assert.ok(await photo.evaluate(img => img.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
  if (mobile) {
    // A touch should stay captured by the photo, not its gesture container.
    const session = await page.context().newCDPSession(page);
    const bounds = await photo.boundingBox();
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    await photo.evaluate(img => img.addEventListener('pointerdown', event => {
      img.dataset.pointerId = String(event.pointerId);
    }, { once: true }));
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    assert.ok(await photo.evaluate(img => img.hasPointerCapture(Number(img.dataset.pointerId))));
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 130, y }] });
    // Pause before lifting so Chromium does not treat the next tap as a fling cancellation.
    await page.waitForTimeout(250);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.keyboard.press('ArrowRight');
  }
  await viewer.locator('.image-viewer-slide:not([aria-hidden]) img[alt="photo-512.png"]').waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), mobile ? save.tap() : save.press('Enter')]);
  assert.equal(download.suggestedFilename(), 'photo-512.png');
  assert.equal(new URL(download.url()).pathname, '/icons/soul-512.png');
  assert.equal(await download.failure(), null);
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'hidden' });
}

async function checkActions(post) {
  const icons = post.locator('.moment-actions .moment-action > [data-ui-icon] svg');
  await icons.first().waitFor({ state: 'attached' });
  const sizes = await icons.evaluateAll(nodes => nodes.map(node => [node.clientWidth, node.clientHeight]));
  assert.deepEqual(sizes, Array(4).fill([20, 20]), '点赞、评论、引用和分享共用同一图标尺寸');
}

async function checkComposer(page, mobile) {
  const entry = page.locator('.moment-hero-actions');
  const prompt = entry.getByRole('button', { name: '写一条星语' });
  await prompt.waitFor();
  assert.equal(await entry.locator('button').count(), 1);
  await prompt.click({ position: { x: 4, y: 20 } });
  assert.equal(await prompt.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
  const composer = page.locator('.moment-composer');
  const field = composer.getByRole('textbox', { name: '星语内容' });
  const publish = composer.getByRole('button', { name: '发布', exact: true });
  await field.waitFor();
  assert.ok(await publish.isDisabled());
  assert.doesNotMatch(await composer.innerText(), /\/\s*\d+\s*[图字]/);
  if (mobile) {
    // Safari leaves a translucent accessory area below the shrinking visual viewport.
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { value: 420, configurable: true });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(() => document.querySelector('.moment-sheet')?.clientHeight === 420);
    await page.waitForFunction(() => document.querySelector('.moment-composer-tools').getBoundingClientRect().bottom <= 420);
    assert.ok(await page.evaluate(() => document.elementFromPoint(100, 495)?.classList.contains('ui-modal-mask')));
    await page.evaluate(() => {
      delete visualViewport.height;
      visualViewport.dispatchEvent(new Event('resize'));
    });
  }
  await composer.getByRole('button', { name: '选择位置' }).click();
  const place = page.getByRole('dialog', { name: '所在位置' });
  await place.waitFor();
  assert.doesNotMatch(await place.innerText(), /Photon|OpenStreetMap/);
  await place.getByRole('button', { name: '不显示位置' }).click();
  await place.waitFor({ state: 'hidden' });
  await field.fill('星'.repeat(100001));
  await composer.getByRole('alert').waitFor();
  assert.ok(await publish.isDisabled());
  await field.fill('星'.repeat(99999) + '🌠');
  await composer.getByRole('alert').waitFor({ state: 'hidden' });
  assert.ok(await publish.isEnabled());
  await composer.getByRole('button', { name: '取消' }).click();
  await composer.waitFor({ state: 'hidden' });
}

async function check(browser, viewport, colorScheme) {
  const page = await browser.newPage({ viewport, colorScheme, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/wallpaper.svg?*', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="1000"/>'
  }));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/user') return route.fulfill({ json: { profile: author } });
    if (path === '/api/moments') return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 12, hasMore: false } });
    if (path.endsWith('/comments')) return route.fulfill({ json: { items: [] } });
    if (path.endsWith('/like')) return route.fulfill({ json: { liked: true, likeCount: 1 } });
    const item = items.find(post => path === '/api/moments/' + post.id);
    return route.fulfill({ json: item ? { item } : {} });
  });

  await page.goto(origin + '/moments');
  const [first, second, short, album] = items.map(item => page.locator('#moment-' + item.id));
  const more = first.getByRole('button', { name: '查看更多' });
  const collapse = page.getByRole('button', { name: '收起', exact: true });
  const text = first.locator('.moment-card-text');
  await more.waitFor();
  await checkActions(first);
  await checkComposer(page, viewport.width < 768);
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
  await checkActions(page.locator('.moment-detail-post'));
  await page.goBack();
  await collapse.waitFor();
  await collapse.click();
  await more.waitFor();
  await checkAlbum(page, album, viewport.width < 768 ? 0.56 : null);
  await checkPhotoSave(page, short, viewport.width < 768);
  await short.locator('.moment-card-text p').click();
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
