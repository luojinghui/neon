/* 插画素材：礼物、布景与画窗的矢量绘制，颜色全部取自 palettes.ts 派生的变量。
   返回值会注入页面，只能由代码常量和已校验的日期拼成；收件人等文字另行写入文本节点。 */
import { festival, lunar, parseDay, shiftDay, small, week, type Dates } from './dates';
import { f1, seeded, stickers, svg } from './stickers';

// 全系列共用的烟花印记：火漆、吊牌、封缄都用它。
export function burst(x: number, y: number, r: number, color: string, width = 1.6) {
  let d = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const [from, to] = i % 2 ? [0.42, 0.74] : [0.3, 1];
    d += `M${f1(x + Math.cos(a) * r * from)} ${f1(y + Math.sin(a) * r * from)}L${f1(x + Math.cos(a) * r * to)} ${f1(y + Math.sin(a) * r * to)}`;
  }
  return `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/><circle cx="${x}" cy="${y}" r="${r * 0.1}" fill="${color}"/>`;
}

/* ---------- 陈设 ---------- */
export function pine(w: number, h: number, tiers: number, seed: number, star?: boolean) {
  const rand = seeded(seed);
  const cx = w / 2;
  let out = `<rect x="${cx - w * 0.035}" y="${h * 0.86}" width="${w * 0.07}" height="${h * 0.14}" fill="var(--trunk)"/>`;
  for (let i = tiers - 1; i >= 0; i--) {
    const top = h * (0.05 + (i * 0.7) / tiers);
    const bottom = h * (0.05 + ((i + 1.5) * 0.7) / tiers) + h * 0.05;
    const half = w * (0.17 + (0.33 * (i + 1)) / tiers);
    const n = 4 + i;
    let d = `M${cx} ${f1(top)}L${f1(cx + half)} ${f1(bottom)}`;
    for (let k = 0; k < n; k++) {
      const x0 = cx + half - (k * 2 * half) / n;
      const x1 = cx + half - ((k + 1) * 2 * half) / n;
      d += `Q${f1((x0 + x1) / 2)} ${f1(bottom + h * 0.035)} ${f1(x1)} ${f1(bottom)}`;
    }
    out += `<path d="${d}Z" fill="var(--tree${i % 2 ? 2 : 1})" class="lift"/>`;
    out += `<path d="M${cx} ${f1(top)}L${f1(cx - half)} ${f1(bottom)}L${f1(cx - half * 0.35)} ${f1(bottom)}Z" fill="#fff" opacity=".06"/>`;
    for (let k = 0; k < 2 + i; k++) {
      const y = top + (bottom - top) * (0.45 + rand() * 0.42);
      const reach = half * ((y - top) / (bottom - top)) * 0.72;
      out += `<circle cx="${f1(cx + (rand() * 2 - 1) * reach)}" cy="${f1(y)}" r="${f1(w * 0.016)}" fill="var(--foil)" opacity=".85"/>`;
    }
  }
  if (star) out += burst(cx, h * 0.05, w * 0.085, 'var(--foil)', w * 0.014);
  return svg(w, h, out);
}
export function plum(w: number, h: number, seed: number, flip?: boolean) {
  const rand = seeded(seed);
  const flower = (x: number, y: number, r: number, tone: number) => {
    let out = '';
    const turn = rand() * 6;
    for (let i = 0; i < 5; i++) {
      const a = turn + (i / 5) * Math.PI * 2;
      out += `<circle cx="${f1(x + Math.cos(a) * r * 0.62)}" cy="${f1(y + Math.sin(a) * r * 0.62)}" r="${f1(r * 0.56)}" fill="var(--bloom${tone})"/>`;
    }
    for (let i = 0; i < 6; i++) {
      const a = turn + (i / 6) * Math.PI * 2;
      out += `<path d="M${f1(x)} ${f1(y)}L${f1(x + Math.cos(a) * r * 0.55)} ${f1(y + Math.sin(a) * r * 0.55)}" stroke="var(--foil)" stroke-width=".8"/>`;
      out += `<circle cx="${f1(x + Math.cos(a) * r * 0.6)}" cy="${f1(y + Math.sin(a) * r * 0.6)}" r="1.2" fill="var(--foil)"/>`;
    }
    return `<g class="lift">${out}</g>`;
  };
  const p = (x: number, y: number) => `${f1(x * w)} ${f1(y * h)}`;
  const branch = `<g fill="none" stroke="var(--branch)" stroke-linecap="round" stroke-linejoin="round" class="lift">
    <path stroke-width="8" d="M${p(1.05, 0.06)}L${p(0.83, 0.17)}L${p(0.7, 0.2)}"/>
    <path stroke-width="5.5" d="M${p(0.72, 0.2)}L${p(0.55, 0.37)}L${p(0.4, 0.42)}"/>
    <path stroke-width="3" d="M${p(0.42, 0.42)}L${p(0.24, 0.56)}L${p(0.08, 0.57)}M${p(0.83, 0.17)}L${p(0.78, 0.44)}L${p(0.67, 0.62)}M${p(0.55, 0.37)}L${p(0.5, 0.62)}L${p(0.43, 0.76)}"/>
    <path stroke-width="1.8" d="M${p(0.67, 0.62)}L${p(0.65, 0.82)}M${p(0.24, 0.56)}L${p(0.17, 0.72)}M${p(0.7, 0.2)}L${p(0.5, 0.14)}L${p(0.36, 0.17)}"/></g>`;
  const spots = [[0.8, 0.2, 13, 1], [0.55, 0.37, 15, 1], [0.4, 0.42, 11, 2], [0.24, 0.56, 13, 1], [0.77, 0.46, 12, 2], [0.66, 0.64, 14, 1], [0.49, 0.64, 11, 1], [0.38, 0.17, 10, 2], [0.62, 0.17, 9, 1]];
  const buds = [[0.08, 0.57], [0.65, 0.82], [0.17, 0.72], [0.43, 0.76], [0.92, 0.12], [0.33, 0.5]];
  return svg(w, h, branch + spots.map(([x, y, r, t]) => flower(x * w, y * h, r, t)).join('') +
    buds.map(([x, y]) => `<circle cx="${f1(x * w)}" cy="${f1(y * h)}" r="4.4" fill="var(--bloom1)"/>`).join(''), '', flip ? 'style="transform:scaleX(-1)"' : '');
}
export function lantern() {
  let ribs = '';
  for (const k of [0.32, 0.66, 1]) ribs += `<ellipse cx="50" cy="104" rx="${f1(40 * k)}" ry="33" fill="none" stroke="var(--foil)" stroke-width="1" opacity=".55"/>`;
  let fringe = '';
  for (let i = -4; i <= 4; i++) fringe += `<path d="M${50 + i * 1.9} 160L${50 + i * 2.6} ${194 - Math.abs(i)}" stroke="var(--foil)" stroke-width="1.1"/>`;
  return svg(100, 200, `<path d="M50 0V64" stroke="var(--foil)" stroke-width="1.2"/>
    <circle cx="50" cy="104" r="62" fill="url(#lanternGlow)"/>
    <ellipse cx="50" cy="104" rx="41" ry="34" fill="var(--lantern)" class="lift"/><ellipse cx="50" cy="106" rx="24" ry="25" fill="#ffd58a" opacity=".22"/>${ribs}
    <rect x="32" y="64" width="36" height="8" rx="2" fill="var(--foil)"/><rect x="32" y="136" width="36" height="8" rx="2" fill="var(--foil)"/>
    <path d="M50 144V152" stroke="var(--foil)" stroke-width="1.4"/><rect x="42" y="152" width="16" height="9" rx="3" fill="var(--foil)"/>${fringe}
    <defs><radialGradient id="lanternGlow"><stop offset=".2" stop-color="#ffb35c" stop-opacity=".5"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient></defs>`);
}
export function waves() {
  // 海水纹：同心圆弧成排错落，底部最密。
  let out = '';
  for (let row = 0; row < 4; row++)
    for (let i = -1; i < 15; i++) {
      const x = i * 60 + (row % 2) * 30;
      const y = 74 + row * 28;
      out += `<circle cx="${x}" cy="${y}" r="42" fill="var(--wave${(row % 2) + 1})"/>`;
      for (const r of [41, 31, 21, 11]) out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="var(--foil)" stroke-width="1.1" opacity="${f1(0.3 + row * 0.1)}"/>`;
    }
  return svg(800, 170, out, '', 'preserveAspectRatio="xMidYMax slice"');
}
export function persimmon() {
  const fruit = (x: number, y: number, r: number) => `<g class="lift"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.86}" fill="var(--fruit)"/><ellipse cx="${x - r * 0.34}" cy="${y - r * 0.1}" rx="${r * 0.22}" ry="${r * 0.34}" fill="#fff" opacity=".2"/>
    <path d="M${x} ${y - r * 0.92}q${r * 0.6} -${r * 0.12} ${r * 0.62} ${r * 0.34}q-${r * 0.36} ${r * 0.16} -${r * 0.62} 0q-${r * 0.26} ${r * 0.16} -${r * 0.62} 0q0 -${r * 0.46} ${r * 0.62} -${r * 0.34}Z" fill="var(--calyx)"/></g>`;
  return svg(190, 330, `<g fill="none" stroke="var(--branch)" stroke-linecap="round" class="lift"><path stroke-width="5" d="M92 236C90 190 72 160 76 120C80 86 116 74 124 34"/><path stroke-width="3.4" d="M77 124C58 104 44 100 30 74M84 92C104 100 130 98 154 78M116 60C100 46 92 34 90 14"/><path stroke-width="2" d="M44 96C32 100 22 110 16 122M138 92C150 100 156 110 158 120"/></g>
    ${fruit(30, 84, 17)}${fruit(156, 92, 19)}${fruit(88, 28, 14)}${fruit(124, 46, 16)}${fruit(18, 134, 13)}
    <path class="lift" d="M72 208H114Q112 226 126 246Q142 272 130 304Q126 318 116 322H70Q60 318 56 304Q44 272 60 246Q74 226 72 208Z" fill="var(--vase)"/>
    <path d="M72 208H114L113 215H73Z" fill="#000" opacity=".12"/><path d="M61 246Q46 272 57 304Q61 318 71 322H80Q62 288 78 246Q84 230 82 216H75Q74 230 61 246Z" fill="#fff" opacity=".14"/>
    <path d="M51 276H135" stroke="var(--paper)" stroke-width="1.6" opacity=".6"/><path d="M52 282H134" stroke="var(--paper)" stroke-width=".8" opacity=".6"/>`);
}
export function bunting() {
  let out = '<path d="M-10 8Q210 88 430 8" fill="none" stroke="var(--string)" stroke-width="1.6"/>';
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const x = -10 + 440 * t;
    const y = 8 + 160 * t * (1 - t);
    const tilt = (0.5 - t) * -40;
    out += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(-tilt * 0.9)})" class="lift"><path d="M-17 0H17L0 40Z" fill="var(--flag${(i % 3) + 1})"/><path d="M-17 0H17L15 5H-15Z" fill="#000" opacity=".1"/></g>`;
  }
  return svg(420, 90, out, '', 'preserveAspectRatio="xMidYMin slice"');
}
export function leaves(w: number, h: number, count: number, seed: number) {
  // 尤加利枝：沿曲线对生圆叶，叶片向梢头变小。
  const rand = seeded(seed);
  const at = (t: number) => [w * (0.06 + 0.86 * t), h * (0.94 - 0.98 * t + 0.42 * t * (1 - t) * 2 * (t - 0.2))];
  let out = `<path d="M${at(0).map(f1).join(' ')}${Array.from({ length: 16 }, (_, i) => 'L' + at((i + 1) / 16).map(f1).join(' ')).join('')}" fill="none" stroke="var(--stem)" stroke-width="2.4" stroke-linecap="round"/>`;
  for (let i = 0; i < count; i++) {
    const t = 0.08 + (i / count) * 0.9;
    const [x, y] = at(t);
    const r = (1 - t * 0.58) * w * 0.105;
    for (const side of [-1, 1]) {
      const angle = -48 + side * (58 + rand() * 18);
      out += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)})" class="lift"><ellipse cx="${f1(r * 1.1)}" rx="${f1(r)}" ry="${f1(r * 0.8)}" fill="var(--leaf${((i + (side > 0 ? 1 : 0)) % 3) + 1})"/><path d="M0 0H${f1(r * 1.7)}" stroke="#fff" stroke-width=".7" opacity=".28"/></g>`;
    }
  }
  return svg(w, h, out);
}
export const hills = () => svg(400, 200, `<path d="M0 74Q70 20 160 62T400 40V200H0Z" fill="var(--ground3)"/><path d="M0 92Q90 52 210 86T400 74V200H0Z" fill="var(--ground2)"/><path d="M0 118Q120 98 230 112T400 104V200H0Z" fill="var(--ground1)"/>`, '', 'preserveAspectRatio="none"');
export function cloth() {
  let scallop = 'M0 0H840V64';
  for (let i = 0; i < 14; i++) scallop += `q-30 34 -60 0`;
  let dots = '';
  for (let i = 0; i < 14; i++) dots += `<circle cx="${30 + i * 60}" cy="62" r="3.2" fill="var(--ground3)"/><circle cx="${i * 60}" cy="44" r="2" fill="var(--ground3)"/>`;
  return svg(840, 240, `<rect width="840" height="240" fill="var(--ground2)"/><path d="${scallop}Z" fill="var(--ground1)" class="lift"/>${dots}<path d="M0 22H840" stroke="var(--ground3)" stroke-width="1.4" stroke-dasharray="7 5"/>`, '', 'preserveAspectRatio="xMidYMin slice"');
}

