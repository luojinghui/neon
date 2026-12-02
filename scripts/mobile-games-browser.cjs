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
    const games = ['sling', 'rally', 'rover', 'nightbus', 'downhill', 'toy-club', 'orbit', 'arena', 'beacon', 'harbor', 'repair', 'radio', 'blocks', 'meow', 'pool', 'stick'];
    for (const id of games) {
      for (const landscape of [false, true]) {
        await page.setViewportSize(landscape ? { width: 752, height: 375 } : { width: 375, height: 667 });
        await page.emulateMedia({ colorScheme: landscape ? 'light' : 'dark' });
        await page.goto(origin + '/games/' + id, { waitUntil: 'domcontentloaded' });
        const start = { downhill: '出发', 'toy-club': '开始比赛', orbit: '开始', arena: '开始行动', pool: '开始对局',
          sling: '开始游戏', rally: '开始游戏', rover: '开始游戏', nightbus: '开始游戏' }[id];
        if (id === 'arena' || id === 'orbit') await page.locator('canvas[width]').waitFor();
        if (start) await button(page, start).tap();
        else if (id === 'stick') await page.locator('canvas').waitFor();
        else if (id === 'blocks' || id === 'meow') await page.getByRole('grid').waitFor();
        else await page.locator('[data-console="' + id + '"]').waitFor();
        if (id === 'pool') await page.locator('canvas').first().waitFor();
        if (id === 'rally') await button(page, '接单发车').tap();
        if (id === 'sling' || id === 'rally') {
          const pedal = button(page, id === 'sling' ? '按住赛道挂索，松开出弯' : '按住赛道加速，松开减速');
          await pedal.tap();
          await pedal.focus();
          await page.keyboard.down('Space');
          await page.waitForFunction(() => !!document.querySelector('button[data-ui-surface][aria-pressed="true"]'));
          await page.keyboard.up('Space');
          await page.waitForFunction(() => !!document.querySelector('button[data-ui-surface][aria-pressed="false"]'));
        } else if (id === 'rover') {
          const area = button(page, '轻点车旁、滑动地毯或用方向键开车');
          const box = await area.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
          const turned = await page.locator('svg[data-turned]').count();
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + (turned ? 0 : 40), y - (turned ? 40 : 0));
          await page.mouse.up();
          await button(page, '撤一步').tap();
          assert.ok(await button(page, '撤一步').isDisabled());
        } else if (id === 'nightbus') {
          await button(page, '接上灯笼水母').tap();
          await button(page, '驶向蘑菇集市').tap();
          await button(page, '接上蒲公英怪').waitFor();
        } else if (id === 'downhill' || id === 'toy-club') {
          await page.locator('canvas').tap();
          await button(page, '暂停').tap();
          await button(page, id === 'downhill' ? '继续骑行' : '继续比赛').tap();
        } else if (id === 'arena') {
          await button(page, '冲刺闪避').tap();
        } else if (id === 'orbit') {
          await page.locator('canvas').tap();
        } else if (id === 'beacon') {
          await button(page, '选择 2 号灯座').tap();
          await button(page, '霜环').tap();
          await button(page, '迎接第 1 波').tap();
          await button(page, '暂停').tap();
          await button(page, '继续').tap();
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
