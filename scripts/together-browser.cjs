const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const button = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => button(p, name).click();
const download = async (p, name) => {
  const [item] = await Promise.all([p.waitForEvent('download'), click(p, name)]);
  return fs.readFileSync(await item.path());
};
module.exports = async function together(a, joinMobile, output, wait) {
  a.setDefaultTimeout(12000);
  const tab = (p, name) => p.getByRole('tab', { name, exact: true });
  const media = (p) => p.locator('input[aria-label="选择本地媒体"]');
  const shot = (p, name) => p.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
  const insideViewport = async (el) =>
    el.evaluate((node) => {
      const r = node.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    });
  // The server enforces a two-second cooldown between invitations from the same socket.
  let nextInvite = 0;
  const invite = async () => {
    await wait(() => Date.now() >= nextInvite, 'invitation cooldown');
    await click(a, '发送邀请');
    nextInvite = Date.now() + 2100;
  };
  const fullScreen = async (p) =>
    wait(
      () =>
        p
          .locator('.ui-modal[aria-modal=true]:visible')
          .first()
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            return (
              Math.abs(r.x) < 1 &&
              Math.abs(r.y) < 1 &&
              Math.abs(r.width - innerWidth) < 1 &&
              Math.abs(r.height - innerHeight) < 1
            );
          }),
      'together covers the chat viewport'
    );
  await click(a, '一起');
  await fullScreen(a);
  await a.getByText('等对方打开这段聊天').waitFor();
  await shot(a, 'launcher-alone');
  const [picker] = await Promise.all([a.waitForEvent('filechooser'), click(a, '选择视频')]);
  await picker.setFiles({ name: '空文件.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) });
  await a.getByText('文件为空，请重新选择').waitFor();
  // A sparse file exercises the size limit without transferring a large buffer through Playwright.
  const oversized = path.join(output, 'too-large.mp4');
  fs.writeFileSync(oversized, '');
  try {
    fs.truncateSync(oversized, 256 * 1024 * 1024 + 1);
    await media(a).setInputFiles(oversized);
    await a.getByText('超过 256 MB，请选择更小的文件').waitFor();
  } finally {
    fs.unlinkSync(oversized);
  }
  await media(a).setInputFiles({ name: '旅行.mp4', mimeType: 'application/octet-stream', buffer: Buffer.alloc(64) });
  await a.getByText('旅行.mp4').waitFor();
  assert.equal(await button(a, '发送邀请').count(), 0);
  const b = await joinMobile();
  b.setDefaultTimeout(12000);
  await button(a, '发送邀请').waitFor();
  assert(await button(a, '发送邀请').isEnabled());
  await invite();
  await button(b, '接受并同步').waitFor();
  await fullScreen(b);
  await shot(b, 'invite-mobile');
  await click(a, '取消邀请');
  await button(b, '接受并同步').waitFor({ state: 'detached' });
  console.log('PASS file before guest joins, live presence, invite and cancel');

  // Real touch scrolling in a short webview must reach the last game without moving the header.
  await b.setViewportSize({ width: 360, height: 420 });
  const rootScroll = () => b.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
  assert.equal(await rootScroll(), 'none');
  await button(b, '星游').tap();
  const body = b.locator('.ui-modal-body');
  await body.waitFor();
  await button(b, '霓虹特工').waitFor();
  await shot(b, 'games-start');
  const box = await body.boundingBox();
  const touch = await b.context().newCDPSession(b);
  const swipe = async (type, y) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + 50, y: box.y + y }]
    });
  assert(await body.evaluate(el => el.scrollHeight > el.clientHeight));
  await swipe('touchStart', box.height - 16);
  for (let y = box.height - 32; y > 8; y -= 16) await swipe('touchMove', y);
  await swipe('touchEnd', 0);
  await wait(
    () => body.evaluate((el) => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 2),
    'game list swipe reaches bottom'
  );
  assert(await insideViewport(tab(b, '星游')));
  await shot(b, 'games-end');
  await swipe('touchStart', 16);
  for (let y = 32; y < box.height - 8; y += 16) await swipe('touchMove', y);
  await swipe('touchEnd', 0);
  await wait(() => body.evaluate(el => el.scrollTop < 2), 'game list swipe returns to top');
  assert(await insideViewport(button(b, '中式八球')));
  await tab(b, '一起玩').tap();
  await b.getByRole('group', { name: '一起玩' }).waitFor();
  await click(b, '关闭弹窗');
  await body.waitFor({ state: 'detached' });
  assert.equal(await rootScroll(), 'none');
  await touch.detach();
  console.log('PASS short-screen game sheet swipe, pinned tabs and category change');

  const png = Buffer.from(
    await a.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 800;
      c.height = 500;
      const g = c.getContext('2d'),
        sky = g.createLinearGradient(0, 0, 0, 500);
      sky.addColorStop(0, '#245780');
      sky.addColorStop(0.66, '#f9bc91');
      sky.addColorStop(0.67, '#518d97');
      sky.addColorStop(1, '#255661');
      g.fillStyle = sky;
      g.fillRect(0, 0, 800, 500);
      g.fillStyle = '#ffedb7';
      g.beginPath();
      g.arc(510, 255, 51, 0, Math.PI * 2);
      g.fill();
      return c.toDataURL().split(',')[1];
    }),
    'base64'
  );
  const end = async () => {
    await click(a, '结束活动');
    await click(a, '确认结束');
    for (const p of [a,b]) {
      await p.getByLabel('输入消息',{exact:true}).waitFor();
      await button(p,'结束活动').waitFor({state:'detached'});
      assert.equal(await button(p,'导出票根').count(),0);
      assert.equal(await p.evaluate(()=>localStorage.getItem('neon.together.tickets.v1')), null);
    }
  };
  const start = async (filelist) => {
    await click(a, '一起');
    if (filelist) {
      if (filelist[0].mimeType.startsWith('audio/')) await tab(a, '音乐').click();
      if (filelist.length > 1) await tab(a, '相册').click();
      await a.locator('input[aria-label="选择本地媒体"]').setInputFiles(filelist);
    } else {
      await tab(a, '音乐').click();
      await click(a, '贝多芬');
      await a
        .getByText(/Ludwig van Beethoven/)
        .first()
        .waitFor();
      const listen = a.getByRole('button', { name: /^试听 Ludwig van Beethoven/ }).first();
      await listen.waitFor();
      assert.equal(await button(a, '发送邀请').count(), 0);
      await listen.click();
      await button(a, '暂停试听').waitFor();
      await wait(
        () => a.getByRole('slider', { name: '试听进度' }).evaluate((el) => el.valueAsNumber > 0),
        'local preview playing'
      );
      await click(a, '暂停试听');
      await button(a, '继续试听').waitFor();
      assert.equal(await button(b, '加入一起听').count(), 0);
      await click(a, '关闭试听');
      assert.equal(await button(a, '发送邀请').count(), 0);
      await listen.click();
      await button(a, '暂停试听').waitFor();
    }
    await button(a, '发送邀请').waitFor();
    await shot(a, filelist ? (filelist.length > 1 ? 'choose-album' : 'choose-video') : 'choose-song');
    await invite();
    await click(b, filelist ? '接受并同步' : '加入一起听');
    await wait(
      async () => (await button(b, '标记').count()) && (await button(b, '标记').isEnabled()),
      'transferred and ready',
      16000
    );
  };
  const paint = async () => {
    await click(b, '画线');
    await shot(b, 'paint-mobile');
    const svg = b.locator('svg[data-drawing=true]');
    const box = await svg.boundingBox();
    await b.mouse.move(box.x + box.width * 0.53, box.y + box.height * 0.4);
    await b.mouse.down();
    await b.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.69, { steps: 10 });
    await b.mouse.up();
    await a.locator('polyline[vector-effect]').first().waitFor();
    assert((await download(b, '存画面')).length > 800);
    await click(b, '撤销');
    await wait(async () => (await a.locator('polyline[vector-effect]').count()) === 0, 'stroke undone');
  };
  const files = ['海边.png', '晚霞.png'].map((name, i) => ({
    name,
    mimeType: 'image/png',
    buffer: i ? png : Buffer.concat([png, Buffer.alloc(1100000)])
  }));
  await b.evaluate(() => {
    document.documentElement.classList.remove('light');
    document.documentElement.classList.add('dark');
  });
  await click(b, '一起');
  await shot(b, 'mobile-launch');
  await tab(b, '视频').focus();
  await b.keyboard.press('ArrowRight');
  await media(b).setInputFiles(Array.from({ length: 12 }, (_, i) => ({ ...files[1], name: '相册' + i + '.png' })));
  await button(b, '发送邀请').waitFor();
  assert(await insideViewport(button(b, '发送邀请')));
  await click(b, '前移 相册11.png');
  assert.equal(await b.locator('ol img').nth(10).getAttribute('alt'), '相册11.png');
  await button(b, '移除 相册11.png').scrollIntoViewIfNeeded();
  assert(await insideViewport(button(b, '发送邀请')));
  await shot(b, 'mobile-album');
  await b.keyboard.press('Escape');
  await b.setViewportSize({ width: 390, height: 844 });
  await click(b, '一起');
  await fullScreen(b);
  await shot(b, 'mobile-dark');
  await click(b, '关闭弹窗');
  await start(files);
  const sockets = await b.evaluate(() => { window.__im.at(-1).close(); return window.__im.length; });
  await wait(() => b.evaluate(n => window.__im.length > n && window.__im.at(-1).readyState === 1, sockets), 'activity socket recovered');
  await wait(() => b.getByText('已恢复', {exact: true}).count(), 'activity recovered');
  assert.equal(await b.evaluate(() => window.__peers.length), 1);
  console.log('PASS activity survives mobile signaling loss with the same data channel');
  await fullScreen(a);
  await fullScreen(b);
  await click(b, '专注模式');
  assert.equal(await button(b, '标记').count(), 0);
  await b.keyboard.press('Escape');
  await button(b, '标记').waitFor();
  await click(b, '收起活动');
  await click(b, '返回一起看相册');
  await fullScreen(b);
  await b.setViewportSize({ width: 740, height: 360 });
  await fullScreen(b);
  await shot(b, 'landscape');
  assert(await insideViewport(button(b, '标记')));
  assert(await insideViewport(button(b, '下一张')));
  await b.setViewportSize({ width: 390, height: 844 });
  await fullScreen(b);
  await b
    .getByText(process.env.TOGETHER_LOCAL_RELAY ? /^中继$/ : /^直连$/)
    .first()
    .waitFor();
  assert.deepEqual(await download(b, '存原件'), files[0].buffer);
  await click(a, '下一张');
  await wait(() => button(b, '下一张').isDisabled(), 'shared photo');
  await click(b, '自由浏览');
  await click(b, '上一张');
  assert(await button(a, '下一张').isDisabled());
  await click(b, '返回同步');
  await paint();
  await click(a, '标记');
  await click(b, '❤️');
  await click(a, '开麦');
  await button(a, '关麦').waitFor();
  await click(a, '关麦');
  await a.screenshot({ path: path.join(output, 'album.png') });
  await b.screenshot({ path: path.join(output, 'album-mobile.png') });
  await end();
  console.log('PASS pair, multi-block photo transfer, download, page, annotation, export, microphone, tickets');
  const video = Buffer.from(
    await a.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 300;
      const stream = canvas.captureStream(12);
      const ctx = canvas.getContext('2d');
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.start();
      for (let i = 0; i < 38; i++) {
        ctx.fillStyle = 'teal';
        ctx.fillRect(0, 0, 480, 300);
        ctx.fillStyle = 'white';
        ctx.fillRect(i * 10, 80, 50, 50);
        await new Promise((r) => setTimeout(r, 85));
      }
      await new Promise((r) => {
        recorder.onstop = r;
        recorder.stop();
      });
      stream.getTracks().forEach((t) => t.stop());
      return await new Promise((r) => {
        const reader = new FileReader();
        reader.onload = () => r(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(chunks));
      });
    }),
    'base64'
  );
  await start([{ name: '旅行.webm', mimeType: 'video/webm', buffer: video }]);
  await shot(a, 'video');
  const sessionVideo = await b.locator('video').elementHandle();
  await b.keyboard.press('Escape');
  await click(b, '返回一起看视频');
  await fullScreen(b);
  assert(
    await sessionVideo.evaluate((el) => el === document.querySelector('video')),
    'minimize preserves the media element'
  );
  await click(a, '同步播放');
  const playing = (p) =>
    p
      .locator('video')
      .first()
      .evaluate((el) => el.currentTime > 0.25 && !el.paused);
  await wait(async () => (await playing(a)) && (await playing(b)), 'playing video');
  await click(b, '同步暂停');
  await wait(
    () =>
      a
        .locator('video')
        .first()
        .evaluate((el) => el.paused),
    'remote pause'
  );
  await paint();
  await end();
  console.log('PASS local video play, pause and synchronized pen');
  // Multi-block H.264/AAC, including a temporary stall on the other device.
  const mp4 = fs.readFileSync(path.join(__dirname, '../public/virtual/assets/video1.mp4'));
  await start([{ name: '短片.mp4', mimeType: 'video/mp4', buffer: mp4 }]);
  await click(a, '同步播放');
  await wait(async () => (await playing(a)) && (await playing(b)), 'both playing MP4');
  await b.locator('video').dispatchEvent('waiting');
  await wait(async () => (await Promise.all([a, b].map(p =>
    p.locator('video').evaluate(el => !el.paused && el.currentTime > 1 && el.videoWidth > 0)
  ))).every(Boolean), 'buffering does not pause both players', 5000);
  await click(b, '同步暂停');
  await end();
  console.log('PASS MP4 with audio continues after waiting');

  // Browser playback fixture keeps the network-independent test deterministic.
  const wav = Buffer.alloc(44 + 160000);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  if (process.env.NEXT_PUBLIC_TOGETHER_ONLINE_MUSIC !== 'true') {
    await start([{ name: '音乐.wav', mimeType: 'audio/wav', buffer: wav }]);
    await click(b, '同步播放');
    for (const p of [a, b]) {
      await wait(() => p.locator('audio[src]').evaluate(el => !el.paused && el.currentTime > 0.2), 'local audio');
    }
    assert.deepEqual(await download(b, '存原件'), wav);
    await end();
    console.log('PASS local music transfer and playback');
    return;
  }
  for (const p of [a, b])
    await p.route('https://archive.org/download/**', (r) =>
      r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'audio/wav', body: wav })
    );
  await start(null);
  await click(b, '同步播放');
  await wait(() => a.locator('audio[src]').evaluate((el) => el.currentTime > 0.2), 'remote music playback');
  assert.deepEqual(await download(a, '下载'), wav);
  await click(b, '点歌 · 1');
  await button(b, '加入').first().click();
  await button(a, '点歌 · 2').waitFor();
  await a.screenshot({ path: path.join(output, 'music.png') });
  await b.screenshot({ path: path.join(output, 'music-mobile.png') });
  console.log('PASS music search, independent playback, shared queue');
};