/* ---------- 礼物 ---------- */
export const tag = '<div class="tag"><i></i><span data-text="to"></span></div>';
export function box() {
  const bow = (side: number) => `<g transform="${side < 0 ? '' : 'translate(200 0) scale(-1 1)'}">
      <path d="M96 76C78 88 60 96 40 118L58 116L66 128C82 110 94 98 104 84Z" fill="var(--accent-d)"/>
      <path d="M100 76C82 26 34 2 14 26C-4 50 44 84 100 76Z" fill="var(--accent)"/>
      <path d="M94 72C76 44 42 28 30 40C22 52 56 74 94 72Z" fill="var(--accent-d)"/>
      <path d="M22 26C40 8 74 30 92 64" fill="none" stroke="#fff" stroke-width="1.6" opacity=".28" stroke-linecap="round"/></g>`;
  return `<div class="gift box"><div class="glow"></div>
    ${svg(260, 170, `<defs><pattern id="plaid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M6 0V26M0 6H26" stroke="var(--tree1)" stroke-width="3.4" opacity=".11"/><path d="M17 0V26M0 17H26" stroke="var(--accent)" stroke-width="1" opacity=".42"/></pattern>
      <linearGradient id="side"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a1408" stop-opacity=".26"/></linearGradient>
      <linearGradient id="under" x2="0" y2="1"><stop stop-color="#2a1408" stop-opacity=".4"/><stop offset="1" stop-color="#2a1408" stop-opacity="0"/></linearGradient></defs>
      <rect x="20" width="220" height="166" rx="3" fill="var(--wrap)"/><rect x="20" width="220" height="166" rx="3" fill="url(#plaid)"/>
      <rect x="113" width="34" height="166" fill="var(--accent)"/><path d="M116 0V166M144 0V166" stroke="#fff" stroke-width="1" opacity=".22"/>
      <rect x="20" width="220" height="166" rx="3" fill="url(#side)"/><rect x="20" width="220" height="20" fill="url(#under)"/>`, 'box-body')}
    <div class="box-lid">${svg(260, 56, `<rect x="9" y="4" width="242" height="48" rx="4" fill="var(--wrap)"/><rect x="9" y="4" width="242" height="48" rx="4" fill="url(#plaid)"/><rect x="111" y="4" width="38" height="48" fill="var(--accent)"/><path d="M114 4V52M146 4V52" stroke="#fff" opacity=".22"/><rect x="9" y="4" width="242" height="48" rx="4" fill="url(#side)"/><path d="M12 5.5H248" stroke="#fff" stroke-width="1.6" opacity=".5"/>`)}</div>
    <div class="bow">${svg(200, 130, bow(-1) + bow(1) + `<rect x="84" y="58" width="32" height="30" rx="10" fill="var(--accent)" class="lift"/><path d="M91 63Q96 73 91 83M109 63Q104 73 109 83" stroke="var(--accent-d)" stroke-width="1.6" fill="none"/>`)}</div>${tag}</div>`;
}
export function calendar(card: Dates) {
  const page = (cls: string, d: Date) => {
    const l = lunar(d);
    return `<div class="page ${cls}"><div class="page-top"><span>${d.getFullYear()}</span><b>${small(d.getMonth() + 1)}月</b><span>${week(d)}</span></div><strong>${d.getDate()}</strong><div class="page-foot"><span>${[festival(d), l && (festival(d) ? l.text : '农历' + l.text)].filter(Boolean).join(' · ')}</span></div></div>`;
  };
  const next = parseDay(card.calendar || card.date);
  return `<div class="gift calendar">${svg(240, 60, '<path d="M60 58L120 10L180 58" fill="none" stroke="var(--string)" stroke-width="1.8"/><circle cx="120" cy="10" r="5" fill="var(--foil)" class="lift"/><circle cx="118.6" cy="8.6" r="1.6" fill="#fff" opacity=".7"/>', 'hang')}
    <div class="board"></div><div class="stack"></div>${page('page-new', next)}${page('page-old', shiftDay(next, -1))}
    <div class="binding"><i></i><i></i></div>${tag}</div>`;
}
export function packet() {
  // 每行鱼鳞盖住上一行，只留弧顶。
  let rows = '';
  for (let row = 0; row < 14; row++)
    for (let i = -1; i < 7; i++) {
      const x = i * 38 + (row % 2) * 19;
      const y = 112 + row * 17;
      rows += `<circle cx="${x}" cy="${y}" r="19" fill="var(--pk)"/>` + [18.4, 12.6, 6.8].map((r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="var(--pk-line)" stroke-width=".9" opacity=".34"/>`).join('');
    }
  return `<div class="gift packet"><div class="glow"></div>${svg(220, 330, '<rect width="220" height="330" rx="8" fill="var(--pk-d)"/>', 'packet-back')}
    ${svg(220, 330, `<defs><clipPath id="pk"><path d="M0 14Q110 96 220 14V322Q220 330 212 330H8Q0 330 0 322Z"/></clipPath><linearGradient id="pkShade" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2b0303" stop-opacity=".3"/></linearGradient></defs>
      <g clip-path="url(#pk)"><rect width="220" height="330" fill="var(--pk)"/>${rows}<rect width="220" height="330" fill="url(#pkShade)"/></g>
      <rect x="9" y="110" width="202" height="211" rx="4" fill="none" stroke="var(--pk-line)" stroke-width="1.2" opacity=".75"/>`, 'packet-front')}
    <div class="flap packet-flap"><div class="face">${svg(220, 124, `<path d="M0 8Q0 0 8 0H212Q220 0 220 8V44Q110 146 0 44Z" fill="var(--pk-l)"/><path d="M8 48Q110 138 212 48" fill="none" stroke="var(--pk-line)" stroke-width="1.4"/>`)}
      <div class="fu">${svg(80, 80, `<circle cx="40" cy="40" r="37" fill="var(--pk-line)"/><circle cx="40" cy="40" r="32.5" fill="none" stroke="var(--pk-d)" stroke-width="1" opacity=".7"/>${burst(40, 40, 26, 'var(--pk-d)', 2.2)}`)}</div></div>
      <div class="back">${svg(220, 124, '<path d="M0 8Q0 0 8 0H212Q220 0 220 8V44Q110 146 0 44Z" fill="var(--pk-d)"/>')}</div></div>${tag}</div>`;
}
export function cake() {
  const drip = (x: number, w: number, y: number, seed: number) => {
    const rand = seeded(seed);
    const n = Math.round(w / 20);
    let d = `M${x} ${y}H${x + w}V${y + 14}`;
    for (let i = 0; i < n; i++) {
      const s = w / n;
      const drop = 8 + rand() * 18;
      d += `q0 ${f1(drop)} -${f1(s * 0.5)} ${f1(drop)}q-${f1(s * 0.5)} 0 -${f1(s * 0.5)} -${f1(drop)}`;
    }
    return `<path d="${d}Z" fill="var(--icing)" class="lift"/>`;
  };
  const berry = (x: number, y: number, r = 9) => `<g class="lift"><circle cx="${x}" cy="${y}" r="${r}" fill="var(--accent)"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.24}" fill="#fff" opacity=".55"/></g>`;
  const cream = (x: number, y: number) => `<path class="lift" d="M${x - 11} ${y}q-2 -9 6 -11q0 -7 5 -9q5 2 5 9q8 2 6 11Z" fill="var(--cream)"/>`;
  let pearls = '';
  for (let i = 0; i < 19; i++) pearls += `<circle cx="${44 + i * 10.7}" cy="253" r="5" fill="var(--cream)"/>`;
  for (let i = 0; i < 13; i++) pearls += `<circle cx="${77 + i * 10.5}" cy="171" r="4.4" fill="var(--cream)"/>`;
  return `<div class="gift cake"><div class="halo"></div>${svg(280, 330, `<defs><linearGradient id="cakeSide"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3a1018" stop-opacity=".28"/></linearGradient></defs>
    <path d="M112 268H168L160 306Q160 312 184 316V322H96V316Q120 312 120 306Z" fill="var(--stand)"/><ellipse cx="140" cy="264" rx="126" ry="13" fill="var(--stand)" class="lift"/><ellipse cx="140" cy="260" rx="122" ry="10" fill="#fff" opacity=".22"/>
    <rect x="38" y="176" width="204" height="82" rx="6" fill="var(--cake)"/><rect x="38" y="212" width="204" height="9" fill="var(--jam)" opacity=".7"/>${drip(38, 204, 174, 31)}<rect x="38" y="174" width="204" height="84" rx="6" fill="url(#cakeSide)"/>
    <rect x="70" y="102" width="140" height="74" rx="6" fill="var(--cake)"/><rect x="70" y="136" width="140" height="8" fill="var(--jam)" opacity=".7"/>${drip(70, 140, 100, 77)}<rect x="70" y="100" width="140" height="76" rx="6" fill="url(#cakeSide)"/>${pearls}
    ${[84, 112, 168, 196].map((x) => cream(x, 102)).join('')}${berry(98, 95)}${berry(182, 95)}${berry(54, 169, 8)}${berry(226, 169, 8)}`, 'cake-body')}
    <div class="candle">${svg(20, 66, '<defs><clipPath id="cd"><rect x="4" width="12" height="66" rx="3"/></clipPath></defs><g clip-path="url(#cd)"><rect width="20" height="66" fill="var(--cream)"/><path d="M0 12L20 2V9L0 19ZM0 30L20 20V27L0 37ZM0 48L20 38V45L0 55ZM0 66L20 56V63L0 73Z" fill="var(--accent)"/></g>')}<i class="wick"></i>
      <div class="flame">${svg(30, 50, '<path d="M15 0C18 13 28 20 26 34C25 44 20 49 15 49C10 49 5 44 4 34C2 21 13 16 15 0Z" fill="#ffb347"/><path d="M15 17C17 25 22 29 21 37C20 44 17 47 15 47C12 47 9 44 9 38C9 30 14 27 15 17Z" fill="#fff0c4"/>')}</div>
      <div class="smoke">${svg(40, 110, '<path d="M20 108C4 88 34 76 20 54C8 36 30 26 22 2" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/>')}</div></div>${tag}</div>`;
}
export function envelope() {
  const half = (side: string) => `<div class="wax wax-${side}">${svg(70, 70, `<path d="M35 3C44 1 50 8 57 12C66 17 65 26 67 35C69 45 61 50 57 57C51 66 43 65 34 67C24 69 19 61 12 57C3 52 5 43 3 34C1 25 9 19 13 12C18 5 26 5 35 3Z" fill="var(--accent)"/><circle cx="35" cy="35" r="23" fill="var(--accent-d)" opacity=".55"/><circle cx="35" cy="36" r="22" fill="var(--accent)"/><path d="M12 20Q20 8 34 7" stroke="#fff" stroke-width="2.4" fill="none" opacity=".35" stroke-linecap="round"/>${burst(35, 36, 17, 'var(--accent-d)', 2.2)}`)}${svg(70, 70, `<g transform="translate(35 36) scale(1.22)">${stickers.heart}</g>`, 'seal')}</div>`;
  return `<div class="gift envelope"><div class="glow"></div>${svg(300, 206, '<rect width="300" height="206" rx="5" fill="var(--env-d)"/>', 'env-back')}
    ${svg(300, 206, `<path d="M0 4L134 112Q150 124 166 112L300 4V201Q300 206 295 206H5Q0 206 0 201Z" fill="var(--env)"/><path d="M2 204L128 104M298 204L172 104" stroke="#3b2a18" stroke-width="1" opacity=".16"/><path d="M0 206L132 108Q150 96 168 108L300 206Z" fill="var(--env-l)" class="lift"/>`, 'env-front')}
    <div class="flap env-flap"><div class="face">${svg(300, 134, '<path d="M0 5Q0 0 5 0H295Q300 0 300 5L164 126Q150 138 136 126Z" fill="var(--env-l)"/><path d="M3 7L138 124Q150 134 162 124L297 7" fill="none" stroke="#3b2a18" stroke-width="1" opacity=".16"/>')}</div>
      <div class="back">${svg(300, 134, '<defs><pattern id="liner" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M12 5V19M5 12H19M7 7L17 17M17 7L7 17" stroke="var(--foil)" stroke-width="1" stroke-linecap="round" opacity=".65"/></pattern></defs><path d="M0 5Q0 0 5 0H295Q300 0 300 5L164 126Q150 138 136 126Z" fill="var(--accent-d)"/><path d="M0 5Q0 0 5 0H295Q300 0 300 5L164 126Q150 138 136 126Z" fill="url(#liner)"/>')}</div></div>
    ${half('l')}${half('r')}${tag}</div>`;
}

/* ---------- 卡面 ---------- */
export function sprig(w: number, h: number, seed: number) {
  // 松枝与浆果，压在圣诞窗的下沿。
  const rand = seeded(seed);
  let out = '';
  for (const [x0, y0, x1, y1] of [[0.5, 0.68, 0.02, 0.4], [0.5, 0.68, 0.98, 0.4], [0.5, 0.7, 0.17, 0.74], [0.5, 0.7, 0.83, 0.74]]) {
    let needles = '';
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const x = (x0 + (x1 - x0) * t) * w;
      const y = (y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 0.06) * h;
      const base = Math.atan2(y1 - y0, (x1 - x0) * 2.6);
      const len = (17 - t * 7) * (0.9 + rand() * 0.2);
      for (const side of [-0.75, 0.75]) needles += `M${f1(x)} ${f1(y)}L${f1(x + Math.cos(base + side) * len)} ${f1(y + Math.sin(base + side) * len)}`;
    }
    out += `<path d="${needles}" stroke="var(--tree${x0 > x1 ? 1 : 2})" stroke-width="2.2" stroke-linecap="round" class="lift"/>`;
  }
  for (const [x, y, r] of [[0.46, 0.66, 7], [0.54, 0.62, 8], [0.51, 0.78, 6.5], [0.22, 0.62, 4], [0.79, 0.6, 4.5]]) out += `<g class="lift"><circle cx="${x * w}" cy="${y * h}" r="${r}" fill="var(--accent)"/><circle cx="${x * w - r * 0.3}" cy="${y * h - r * 0.3}" r="${r * 0.25}" fill="#fff" opacity=".6"/></g>`;
  return svg(w, h, out);
}
export function stampFrame() {
  // 邮票齿孔：外框用圆孔挖边，画窗留空。
  const w = 196, h = 226, gap = 14;
  let holes = '';
  for (let x = gap / 2; x < w; x += gap) holes += `<circle cx="${x}" cy="0" r="4"/><circle cx="${x}" cy="${h}" r="4"/>`;
  for (let y = gap / 2 + 1; y < h; y += (h - 2) / 16) holes += `<circle cx="0" cy="${f1(y)}" r="4"/><circle cx="${w}" cy="${f1(y)}" r="4"/>`;
  return svg(w, h, `<defs><mask id="perf"><rect width="${w}" height="${h}" fill="#fff"/><g fill="#000">${holes}<rect x="13" y="13" width="170" height="200" rx="2"/></g></mask></defs><rect width="${w}" height="${h}" fill="var(--stamp)" mask="url(#perf)"/><rect x="13" y="13" width="170" height="200" rx="2" fill="none" stroke="var(--accent)" stroke-width="1" opacity=".5"/>`, 'stamp');
}
export const postmark = (card: Dates) => `<div class="postmark"><b>${card.date.slice(5).replace('-', '.')}</b><small>${card.date.slice(0, 4)}</small>${svg(117.3, 88, `<g fill="none" stroke="var(--accent)" stroke-width="1.5"><circle cx="42" cy="44" r="36"/><circle cx="42" cy="44" r="31" stroke-width=".8"/>${[26, 38, 50, 62].map((y) => `<path d="M80 ${y}q8 -6 16 0t16 0" opacity=".7"/>`).join('')}</g>`)}</div>`;
export const ring = () => svg(240, 240, '<circle cx="120" cy="120" r="104" fill="none" stroke="var(--foil)" stroke-width="4"/><circle cx="120" cy="120" r="111" fill="none" stroke="var(--foil)" stroke-width="1"/>', 'moon-ring');
export function rays() {
  let d = '';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const to = i % 2 ? 122 : 134;
    d += `M${f1(140 + Math.cos(a) * 112)} ${f1(140 + Math.sin(a) * 112)}L${f1(140 + Math.cos(a) * to)} ${f1(140 + Math.sin(a) * to)}`;
  }
  return svg(280, 280, `<path d="${d}" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round"/><circle cx="140" cy="140" r="104" fill="none" stroke="var(--accent)" stroke-width="3"/>`, 'rays');
}
export function garland() {
  let out = '';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x = 130 + Math.cos(a) * 118;
    const y = 120 + Math.sin(a) * 108;
    out += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1((a * 180) / Math.PI + 90)})"><path d="M-13 0Q0 -17 13 0Z" fill="var(--flag${(i % 3) + 1})"/></g>`;
  }
  return svg(260, 240, out + '<ellipse cx="130" cy="120" rx="114" ry="104" fill="none" stroke="var(--cream)" stroke-width="5"/><ellipse cx="130" cy="120" rx="109" ry="99" fill="none" stroke="var(--foil)" stroke-width="1.2"/>', 'garland');
}
export function flecks() {
  // 洒金宣：大小、疏密都不规则的金箔碎片。
  const rand = seeded(41);
  let out = '';
  for (let i = 0; i < 90; i++) {
    const r = 0.5 + rand() ** 4 * 2.6;
    out += `<path transform="translate(${f1(rand() * 318)} ${f1(rand() * 556)}) rotate(${f1(rand() * 360)}) scale(${f1(r)})" d="M-1 -.4L.3 -1L1 .2L.1 .9Z" opacity="${f1(0.35 + rand() * 0.5)}"/>`;
  }
  return svg(318, 556, `<g fill="var(--foil)">${out}</g>`, 'flecks');
}
export const arch = () => svg(212, 246, '<path d="M6 246V106A100 100 0 0 1 206 106V246" fill="none" stroke="var(--foil)" stroke-width="3"/><path d="M106 6V246M6 128H206" stroke="var(--paper)" stroke-width="5"/><path d="M106 6V246M6 128H206" stroke="var(--foil)" stroke-width="1"/>', 'arch');
