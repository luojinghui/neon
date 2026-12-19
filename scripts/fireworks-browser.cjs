const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.FIREWORKS_QA_URL || 'http://localhost:3088';
const origin = base + '/games/fireworks';
const errors = [];
async function load(p, url) {
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => {
    console.log('problem', e.message);
    errors.push(e.message);
  });
  await p.goto(url, { timeout: 60000 });
  await p.waitForFunction(() => document.querySelector('canvas')?.width > 300);
}
function btn(p, name) {
  return p.getByRole('button', { name, exact: true });
}
function click(p, name) {
  return btn(p, name).click();
}
const shot = async (p, name) => {
  if (process.env.FIREWORKS_SCREEN_DIR)
    await p.screenshot({ path: require('node:path').join(process.env.FIREWORKS_SCREEN_DIR, name + '.png') });
};
function pulseTrack() {
  const samples = 8000 * 20,
    data = Buffer.alloc(44 + samples * 4);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples * 4, 40);
  // A right-only track catches regressions to first-channel beat detection.
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.round(12000 * Math.sin(i * 0.24) * Math.exp(-(i % 4000) * 0.003)), 46 + i * 4);
  return { name: 'pulse.wav', mimeType: 'audio/wav', buffer: data };
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const q = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  try {
    await p.addInitScript(() => {
      window.soundStarts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.soundStarts++;
        return start.apply(this, args);
      };
    });
    await load(p, origin);
    await p.waitForTimeout(120);
    await shot(p, 'mobile');
    await p.mouse.move(125, 215);
    await p.mouse.down();
    await p.mouse.move(295, 540, { steps: 10 });
    await p.mouse.up();
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(() => window.soundStarts), 0);
    await shot(p, 'moved');
    await click(p, '观赏设置');
    assert.equal(await p.getByRole('switch', { name: '减少闪烁' }).isChecked(), true);
    assert.equal(await p.getByText('静态观赏').count(), 0);
    await click(p, '视角回正');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(420);
    const bar = p.locator('header.app-topbar');
    assert.equal(await bar.getByRole('link', { name: '返回星游' }).getAttribute('href'), '/games?from=fireworks');
    assert.equal(await bar.locator('.app-topbar-controls button').count(), 2);
    await btn(p, '更多').waitFor();
    const heading = bar.locator('.app-topbar-title span');
    await heading.evaluate((el) => { el.textContent = '测试较长的页面标题是否仍然居中'; });
    await btn(p, '观赏设置').waitFor({ state: 'hidden' });
    assert.equal(await bar.locator('.app-topbar-controls button').count(), 1);
    await click(p, '更多');
    await btn(p, '观赏设置').waitFor();
    await p.keyboard.press('Escape');
    await btn(p, '观赏设置').waitFor({ state: 'hidden' });
    await heading.evaluate((el) => { el.textContent = '花火'; });
    await bar.getByRole('button', { name: '观赏设置' }).waitFor();
    assert.equal(await p.locator('input[type=color]').count(), 0);
    assert.equal(await btn(p, '一起放').count(), 0);
    await click(p, '预览');
    await click(p, '退出预览');
    await click(p, '玫瑰粉');
    await p.locator('canvas').tap({ position: { x: 110, y: 150 } });
    await p.waitForFunction(() => window.soundStarts > 0);
    await click(p, '观赏设置');
    await p.getByRole('switch', { name: '烟花音效' }).locator('..').click();
    await p.keyboard.press('Escape');
    await p.waitForTimeout(420);
    await click(p, '制作');
    const sheet = p.locator('.ui-modal-wrap').filter({ has: p.getByLabel('想说的话') });
    assert.equal(
      await sheet.evaluate((e) => {
        e.scrollTop = 100;
        return e.scrollTop;
      }),
      0
    );
    await p.waitForTimeout(550);
    assert.equal(
      await sheet.evaluate((e) => e.querySelector('.ui-modal-container').getBoundingClientRect().bottom),
      844
    );
    assert.equal(await p.getByLabel('常用表情').count(), 0);
    await shot(p, 'editor');
    await p.getByLabel('想说的话').fill('花'.repeat(25));
    assert.equal(await btn(p, '分享').isDisabled(), true);
    await p.getByLabel('想说的话').fill('👨‍👩‍👧‍👦'.repeat(24));
    assert.equal(await btn(p, '分享').isEnabled(), true);
    await click(p, '纪念日');
    assert.equal(await p.getByLabel('想说的话').inputValue(), '岁岁年年，与你共度');
    await p.getByLabel('想说的话').fill('生日快乐🎂❤️');
    assert.equal(await p.getByLabel('想说的话').inputValue(), '生日快乐🎂❤️');
    await p.getByText('6 / 24', { exact: true }).waitFor();
    const png = await p.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      const c = canvas.getContext('2d');
      c.beginPath();
      for (let i = 0; i < 629; i++) {
        const a = i / 100;
        c.lineTo(
          100 + 80 * Math.sin(a) ** 3,
          95 - 5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
        );
      }
      c.fill();
      const encode = () => canvas.toDataURL().split(',')[1];
      const heart = encode();
      c.clearRect(0, 0, 200, 200);
      c.beginPath();
      c.arc(100, 100, 75, 0, 2 * Math.PI);
      c.fill();
      const circle = encode();
      c.clearRect(0, 0, 200, 200);
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2,
          r = i % 2 ? 38 : 92;
        c.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r);
      }
      c.fill();
      return [heart, circle, encode()];
    });
    const files = png.map((data, i) => ({
      name: i + '.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64')
    }));
    const photos = p.locator('input[type=file]').first();
    await photos.setInputFiles(files);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    await p.getByLabel('轮廓细节').fill('70');
    await click(p, '照片 3');
    await click(p, '移除照片');
    await photos.setInputFiles(files[2]);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    assert.equal(await p.getByLabel('轮廓细节').inputValue(), '70');
    await shot(p, 'photos');
    await click(p, '播放这一段');
    await p.waitForFunction(() => document.querySelector('progress')?.value >= 21);
    assert.ok(await p.locator('progress').evaluate((progress) => progress.value < 27));
    await btn(p, '照片 2').waitFor();
    assert.equal(await p.getByLabel('轮廓细节').inputValue(), '70');
    await p.getByRole('switch', { name: '祝福旁白' }).locator('..').click();
    await click(p, '播放祝福片段');
    await p.getByText('抬头，这一朵送给你。', { exact: true }).waitFor();
    await click(p, '返回编辑');
    await p.setViewportSize({ width: 320, height: 374 });
    await p.waitForTimeout(350);
    const geometry = await sheet.evaluate((e) => {
      const panel = e.querySelector('.ui-modal-container'),
        body = e.querySelector('.ui-modal-body');
      e.scrollTop = 100;
      body.scrollTop = 100;
      return [
        e.scrollTop,
        Math.round(panel.getBoundingClientRect().bottom),
        body.scrollTop > 0,
        body.scrollWidth <= body.clientWidth
      ];
    });
    assert.deepEqual(geometry, [0, 374, true, true]);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator('input[type=file]').last().setInputFiles(pulseTrack());
    await p.getByText('试听').waitFor();
    await sheet.getByRole('button', { name: '预览', exact: true }).click();
    await p.waitForTimeout(700);
    await shot(p, 'preview');
    await click(p, '暂停');
    await p.waitForTimeout(300);
    const pausedSky = () => p.locator('main > canvas').evaluate((canvas) => canvas.toDataURL());
    const frozen = await pausedSky();
    await p.waitForTimeout(600);
    assert.ok(frozen === await pausedSky(), 'Pausing freezes water, sparks and quality');
    await click(p, '继续');
    assert.equal(await p.locator('progress').getAttribute('max'), '60');
    for (const [at, name] of [
      [10.3, 'heart-preview'],
      [23.5, 'circle'],
      [36.7, 'star'],
      [47.5, 'letters'],
      [50.7, 'extended'],
      [57.3, 'willow']
    ]) {
      await p.waitForFunction((t) => document.querySelector('progress')?.value > t, at, { timeout: 22000 });
      await shot(p, name);
    }
    await btn(p, '再看一次').waitFor();
    await click(p, '返回编辑');
    await btn(p, '照片 3').waitFor();
    await click(p, '分享');
    await p.getByRole('img', { name: '分享轮廓 3' }).waitFor();
    assert.equal(await p.getByRole('img', { name: /分享轮廓/ }).count(), 3);
    await click(p, '生成链接');
    const url = await p.getByLabel('邀请链接').inputValue();
    const snapshot = await (
      await p.request.get(base + '/api/fireworks/' + new URL(url).searchParams.get('invite'))
    ).json();
    assert.equal(snapshot.show.outlines.length, 3);
    assert.equal(snapshot.show.theme, 'anniversary');
    assert.equal(snapshot.show.voice, true);
    assert.ok(snapshot.show.beats.at(-1) > 58);
    assert.equal(snapshot.show.text, '生日快乐🎂❤️');
    assert.equal(await btn(p, '复制').innerText(), '');
    console.log('60s, three photos, emoji, preview, share OK');
    // Check decoded, actually scheduled sounds rather than just asset URLs.
    await q.addInitScript(() => {
      window.playedEffects = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer) window.playedEffects.push(this.buffer.duration);
        return start.apply(this, args);
      };
    });
    await load(q, url);
    assert.deepEqual(await q.evaluate(() => window.playedEffects), []);
    await shot(q, 'cover');
    await click(q, '开始观看');
    await q.waitForFunction(() => !!document.fullscreenElement);
    assert.equal(await q.locator('header,progress,button:visible').count(), 0);
    await q.waitForTimeout(2100);
    const sounds = await q.evaluate(() => window.playedEffects);
    assert.ok(
      sounds.some((seconds) => seconds > 0.8 && seconds < 1),
      'launch sound decoded and played'
    );
    assert.ok(
      sounds.some((seconds) => seconds > 2 && seconds < 3),
      'field recording decoded and played'
    );
    await shot(q, 'shared');
    await q.mouse.move(440, 330);
    await q.mouse.down();
    await q.mouse.move(70, 65, { steps: 6 });
    await q.mouse.up();
    assert.equal(await q.locator('button:visible').count(), 0);
    await q.locator('canvas').click();
    assert.equal(await btn(q, '观赏设置').count(), 0);
    await click(q, '视角回正');
    await click(q, '暂停');
    await click(q, '继续');
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    await q.locator('canvas').click();
    await click(q, '退出全屏');
    await q.waitForFunction(() => !document.fullscreenElement);
    await q.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error('unsupported'));
    });
    await load(q, url);
    await click(q, '开始观看');
    await q.waitForFunction(() => window.playedEffects.length > 0);
    assert.equal(await q.locator('header,progress,button:visible').count(), 0);
    console.log('recipient fullscreen, auto-hide and fallback OK');
    await load(p, origin);
    await click(p, '制作');
    await click(p, '分享');
    await p.getByRole('switch', { name: '双人同步观看' }).locator('..').click();
    await click(p, '生成链接');
    const room = await p.getByLabel('邀请链接').inputValue();
    await click(p, '等待对方');
    await btn(p, '开始').waitFor();
    await shot(p, 'waiting');
    assert(await btn(p, '开始').isDisabled());
    await q.setViewportSize({ width: 752, height: 375 });
    await load(q, room);
    await click(q, '一起看');
    await q.getByText('等待对方开场').waitFor();
    await click(p, '开始');
    await Promise.all([p, q].map(async (page) => {
      await page.getByText('2', { exact: true }).waitFor();
      await page.waitForTimeout(2500);
      assert.equal(await page.locator('header,progress,button:visible').count(), 0);
    }));
    await q.locator('canvas').click();
    await btn(q, '全部静音').waitFor();
    assert.equal(await btn(q, '暂停').count(), 0);
    await load(p, origin);
    await click(p, '更多');
    await click(p, '分享记录');
    await btn(p, '删除分享记录').first().click();
    await click(p, '取消');
    await btn(p, '确认删除').waitFor({ state: 'hidden' });
    assert.equal(await btn(p, '删除分享记录').count(), 2);
    await btn(p, '删除分享记录').first().click();
    await click(p, '确认删除');
    await q.getByText('邀请已撤销').waitFor();
    console.log('paired viewing OK');
    await btn(p, '确认删除').waitFor({ state: 'hidden' });
    await click(p, '删除分享记录');
    await click(p, '确认删除');
    await p.getByText('暂无有效链接').waitFor();
    await load(q, url);
    await q.getByText('链接已过期或被撤销').waitFor();
    console.log('revoked ok');
    await q.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await q.setViewportSize({ width: 752, height: 375 });
    await load(q, origin);
    const frame = () => q.locator('canvas').evaluate((c) => c.toDataURL());
    const before = await frame();
    await q.waitForTimeout(450);
    assert.ok((await frame()) !== before, 'The sky stays animated when reduced motion is preferred');
    await click(q, '观赏设置');
    assert.equal(await q.getByRole('switch', { name: '静态观赏' }).count(), 0);
    assert.equal(await q.getByRole('switch', { name: '减少闪烁' }).isChecked(), true);
    await q.keyboard.press('Escape');
    await q.waitForTimeout(420);
    await q.locator('canvas').focus();
    await q.keyboard.press('ArrowLeft');
    assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('reduced motion and landscape OK');
  } catch (e) {
    console.error(e);
    console.log(await p.locator('body').innerText(), await q.locator('body').innerText());
    await shot(p, 'err');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
