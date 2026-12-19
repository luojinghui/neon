const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.FIREWORKS_QA_URL || 'http://localhost:3088';
const origin = base + '/games/fireworks';
const errors = [];
async function load(p, url) {
  p.setDefaultTimeout(12000);
  if (!p.listenerCount('pageerror')) {
    p.on('pageerror', (e) => {
      console.log('problem', e.message);
      errors.push(e.message);
    });
  }
  await p.goto(url, { timeout: 60000 });
  await p.waitForFunction(() => document.querySelector('canvas')?.width > 300);
}
function btn(p, name) {
  return p.getByRole('button', { name, exact: true });
}
function click(p, name) {
  return btn(p, name).click();
}
const sky = (p) => p.locator('main > canvas');
const timeline = (p) => p.getByLabel('播放进度', { exact: true });
async function waitForTime(p, at, timeout = 22000) {
  await p.waitForFunction((t) => Number(document.querySelector('[aria-label="播放进度"]')?.value) >= t, at, { timeout });
}
async function reveal(p, name) {
  if (!(await btn(p, name).isVisible())) await sky(p).click();
  await btn(p, name).waitFor();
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
    assert.equal(await p.getByRole('link', { name: '返回星游' }).getAttribute('href'), '/games?from=fireworks');
    assert.equal(await btn(p, '预览').count(), 0);
    assert.equal(await btn(p, '玫瑰粉').count(), 0);
    await click(p, '清屏');
    await btn(p, '创作').waitFor({ state: 'hidden' });
    await sky(p).tap();
    await btn(p, '创作').waitFor();
    await click(p, '开启声音');
    await sky(p).tap({ position: { x: 110, y: 150 } });
    await p.waitForFunction(() => window.soundStarts > 0);
    await click(p, '创作');
    await click(p, '预览');
    await click(p, '退出预览');
    await click(p, '创作');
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
    await p.getByRole('tab', { name: '纪念日' }).click();
    assert.equal(await p.getByLabel('想说的话').inputValue(), '岁岁年年，与你共度');
    await click(p, '玫瑰粉');
    await p.getByLabel('想说的话').fill('花'.repeat(25));
    assert.equal(await btn(p, '分享').isDisabled(), true);
    await p.getByLabel('想说的话').fill('👨‍👩‍👧‍👦'.repeat(24));
    assert.equal(await btn(p, '分享').isEnabled(), true);
    await p.getByLabel('想说的话').fill('生日快乐🎂❤️');
    assert.equal(await p.getByLabel('想说的话').inputValue(), '生日快乐🎂❤️');
    await click(p, '照片');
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
    const photos = p.getByLabel('添加照片', { exact: true });
    await photos.setInputFiles(files);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    const density = p.getByRole('slider', { name: '密度' });
    assert.equal(await density.inputValue(), '45');
    // Adding particles to this uniformly filled test image must raise its rendered brightness.
    const preview = p.getByRole('img', { name: '粒子预览 2' });
    const brightness = () => preview.evaluate(async (canvas) => {
      // Let the thumbnail redraw after React commits the new sample.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let light = 0;
      for (let i = 0; i < pixels.length; i += 4) light += pixels[i];
      return light;
    });
    const normal = await brightness();
    await density.fill('0');
    assert.ok((await brightness()) < normal);
    await density.fill('70');
    assert.ok((await brightness()) > normal);
    await click(p, '原图');
    await click(p, '粒子');
    await click(p, '照片 3');
    await click(p, '裁剪');
    await p.getByRole('slider', { name: '放大' }).fill('120');
    await p.getByLabel('拖动照片或用方向键调整位置').press('ArrowRight');
    await click(p, '应用');
    await click(p, '移除照片');
    await photos.setInputFiles(files[2]);
    await btn(p, '照片 3').waitFor();
    await click(p, '照片 2');
    assert.equal(await density.inputValue(), '70');
    await shot(p, 'photos');
    await click(p, '预览照片');
    await waitForTime(p, 21);
    assert.ok(Number(await timeline(p).inputValue()) < 27);
    await btn(p, '照片 2').waitFor();
    assert.equal(await density.inputValue(), '70');
    await click(p, '完成');
    await click(p, '声音');
    const starts = await p.evaluate(() => window.soundStarts);
    await click(p, '试听升空声');
    await p.waitForFunction((before) => window.soundStarts > before, starts);
    await p.getByRole('switch', { name: '祝福旁白' }).locator('..').click();
    await click(p, '完成');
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
        body.scrollHeight <= body.clientHeight || body.scrollTop > 0,
        body.scrollWidth <= body.clientWidth
      ];
    });
    assert.deepEqual(geometry, [0, 374, true, true]);
    await p.setViewportSize({ width: 390, height: 844 });
    await click(p, '声音');
    await p.getByLabel('本机音乐', { exact: true }).setInputFiles(pulseTrack());
    await p.getByRole('tab', { name: '本机原曲' }).waitFor();
    await click(p, '完成');
    await sheet.getByRole('button', { name: '预览', exact: true }).click();
    await p.waitForTimeout(700);
    await shot(p, 'preview');
    await click(p, '暂停');
    await p.waitForTimeout(300);
    const pausedSky = () => sky(p).evaluate((canvas) => canvas.toDataURL());
    const frozen = await pausedSky();
    await p.waitForTimeout(600);
    assert.ok(frozen === await pausedSky(), 'Pausing freezes water, sparks and quality');
    await timeline(p).fill('4');
    assert.equal(Number(await timeline(p).inputValue()), 4);
    await click(p, '继续');
    assert.equal(await timeline(p).getAttribute('max'), '60');
    for (const [at, name] of [
      [10.3, 'heart-preview'],
      [23.5, 'circle'],
      [36.7, 'star'],
      [47.5, 'letters'],
      [50.7, 'extended'],
      [57.3, 'willow']
    ]) {
      await waitForTime(p, at);
      await shot(p, name);
    }
    await btn(p, '再看一次').waitFor();
    await click(p, '返回编辑');
    await click(p, '照片');
    await btn(p, '照片 3').waitFor();
    await click(p, '完成');
    await click(p, '分享');
    await p.getByRole('img', { name: '分享轮廓 3' }).waitFor();
    assert.equal(await p.getByRole('img', { name: /分享轮廓/ }).count(), 3);
    await click(p, '生成链接');
    const url = await p.getByLabel('邀请链接').inputValue();
    const snapshot = await (
      await p.request.get(base + '/api/fireworks/' + new URL(url).searchParams.get('invite'))
    ).json();
    assert.equal(snapshot.show.outlines.length, 3);
    for (const points of snapshot.show.outlines) {
      assert.match(points, /^p1:[A-Za-z0-9+/]+$/);
      assert.equal((points.length - 3) % 4, 0);
      assert.ok((points.length - 3) / 4 <= 24576);
    }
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
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    await q.waitForTimeout(2100);
    const sounds = await q.evaluate(() => window.playedEffects);
    assert.ok(sounds.includes(3), 'filtered air noise played on launch');
    assert.ok(
      sounds.some((seconds) => seconds > 2 && seconds < 3),
      'field recording decoded and played'
    );
    await shot(q, 'shared');
    await q.mouse.move(440, 330);
    await q.mouse.down();
    await q.mouse.move(70, 65, { steps: 6 });
    await q.mouse.up();
    assert.equal(await btn(q, '暂停').isVisible(), false);
    await sky(q).click();
    assert.equal(await btn(q, '观赏设置').count(), 0);
    await click(q, '视角回正');
    await click(q, '暂停');
    await click(q, '继续');
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    await reveal(q, '退出全屏');
    await click(q, '退出全屏');
    await q.waitForFunction(() => !document.fullscreenElement);
    await q.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error('unsupported'));
    });
    await load(q, url);
    await click(q, '开始观看');
    await q.waitForFunction(() => window.playedEffects.length > 0);
    await btn(q, '暂停').waitFor({ state: 'hidden' });
    console.log('recipient fullscreen, auto-hide and fallback OK');
    await q.setViewportSize({ width: 360, height: 760 });
    await q.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: ({ files }) => files[0] instanceof File });
      Object.defineProperty(navigator, 'share', {
        value: async ({ files }) => { window.sharedVideo = files[0].name; }
      });
    });
    await reveal(q, '录制');
    await click(q, '录制');
    await btn(q, '结束录制').waitFor();
    assert.equal(await btn(q, '暂停').isVisible(), false);
    await q.waitForTimeout(2400);
    await click(q, '结束录制');
    await btn(q, '保存').waitFor();

    await q.waitForFunction(() => {
      const video = document.querySelector('video');
      return video?.videoWidth > 0 && video.videoHeight > 0;
    });
    await btn(q, '系统分享').waitFor();
    await q.waitForTimeout(400);
    await shot(q, 'recorded');
    const save = await btn(q, '保存').boundingBox();
    const share = await btn(q, '系统分享').boundingBox();
    assert.ok(save.x >= 0 && save.x + save.width <= share.x && share.x + share.width <= 360);
    await click(q, '系统分享');
    const [download] = await Promise.all([q.waitForEvent('download'), click(q, '保存')]);
    assert.equal(download.suggestedFilename(), await q.evaluate(() => window.sharedVideo));
    assert.match(download.suggestedFilename(), /\.(mp4|webm)$/i);
    assert.equal(await download.failure(), null);
    console.log('recipient recording and local download OK');
    await load(p, origin);
    await click(p, '创作');
    await click(p, '分享');
    await p.getByRole('switch', { name: /双人/ }).locator('..').click();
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
      await page.getByRole('button', { name: /^(?:全部)?静音$/ }).waitFor({ state: 'hidden' });
    }));
    await sky(q).click();
    await q.getByRole('button', { name: /^(?:全部)?静音$/ }).waitFor();
    assert.equal(await btn(q, '暂停').count(), 0);
    await load(p, origin);
    await click(p, '观赏设置');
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
    const frame = () => sky(q).evaluate((c) => c.toDataURL());
    const before = await frame();
    await q.waitForTimeout(450);
    assert.ok((await frame()) !== before, 'The sky stays animated when reduced motion is preferred');
    await click(q, '观赏设置');
    assert.equal(await q.getByRole('switch', { name: '静态观赏' }).count(), 0);
    assert.equal(await q.getByRole('switch', { name: '减少闪烁' }).isChecked(), true);
    await q.keyboard.press('Escape');
    await q.waitForTimeout(420);
    await sky(q).focus();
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
