import type { Look } from './model';

// 礼品卡的插画调色板，属于内容而非界面主题，不随站点皮肤变化。
// 配色：每套只写少量种子色，其余几十个部件色由此派生，因此任意礼物、布景、画窗都能换上任意配色。
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const distance = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
// 逐步加深或提亮，直到在底色上读得清。
function readable(color: string, base: string, target = 4.6) {
  const end = contrast('#120b09', base) > contrast('#fffdf8', base) ? '#120b09' : '#fffdf8';
  for (let t = 0; t < 1; t += 0.05) if (contrast(mix(color, end, t), base) >= target) return mix(color, end, t);
  return end;
}

// 名称、背景三阶、点缀、金属线、纸、墨、地面；后面是需要单独指定的部件色。
type Seeds = [name: string, bg1: string, bg2: string, bg3: string, accent: string, foil: string, sheet: string, ink: string, ground: string, extra: Record<string, string>];
export const palettes: Record<Look['palette'], Seeds> = {
  strawberry: ['草莓牛奶', '#fff0ee', '#ffd3d8', '#ff9fb0', '#ff4f73', '#ffd166', '#fffdf9', '#4a2530', '#fffaf6', { flag2: '#ff9db3', leaf1: '#6fcf97', leaf2: '#4fb37d' }],
  dopamine: ['多巴胺', '#ffe769', '#ffd02e', '#ffa91f', '#ff3f8e', '#3ec6ff', '#fffdf5', '#2b2140', '#fffbe6', { flag2: '#ff8a3d', leaf1: '#45cf8b', leaf2: '#2cb072' }],
  bubblegum: ['泡泡糖', '#ffc4e6', '#ff96cf', '#f164b2', '#3a62ff', '#fff06a', '#fffaff', '#2a1f55', '#fff0fa', { flag2: '#8fdcff', leaf1: '#7be0c0', leaf2: '#4cc4a0' }],
  icy: ['冰块蓝', '#dff3ff', '#b3e0ff', '#7cc3ff', '#2f6bff', '#ffd84a', '#fdfeff', '#1b2b57', '#f3fbff', { flag2: '#ff8fbd', leaf1: '#63d69b', leaf2: '#3bb87c' }],
  klein: ['电光蓝', '#5c7bff', '#3452f5', '#1c2fc0', '#ff5a36', '#d9ff4a', '#fcfcff', '#14184a', '#eef1ff', { flag2: '#ff9ad1', cta: '#d9ff4a', leaf1: '#7bf0a8', leaf2: '#40cf86' }],
  acid: ['酸柠绿', '#eaff8a', '#cdf53a', '#9fd211', '#6a35f0', '#ff7ac8', '#fdfff4', '#231a45', '#f8ffdc', { flag2: '#43d6ff', leaf1: '#3ccf7f', leaf2: '#23ab62' }],
  neon: ['午夜霓虹', '#43307e', '#221748', '#120b2b', '#ff3d9a', '#48ecff', '#fbf7ff', '#1c1238', '#d9ccff', { flag2: '#b7ff4a', cta: '#ff3d9a', leaf1: '#3be0a5', leaf2: '#22b884' }],
  blueberry: ['蓝莓夜', '#8d95ff', '#5a59e6', '#322c9c', '#ff6f9f', '#ffe27a', '#fdfcff', '#231c5e', '#fff3c9', { flag2: '#8ff0e0', leaf1: '#6fdcb0', leaf2: '#45bd90' }],
  peach: ['蜜桃汽水', '#ffe5d1', '#ffc4a3', '#ff9a78', '#ff4d5e', '#ffe066', '#fffcf6', '#4b2730', '#fff6ec', { flag2: '#ff9fc0', leaf1: '#7fd39a', leaf2: '#56b87a' }],
  taro: ['香芋啵啵', '#e6dcff', '#c7b5fb', '#9d85ec', '#6a3df0', '#ffe27a', '#fdfbff', '#2c1f58', '#f6f1ff', { flag2: '#ff9ed2', leaf1: '#79d8b0', leaf2: '#4fbd92' }],
  soda: ['青柠苏打', '#d5f8e6', '#9debc8', '#58d0a2', '#ff5c8a', '#ffe14d', '#fcfffb', '#173f38', '#f2fff6', { flag2: '#5cb8ff', leaf1: '#35bf84', leaf2: '#1f9f6b' }],
  chocomint: ['薄荷巧克力', '#c4f0e3', '#97dfcb', '#62c2ab', '#5c392c', '#ffb7cf', '#fdfbf4', '#3a241c', '#effaf5', { flag2: '#fff3c4', leaf1: '#4fb894', leaf2: '#339a78' }],
  tomato: ['番茄鸡蛋', '#ff8463', '#ff5638', '#dc3020', '#ffd02e', '#fff2b0', '#fffcf2', '#4a1710', '#fff3d6', { title: '#d92e1d', flag2: '#ffffff', cta: '#ffd02e', leaf1: '#5cc48a', leaf2: '#38a56b' }],
  pine: ['松针', '#396b56', '#1c4336', '#102b23', '#b23a32', '#d9b36c', '#f8f2e6', '#3b3028', '#f3efe4', { ground2: '#d7dfd4', ground3: '#a9bdb0' }],
  berry: ['浆果', '#97333c', '#64161f', '#3f0d14', '#2f5a45', '#d9b36c', '#f8f2e6', '#3b3028', '#f3efe4', { ground2: '#ead5cd', ground3: '#c79a94', title: '#7a1f2b', pk: '#2f5a45' }],
  snow: ['雪夜', '#46688a', '#25405d', '#15283d', '#b23a32', '#d9b36c', '#f8f2e6', '#3b3028', '#f3efe4', { ground2: '#d5dee6', ground3: '#9fb3c4', title: '#2c4763' }],
  dawn: ['晨白', '#f6eedf', '#eadfcb', '#d6c6ab', '#d2452d', '#c6a15b', '#fbf6ea', '#38302a', '#fbf6ea', { shelf: '#c9b08a' }],
  persimmon: ['柿红', '#e07a50', '#cc5c37', '#a84226', '#b8321f', '#f0c987', '#fbf6ea', '#38302a', '#fbead2', { shelf: '#8c3721', fruit: '#f3a24d', sun: '#ffd9a6' }],
  indigo: ['黛蓝', '#48637d', '#2f465d', '#1c2c3e', '#e08a4c', '#c6a15b', '#fbf6ea', '#38302a', '#e6e6de', { shelf: '#1d2f41', sun: '#9db6cc', title: '#2f465d' }],
  cinnabar: ['朱砂', '#b93325', '#8f1d18', '#5e0f10', '#cf3527', '#ecc77e', '#fbf1df', '#4a2018', '#f7e3c8', { pk: '#cf3527', lantern: '#de4630', bloom1: '#f7cfc4', wave1: '#7d1714', wave2: '#6c1112', cta: '#ecc77e' }],
  gilt: ['鎏金', '#e6c07a', '#c99a4b', '#906522', '#b92a20', '#f5dfa5', '#fbf1df', '#4a2018', '#fbeccb', { wave1: '#b5853a', wave2: '#a67730' }],
  porcelain: ['青花', '#3f64a4', '#26457f', '#142a55', '#3d68b0', '#8fb0d8', '#f8f7f0', '#223456', '#eef2f3', { pk: '#e8eef2', wave1: '#1f3a6e', wave2: '#18305e', bloom1: '#ffffff', bloom2: '#cfe0f2', lantern: '#dfe8f0', cta: '#f3f4ee' }],
  raspberry: ['莓果', '#c47565', '#8a4148', '#4f2230', '#d4525a', '#cf9f62', '#fdf4ea', '#4b2e2c', '#f0dccb', { ground2: '#dcb9a6', ground3: '#c08573', flag2: '#e08a72' }],
  apricot: ['奶杏', '#f3cfa6', '#dba67e', '#b87652', '#c9553f', '#cf9f62', '#fdf4ea', '#4b2e2c', '#fbf0df', { cake: '#b87a4e' }],
  mint: ['薄荷', '#6ba89b', '#3f7a70', '#214a45', '#e2705c', '#d8b877', '#fdf4ea', '#33413c', '#edf0e2', { ground2: '#c4d5c5', ground3: '#83a99c', title: '#2f6b61' }],
  dusk: ['暮蓝', '#587389', '#3b5268', '#223343', '#9c3a35', '#c9a469', '#f8f1e2', '#3a332c', '#e9e2d2', { title: '#3a332c' }],
  lotus: ['藕粉', '#d8b1a7', '#b98d86', '#8c615e', '#7f3440', '#c9a469', '#f8f1e2', '#3a332c', '#f5e6dc', {}],
  moss: ['苔绿', '#71805f', '#4d5c46', '#2d3829', '#a4622f', '#c9a469', '#f8f1e2', '#3a332c', '#e6e4cf', { leaf1: '#a3b08a', leaf2: '#86966f', leaf3: '#c1c8a4' }],
  ink: ['墨金', '#45413b', '#272522', '#141312', '#b5472f', '#dcb46a', '#f5eedf', '#2d2925', '#d9cfba', { cta: '#dcb46a' }],
  moonlight: ['月白', '#f0f3f3', '#dae2e6', '#b9c7cf', '#3f6380', '#b59a63', '#fbfaf4', '#2c3a45', '#fbfaf4', {}],
  sakura: ['樱粉', '#fae3df', '#f0c8c5', '#d8a0a2', '#b84a5e', '#c99a5e', '#fff7f1', '#4d2f33', '#fff4ee', {}],
  lilac: ['丁香', '#c0b6cf', '#978bae', '#615679', '#6d3f68', '#e6cf98', '#faf5ee', '#392f42', '#f1eaf0', {}],
  ocean: ['海盐', '#93c6cb', '#5a9ba6', '#2f6672', '#e0674a', '#e9cf97', '#fbf7ec', '#27424a', '#f5efdc', {}],
  chestnut: ['栗棕', '#a47351', '#704831', '#412718', '#cb5a34', '#e4bd7a', '#faf0df', '#40291d', '#ecd9bd', {}],
  osmanthus: ['桂黄', '#f8dc97', '#e8bb56', '#bf882b', '#8a3a24', '#fff0bd', '#fdf6e3', '#43301c', '#fdf0cc', {}],
  matcha: ['抹茶', '#e3e9cb', '#c5d1a1', '#97a872', '#4f6b3a', '#b99a55', '#fbf8ea', '#323a28', '#f8f6e2', { bloom1: '#d9695a', bloom2: '#fbf0dc', fruit: '#d9803f' }],
  coral: ['珊瑚', '#f5b19b', '#e2836d', '#b4544a', '#285c63', '#f6d9a0', '#fdf5ea', '#3b2e2c', '#fdeade', {}]
};

