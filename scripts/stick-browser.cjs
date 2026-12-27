const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const origin = process.env.VOYAGE_QA_URL || 'http://127.0.0.1:3146';
const path = origin + '/games/stick';

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      isMobile: true,
      hasTouch: true,
      colorScheme: 'dark',
      reducedMotion: 'reduce'
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const button = name => page.getByRole('button', { name, exact: true });
    const tap = name => button(name).tap();
    const chosen = async name => assert.equal(await button(name).getAttribute('aria-pressed'), 'true', name);
    let earned = false;
    // Keep browser test scores local. The two responses also exercise merging an existing player's rewards.
    await page.route('**/api/games/progress', route =>
      route.fulfill({
        json: {
          ranks: {},
          progress: {
            stick: earned ? { coins: 15, combo: 2, lights: { '00000000-0000-0000-0000-000000000000': 12 } } : {}
          }
        }
      })
    );
    await page.route('**/api/games/stick/leaderboard**', route =>
      route.fulfill({
        json: { gameId: 'stick', entries: [{ name: '星', userId: 'one', rank: 1, score: 5 }], me: null }
      })
    );
    async function visit(url = path) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.addStyleTag({ content: 'nextjs-portal{display:none !important}' });
      await page.locator('canvas').first().waitFor({ timeout: 60000 });
    }
    await visit();
    await tap('装扮');
    await tap('竹林团子，未解锁');
    await page.getByText('还差 15 星币').waitFor();
    assert.equal(await button('换上').count(), 0);
    await tap('足迹');
    await tap('尾焰');
    await tap('场景');
    await tap('青玉涟漪，未解锁');
    await page.getByText('再点亮 12 颗星').waitFor();
    await tap('暖橘星晨');
    await tap('柱子');
    await tap('冰晶');
    await tap('换上');
    await visit();
    await tap('装扮');
    await chosen('红巾旅人');
    await tap('场景');
    await chosen('暖橘星晨');
    await tap('柱子');
    await chosen('冰晶');
    await tap('足迹');
    await chosen('尾焰');
    await page.keyboard.press('Escape');
    await tap('排行');
    await page.getByRole('img', { name: '第 1 名' }).waitFor();
    await tap('关闭');
    // A full-length bridge misses the first landing and opens settlement.
    await page.locator('canvas').first().focus();
    await page.keyboard.down('Space');
    await page.waitForTimeout(1650);
    await page.keyboard.up('Space');
    await tap('战绩');
    const card = page.locator('dialog img');
    await card.waitFor();
    await page.addScriptTag({ path: require.resolve('jsqr') });
    const link = await card.evaluate(async img => {
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const c = canvas.getContext('2d');
      c.drawImage(img, 0, 0);
      return window.jsQR(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
    });
    assert.equal(new URL(link).pathname, '/games/stick');
    assert.match(new URL(link).search, /^\?bridge=\d+\.0\.0\.0\.0\.3$/);
    await visit(link);
    await tap('接受挑战');
    await tap('暂停游戏');
    await tap('回首页');
    await tap('好友挑战');
    await tap('同屏双人');
    await button('玩家一开始').waitFor();
    earned = true;
    await page.setViewportSize({ width: 752, height: 375 });
    await page.emulateMedia({ colorScheme: 'light' });
    await visit();
    await tap('装扮');
    await tap('竹林团子');
    await tap('场景');
    await tap('青玉涟漪');
    await tap('柱子');
    await tap('青玉');
    await tap('足迹');
    await tap('泡泡');
    await tap('换上');
    await tap('装扮');
    await chosen('竹林团子');
    await tap('场景');
    await chosen('青玉涟漪');
    await tap('柱子');
    await chosen('青玉');
    await tap('足迹');
    await chosen('泡泡');
    assert.deepEqual(errors, []);
    console.log('Stick game wardrobe, rewards, podium, QR challenge and mobile controls passed');
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
