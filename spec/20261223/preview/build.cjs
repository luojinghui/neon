// 生成可直接双击打开的单文件预览：node spec/20261223/preview/build.cjs
// 烟花部分编译自 src/app/games/fireworks 的现有引擎，不另写一套仿制效果。
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../../..');
const engine = path.join(root, 'src/app/games/fireworks');
const here = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');
const modules = new Map();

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
  let { outputText: code } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, allowJs: true }
  });
  if (path.basename(file) === 'sound.ts') {
    const remote = "'/fireworks/' + name + '.mp3'";
    if (!code.includes(remote)) throw Error('音频加载方式已变化，请同步更新 build.cjs');
    code = code.replace(remote, '__clips[name]');
  }
  code = code.replace(/require\("((?:\.|@\/)[^"]+)"\)/g, (_, request) => `require(${JSON.stringify(add(resolve(file, request)))})`);
  modules.set(id, code);
  return id;
}

const player = add(path.join(engine, 'player.ts'));
const sound = add(path.join(engine, 'sound.ts'));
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
return { player: load(${JSON.stringify(player)}).player, Sound: load(${JSON.stringify(sound)}).Sound };
})();`;

// 样式中的 12u 是舞台设计单位，随容器尺寸等比缩放。
const css = here('style.css').replace(/(-?\d*\.?\d+)u\b/g, 'calc(var(--u) * $1)');
const script = [bundle, here('palettes.js'), here('dates.js'), here('scenes.js'), here('parts.js'), here('fresh.js'), here('app.js')].join('\n').replace(/<\/script/gi, '<\\/script');
const html = here('index.html')
  .replace('/*__STYLE__*/', () => css)
  .replace('/*__SCRIPT__*/', () => script);
const output = path.resolve(__dirname, '../fireworks-card-preview.html');
fs.writeFileSync(output, html);
console.log(path.relative(root, output), Math.round(html.length / 1024) + ' KB');
