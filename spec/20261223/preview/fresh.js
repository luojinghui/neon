/* ---------- 年轻系列：贴纸、像素、扭蛋、演出现场、千禧弹窗 ---------- */
const smooth = 'stroke-linecap="round" stroke-linejoin="round"';
// 模切贴纸：先铺一圈白边，再画图案。不依赖滤镜，手机浏览器表现一致。
const die = (outline, body) => `<path d="${outline}" fill="#fff" stroke="#fff" stroke-width="9" ${smooth} class="lift"/>${body}`;
const heartPath = 'M0 22C-34 0 -26 -24 -11 -23C-4 -22 0 -16 0 -12C0 -16 4 -22 11 -23C26 -24 34 0 0 22Z';
const starPath = (() => {
  let d = '';
  for (let i = 0; i < 10; i++) d += (i ? 'L' : 'M') + f1(Math.cos(i * 0.6283 - 1.5708) * (i % 2 ? 12 : 25)) + ' ' + f1(Math.sin(i * 0.6283 - 1.5708) * (i % 2 ? 12 : 25));
  return d + 'Z';
})();
const sparkPath = 'M0 -26Q3 -3 26 0Q3 3 0 26Q-3 3 -26 0Q-3 -3 0 -26Z';
const boltPath = 'M6 -28L-17 5H-2L-8 28L17 -7H2Z';
const petalPath = 'M0 -6C-13 -30 13 -30 0 -6C18 -26 30 -4 6 0C30 6 16 28 2 7C0 32 -22 20 -5 4C-30 10 -30 -14 -6 -2C-24 -20 -4 -32 0 -6Z';
const cloudPath = 'M-24 14C-36 14 -36 -4 -22 -4C-22 -20 0 -24 5 -10C14 -18 28 -10 24 0C36 0 36 14 24 14Z';
const bowPath = 'M0 0C-14 -20 -34 -18 -32 0C-34 18 -14 20 0 0C14 20 34 18 32 0C34 -18 14 -20 0 0Z';
const stickers = {
  heart: die(heartPath, `<path d="${heartPath}" fill="var(--accent)"/><path d="M-15 -13Q-19 -7 -16 -1" fill="none" stroke="#fff" stroke-width="3.4" ${smooth} opacity=".85"/>`),
  star: die(starPath, `<path d="${starPath}" fill="var(--foil)" stroke="var(--foil)" stroke-width="4" ${smooth}/><circle cx="-6" cy="0" r="2.2" fill="var(--ink)"/><circle cx="6" cy="0" r="2.2" fill="var(--ink)"/><path d="M-4 6Q0 10 4 6" fill="none" stroke="var(--ink)" stroke-width="2" ${smooth}/>`),
  spark: die(sparkPath, `<path d="${sparkPath}" fill="var(--flag2)"/>`),
  bolt: die(boltPath, `<path d="${boltPath}" fill="var(--foil)" stroke="var(--ink)" stroke-width="2" ${smooth}/>`),
  smile: die('M-25 0A25 25 0 1 1 25 0A25 25 0 1 1 -25 0Z', `<circle r="25" fill="var(--foil)"/><ellipse cx="-8" cy="-6" rx="2.8" ry="5" fill="var(--ink)"/><ellipse cx="8" cy="-6" rx="2.8" ry="5" fill="var(--ink)"/><path d="M-14 4Q0 22 14 4" fill="none" stroke="var(--ink)" stroke-width="3" ${smooth}/>`),
  daisy: die('M-27 0A27 27 0 1 1 27 0A27 27 0 1 1 -27 0Z', [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${f1(Math.cos(i * 1.047) * 15)}" cy="${f1(Math.sin(i * 1.047) * 15)}" r="11" fill="var(--flag2)"/>`).join('') + '<circle r="9.5" fill="var(--foil)"/>'),
  cloud: die(cloudPath, `<path d="${cloudPath}" fill="var(--sticker)"/><circle cx="-8" cy="3" r="2" fill="var(--ink)"/><circle cx="8" cy="3" r="2" fill="var(--ink)"/><path d="M-3 7Q0 10 3 7" fill="none" stroke="var(--ink)" stroke-width="1.8" ${smooth}/>`),
  bow: die(bowPath, `<path d="M-3 4L-15 30L-5 26L0 34L5 26L15 30L3 4Z" fill="#fff" stroke="#fff" stroke-width="8" ${smooth}/><path d="M-3 4L-15 30L-5 26L0 34L5 26L15 30L3 4Z" fill="var(--accent-d)"/><path d="${bowPath}" fill="var(--accent)"/><path d="M-9 0Q-20 -8 -25 -4M9 0Q20 -8 25 -4" fill="none" stroke="var(--accent-d)" stroke-width="2.4" ${smooth}/><rect x="-6" y="-7" width="12" height="14" rx="5" fill="var(--accent-d)"/>`),
  cherry: die('M-23 13A12 12 0 1 1 1 13A12 12 0 1 1 25 15A12 12 0 0 1 1 15A12 12 0 0 1 -23 13ZM-10 6L8 -24L14 8Z', `<path d="M-11 4Q-6 -14 8 -25Q8 -8 13 5" fill="none" stroke="var(--leaf2)" stroke-width="3" ${smooth}/><path d="M8 -25Q24 -30 27 -17Q15 -13 8 -25Z" fill="var(--leaf1)"/><circle cx="-11" cy="13" r="11.5" fill="var(--accent)"/><circle cx="13" cy="15" r="11.5" fill="var(--accent)"/><circle cx="-15" cy="9" r="2.6" fill="#fff" opacity=".8"/><circle cx="9" cy="11" r="2.6" fill="#fff" opacity=".8"/>`)
};
const stick = (name, x, y, scale = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${stickers[name]}</g>`;
// 像素画：字符即颜色，点表示透明。
function pixels(rows, colors, size, x = 0, y = 0) {
  return rows.map((row, j) => [...row].map((c, i) => (colors[c] ? `<rect x="${x + i * size}" y="${y + j * size}" width="${size + 0.4}" height="${size + 0.4}" fill="${colors[c]}"/>` : '')).join('')).join('');
}
const pixelHeart = ['.xx.xx.', 'xwxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'];
const pixelCloud = ['....wwww......', '..wwwwwwww....', '.wwwwwwwwwwww.', 'wwwwwwwwwwwwww', 'wwwwwwwwwwwwww', '.ssssssssssss.'];
const pixelStar = ['...x...', '...x...', '..xxx..', 'xxxxxxx', '..xxx..', '...x...', '...x...'];
const pixelCursor = ['k.......', 'kk......', 'kwk.....', 'kwwk....', 'kwwwk...', 'kwwwwk..', 'kwwwwwk.', 'kwwkkkkk', 'kwkwk...', 'kk.kwk..', 'k..kwk..', '....k...'];

/* 礼物 */
function gacha() {
  const ball = (x, y, tone, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="21" fill="var(--${tone})"/><path d="M-21 0A21 21 0 0 1 21 0Z" fill="#fff" opacity=".72"/><path d="M-21 0H21" stroke="var(--ink)" stroke-width="1.4" opacity=".3"/><path d="M-13 -9Q-9 -15 -3 -16" fill="none" stroke="#fff" stroke-width="3" ${smooth}/></g>`;
  const balls = [[52, 146, 'accent', 20], [94, 152, 'foil', -30], [138, 150, 'flag2', 60], [180, 146, 'accent', -15], [72, 112, 'flag2', 45], [115, 114, 'accent', 100], [158, 112, 'foil', 10], [96, 78, 'foil', -50], [140, 76, 'flag2', 30]].map((b) => ball(...b)).join('');
  const half = (top) => `<div class="cap ${top ? 'cap-top' : 'cap-low'}">${svg(130, 66, top ? '<path d="M3 65A62 62 0 0 1 127 65Z" fill="#fff" opacity=".88"/><path d="M22 44Q32 20 58 13" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M3 60H127V65H3Z" fill="var(--ink)" opacity=".12"/>' : '<path d="M3 1A62 62 0 0 0 127 1Z" fill="var(--foil)"/><path d="M3 1H127V7H4Z" fill="var(--ink)" opacity=".16"/>')}</div>`;
  return `<div class="gift gacha">${svg(230, 330, `<defs><clipPath id="dome"><path d="M22 172V92Q22 16 98 16H132Q208 16 208 92V172Z"/></clipPath></defs>
    <path d="M38 306H74V322Q74 328 68 328H44Q38 328 38 322ZM156 306H192V322Q192 328 186 328H162Q156 328 156 322Z" fill="var(--ink)"/>
    <path d="M22 178V92Q22 16 98 16H132Q208 16 208 92V178Z" fill="var(--sticker)"/><g clip-path="url(#dome)">${balls}<path d="M40 150V94Q42 44 84 34" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".75"/></g>
    <path d="M22 178V92Q22 16 98 16H132Q208 16 208 92V178Z" fill="none" stroke="var(--stamp)" stroke-width="7"/><path d="M78 20Q78 4 92 4H138Q152 4 152 20Z" fill="var(--pk-d)"/>
    <rect x="8" y="170" width="214" height="142" rx="24" fill="var(--pk)"/><path d="M8 194Q8 170 32 170H198Q222 170 222 194V198H8Z" fill="var(--pk-d)"/>
    <rect x="26" y="210" width="178" height="86" rx="16" fill="var(--stamp)"/><rect x="134" y="222" width="54" height="62" rx="12" fill="var(--ink)"/><path d="M134 262H188V272Q188 284 176 284H146Q134 284 134 272Z" fill="var(--pk-d)"/>${stick('heart', 111, 226, 0.34, -10)}${stick('star', 113, 280, 0.32, 12)}`, 'gacha-body')}
    <div class="knob">${svg(64, 64, '<circle cx="32" cy="32" r="30" fill="var(--foil)"/><circle cx="32" cy="32" r="24" fill="#fff" opacity=".35"/><rect x="6" y="24" width="52" height="16" rx="8" fill="var(--accent-d)"/><rect x="10" y="26" width="30" height="4" rx="2" fill="#fff" opacity=".4"/>')}</div>
    <div class="capsule">${half(false)}${half(true)}</div>${tag}</div>`;
}
function pack() {
  const zig = (y, dir) => Array.from({ length: 20 }, () => `l5 ${dir * 6}l5 ${-dir * 6}`).join('');
  const foilDefs = '<defs><linearGradient id="holo" x2="1" y2="1"><stop stop-color="var(--pk-l)"/><stop offset=".22" stop-color="var(--foil)"/><stop offset=".42" stop-color="var(--pk)"/><stop offset=".62" stop-color="var(--flag2)"/><stop offset=".8" stop-color="var(--pk-l)"/><stop offset="1" stop-color="var(--pk-d)"/></linearGradient></defs>';
  let crimp = '';
  for (let i = 0; i < 12; i++) crimp += `M0 ${276 + i * 2.6}H200`;
  return `<div class="gift pack"><div class="glow"></div>${svg(200, 312, '<path d="M4 36H196V300H4Z" fill="var(--pk-d)"/>', 'pack-back')}
    <div class="pack-body">${svg(200, 312, `${foilDefs}<path d="M0 42H200V304${Array.from({ length: 20 }, () => 'l-5 6l-5 -6').join('')}Z" fill="url(#holo)"/><path d="${crimp}" stroke="#fff" stroke-width="1" opacity=".4"/>
      <path d="M0 42H16Q10 160 18 274H0ZM200 42H184Q190 160 182 274H200Z" fill="#fff" opacity=".2"/><path d="M34 42L120 274H152L66 42Z" fill="#fff" opacity=".17"/>
      <g transform="translate(100 150) scale(2.5)">${stickers.star}</g>${stick('heart', 42, 82, 0.62, -16)}${stick('spark', 160, 90, 0.62, 10)}${stick('bolt', 40, 226, 0.6, -10)}`)}</div>
    <div class="pack-strip">${svg(200, 50, `${foilDefs}<path d="M0 8${zig(8, -1)}V43H0Z" fill="url(#holo)"/><path d="M0 14H200M0 18H200M0 22H200M0 26H200" stroke="#fff" stroke-width="1" opacity=".5"/><path d="M0 42H200" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="5 4" opacity=".4"/><path d="M178 30l8 6l-8 6" fill="none" stroke="var(--ink)" stroke-width="2.4" ${smooth} opacity=".65"/>`)}</div>${tag}</div>`;
}
function handheld() {
  const gift = ['..xx.xx..', '...xxx...', 'aaaaxaaaa', 'aaaaxaaaa', '.aaaxaaa.', '.aaaxaaa.', '.aaaxaaa.'];
  let holes = '';
  for (let i = 0; i < 4; i++) holes += `<path d="M${150 + i * 13} 304L${162 + i * 13} 276" stroke="var(--pk-d)" stroke-width="5" stroke-linecap="round"/>`;
  return `<div class="gift handheld">${svg(222, 336, `<path d="M20 2H202Q220 2 220 20V270Q220 334 156 334H20Q2 334 2 316V20Q2 2 20 2Z" fill="var(--pk)"/><path d="M20 2H202Q220 2 220 20V24H2V20Q2 2 20 2Z" fill="var(--pk-l)"/><path d="M8 24V312Q8 326 22 328" fill="none" stroke="#fff" stroke-width="4" opacity=".28" stroke-linecap="round"/>
    <path d="M26 36H196Q204 36 204 44V166Q204 188 182 188H26Q18 188 18 180V44Q18 36 26 36Z" fill="var(--ink)"/><circle cx="29" cy="98" r="3.4" fill="var(--accent)"/>
    <g fill="var(--ink)"><rect x="46" y="204" width="24" height="70" rx="6"/><rect x="23" y="227" width="70" height="24" rx="6"/></g><circle cx="58" cy="239" r="7" fill="#fff" opacity=".14"/>
    <circle cx="138" cy="252" r="18" fill="var(--pk-d)"/><circle cx="138" cy="249" r="17" fill="var(--foil)"/><g fill="var(--pk-d)"><rect x="66" y="294" width="28" height="9" rx="4.5" transform="rotate(-24 80 298)"/><rect x="104" y="294" width="28" height="9" rx="4.5" transform="rotate(-24 118 298)"/></g>${holes}`, 'handheld-body')}
    <div class="key-a">${svg(44, 48, '<circle cx="22" cy="26" r="20" fill="var(--pk-d)"/><circle class="cap-a" cx="22" cy="21" r="19" fill="var(--flag2)"/><path d="M16 28L22 13L28 28M18 23H26" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')}</div>
    <div class="lcd">${svg(160, 124, `<rect width="160" height="124" rx="4" fill="var(--lcd)"/>${Array.from({ length: 15 }, (_, i) => `<path d="M0 ${i * 8 + 6}H160" stroke="#fff" stroke-width="1" opacity=".22"/>`).join('')}<g class="blip">${pixels(gift, { x: 'var(--accent)', a: 'var(--ink)' }, 7, 48.5, 34)}</g>${pixels(pixelHeart, { x: 'var(--accent)', w: '#fff' }, 3, 12, 12)}${pixels(pixelHeart, { x: 'var(--accent)', w: '#fff' }, 3, 38, 12)}${pixels(pixelStar, { x: 'var(--ink)' }, 3, 128, 11)}<path d="M20 104H140" stroke="var(--ink)" stroke-width="6" stroke-dasharray="6 3"/>`)}</div>${tag}</div>`;
}
function kitten() {
  return `<div class="gift kitten"><div class="glow"></div>${svg(260, 280, '<path d="M26 112H234V262H26Z" fill="var(--carton-d)"/><path d="M26 112L6 82L58 74L70 112ZM234 112L254 82L202 74L190 112Z" fill="var(--carton-d)"/>', 'carton-back')}
    <div class="cat">${svg(160, 170, `<path d="M26 66L22 12Q22 4 30 9L68 34ZM134 66L138 12Q138 4 130 9L92 34Z" fill="var(--cat)"/><path d="M34 50L32 24L54 38Z" fill="var(--cheek)"/><path d="M126 50L128 24L106 38Z" fill="var(--cheek)"/>
      <path d="M80 26C128 26 146 58 146 90C146 124 116 142 80 142C44 142 14 124 14 90C14 58 32 26 80 26Z" fill="var(--cat)"/><path d="M80 26C104 26 121 34 131 46Q124 74 100 68Q86 60 84 26Z" fill="var(--patch)"/><path d="M138 13Q138 4 130 9L92 34L131 48Z" fill="var(--patch)"/><path d="M126 46L128 24L106 38Z" fill="var(--cheek)"/>
      <g class="eyes"><ellipse cx="50" cy="86" rx="8" ry="10" fill="#33272a"/><ellipse cx="110" cy="86" rx="8" ry="10" fill="#33272a"/><circle cx="53" cy="82" r="3.2" fill="#fff"/><circle cx="113" cy="82" r="3.2" fill="#fff"/></g>
      <ellipse cx="34" cy="104" rx="11" ry="6.5" fill="var(--cheek)"/><ellipse cx="126" cy="104" rx="11" ry="6.5" fill="var(--cheek)"/><path d="M75 97H85L80 103Z" fill="#33272a"/><path d="M80 103Q79 112 70 110M80 103Q81 112 90 110" fill="none" stroke="#33272a" stroke-width="2.6" ${smooth}/><path d="M4 92L22 95M4 108L22 105M156 92L138 95M156 108L138 105" stroke="#33272a" stroke-width="1.8" ${smooth} opacity=".5"/>`)}</div>
    <div class="carton">${svg(260, 280, `<path d="M26 112H234V268Q234 276 226 276H34Q26 276 26 268Z" fill="var(--carton)"/><path d="M26 112H234V124H26Z" fill="#000" opacity=".1"/><path d="M26 112L2 142L48 154L64 112ZM234 112L258 142L212 154L196 112Z" fill="var(--carton-l)" class="lift"/>
      <path d="M112 112H148V160L142 155L136 160L130 155L124 160L118 155L112 160Z" fill="var(--foil)" opacity=".85"/><g transform="translate(66 238) rotate(-8)">${`<path d="${heartPath}" fill="none" stroke="var(--carton-d)" stroke-width="4" ${smooth} transform="scale(.7)"/>`}</g><path d="M190 224v26m-8 -18l8 -9l8 9M208 224v26m-8 -18l8 -9l8 9" fill="none" stroke="var(--carton-d)" stroke-width="3.4" ${smooth}/>`)}</div>
    <div class="paws">${svg(160, 40, '<g fill="var(--cat)" class="lift"><rect x="14" y="4" width="38" height="32" rx="16"/><rect x="108" y="4" width="38" height="32" rx="16"/></g><path d="M27 26V33M39 26V33M121 26V33M133 26V33" stroke="#33272a" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>')}</div>${tag}</div>`;
}

function boba() {
  const pearls = [[66, 292], [86, 298], [107, 299], [128, 294], [142, 284], [58, 276], [76, 276], [97, 281], [118, 278], [136, 266], [64, 258], [106, 262]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10.5" fill="#4a2a24"/><path d="M${x - 5} ${y - 4}q2 -3 5 -3" fill="none" stroke="#fff" stroke-width="2" ${smooth} opacity=".55"/>`).join('');
  return `<div class="gift boba"><div class="glow"></div>${svg(200, 320, '<path d="M28 68H172L168 112H32Z" fill="var(--pk-d)"/>', 'cup-back')}
    <div class="straw">${svg(24, 190, '<path d="M2 4H22V174L2 188Z" fill="var(--accent)"/><path d="M2 26L22 12V28L2 42ZM2 62L22 48V64L2 78ZM2 98L22 84V100L2 114ZM2 134L22 120V136L2 150Z" fill="#fff" opacity=".85"/><path d="M6 6V178" stroke="#fff" stroke-width="2.4" opacity=".5"/>')}</div>
    <div class="cup">${svg(200, 320, `<defs><linearGradient id="tea" x2="0" y2="1"><stop stop-color="#fff3e2"/><stop offset=".34" stop-color="#eec9a0"/><stop offset="1" stop-color="#cf9563"/></linearGradient></defs>
      <path d="M24 68H176L156 300Q154 318 136 318H64Q46 318 44 300Z" fill="#fff" opacity=".94"/><path d="M31 84H169L150 298Q149 311 135 311H65Q51 311 50 298Z" fill="url(#tea)"/>${pearls}
      <path d="M32 92Q50 82 68 94T104 92T140 94T168 90L169 84H31Z" fill="#fff" opacity=".7"/><path d="M42 96L56 280" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".5"/>
      <g class="lift"><circle cx="102" cy="176" r="44" fill="#fff"/><circle cx="102" cy="176" r="38" fill="var(--sticker)"/></g><g transform="translate(102 177) scale(1.05)">${stickers.smile}</g>${stick('heart', 142, 138, 0.6, 14)}`)}</div>
    <div class="membrane">${svg(200, 90, '<path d="M20 50H180Q188 50 188 59T180 70H20Q12 70 12 59T20 50Z" fill="var(--pk)"/><path d="M20 50H180Q188 50 188 57H12Q12 50 20 50Z" fill="#fff" opacity=".4"/><path d="M40 63H60M74 63H82" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>')}</div>${tag}</div>`;
}

/* 布景 */
function moonland() {
  const crater = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f1(r * 0.36)}" style="fill: color-mix(in srgb, var(--foil) 62%, var(--ground1))"/><path d="M${x - r} ${y}A${r} ${f1(r * 0.36)} 0 0 0 ${x + r} ${y}A${r} ${f1(r * 0.27)} 0 0 1 ${x - r} ${y}Z" fill="#fff" opacity=".55"/>`;
  const planet = (x, y, s, tone, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><circle r="27" fill="var(--${tone})"/><path d="M-25 -9Q0 1 25 -9M-26 6Q0 16 26 6" fill="none" stroke="#fff" stroke-width="4" opacity=".4"/><path d="M-25 -9C-52 0 -48 12 0 9C48 6 52 -9 25 -11" fill="none" stroke="var(--foil)" stroke-width="5" ${smooth}/></g>`;
  const rocket = (x, y, s, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${die('M0 -46C20 -28 20 4 14 22L26 40L10 34L0 58L-10 34L-26 40L-14 22C-20 4 -20 -28 0 -46Z', `<path d="M-7 28L0 56L7 28Z" fill="var(--foil)"/><path d="M-14 8L-26 40L-8 30ZM14 8L26 40L8 30Z" fill="var(--accent-d)"/><path d="M0 -46C20 -28 20 4 12 30H-12C-20 4 -20 -28 0 -46Z" fill="#fff"/><path d="M0 -46C9 -38 14 -28 16 -18H-16C-14 -28 -9 -38 0 -46Z" fill="var(--accent)"/><circle cy="-3" r="8" fill="var(--flag2)" stroke="var(--ink)" stroke-width="2.4"/>`)}</g>`;
  const bunny = `<g transform="translate(276 128)" class="lift"><g fill="var(--moon)"><ellipse cx="-27" cy="-78" rx="15" ry="40" transform="rotate(-12 -27 -78)"/><ellipse cx="25" cy="-78" rx="15" ry="40" transform="rotate(14 25 -78)"/><circle r="62"/></g><g fill="var(--cheek)"><ellipse cx="-27" cy="-76" rx="7" ry="26" transform="rotate(-12 -27 -76)"/><ellipse cx="25" cy="-76" rx="7" ry="26" transform="rotate(14 25 -76)"/><ellipse cx="-35" cy="14" rx="10" ry="6"/><ellipse cx="35" cy="14" rx="10" ry="6"/></g><g fill="var(--foil)" opacity=".55"><circle cx="-34" cy="-26" r="9"/><circle cx="40" cy="-18" r="6"/><circle cx="22" cy="44" r="8"/></g><path d="M-29 0q8 8 16 0M13 0q8 8 16 0M-7 13q3.5 5 7 0q3.5 5 7 0" fill="none" stroke="var(--ink)" stroke-width="3.4" ${smooth}/></g>`;
  const rand = seeded(17);
  let dots = '';
  for (let i = 0; i < 70; i++) dots += `<circle cx="${f1(rand() * 1100 - 355)}" cy="${f1(rand() * 460)}" r="${f1(1 + rand() * 1.8)}"/>`;
  return `<div class="prop space">${svg(390, 460, `<g fill="#fff" opacity=".85">${dots}</g>${bunny}${rocket(66, 96, 0.92, 28)}${planet(38, 282, 0.86, 'accent', -14)}${planet(368, 330, 0.6, 'flag2', 16)}${stick('star', 150, 52, 0.62, -12)}${planet(-190, 180, 1.7, 'flag2', -12)}${stick('star', -90, 70, 1, 10)}${planet(560, 200, 1.5, 'accent', 14)}${stick('spark', 480, 330, 1, 0)}`)}</div>
    <div class="ground regolith"><i></i>${svg(1760, 130, `<path d="M0 38Q220 6 440 26T880 18T1320 24T1760 34V130H0Z" fill="var(--ground1)"/>${crater(716, 62, 34)}${crater(1052, 52, 26)}${crater(1010, 100, 15)}${crater(520, 70, 44)}${crater(300, 60, 30)}${crater(1290, 72, 46)}${crater(1540, 60, 30)}<g transform="translate(1036 24)"><path d="M0 14V-62" stroke="var(--stamp)" stroke-width="5" stroke-linecap="round"/><path d="M2 -61Q22 -70 40 -60T62 -58V-26Q46 -20 32 -28T2 -28Z" fill="var(--accent)"/><path d="${heartPath}" fill="#fff" transform="translate(31 -43) scale(.42)"/></g>`)}</div>`;
}
const scatterWall = () => `<div class="prop scatter">${svg(390, 720, [
  ['smile', 52, 74, 1.25, -14], ['heart', 142, 40, 0.8, 12], ['bolt', 232, 74, 0.95, 14], ['bow', 330, 64, 1.15, 10], ['daisy', 28, 186, 0.95, 0], ['spark', 366, 168, 0.9, 0], ['cherry', 26, 316, 0.95, -10], ['star', 368, 300, 1, 14], ['cloud', 26, 452, 0.95, -6], ['heart', 366, 444, 0.95, 14], ['spark', 44, 566, 0.8, 0], ['daisy', 350, 566, 1.05, 20], ['smile', 62, 676, 0.9, 12], ['cherry', 330, 682, 0.95, 8],
  ['star', -70, 130, 1.4, -12], ['bow', -120, 330, 1.4, -14], ['smile', -80, 540, 1.5, 10], ['cherry', 460, 150, 1.4, 12], ['cloud', 510, 330, 1.7, 6], ['heart', 465, 540, 1.6, -12], ['daisy', -230, 210, 1.5, 0], ['bolt', -220, 480, 1.5, -12], ['spark', 620, 220, 1.5, 0], ['smile', 620, 480, 1.4, -8]
].map((s) => stick(...s)).join(''))}</div>`;
function checkers() {
  let tiles = '';
  for (let i = 0; i < 44; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) tiles += `<rect x="${i * 38}" y="${j * 34}" width="38.4" height="34.4" fill="var(--accent)"/>`;
  const groovy = (x, y, s, a, b) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="0" cy="-25" rx="18" ry="23" transform="rotate(${i * 72})" fill="var(--${a})"/>`).join('')}<circle r="15" fill="var(--${b})"/><circle cx="-5" cy="-2" r="2" fill="var(--ink)"/><circle cx="5" cy="-2" r="2" fill="var(--ink)"/><path d="M-5 4Q0 9 5 4" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/></g>`;
  return `<div class="prop flowers">${svg(390, 400, groovy(44, 82, 1.35, 'flag3', 'foil') + groovy(346, 128, 1.1, 'accent', 'foil') + groovy(196, 26, 0.7, 'flag2', 'flag3') + groovy(-120, 180, 1.7, 'accent', 'foil') + groovy(510, 90, 1.7, 'flag3', 'foil'))}</div>
    <div class="ground table"><i></i>${svg(1672, 68, `<rect width="1672" height="68" fill="var(--flag3)"/>${tiles}`)}</div>`;
}
function pixelLand() {
  const map = { w: '#ffffff', s: 'var(--cloud-shade)', x: 'var(--accent)' };
  let turf = '';
  const rand = seeded(8);
  for (let i = 0; i < 110; i++) turf += `<rect x="${i * 16}" y="0" width="16.4" height="${rand() > 0.5 ? 32 : 16}" fill="var(--leaf1)"/>`;
  for (let i = 0; i < 70; i++) turf += `<rect x="${Math.floor(rand() * 110) * 16}" y="${48 + Math.floor(rand() * 2) * 16}" width="16" height="16" fill="var(--ground3)" opacity=".7"/>`;
  return `<div class="prop pixels">${svg(390, 420, pixels(pixelCloud, map, 8, 6, 74) + pixels(pixelCloud, map, 6, 292, 40) + pixels(pixelCloud, map, 7, 300, 236) + pixels(pixelCloud, map, 11, -220, 160) + pixels(pixelCloud, map, 10, 470, 120) + pixels(pixelHeart, { x: 'var(--accent)', w: '#fff' }, 6, 176, 44) + pixels(pixelStar, { x: 'var(--foil)' }, 4, 128, 26) + pixels(pixelStar, { x: 'var(--foil)' }, 4, 262, 136) + pixels(pixelStar, { x: 'var(--foil)' }, 3, 24, 250))}</div>
    <div class="ground turf"><i></i>${svg(1760, 96, turf)}</div>`;
}
function liveStage() {
  const rand = seeded(31);
  let crowd = '';
  for (let i = 0; i < 46; i++) {
    const x = i * 38 + rand() * 12;
    const y = 58 + rand() * 20;
    crowd += `<circle cx="${f1(x)}" cy="${f1(y)}" r="17"/><path d="M${f1(x - 26)} 120Q${f1(x - 24)} ${f1(y + 16)} ${f1(x)} ${f1(y + 15)}Q${f1(x + 24)} ${f1(y + 16)} ${f1(x + 26)} 120Z"/>`;
  }
  let glow = '';
  for (let i = 0; i < 30; i++) {
    const x = 18 + i * 57 + rand() * 20;
    const tone = ['accent', 'foil', 'flag2'][i % 3];
    const lean = f1((rand() - 0.5) * 44);
    glow += `<g transform="translate(${f1(x)} ${f1(56 + rand() * 12)}) rotate(${lean})"><path d="M0 34V0" stroke="var(--crowd)" stroke-width="9" stroke-linecap="round"/><path d="M0 -4V-32" stroke="var(--${tone})" stroke-width="15" stroke-linecap="round" opacity=".32"/><path d="M0 -4V-32" stroke="var(--${tone})" stroke-width="7.5" stroke-linecap="round"/><path d="M-1 -8V-28" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>`;
  }
  const beam = (x, turn, tone) => `<path d="M${x - 5} 0L${x - 80} 660H${x + 80}L${x + 5} 0Z" fill="url(#beam-${tone})" transform="rotate(${turn} ${x} 0)"/><rect x="${x - 12}" y="-12" width="24" height="22" rx="6" fill="var(--crowd)"/><circle cx="${x}" cy="10" r="7" fill="#fff"/>`;
  const defs = ['accent', 'foil', 'flag2'].map((t) => `<linearGradient id="beam-${t}" x2="0" y2="1"><stop stop-color="var(--${t})" stop-opacity=".62"/><stop offset="1" stop-color="var(--${t})" stop-opacity="0"/></linearGradient>`).join('');
  return `<div class="prop beams">${svg(390, 720, `<defs>${defs}</defs><path d="M-500 -14H890M-500 -34H890" stroke="var(--crowd)" stroke-width="5"/>${beam(40, -24, 'accent')}${beam(140, 10, 'foil')}${beam(250, -10, 'flag2')}${beam(350, 24, 'accent')}${beam(-110, -30, 'foil')}${beam(500, 30, 'foil')}`)}</div>
    <div class="ground crowd"><i></i>${svg(1710, 120, `<g fill="var(--crowd)">${crowd}</g>${glow}`)}</div>`;
}
const windowPane = (x, y, w, h, tone, body, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn})" class="lift"><rect width="${w}" height="${h}" rx="7" fill="var(--stamp)" stroke="var(--ink)" stroke-width="2.4"/><path d="M0 24V7Q0 0 7 0H${w - 7}Q${w} 0 ${w} 7V24Z" fill="var(--${tone})" stroke="var(--ink)" stroke-width="2.4"/><circle cx="13" cy="12" r="4" fill="#fff" stroke="var(--ink)" stroke-width="1.6"/><circle cx="26" cy="12" r="4" fill="#fff" stroke="var(--ink)" stroke-width="1.6"/><path d="M${w - 18} 8L${w - 10} 16M${w - 10} 8L${w - 18} 16" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>${body}</g>`;
const desktop = () => `<div class="prop panes">${svg(390, 720, windowPane(-24, 60, 150, 118, 'foil', `<g transform="translate(76 72) scale(1.15)">${stickers.smile}</g>`, -4)
  + windowPane(236, 34, 172, 104, 'flag2', `<path d="M18 48H120M18 64H146M18 80H92" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" opacity=".22"/>`, 3)
  + windowPane(286, 480, 132, 104, 'accent', pixels(pixelHeart, { x: 'var(--accent)', w: '#fff' }, 8, 36, 40), 5)
  + windowPane(-46, 500, 144, 82, 'flag2', `<rect x="18" y="44" width="108" height="16" rx="3" fill="none" stroke="var(--ink)" stroke-width="2.2"/><path d="M22 52H88" stroke="var(--accent)" stroke-width="9" stroke-dasharray="9 3"/>`, -5)
  + windowPane(-280, 200, 200, 170, 'accent', `<g transform="translate(100 98) scale(2)">${stickers.star}</g>`, 4) + windowPane(480, 230, 210, 180, 'foil', `<g transform="translate(105 104) scale(2)">${stickers.heart}</g>`, -5)
  + pixels(pixelCursor, { k: 'var(--ink)', w: '#fff' }, 3.4, 338, 600) + pixels(pixelStar, { x: 'var(--foil)' }, 4, 172, 58))}</div>`;

/* 画窗 */
function heartTile() {
  const hole = 'M118 204C10 132 22 40 74 38C98 38 114 54 118 70C122 54 138 38 162 38C214 40 226 132 118 204Z';
  return svg(236, 230, `<path fill-rule="evenodd" d="M26 4H210Q232 4 232 26V204Q232 226 210 226H26Q4 226 4 204V26Q4 4 26 4Z${hole}" fill="var(--accent)" class="lift"/><path d="${hole}" fill="none" stroke="#fff" stroke-width="5"/><path d="M26 4H210Q232 4 232 26V204Q232 226 210 226H26Q4 226 4 204V26Q4 4 26 4Z" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="1 9" stroke-linecap="round" transform="translate(9.4 9.2) scale(.92)"/>${stick('spark', 34, 192, 0.62, 0)}${stick('star', 206, 188, 0.66, 12)}`, 'heart-tile');
}
const popup = () => svg(256, 232, `<path fill-rule="evenodd" d="M12 2H244Q254 2 254 12V220Q254 230 244 230H12Q2 230 2 220V12Q2 2 12 2ZM10 38V222H246V38Z" fill="var(--stamp)"/><path d="M12 2H244Q254 2 254 12V32H2V12Q2 2 12 2Z" fill="var(--accent)"/><g fill="none" stroke="var(--ink)" stroke-width="2.6"><rect x="2" y="2" width="252" height="228" rx="10"/><path d="M2 32H254"/><rect x="10" y="38" width="236" height="184"/></g><g fill="#fff" stroke="var(--ink)" stroke-width="1.8"><circle cx="18" cy="17" r="5"/><circle cx="34" cy="17" r="5"/><circle cx="50" cy="17" r="5"/></g><path d="M230 12L240 22M240 12L230 22" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${pixels(pixelCursor, { k: 'var(--ink)', w: '#fff' }, 3.2, 222, 204)}${stick('smile', 22, 222, 0.6, -12)}`, 'popup');
const bubble = () => svg(270, 246, `<path fill-rule="evenodd" d="M36 6H234Q264 6 264 36V160Q264 190 234 190H76Q64 206 40 210Q50 200 48 190H36Q6 190 6 160V36Q6 6 36 6ZM38 14Q14 14 14 38V158Q14 182 38 182H232Q256 182 256 158V38Q256 14 232 14Z" fill="var(--accent)"/><g class="lift"><path d="M150 200H222Q238 200 238 216Q238 232 222 232H238Q230 232 222 232H150Q134 232 134 216Q134 200 150 200Z" fill="var(--foil)"/><path d="M226 222L250 238L222 232Z" fill="var(--foil)"/></g>${[168, 186, 204].map((x) => `<circle cx="${x}" cy="216" r="4.2" fill="var(--ink)"/>`).join('')}${stick('heart', 254, 14, 0.72, 14)}`, 'bubble');
function booth() {
  let edge = '';
  for (let i = 0; i < 40; i++) {
    const side = Math.floor(i / 10);
    const t = (i % 10) * 24 + 12;
    const [x, y] = [[t, 6], [234, t], [234 - t + 6, 234], [6, 234 - t + 6]][side];
    edge += `<circle cx="${x}" cy="${y}" r="13" fill="var(--${i % 2 ? 'foil' : 'flag2'})"/>`;
  }
  return svg(240, 240, `<defs><mask id="bm"><rect x="-20" y="-20" width="280" height="280" fill="#fff"/><rect x="15" y="15" width="210" height="210" rx="20" fill="#000"/></mask></defs><g mask="url(#bm)">${edge}<rect x="4" y="4" width="232" height="232" rx="22" fill="#fff"/></g><rect x="15" y="15" width="210" height="210" rx="20" fill="none" stroke="var(--accent)" stroke-width="3"/>
    <path d="M30 62L22 22L42 36L56 12L70 36L90 22L82 62Z" fill="var(--foil)" stroke="#fff" stroke-width="5" ${smooth} transform="rotate(-10 56 40)"/><circle cx="52" cy="42" r="4" fill="var(--accent)"/>${stick('bow', 200, 206, 1.15, -8)}${stick('heart', 34, 200, 0.72, -14)}${stick('spark', 208, 36, 0.72, 0)}<path d="M96 214q8 -10 16 0t16 0t16 0" fill="none" stroke="#fff" stroke-width="4" ${smooth}/>`, 'booth');
}
const disc = () => svg(280, 256, `<path fill-rule="evenodd" d="M130 6A122 122 0 1 1 129.9 6ZM130 28A100 100 0 1 0 130.1 28Z" fill="#211d26"/><g fill="none" stroke="#fff" opacity=".22"><circle cx="130" cy="128" r="106"/><circle cx="130" cy="128" r="111"/><circle cx="130" cy="128" r="116"/></g><path d="M52 48A110 110 0 0 1 92 24M208 208A110 110 0 0 1 168 232" fill="none" stroke="#fff" stroke-width="9" opacity=".28" stroke-linecap="round"/><circle cx="130" cy="128" r="100" fill="none" stroke="var(--accent)" stroke-width="4"/><circle cx="130" cy="128" r="17" fill="var(--accent)"/><circle cx="130" cy="128" r="17" fill="none" stroke="#fff" stroke-width="3"/><circle cx="130" cy="128" r="4.4" fill="#fff"/>
  <g class="lift"><circle cx="258" cy="26" r="17" fill="var(--foil)"/><path d="M258 26L254 128L222 184" fill="none" stroke="var(--stamp)" stroke-width="8" ${smooth}/><path d="M258 26L254 128L222 184" fill="none" stroke="var(--ink)" stroke-width="2" ${smooth} opacity=".3"/><rect x="208" y="176" width="20" height="32" rx="5" fill="var(--accent)" transform="rotate(30 218 192)"/><circle cx="258" cy="26" r="7" fill="#fff"/></g>`, 'disc-frame');
function ticket(card) {
  let bars = '';
  const rand = seeded(5);
  for (let x = 24; x < 112; ) {
    const w = 1.4 + Math.floor(rand() * 3) * 1.4;
    bars += `<rect x="${f1(x)}" y="190" width="${f1(w)}" height="30"/>`;
    x += w + 2 + rand() * 3;
  }
  return `<div class="ticket">${svg(258, 236, `<path fill-rule="evenodd" d="M12 2H246Q256 2 256 12V166A11 11 0 0 0 256 188V224Q256 234 246 234H12Q2 234 2 224V188A11 11 0 0 0 2 166V12Q2 2 12 2ZM18 12Q12 12 12 18V156Q12 162 18 162H240Q246 162 246 156V18Q246 12 240 12Z" fill="var(--accent)" class="lift"/><path d="M20 177H238" stroke="#fff" stroke-width="2.4" stroke-dasharray="1 8" stroke-linecap="round"/><g fill="#fff">${bars}</g>${stick('star', 236, 18, 0.7, 14)}`)}<b>${card.date.slice(5).replace('-', '.')}</b></div>`;
}

/* 信纸 */
const margin = (side, body) => svg(48, 556, `<g fill="none" stroke="var(--accent)" stroke-width="2.4" ${smooth} opacity=".42">${body}</g>`, side);
// 左右两条分开画，横屏时各自贴边，不会压到正文。
const doodles = () => `<div class="fill doodles">${margin('at-left', `<path d="${heartPath}" transform="translate(26 30) scale(.5) rotate(-14)"/><path d="M12 150q6 -10 0 -20t0 -20M12 262a7 7 0 1 1 7 7a11 11 0 1 1 11 -11"/><path d="${starPath}" transform="translate(20 482) scale(.36)"/><path d="M10 520q8 -12 16 0t16 0"/>`)}${margin('at-right', `<path d="${starPath}" transform="translate(20 34) scale(.52) rotate(12)"/><path d="M36 190q-6 -10 0 -20t0 -20"/><path d="${sparkPath}" transform="translate(30 262) scale(.42)"/><path d="${heartPath}" transform="translate(34 474) scale(.3) rotate(16)"/>`)}</div>`;

/* ---------- 汇总目录：年轻款在前，era 决定随机范围 ---------- */
const fresh = (parts) => Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { era: 'fresh', ...part }]));
const retro = (parts, names) => Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { era: names.includes(key) ? 'classic' : 'any', ...part }]));
const gifts = {
  ...fresh({
    kitten: { name: '猫猫箱', draw: kitten, hint: '摸摸猫猫头', axis: [0, -1], open: 2600, spark: 900, layered: true, stands: 194 },
    gacha: { name: '扭蛋机', draw: gacha, hint: '转一下，看看运气', axis: [1, 0], open: 2900, spark: 1650, stands: 192 },
    pack: { name: '卡包', draw: pack, hint: '撕开卡包', axis: [1, 0], open: 2500, spark: 800, layered: true },
    handheld: { name: '掌机', draw: handheld, hint: '按下 A 键', axis: [0, 1], open: 2400, spark: 1100 },
    boba: { name: '奶茶', draw: boba, hint: '戳下吸管', axis: [0, 1], open: 2600, spark: 950, layered: true, stands: 190 }
  }), ...retro(baseGifts, ['calendar', 'packet', 'pouch'])
};
const sets = {
  ...fresh({
    stickers: { name: '贴纸墙', surface: 'bg2', draw: scatterWall }, checker: { name: '棋盘格', surface: 'ground1', floor: true, draw: checkers },
    pixel: { name: '像素天', surface: 'ground2', floor: true, draw: pixelLand }, live: { name: '演出现场', surface: 'crowd', draw: liveStage }, desktop: { name: '千禧桌面', surface: 'bg2', draw: desktop },
    lunar: { name: '月球', surface: 'ground1', floor: true, draw: moonland }
  }), ...retro(baseSets, ['sill', 'lanterns', 'leaves', 'moon', 'ridge'])
};
const frames = {
  ...fresh({ booth: { name: '大头贴', draw: booth }, heart: { name: '爱心', draw: heartTile }, popup: { name: '弹窗', draw: popup }, bubble: { name: '气泡', draw: bubble }, disc: { name: '唱片', draw: disc }, ticket: { name: '门票', draw: ticket } }),
  ...retro(baseFrames, ['arch', 'sun', 'moongate', 'lattice', 'wreath'])
};
const papers = {
  ...fresh({ dots: { name: '波点' }, doodle: { name: '涂鸦', draw: doodles }, checks: { name: '棋盘边' }, holo: { name: '镭射' } }),
  ...retro(basePapers, ['band', 'gold', 'motif', 'border'])
};
const layouts = { left: { name: '书信', era: 'any' }, center: { name: '居中', era: 'any' }, vertical: { name: '竖排', era: 'classic' } };
const airs = { ...fresh({ heart: { name: '爱心' }, star: { name: '星星' }, bubble: { name: '泡泡' }, pixel: { name: '像素' } }), ...retro(baseAirs, ['foil', 'leaf']) };
const types = { pop: { name: '贴纸字', era: 'fresh' }, round: { name: '圆体', era: 'fresh' }, hand: { name: '手写', era: 'fresh' }, classic: { name: '宋楷', era: 'classic' } };

/* 场合：默认文案说人话，不端着 */
const onDay = (m, d) => () => upcoming((day) => day.getMonth() + 1 === m && day.getDate() === d);
const occasions = {
  christmas: { name: '圣诞', title: '圣诞快乐', body: '今年的愿望清单我偷看了，能实现的都在努力。奶茶我请，记得穿厚一点，老地方见。', day: onDay(12, 25), show: { theme: 'birthday', color: '#ff9eb0', sequence: ['圣诞快乐', '今晚有雪'], ending: 'stars' } },
  newyear: { name: '元旦', title: '新年快乐', body: '旧的一年辛苦啦，没做完的先放一放。明年继续一起吃好吃的，做一些离谱但开心的事。', day: onDay(1, 1), show: { theme: 'newyear', color: '#79ceff', sequence: ['新年快乐', '好运加载中'], ending: 'rain' } },
  spring: { name: '春节', title: '好运到账', body: '祝你新的一年吃不胖、睡得饱，想去的地方都抢得到票，想见的人都有空。', day: () => upcoming((d) => lunar(d)?.text === '正月初一'), show: { theme: 'newyear', color: '#ffc078', sequence: ['新年快乐', '好运到账'], ending: 'rain' } },
  birthday: { name: '生日', title: '生日快乐', body: '恭喜解锁新的一岁！今天你说了算，蛋糕第一口归你，许的愿望全部有效。', day: today, show: { theme: 'birthday', color: '#ff9eb0', sequence: ['生日快乐', '愿望全部有效'], ending: 'flower' } },
  friend: { name: '好朋友', title: '最佳搭子', body: '谢谢你接住我所有的废话，还有半夜发来的消息。说好了，以后也要一直一起玩。', day: today, show: { theme: 'anniversary', color: '#79ceff', sequence: ['最佳搭子', '一直一起玩'], ending: 'butterfly' } },
  crush: { name: '表白', title: '我喜欢你', body: '这句话在草稿箱里躺了很久。其实每次说顺路，都是特地绕过去找你的。', day: today, show: { theme: 'anniversary', color: '#ff9eb0', sequence: ['其实', '我喜欢你'], ending: 'heart' } },
  exam: { name: '考试', title: '逢考必过', body: '熬过的夜都算数，会的全对，蒙的也对。放心去考，我们在外面等你吃火锅。', day: today, show: { theme: 'newyear', color: '#82e9ce', sequence: ['逢考必过', '稳稳上岸'], ending: 'stars' } },
  graduate: { name: '毕业', title: '毕业快乐', body: '教室会换一批人，群不会散。以后各自去闯，累了就回来报个到，座位给你留着。', day: today, show: { theme: 'anniversary', color: '#ffc078', sequence: ['毕业快乐', '前途似锦'], ending: 'rings' } },
  cheer: { name: '打气', title: '抱抱你', body: '今天已经很棒了。先喝口水，把肩膀放下来，剩下的事明天再说。我一直都在。', day: today, show: { theme: 'anniversary', color: '#be9aff', sequence: ['你超棒的', '抱抱你'], ending: 'heart' } },
  love: { name: '纪念日', title: '又一年啦', body: '和你在一起以后，平常的日子也有了可以纪念的理由。往后的四季，还想和你一起过。', day: today, show: { theme: 'anniversary', color: '#ff9eb0', sequence: ['遇见你真好', '又一年啦'], ending: 'heart' } },
  thanks: { name: '感谢', title: '谢谢你', body: '那段有点难的日子，是你陪我撑过来的。一直没好意思说，今天认真讲一次。', day: today, show: { theme: 'anniversary', color: '#ffc078', sequence: ['谢谢你', '真的谢谢'], ending: 'butterfly' } },
  moon: { name: '中秋', title: '中秋快乐', body: '今晚的月亮很圆，记得抬头看看。流心的那块月饼给你留着，等你回来吃。', day: () => upcoming((d) => lunar(d)?.text === '八月十五'), show: { theme: 'newyear', color: '#ffe3af', sequence: ['中秋快乐', '记得抬头'], ending: 'rings' } },
  letter: { name: '日常', title: '在干嘛呢', body: '没什么大事，就是刚刚看到好看的晚霞，第一反应是想发给你。', day: today, show: { theme: 'anniversary', color: '#be9aff', sequence: ['在干嘛呢', '想你了'], ending: 'butterfly' } }
};
const moods = { cute: '可爱', cool: '潮酷', play: '游戏', classic: '经典' };
// 顺序：风格、名称、场合、礼物、布景、画窗、信纸、排版、飘落物、配色、字体。
const suites = {
  catmas: ['cute', '猫猫圣诞', 'christmas', 'kitten', 'snow', 'booth', 'checks', 'left', 'snow', 'strawberry', 'pop'],
  lucky: ['play', '好运扭蛋', 'birthday', 'gacha', 'checker', 'heart', 'dots', 'center', 'star', 'dopamine', 'pop'],
  save: ['play', '像素存档', 'exam', 'handheld', 'pixel', 'popup', 'grid', 'left', 'pixel', 'icy', 'pop'],
  encore: ['cool', '今晚现场', 'cheer', 'pack', 'live', 'ticket', 'night', 'center', 'star', 'neon', 'pop'],
  y2k: ['cool', '千禧弹窗', 'newyear', 'handheld', 'desktop', 'popup', 'holo', 'left', 'bubble', 'bubblegum', 'round'],
  draft: ['cute', '草稿箱', 'crush', 'envelope', 'stickers', 'bubble', 'dots', 'left', 'heart', 'peach', 'hand'],
  buddy: ['cute', '最佳搭子', 'friend', 'kitten', 'stickers', 'booth', 'doodle', 'left', 'heart', 'soda', 'hand'],
  rip: ['cool', '开卡时刻', 'friend', 'pack', 'desktop', 'heart', 'checks', 'center', 'star', 'klein', 'pop'],
  rich: ['play', '好运到账', 'spring', 'gacha', 'checker', 'ticket', 'checks', 'center', 'star', 'tomato', 'pop'],
  loop: ['cool', '单曲循环', 'love', 'matchbox', 'live', 'disc', 'plain', 'left', 'dust', 'taro', 'round'],
  acid: ['cool', '酸性派对', 'birthday', 'cake', 'desktop', 'disc', 'dots', 'center', 'bubble', 'acid', 'pop'],
  grad: ['cute', '散场合影', 'graduate', 'bouquet', 'garden', 'film', 'lines', 'left', 'petal', 'soda', 'hand'],
  tea: ['cute', '奶茶自由', 'letter', 'boba', 'checker', 'bubble', 'dots', 'left', 'bubble', 'taro', 'round'],
  landing: ['play', '猫猫登月', 'moon', 'kitten', 'lunar', 'polaroid', 'doodle', 'center', 'star', 'blueberry', 'pop'],
  minty: ['cute', '薄荷巧克力', 'cheer', 'box', 'stickers', 'heart', 'plain', 'center', 'bubble', 'chocomint', 'round'],
  radio: ['cool', '深夜电台', 'letter', 'envelope', 'stars', 'disc', 'night', 'left', 'star', 'neon', 'hand'],
  bloom: ['cute', '春日花束', 'love', 'bouquet', 'garden', 'polaroid', 'plain', 'center', 'petal', 'sakura', 'hand'],
  ...Object.fromEntries(Object.entries(baseSuites).map(([key, value]) => [key, ['classic', ...value, 'classic']]))
};
