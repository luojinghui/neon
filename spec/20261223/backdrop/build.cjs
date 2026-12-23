// 生成可直接双击打开的单文件预览：node spec/20261223/backdrop/build.cjs
// 烟花编译自接入背景之前的引擎（提交 9e35d69），下面的 patches 是当时评审用的改动点，正式实现以 src/ 为准。
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const root = path.resolve(__dirname, '../../..');
const engine = path.join(root, 'src/app/games/fireworks');
const here = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const modules = new Map();

const patches = {
  // 湖畔沿用现有画法，只把写死的颜色换成天色参数；「余晖」的取值与线上完全一致。
  'landscape.ts': [
    ["['#050619', '#0d1433', '#1f254e', '#4e416b', '#bb7387']", 'lakeTone.sky'],
    ["'255,142,88', 0.68", 'lakeTone.glow, lakeTone.glowAlpha'],
    ["'255,178,186'", 'lakeTone.mist'],
    ["['#57415d', '#352e50', '#1d203e', '#10152d', '#080e20']", 'lakeTone.hills'],
    ['return (ctx: CanvasRenderingContext2D, x: number, y: number) => {', 'lakeTone.layers = layers; return (ctx: CanvasRenderingContext2D, x: number, y: number) => {'],
    ["'#302640'", 'lakeTone.water[0]'],
    ["'#151832'", 'lakeTone.water[1]'],
    ["'#050819'", 'lakeTone.water[2]']
  ],
  'renderer.ts': [
    ['scenery = landscape(w, h, scale);', 'scenery = paintBackdrop(w, h, scale);'],
    ['signOff(sky,', 'signShade(sky, w, w > h ? h * 0.94 : h, age, finale.sign, scenery.shade); signOff(sky,'],
    ['scenery(c, offsetX, offsetY);', 'scenery.back(c, offsetX, offsetY, clock);'],
    ['fade * 0.26);', 'fade * 0.26 * scenery.pool);'],
    ['const glints = 30 + detail * 20;', 'const glints = scenery.mirror ? 30 + detail * 20 : 0;'],
    ['i < h - line; i += strip', 'scenery.mirror && i < h - line; i += strip'],
    ['* (1 - v * 0.85);', '* (1 - v * 0.85) * scenery.mirror;'],
    [
      /c\.globalAlpha = 1;\s+c\.globalCompositeOperation = 'source-over';\s+\}\s+return \{/,
      "c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; scenery.front(c, offsetX, offsetY, clock); }\n return { repaint() { frozen = undefined; scenery = paintBackdrop(w, h, scale); },"
    ]
  ],
  'player.ts': [['pan: scene.pan,', 'pan: scene.pan, repaint: scene.repaint,']],
  'sound.ts': [["'/fireworks/' + name + '.mp3'", '__clips[name]']]
};

function resolve(from, request) {
  const base = request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : path.resolve(path.dirname(from), request);
  const file = [base + '.ts', base + '.js', base].find((item) => fs.existsSync(item) && fs.statSync(item).isFile());
  if (!file) throw Error(`找不到 ${request}（来自 ${from}）`);
  return file;
}
function add(file) {
  const id = path.relative(root, file);
  if (modules.has(id)) return id;
  modules.set(id, '');
  let source = execFileSync('git', ['show', '9e35d69:' + id], { cwd: root, encoding: 'utf8' });
  for (const [from, to] of patches[path.basename(file)] ?? []) {
    if (typeof from === 'string' ? !source.includes(from) : !from.test(source)) throw Error(`${id} 已变化，请同步更新 build.cjs：${from}`);
    source = source.replace(from, () => to);
  }
  let { outputText: code } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, allowJs: true }
  });
  code = code.replace(/require\("((?:\.|@\/)[^"]+)"\)/g, (_, request) => `require(${JSON.stringify(add(resolve(file, request)))})`);
  modules.set(id, code);
  return id;
}

const player = add(path.join(engine, 'player.ts'));
const sound = add(path.join(engine, 'sound.ts'));
const land = add(path.join(engine, 'landscape.ts'));
const clips = Object.fromEntries(
  [0, 1, 2, 3].map((i) => [
    'bloom-' + i,
    'data:audio/mpeg;base64,' + fs.readFileSync(path.join(root, 'public/fireworks', `bloom-${i}.mp3`)).toString('base64')
  ])
);
const bundle = `const Engine = (() => {
const __clips = ${JSON.stringify(clips)};
const defs = {${[...modules].map(([id, code]) => `${JSON.stringify(id)}(module, exports, require) {\n${code}\n}`).join(',\n')}};
const cache = {};
const load = (id) => { if (!cache[id]) { cache[id] = { exports: {} }; defs[id](cache[id], cache[id].exports, load); } return cache[id].exports; };
return { player: load(${JSON.stringify(player)}).player, Sound: load(${JSON.stringify(sound)}).Sound, land: load(${JSON.stringify(land)}) };
})();`;

const script = [bundle, here('kit.js'), here('figures.js'), here('scenes.js'), here('app.js')].join('\n').replace(/<\/script/gi, '<\\/script');
const html = here('index.html')
  .replace('/*__STYLE__*/', () => here('style.css'))
  .replace('/*__SCRIPT__*/', () => script);
const output = path.resolve(__dirname, '../fireworks-backdrop-preview.html');
fs.writeFileSync(output, html);
console.log(path.relative(root, output), Math.round(html.length / 1024) + ' KB');