export function paint(key: Look['palette'], surface = 'bg3', paper: Look['paper'] = 'plain') {
  const [, bg1, bg2, bg3, accent, foil, sheet, ink, ground, extra] = palettes[key];
  const light = luminance(bg2) > 0.42;
  const white = '#ffffff';
  const black = '#1c0d08';
  // 礼物不能与背景糊在一起：依次尝试候选色，取第一个分得开的。
  const apart = (...options: string[]) => options.find((c) => distance(c, bg2) > 62 && distance(c, bg1) > 38) || options.at(-1)!;
  const pk = extra.pk || apart(accent, mix(accent, white, 0.16), mix(sheet, foil, 0.15));
  const env = light ? mix(accent, sheet, 0.66) : mix(sheet, foil, 0.2);
  const v: Record<string, string> = {
    bg1, bg2, bg3, accent, foil, ink, paper: sheet, 'accent-d': mix(accent, black, 0.28),
    ground1: ground, ground2: mix(ground, bg1, 0.3), ground3: mix(ground, bg2, 0.55),
    tree1: light ? mix(bg3, ink, 0.32) : mix(bg1, bg2, 0.4), tree2: light ? mix(bg3, ink, 0.46) : mix(bg1, bg2, 0.8), trunk: mix(ink, bg3, 0.2),
    wrap: mix(sheet, light ? white : foil, 0.16), string: light ? mix(foil, ink, 0.35) : mix(foil, sheet, 0.35),
    shelf: mix(bg3, light ? ink : black, light ? 0.1 : 0.22), sun: light ? '#fffdf6' : mix(sheet, bg1, 0.45),
    fruit: '#e5803a', calyx: '#6d7a45', branch: light ? mix(ink, bg3, 0.25) : mix(bg3, black, 0.35), vase: light ? mix(accent, ink, 0.45) : mix(sheet, foil, 0.16),
    pk, 'pk-l': mix(pk, white, 0.09), 'pk-d': mix(pk, luminance(pk) > 0.5 ? bg1 : black, 0.3), 'pk-line': [foil, sheet, mix(accent, black, 0.35)].find((c) => contrast(c, pk) > 2) || ink,
    env, 'env-l': mix(env, white, 0.42), 'env-d': mix(env, mix(foil, ink, 0.4), 0.32),
    wave1: mix(bg2, bg3, 0.38), wave2: mix(bg2, bg3, 0.68),
    bloom1: light ? mix(accent, white, 0.12) : mix(accent, white, 0.74), bloom2: light ? mix(accent, white, 0.45) : sheet, lantern: apart(mix(accent, white, 0.1), mix(sheet, foil, 0.3)),
    flag1: mix(foil, white, 0.28), flag2: apart(mix(accent, white, 0.22), sheet), flag3: mix(sheet, white, 0.4),
    stand: mix(sheet, light ? ink : white, light ? 0.1 : 0.35), cake: mix(sheet, '#d99a62', 0.42), jam: accent, icing: mix(sheet, white, 0.45), cream: mix(sheet, white, 0.75),
    leaf1: mix('#7f9d8b', bg1, light ? 0 : 0.18), leaf2: mix('#648474', bg2, light ? 0 : 0.18), leaf3: mix('#a3b8a5', bg1, 0.12), stem: mix('#5d6b58', bg3, 0.2),
    stamp: mix(sheet, white, 0.75), cloud1: light ? mix(sheet, white, 0.4) : mix(bg1, white, 0.1), cloud2: light ? mix(sheet, bg1, 0.4) : bg1, moon: mix(foil, white, light ? 0.7 : 0.55),
    crowd: mix(bg3, black, light ? 0.72 : 0.5), sticker: mix(bg1, white, 0.55), 'cloud-shade': mix(bg1, white, 0.35), lcd: mix(foil, white, 0.42),
    cat: '#fff6ea', patch: '#f3b06b', cheek: '#ffb3b8', carton: '#dba974', 'carton-l': '#e9bf8f', 'carton-d': '#b27f4d',
    title: accent, cta: accent, ...extra
  };
  // 夜笺：深底金字，只作用于卡片。
  const dark = paper === 'night';
  const holo = paper === 'holo';
  const card = dark ? mix(luminance(bg3) > 0.12 ? mix(bg3, ink, 0.82) : bg3, '#0b0c14', 0.25) : sheet;
  // 镭射纸有深浅变化，按其中最深的一段来保证文字清楚。
  const worst = holo ? '#d8d4fa' : card;
  Object.assign(v, { 'card-paper': card, 'card-ink': dark ? readable(mix(sheet, foil, 0.15), card, 8) : readable(ink, worst, 7), 'card-title': readable(dark ? foil : v.title, worst), 'card-soft': readable(mix(dark ? sheet : ink, card, 0.35), worst) });
  // 贴纸字：粗描边保证与纸面的对比，填色再与描边拉开。
  v['pop-line'] = dark ? '#fffdf8' : v['card-ink'];
  v['pop-fill'] = [accent, foil, v.flag2, sheet].find((c) => contrast(c, v['pop-line']) >= 3) || (dark ? '#120b09' : '#fffdf8');
  const floor = v[surface];
  // 按钮要从地面上跳出来，提示文字要在地面上读得清。
  v.cta = [v.cta, accent, mix(accent, black, 0.35), foil, sheet].find((c) => distance(c, floor) > 105) || (luminance(floor) > 0.3 ? ink : sheet);
  // 中间调的按钮配黑白字都不够清楚时，把按钮压深一点。
  while (Math.max(contrast('#fffdf8', v.cta), contrast('#1a1210', v.cta)) < 4.6 || (contrast('#fffdf8', v.cta) > 3.2 && contrast('#fffdf8', v.cta) < 4.6)) v.cta = mix(v.cta, black, 0.06);
  v['on-cta'] = [mix(sheet, white, 0.4), '#fffdf8', ink, '#1a1210'].find((c) => contrast(c, v.cta) >= 4.5) || (contrast('#ffffff', v.cta) > contrast('#1a1210', v.cta) ? '#ffffff' : '#1a1210');
  v.on = readable(luminance(floor) > 0.2 ? mix(ink, floor, 0.25) : mix(sheet, foil, 0.25), floor);
  return Object.fromEntries(Object.entries(v).map(([name, value]) => ['--' + name, value]));
}
