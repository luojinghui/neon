// Run after pnpm build. Requires Playwright (or PLAYWRIGHT_MODULE_PATH).
// Uses isolated temporary server data and synthetic browser devices, never real capture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

async function waitFor(check, label, timeout = 30000) {
  const until = Date.now() + timeout;
  let last;
  while (Date.now() < until) {
    try { const value = await check(); if (value) return value; } catch (error) { last = error; }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out: ${label}${last ? `: ${last.message}` : ''}`);
}

(async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-webrtc-browser-'));
  const output = path.resolve(process.env.WEBRTC_QA_OUTPUT || '.cache/webrtc-qa'); fs.mkdirSync(output, { recursive: true });
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port; await new Promise((resolve) => probe.close(resolve));
  const url = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['src/server.js'], {
    cwd: path.resolve(__dirname, '..'), windowsHide: true,
    env: { ...process.env, NODE_ENV: 'production', APP_PORT: String(port), APP_HOST: '127.0.0.1',
      SOUL_CHAT_DATA_FILE: path.join(directory, 'chat.json'), USER_PROFILE_DATA_FILE: path.join(directory, 'profiles.json'),
      DOODLE_REVIEW_DATA_FILE: path.join(directory, 'reviews.json'), DOODLE_SHARE_DATA_FILE: path.join(directory, 'shares.json'),
      MOMENT_DATA_FILE: path.join(directory, 'moments.json'), DOODLE_REVIEW_UPLOAD_DIRECTORY: path.join(directory, 'review-media'),
      DOODLE_UPLOAD_DIRECTORY: path.join(directory, 'doodles'), MOMENT_UPLOAD_DIRECTORY: path.join(directory, 'moments'),
      WEBRTC_STUN_URLS: ' ', WEBRTC_TURN_URLS: '', WEBRTC_TURN_SECRET: '', WEBRTC_RELAY_ONLY: 'false',
      ...(process.env.TOGETHER_LOCAL_RELAY ? {WEBRTC_TURN_URLS: 'turn:127.0.0.1:34790?transport=tcp,turn:127.0.0.1:34790', WEBRTC_TURN_SECRET: process.env.TOGETHER_LOCAL_RELAY, WEBRTC_RELAY_ONLY: 'true'} : {}) }
  });
  let logs = ''; server.stdout.on('data', (data) => { logs += data; }); server.stderr.on('data', (data) => { logs += data; });
  let browser;
  const pages = [];
  const errors = [];
  try {
    await waitFor(async () => (await fetch(`${url}/healthz`)).ok, 'test server');
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}), args: ['--allow-loopback-in-peer-connection', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
    async function participant(mobile = false, permissions = true) {
      const context = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' } : { viewport: { width: 1280, height: 900 } });
      if (permissions) await context.grantPermissions(['microphone', 'camera'], { origin: url });
      const page = await context.newPage(); pages.push(page);
      page.on('pageerror', (error) => errors.push(error.message));
      const portrait = process.env.WEBRTC_EFFECTS_TEST_IMAGE ? `data:image/jpeg;base64,${fs.readFileSync(process.env.WEBRTC_EFFECTS_TEST_IMAGE).toString('base64')}` : null;
      await page.addInitScript(({ portrait, permissions }) => {
        window.__captures = []; window.__tracks = []; window.__peers = []; window.__canvasTracks = []; window.__microphones = [];
        window.__screenTracks = [];
        window.__im = [];
        window.WebSocket = class extends WebSocket {
          constructor(...args) {
            super(...args);
            if (new URL(this.url).pathname === '/im/') window.__im.push(this);
          }
        };
        if (!permissions) {
          const query = navigator.permissions.query.bind(navigator.permissions);
          navigator.permissions.query = descriptor => ['microphone', 'camera'].includes(descriptor.name) ? Promise.resolve({ state: 'prompt' }) : query(descriptor);
        }
        navigator.mediaDevices.getDisplayMedia = async () => {
          const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
          const paint = () => { const ctx = canvas.getContext('2d'); ctx.fillStyle = '#eb7042'; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = '#fff'; ctx.font = '40px sans-serif'; ctx.fillText('Shared screen', 60, 100); };
          paint(); const stream = canvas.captureStream(15), track = stream.getVideoTracks()[0], timer = setInterval(paint, 60);
          const stop = track.stop.bind(track); track.stop = () => { clearInterval(timer); stop(); };
          window.__screenTracks.push(track); return stream;
        };
        const capture = HTMLCanvasElement.prototype.captureStream;
        HTMLCanvasElement.prototype.captureStream = function (...args) { const stream = capture.apply(this, args); window.__canvasTracks.push(...stream.getTracks()); return stream; };
        const acquire = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          window.__captures.push(constraints);
          const stream = await acquire(constraints);
          if (constraints.audio) {
            stream.getAudioTracks().forEach(track => { track.stop(); stream.removeTrack(track); });
            const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain(), destination = context.createMediaStreamDestination();
            gain.gain.value = 0; oscillator.connect(gain); gain.connect(destination); oscillator.start(); await context.resume();
            const track = destination.stream.getAudioTracks()[0];
            const stop = track.stop.bind(track); track.stop = () => { stop(); oscillator.stop(); void context.close(); };
            window.__microphones.push({ context, gain }); stream.addTrack(track);
          }
          if (constraints.video && portrait) {
            stream.getVideoTracks().forEach(track => { track.stop(); stream.removeTrack(track); });
            const photo = new Image(); photo.src = portrait; await photo.decode();
            const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
            const draw = () => canvas.getContext('2d').drawImage(photo, 0, 0, photo.width, photo.width * .75, 0, 0, 640, 480);
            draw(); const track = canvas.captureStream(24).getVideoTracks()[0]; const timer = setInterval(draw, 1000 / 24);
            const stop = track.stop.bind(track); track.stop = () => { clearInterval(timer); stop(); };
            stream.addTrack(track);
          }
          window.__tracks.push(...stream.getTracks()); return stream;
        };
        const Original = window.RTCPeerConnection;
        window.RTCPeerConnection = class extends Original {
          constructor(configuration) { super(configuration); this.trace = []; window.__peers.push(this); this.addEventListener('icecandidate', ({ candidate }) => { this.trace.push({ event: 'local-candidate', candidate: candidate?.toJSON() }); }); }
          async setLocalDescription(...args) { await super.setLocalDescription(...args); this.trace.push({ event: 'local-description', description: this.localDescription?.toJSON() }); }
          async setRemoteDescription(description) { this.trace.push({ event: 'remote-description', description }); return super.setRemoteDescription(description); }
          async addIceCandidate(candidate) { this.trace.push({ event: 'remote-candidate', candidate }); return super.addIceCandidate(candidate); }
        };
      }, { portrait, permissions });
      await page.goto(`${url}/soul/soul-harbor`);
      await page.getByRole('dialog').getByText('加入群组', { exact: true }).click();
      await waitFor(() => page.getByRole('button', { name: '语音通话', exact: true }).isEnabled(), 'room join');
      assert.equal(await page.evaluate(() => window.__captures.length), 0, 'room arrival must not capture devices');
      return page;
    }
    if (process.env.WEBRTC_TOGETHER_ONLY) {
      const desktop = await participant();
      const mobile = await participant(true);
      for (const page of [desktop, mobile]) assert.equal(await page.getByRole('button',{name:'一起',exact:true}).count(),0);
      const userId = await mobile.evaluate(() => JSON.parse(localStorage.getItem('neon:browser-identity:v1')).userId);
      await desktop.goto(url + '/profile/' + userId);
      await desktop.locator('button[aria-label$="发私信"]').click();
      await desktop.getByRole('button',{name:'一起',exact:true}).waitFor();
      await require('./together-browser.cjs')(desktop, async () => {
        await mobile.goto(desktop.url());
        await mobile.getByRole('button',{name:'一起',exact:true}).waitFor();
        return mobile;
      }, output, waitFor);
      assert.deepEqual(errors, []); return;
    }
    if (process.env.WEBRTC_CLIPBOARD_ONLY) {
      await require('./clipboard-browser.cjs')(await participant(), url, output);
      assert.deepEqual(errors, []); return;
    }
    if (process.env.WEBRTC_EXPERIENCE_ONLY) {
      await require('./experience-fixes-browser.cjs')(await participant(), await participant(), url, output, waitFor);
      assert.deepEqual(errors, []); return;
    }
    if (process.env.WEBRTC_SHARING_ONLY) {
      await require('./sharing-browser.cjs')(await participant(), await participant(), await participant(true), url, output, waitFor, await participant(true));
      assert.deepEqual(errors, []); return;
    }
    const host = await participant();
    const guest = await participant();
    await host.getByRole('button', { name: '语音通话', exact: true }).click();
    await host.getByRole('button', { name: '挂断通话', exact: true }).waitFor();
    await guest.getByRole('button', { name: '加入', exact: true }).click();
    for (const page of [host, guest]) {
      await waitFor(() => page.evaluate(() => window.__peers.length === 1 && window.__peers[0].connectionState === 'connected'), 'two-way RTC connection');
      assert.equal(await page.evaluate(() => window.__captures.every((constraints) => constraints.video === false)), true);
      await waitFor(() => page.evaluate(async () => {
        const stats = await window.__peers[0].getStats(); return [...stats.values()].some((stat) => stat.type === 'inbound-rtp' && stat.kind === 'audio' && stat.bytesReceived > 0);
      }), 'incoming audio packets');
    }
    console.log('PASS two-party audio with no camera acquisition');
    await host.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    assert.equal(await host.evaluate(() => window.__peers[0].connectionState), 'connected');
    const sockets = await host.evaluate(() => { window.__im.at(-1).close(); return window.__im.length; });
    await waitFor(() => host.evaluate(n => window.__im.length > n && window.__im.at(-1).readyState === 1, sockets), 'new signaling connection');
    for (const p of [host, guest]) {
      await waitFor(() => p.evaluate(() => window.__peers.length === 1 && window.__peers[0].getSenders().some(sender => sender.track?.kind === 'audio')), 'same peer resumed audio');
      assert.equal(await p.evaluate(() => window.__captures.length), 1);
    }
    console.log('PASS pagehide and dropped signaling preserve both peers and existing microphone tracks');
    await host.getByRole('button', { name: '参会者列表', exact: true }).click();
    assert.equal(await host.locator('.soul-call-participants li').count(), 2);
    assert.equal(await host.locator('.soul-call-participants .is-warn').count(), 0);
    for (const p of [host, guest]) {
      const incoming = () => p.evaluate(async () => {
        const stats = await window.__peers[0].getStats();
        return [...stats.values()].find(s => s.type === 'inbound-rtp' && s.kind === 'audio')?.bytesReceived || 0;
      });
      const before = await incoming();
      await waitFor(async () => (await incoming()) > before, 'audio packets continue after recovery');
    }
    await host.screenshot({ path: path.join(output, 'participants-light.png') });
    await host.getByRole('button', { name: '关闭参会者列表', exact: true }).click();
    await host.evaluate(() => { window.__microphones[0].gain.gain.value = .16; });
    await waitFor(() => host.locator('.soul-call-microphone-level').getAttribute('height').then(value => Number(value) > 3), 'live microphone level rises with audio');
    await host.evaluate(() => { window.__microphones[0].gain.gain.value = 0; });
    await waitFor(() => host.locator('.soul-call-microphone-level').getAttribute('height').then(value => Number(value) < .1), 'microphone level falls in silence');
    assert.equal(await host.locator('.soul-call-controls').innerText(), '', 'call controls contain no visible text');
    await host.evaluate(() => document.documentElement.classList.add('dark'));
    await host.screenshot({ path: path.join(output, 'call-dark.png'), animations: 'disabled' });
    await host.evaluate(() => document.documentElement.classList.remove('dark'));
    await host.getByRole('button', { name: '开启摄像头', exact: true }).click();
    await waitFor(() => guest.evaluate(async () => {
      const stats = await window.__peers[0].getStats(); return [...stats.values()].some((stat) => stat.type === 'inbound-rtp' && stat.kind === 'video' && stat.framesDecoded > 0);
    }), 'video frames decoded');
    await guest.screenshot({ path: path.join(output, 'desktop-video.png') });
    assert.match(await host.locator('.is-local video').evaluate(element => getComputedStyle(element).transform), /^matrix\(-1,/, 'local video stays mirrored');
    assert.equal(await host.locator('.soul-call-select-tile').innerText(), '', 'thumbnail has no enlargement badge');
    await host.getByRole('button', { name: '将我的画面放大', exact: true }).click();
    assert.equal(await host.locator('.is-local.is-primary').count(), 1);
    await host.locator('.is-thumbnail .soul-call-select-tile').click();
    assert.equal(await host.locator('.is-local.is-thumbnail').count(), 1);
    assert.equal(await host.evaluate(() => window.__peers.length), 1, 'swapping tiles preserves the peer connection');
    assert.equal(await host.evaluate(() => window.__captures.length), 2, 'swapping tiles never reacquires devices');
    await host.getByRole('button', { name: '画面设置', exact: true }).click();
    assert.deepEqual(await host.locator('.soul-call-effects').getByRole('tab').allTextContents(), ['美颜', '背景', '贴纸']);
    await host.getByRole('switch', { name: '美颜', exact: true }).press('Space');
    await host.getByRole('slider', { name: '亮度', exact: true }).fill('40');
    await waitFor(() => host.evaluate(() => window.__peers[0].getSenders().some(sender => sender.track?.kind === 'video' && !window.__tracks.includes(sender.track))), 'beauty output sent to peers');
    assert.equal(await host.evaluate(() => window.__captures.length), 2, 'beauty never opens another camera');
    await host.screenshot({ path: path.join(output, 'beauty-settings-desktop.png') });
    await guest.screenshot({ path: path.join(output, 'beauty-received.png') });
    await host.locator('.beauty-panel-reset').click();
    await waitFor(() => host.evaluate(() => window.__peers[0].getSenders().some(sender => sender.track?.kind === 'video' && window.__tracks.includes(sender.track))), 'original camera track restored');
    await host.getByRole('button', { name: '关闭画面设置', exact: true }).click();
    console.log('PASS beauty outgoing track, raw reset and no removed effects UI');
    await host.getByRole('button', { name: '缩小到聊天室', exact: true }).click();
    const miniHeader = host.locator('.is-mini .soul-call-header');
    const headerBounds = await miniHeader.boundingBox();
    await host.mouse.move(headerBounds.x + 30, headerBounds.y + 15); await host.mouse.down();
    await host.mouse.move(headerBounds.x - 90, headerBounds.y + 80); await host.mouse.up();
    assert.ok((await miniHeader.boundingBox()).x < headerBounds.x - 50, 'mini window can be dragged');
    for (const button of await host.locator('.soul-call-controls > button').all()) assert.ok((await button.locator('svg').boundingBox()).width > 0, 'mini controls keep all icons visible');
    await host.getByRole('textbox', { name: '输入消息', exact: true }).fill('通话中仍然可以聊天');
    await host.getByRole('button', { name: '发送', exact: true }).click();
    await host.screenshot({ path: path.join(output, 'desktop-mini.png') });
    await host.getByRole('button', { name: '展开通话', exact: true }).click();
    assert.equal(await host.evaluate(() => window.__peers.length), 1, 'view changes preserve peer');
    assert.equal(await host.evaluate(() => window.__captures.length), 2, 'view changes do not reacquire devices');
    await host.getByRole('button', { name: '关闭摄像头', exact: true }).click();
    assert.equal(await host.evaluate(() => window.__tracks.filter((track) => track.kind === 'video').every((track) => track.readyState === 'ended')), true);
    assert.equal(await host.evaluate(() => window.__canvasTracks.every(track => track.readyState === 'ended')), true, 'camera off stops processed output immediately');
    assert.equal(await host.evaluate(() => window.__tracks.some((track) => track.kind === 'audio' && track.readyState === 'live')), true);
    console.log('PASS real video frames, full/mini continuity, camera stop preserves voice');
    const mobile = await participant(true, false);
    await mobile.getByRole('button', { name: '加入', exact: true }).click();
    await mobile.getByText('允许通话权限', { exact: true }).waitFor();
    await waitFor(() => mobile.locator('.ui-modal[aria-modal=true]:visible').evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return getComputedStyle(element).opacity === '1' && rect.top >= 0 && rect.bottom <= window.innerHeight;
    }), 'mobile permission dialog inside viewport');
    assert.equal(await mobile.evaluate(() => window.__captures.length), 0, 'mobile reminder precedes capture');
    await mobile.screenshot({ path: path.join(output, 'mobile-permission.png'), animations: 'disabled' });
    await mobile.getByRole('button', { name: '取消', exact: true }).click();
    await mobile.getByText('允许通话权限', { exact: true }).waitFor({ state: 'detached' });
    assert.equal(await mobile.evaluate(() => window.__captures.length), 0, 'declining reminder never captures');
    await mobile.getByRole('button', { name: '加入', exact: true }).click();
    assert.equal(await mobile.getByText('允许通话权限', { exact: true }).count(), 0, 'permission reminder appears only once per day');
    await waitFor(() => mobile.evaluate(() => window.__peers.length === 2 && window.__peers.every((peer) => peer.connectionState === 'connected')), 'three-party mesh');
    await mobile.screenshot({ path: path.join(output, 'mobile-group.png') });
    const beforeSettings = await mobile.evaluate(() => window.__captures.length);
    await mobile.getByRole('button', { name: '画面设置', exact: true }).click();
    await mobile.getByRole('switch', { name: '美颜', exact: true }).press('Space');
    assert.equal(await mobile.evaluate(() => window.__captures.length), beforeSettings, 'choosing effects with camera off never acquires it');
    assert.equal(await mobile.getByRole('progressbar').count(), 0, 'no rendering initialization with camera off');
    await mobile.screenshot({ path: path.join(output, 'mobile-settings.png') });
    const settingsBounds = await mobile.locator('.soul-call-effects').boundingBox();
    const controlsBounds = await mobile.locator('.soul-call-controls').boundingBox();
    const selfBounds = await mobile.locator('.is-local').boundingBox();
    assert.ok(settingsBounds.y + settingsBounds.height <= controlsBounds.y + 1, 'mobile settings leave call controls reachable');
    assert.ok(selfBounds.y + selfBounds.height <= settingsBounds.y, 'mobile personal preview stays above settings');
    for (const size of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 430, height: 932 }, { width: 812, height: 375 }]) {
      await mobile.setViewportSize(size);
      await waitFor(() => mobile.locator('.soul-call-panel').evaluate(element => element.getBoundingClientRect().bottom <= innerHeight + 1 && Math.abs(element.getBoundingClientRect().height - (window.visualViewport?.height || innerHeight)) < 2), 'call follows resized visual viewport');
      const geometry = await mobile.evaluate(() => {
        const rect = selector => { const box = document.querySelector(selector).getBoundingClientRect(); return { top: box.top, right: box.right, bottom: box.bottom, left: box.left, height: box.height }; };
        return { panel: rect('.soul-call-panel'), settings: rect('.soul-call-effects'), footer: rect('.soul-call-footer'), width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth };
      });
      assert.ok(geometry.panel.left >= -1 && geometry.panel.right <= geometry.width + 1 && geometry.panel.bottom <= geometry.height + 1, JSON.stringify(geometry));
      assert.ok(geometry.settings.bottom <= geometry.footer.top + 1 && geometry.footer.bottom <= geometry.height + 1, `settings and footer stay separate: ${JSON.stringify(geometry)}`);
      assert.ok(geometry.scrollWidth <= geometry.width, 'call never widens a mobile viewport');
      await mobile.screenshot({ path: path.join(output, `beauty-mobile-${size.width}x${size.height}.png`) });
    }
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.getByRole('button', { name: '参会者列表', exact: true }).click();
    assert.equal(await mobile.locator('.soul-call-effects').count(), 0, 'participants and beauty never stack');
    await mobile.getByRole('button', { name: '关闭参会者列表', exact: true }).click();
    await mobile.getByRole('button', { name: '画面设置', exact: true }).click();
    await mobile.locator('.beauty-panel-reset').click();
    await mobile.getByRole('button', { name: '关闭画面设置', exact: true }).click();
    await mobile.getByRole('button', { name: '开启摄像头', exact: true }).click();
    await waitFor(() => mobile.evaluate(() => window.__tracks.some((track) => track.kind === 'video' && track.readyState === 'live')), 'mobile camera enabled');
    assert.equal(await mobile.getByText('允许通话权限', { exact: true }).count(), 0, 'no extra camera reminder inside a call');
    assert.equal(await mobile.locator('.soul-call-controls').getByRole('button', { name: '切换前后摄像头' }).count(), 0);
    await mobile.locator('.is-local').getByRole('button', { name: '切换前后摄像头' }).waitFor();
    await mobile.getByRole('button', { name: '缩小到聊天室', exact: true }).click();
    await mobile.screenshot({ path: path.join(output, 'mobile-mini.png') });
    assert.ok((await mobile.locator('.soul-call-panel.is-mini').boundingBox()).width <= 250, 'mobile floating window is compact');
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'mobile layout stays inside viewport');
    console.log('PASS mobile reminders before media acquisition and three-party mesh');
    for (const page of [mobile, guest, host]) {
      await page.getByRole('button', { name: '挂断通话', exact: true }).click();
      assert.equal(await page.evaluate(() => window.__tracks.every((track) => track.readyState === 'ended')), true, 'hangup releases all hardware');
      assert.equal(await page.evaluate(() => window.__peers.every((peer) => peer.connectionState === 'closed')), true, 'hangup closes all peers');
      assert.equal(await page.evaluate(() => window.__canvasTracks.every(track => track.readyState === 'ended')), true, 'hangup stops every processed track');
    }
    if (process.env.WEBRTC_RECOVERY_ONLY) {
      const [download] = await Promise.all([host.waitForEvent('download'), host.evaluate(() => window.exportSoulLog())]);
      const logs = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
      assert.ok(logs.length <= 200 && logs.some(e => e.event === 'call_resumed'));
      assert.ok(!/credential|candidate:|inviteToken|password|sdp|resumeToken/i.test(JSON.stringify(logs)));
      assert.deepEqual(errors, []);
      console.log('PASS three-way call, hangup releases devices, diagnostic export');
      return;
    }
    await require('./experience-fixes-browser.cjs')(host, guest, url, output, waitFor);
    await host.getByRole('button', { name: '视频通话', exact: true }).click();
    await host.getByRole('button', { name: '挂断通话', exact: true }).waitFor();
    assert.equal(await host.getByRole('button', { name: '开启摄像头', exact: true }).count(), 1, 'camera remains off on the next video call');
    await host.getByRole('button', { name: '关闭麦克风', exact: true }).click();
    await host.getByRole('button', { name: '挂断通话', exact: true }).click();
    await host.reload();
    await waitFor(() => host.getByRole('button', { name: '视频通话', exact: true }).isEnabled(), 'room reconnect after reload');
    const beforeMutedJoin = await host.evaluate(() => window.__captures.length);
    await host.getByRole('button', { name: '视频通话', exact: true }).click();
    await host.getByRole('button', { name: '挂断通话', exact: true }).waitFor();
    assert.equal(await host.evaluate(() => window.__captures.length), beforeMutedJoin, 'muted camera/microphone persist across reload without hardware capture');
    await host.getByRole('button', { name: '开启麦克风', exact: true }).click();
    await host.getByRole('button', { name: '开启摄像头', exact: true }).click();
    console.log('PASS microphone and camera preferences persist across calls and reload');
    await host.getByRole('button', { name: '缩小到聊天室', exact: true }).click();
    await host.setViewportSize({ width: 820, height: 780 });
    await host.getByRole('link', { name: '返回聊天列表', exact: true }).click();
    await host.waitForURL(`${url}/soul`);
    assert.equal(await host.evaluate(() => window.__tracks.every((track) => track.readyState === 'ended')), true, 'leaving the room releases devices');
    await require('./clipboard-browser.cjs')(host, url, output);
    if (process.env.WEBRTC_EFFECTS_TEST_IMAGE) {
      await host.goto(`${url}/doodle`);
      const button = name => host.getByRole('button', { name, exact: true });
      const pick = async files => {
        const [chooser] = await Promise.all([host.waitForEvent('filechooser'), button('选图').click()]);
        await chooser.setFiles(files);
      };
      await button('选图').waitFor();
      await button('拍照').waitFor();
      assert.equal(await host.evaluate(() => window.__captures.length), 0, 'entry must not open the camera');
      assert.equal(await button('换图').isVisible(), false, 'entry must not show an editor with a default photo');
      await pick([]);
      await button('拍照').click();
      await host.getByRole('dialog').getByRole('button', { name: '拍照', exact: true }).click();
      await button('换图').waitFor();
      await waitFor(() => host.evaluate(() => window.__tracks.length && window.__tracks.every(track => track.readyState === 'ended')), 'camera release after taking a photo');
      await host.reload();
      await pick(process.env.WEBRTC_EFFECTS_TEST_IMAGE);
      await button('换图').waitFor();
      assert.ok(await button('撤销').isDisabled(), 'a selected photo starts with an empty history');
      await button('美颜').click();
      await button('人像特效').click();
      await button('兔兔冒泡').click({ timeout: 120000 });
      await host.getByRole('tab', { name: '贴贴' }).click();
      const portrait = host.locator('[aria-label="人像特效预览"] canvas');
      const snapshot = () => portrait.evaluate(canvas => canvas.toDataURL('image/jpeg', .92));
      let previous = await snapshot();
      for (const [name, id] of [['小狐探头', 'fox'], ['熊猫抱抱', 'panda'], ['独角兽之梦', 'unicorn']]) {
        await button(name).click();
        const preview = await waitFor(async () => {
          const next = await snapshot();
          return next !== previous && next;
        }, name);
        fs.writeFileSync(path.join(output, `portrait-${id}.jpg`), Buffer.from(preview.split(',')[1], 'base64'));
        previous = preview;
      }
      await host.screenshot({ path: path.join(output, 'portrait-settings.png') });
      console.log('PASS static portrait editor remains unchanged by the independent call renderer');
    }
    assert.deepEqual(errors, [], 'no uncaught page errors');
    console.log('PASS hangup and room navigation cleanup; no uncaught page errors');
    console.log(`Screenshots: ${output}`);
  } catch (error) {
    const diagnostics = await Promise.all(pages.map((page) => page.evaluate(() => window.__peers?.map((peer) => ({ connection: peer.connectionState, ice: peer.iceConnectionState, signaling: peer.signalingState, trace: peer.trace }))).catch(() => null)));
    fs.writeFileSync(path.join(output, 'diagnostics.json'), JSON.stringify({ errors, diagnostics }, null, 2));
    console.error(JSON.stringify(diagnostics.map((peers) => peers?.map(({ connection, ice, signaling }) => ({ connection, ice, signaling })))));
    for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(output, `failure-${i}.png`) }).catch(() => undefined);
    console.error(logs); throw error;
  } finally {
    await browser?.close();
    const stopped = new Promise((resolve) => server.once('exit', resolve));
    if (server.exitCode === null) { server.kill(); await stopped; }
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) === path.resolve(os.tmpdir()) && path.basename(resolved).startsWith('neon-webrtc-browser-')) fs.rmSync(resolved, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
