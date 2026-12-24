// 生成可直接双击打开的单文件预览：node spec/20261224/show/build.cjs
// 场景、人物、升空声和绽放录音取自 src 与 public；patches 只在编译时替换，不改动正式代码。
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../../..');
const engine = path.join(root, 'src/app/games/fireworks');
const here = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const modules = new Map();

// 把画死在图层上的人物、仙女棒和猫，换成 actors.js 里会动的版本。
const patches = {
  'rooftop.ts': [
    [/ *disc\(c, [pb]x, foot, size \* 0\.1[34], 'rgba\(0,0,0,\.35\)', size \* 0\.018\);\n/g, ''],
    ['figure(c, bx, foot, size,', 'Cast.boy(1.3, s, bx, foot, size,'],
    ['figure(c, px, foot, size,', 'Cast.girl(1.3, s, px, foot, size,'],
    ['sparkler(s, px', 'Cast.skip(s, px'],
    ['cat(c, bx + k * 0.24, rail, k * 0.07, ink, rim);', 'Cast.cat(1.3, s, (g: CanvasRenderingContext2D, up: number) => cat(g, bx + k * 0.24, rail + up, k * 0.07, ink, rim));']
  ],
  'beach.ts': [
    ["disc(c, x, foot, size * 0.13, 'rgba(2,8,24,.4)', size * 0.018);", ''],
    ['figure(c, bx, foot, size,', 'Cast.boy(1.4, s, bx, foot, size,'],
    ['figure(c, px, foot, size,', 'Cast.girl(1.4, s, px, foot, size,']
  ],
  // 高潮时全场荧光棒换成同一种颜色，挥得更高、更亮。
  'stage.ts': [
    ["const color = p > 0.8 ? '#8fdcff'", "const lift = (mood as any).cheer ?? 0; const color = lift > 0.45 ? mood.color : p > 0.8 ? '#8fdcff'"],
    ['size * 0.66, color, 0.38);', 'size * (0.66 + 0.6 * lift), color, 0.38 + 0.4 * lift);'],
    ['const a = 0.3 * Math.sin(', 'const a = (0.3 + 0.22 * ((mood as any).cheer ?? 0)) * Math.sin(']
  ]
};
function resolve(from, request) {
  const base = request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : path.resolve(path.dirname(from), request);
  const file = [base + '.ts', base + '.js', base + '/index.ts', base].find((item) => fs.existsSync(item) && fs.statSync(item).isFile());
  if (!file) throw Error(`找不到 ${request}（来自 ${from}）`);
  return file;
}
function add(file) {
  const id = path.relative(root, file);
  if (modules.has(id)) return id;
  modules.set(id, '');
  let source = fs.readFileSync(file, 'utf8');
  for (const [from, to] of patches[path.basename(file)] ?? []) {
    const next = source.replace(from, () => to);
    if (next === source) throw Error(`${id} 已变化，请同步更新 build.cjs：${from}`);
    source = next;
  }
  let { outputText: code } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, allowJs: true } });
  code = code.replace(/require\(["']((?:\.|@\/)[^"']+)["']\)/g, (_, request) => `require(${JSON.stringify(add(resolve(file, request)))})`);
  modules.set(id, code);
  return id;
}
const ids = Object.fromEntries(Object.entries({
  catalog: 'card/catalog.ts', dates: 'card/dates.ts', weather: 'card/weather.ts', chime: 'card/chime.ts',
  land: 'landscape.ts', kit: 'backdrop/kit.ts', figures: 'backdrop/figures.ts', lift: 'lift.ts',
  rooftop: 'backdrop/scenes/rooftop.ts', beach: 'backdrop/scenes/beach.ts', stage: 'backdrop/scenes/stage.ts'
}).map(([name, file]) => [name, add(path.join(engine, file))]));
const clips = [0, 1, 2, 3].map((i) => 'data:audio/mpeg;base64,' + fs.readFileSync(path.join(root, 'public/fireworks', `bloom-${i}.mp3`)).toString('base64'));
const bundle = `const Repo = (() => {
const defs = {${[...modules].map(([id, code]) => `${JSON.stringify(id)}(module, exports, require) {\n${code}\n}`).join(',\n')}};
const cache = {};
const load = (id) => { if (!cache[id]) { cache[id] = { exports: {} }; defs[id](cache[id], cache[id].exports, load); } return cache[id].exports; };
const ids = ${JSON.stringify(ids)};
return { ...load(ids.land), ...load(ids.kit), ...load(ids.figures), ...load(ids.lift), clips: ${JSON.stringify(clips)},
  card: { catalog: load(ids.catalog), dates: load(ids.dates), ...load(ids.weather), ...load(ids.chime) },
  scenes: { rooftop: load(ids.rooftop).default, beach: load(ids.beach).default, stage: load(ids.stage).default } };
})();`;
const script = [bundle, ...['gl.js', 'shapes.js', 'actors.js', 'card.js', 'music.js', 'show.js', 'app.js'].map(here)].join('\n').replace(/<\/script/gi, '<\\/script');
// 正式版直接移动烟花画布；这里背景、烟花、人物分三层，改为移动它们的外框。
const cardCss = fs.readFileSync(path.join(engine, 'card/scene.css'), 'utf8').replace(/\bcanvas(?=\[data-|:is\(\[data-)/g, '#frame');
const html = here('index.html').replace('/*__STYLE__*/', () => cardCss + here('style.css')).replace('/*__SCRIPT__*/', () => script);
const output = path.resolve(__dirname, '../fireworks-show-preview.html');
fs.writeFileSync(output, html);
console.log(path.relative(root, output), Math.round(html.length / 1024) + ' KB');
