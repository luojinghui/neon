const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const origin = process.env.VOYAGE_QA_URL || 'http://127.0.0.1:3146';
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  try {
    const page = await browser.newPage({ hasTouch: true, isMobile: true });
    page.setDefaultNavigationTimeout(120000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const games = ['toy-club', 'orbit', 'arena', 'blocks', 'meow', 'pool', 'stick'];
    for (const id of games) {
      for (const landscape of [false, true]) {
        await page.setViewportSize(landscape ? { width: 752, height: 375 } : { width: 375, height: 667 });
        await page.emulateMedia({ colorScheme: landscape ? 'light' : 'dark' });
        await page.goto(origin + '/games/' + id, { waitUntil: 'domcontentloaded' });
        const start = { 'toy-club': '开始比赛', orbit: '开始', arena: '开始行动', pool: '开始对局' }[id];
        if (id === 'arena' || id === 'orbit') await page.locator('canvas[width]').waitFor();
        if (start) await button(page, start).tap();
        else if (id === 'stick') await page.locator('canvas').waitFor();
        else if (id === 'blocks' || id === 'meow') await page.getByRole('grid').waitFor();
        else await page.locator('[data-console="' + id + '"]').waitFor();
        if (id === 'pool') await page.locator('canvas').first().waitFor();
        if (id === 'toy-club') {
          await page.locator('canvas').tap();
          await button(page, '暂停').tap();
          await button(page, '继续比赛').tap();
        } else if (id === 'arena') {
          await button(page, '冲刺闪避').tap();
        } else if (id === 'orbit') {
          await page.locator('canvas').tap();
        }
        if (process.env.GAME_SCREEN_DIR) {
          const path = require('node:path');
          require('node:fs').mkdirSync(process.env.GAME_SCREEN_DIR, { recursive: true });
          await page.screenshot({ path: path.join(process.env.GAME_SCREEN_DIR, id + (landscape ? '-landscape.png' : '-portrait.png')) });
        }
        const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
        assert.ok(overflow.every(px => px <= 1), id + ' overflows by ' + overflow);
      }
      console.log(id + ' passed');
    }
    assert.deepEqual(errors, []);
    console.log('Portrait and landscape game scenes and controls passed.');
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
