/* ---------- 新增礼物 ---------- */
function matchbox() {
  let rays = '';
  for (let i = 0; i < 24; i += 2) {
    const p = (k) => `${f1(98 + Math.cos((k / 24) * Math.PI * 2) * 260)} ${f1(132 + Math.sin((k / 24) * Math.PI * 2) * 260)}`;
    rays += `M98 132L${p(i)}L${p(i + 1)}Z`;
  }
  let grit = '';
  const rand = seeded(12);
  for (let i = 0; i < 90; i++) grit += `<circle cx="${f1(rand() * 196)}" cy="${f1(262 + rand() * 22)}" r=".9"/>`;
  return `<div class="gift matchbox">${svg(196, 296, `<rect x="3" y="2" width="190" height="292" rx="3" fill="var(--env-d)"/><rect x="10" y="9" width="176" height="278" rx="2" fill="var(--env-l)"/><path d="M10 9H186V20H10ZM10 9V287H17V20Z" fill="#000" opacity=".12"/>`, 'tray')}
    <div class="sleeve">${svg(196, 296, `<defs><clipPath id="mb"><rect x="14" y="14" width="168" height="234" rx="2"/></clipPath><linearGradient id="mbShade" x2="1" y2=".3"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2b0a03" stop-opacity=".26"/></linearGradient></defs>
      <rect width="196" height="296" rx="4" fill="var(--pk)"/><g clip-path="url(#mb)"><rect width="196" height="296" fill="var(--pk)"/><path d="${rays}" fill="var(--pk-d)" opacity=".62"/></g>
      <rect x="14" y="14" width="168" height="234" rx="2" fill="none" stroke="var(--pk-line)" stroke-width="1.6"/><rect x="19" y="19" width="158" height="224" rx="1" fill="none" stroke="var(--pk-line)" stroke-width=".7"/>
      <circle cx="98" cy="132" r="57" fill="var(--paper)" class="lift"/><circle cx="98" cy="132" r="51" fill="none" stroke="var(--pk-d)" stroke-width="1.1"/>${burst(98, 132, 41, 'var(--accent-d)', 3.2)}
      <path d="M0 258H196V288H0Z" fill="var(--ink)" opacity=".82"/><g fill="var(--foil)" opacity=".5">${grit}</g><rect width="196" height="296" rx="4" fill="url(#mbShade)"/>`)}</div>${tag}</div>`;
}
function pouch() {
  let motif = '';
  for (let row = 0; row < 6; row++) for (let i = 0; i < 6; i++) motif += burst(12 + i * 42 + (row % 2) * 21, 118 + row * 34, 10, 'var(--pk-line)', 1);
  const ruffle = 'M74 94C62 68 52 46 44 24Q56 34 68 20Q80 33 94 17Q110 31 126 17Q140 33 152 20Q164 34 176 24C168 46 158 68 146 94Z';
  return `<div class="gift pouch"><div class="glow"></div><div class="ruffle back-ruffle">${svg(220, 100, `<path d="${ruffle}" fill="var(--pk-d)" transform="translate(0 -7)"/>`)}</div>
    <div class="pouch-body">${svg(220, 300, `<defs><clipPath id="pb"><path d="M74 92C22 128 2 190 14 244C24 288 62 297 110 297S196 288 206 244C218 190 198 128 146 92Z"/></clipPath><radialGradient id="pbShade" cx=".36" cy=".34" r=".8"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1d0503" stop-opacity=".36"/></radialGradient></defs>
      <g clip-path="url(#pb)"><rect width="220" height="300" fill="var(--pk)"/><g opacity=".5">${motif}</g><rect width="220" height="300" fill="url(#pbShade)"/></g><path d="M84 96Q70 118 62 146M98 98Q92 118 90 138M122 98Q128 118 130 138M136 96Q150 118 158 146" fill="none" stroke="var(--pk-d)" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>`)}</div>
    <div class="ruffle">${svg(220, 100, `<path d="${ruffle}" fill="var(--pk-l)" class="lift"/><path d="M86 90L66 34M100 90L94 32M120 90L126 32M134 90L154 34" stroke="var(--pk-d)" stroke-width="2" opacity=".4" stroke-linecap="round"/><path d="M44 24Q56 34 68 20Q80 33 94 17Q110 31 126 17Q140 33 152 20Q164 34 176 24" fill="none" stroke="var(--pk-line)" stroke-width="2"/>`)}</div>
    <div class="cord">${svg(140, 130, `<g fill="none" stroke="var(--foil)" stroke-linecap="round" class="lift"><path stroke-width="5.5" d="M30 18Q70 30 110 18"/><path stroke-width="3" d="M70 24C44 -2 20 20 42 34C54 42 64 32 70 26C76 32 86 42 98 34C120 20 96 -2 70 24"/><path stroke-width="2.4" d="M68 28Q58 54 50 72M72 28Q84 56 88 82"/></g>
      ${[[50, 72], [88, 82]].map(([x, y]) => `<g class="lift"><circle cx="${x}" cy="${y + 4}" r="6" fill="var(--accent)" stroke="var(--foil)" stroke-width="1.4"/><path d="M${x - 5} ${y + 12}H${x + 5}L${x + 7} ${y + 38}H${x - 7}Z" fill="var(--foil)"/><path d="M${x - 2} ${y + 14}L${x - 3} ${y + 37}M${x + 2} ${y + 14}L${x + 3} ${y + 37}" stroke="#000" stroke-width=".7" opacity=".25"/></g>`).join('')}`)}</div>${tag}</div>`;
}
function rose(x, y, r, tone) {
  let out = `<circle cx="${x}" cy="${y}" r="${r}" fill="${tone}"/>`;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + x;
    out += `<circle cx="${f1(x + Math.cos(a) * r * 0.5)}" cy="${f1(y + Math.sin(a) * r * 0.5)}" r="${f1(r * 0.62)}" fill="${tone}" stroke="#1c0d08" stroke-opacity=".13" stroke-width="1"/>`;
  }
  return `<g class="lift">${out}<circle cx="${x}" cy="${y}" r="${f1(r * 0.52)}" fill="${tone}"/><path d="M${f1(x - r * 0.34)} ${y}a${f1(r * 0.34)} ${f1(r * 0.34)} 0 1 1 ${f1(r * 0.5)} ${f1(r * 0.28)}a${f1(r * 0.2)} ${f1(r * 0.2)} 0 1 1 -${f1(r * 0.24)} -${f1(r * 0.34)}" fill="none" stroke="#1c0d08" stroke-opacity=".3" stroke-width="1.3" stroke-linecap="round"/></g>`;
}
function daisy(x, y, r, tone, heart = 'var(--foil)') {
  let out = '';
  for (let i = 0; i < 11; i++) out += `<ellipse cx="${f1(x + r * 0.62)}" cy="${y}" rx="${f1(r * 0.42)}" ry="${f1(r * 0.18)}" fill="${tone}" transform="rotate(${f1((i / 11) * 360)} ${x} ${y})"/>`;
  return `<g class="lift">${out}<circle cx="${x}" cy="${y}" r="${f1(r * 0.3)}" fill="${heart}"/></g>`;
}
function bouquet() {
  let greens = '';
  for (let i = 0; i < 11; i++) {
    const a = -164 + i * 14.8;
    greens += `<g transform="translate(140 156) rotate(${f1(a)})"><path d="M30 0H${128 + (i % 3) * 12}" stroke="var(--stem)" stroke-width="1.8"/>${[70, 92, 114, 132].map((x, k) => `<ellipse cx="${x}" cy="-7" rx="12" ry="6.4" transform="rotate(-26 ${x} -7)" fill="var(--leaf${((i + k) % 3) + 1})"/><ellipse cx="${x}" cy="7" rx="12" ry="6.4" transform="rotate(26 ${x} 7)" fill="var(--leaf${((i + k + 1) % 3) + 1})"/>`).join('')}</g>`;
  }
  const petals = [[82, 92, 25, 'var(--flag2)', 0], [140, 66, 28, 'var(--accent)', 0], [198, 92, 25, 'var(--bloom1)', 0], [112, 122, 27, 'var(--bloom2)', 0], [170, 122, 28, 'var(--flag2)', 0], [60, 128, 21, 'var(--bloom1)', 0], [222, 130, 21, 'var(--accent)', 0], [140, 154, 26, 'var(--accent)', 0]];
  const small = [[108, 62, 17], [174, 60, 17], [142, 104, 16], [84, 150, 18], [198, 154, 18]];
  return `<div class="gift bouquet"><div class="glow"></div>${svg(280, 340, '<path d="M26 118Q46 66 92 46Q140 26 190 46Q236 66 254 118L156 330H124Z" fill="var(--env-d)"/>', 'wrap-back')}
    <div class="blooms">${svg(280, 340, greens + petals.map(([x, y, r, t]) => rose(x, y, r, t)).join('') + small.map(([x, y, r]) => daisy(x, y, r, 'var(--cream)')).join(''))}</div>
    <div class="wrap-front">${svg(280, 340, '<path d="M18 124Q70 178 146 236L156 332H120Z" fill="var(--env-l)" class="lift"/><path d="M262 124Q206 178 128 236L124 332H160Z" fill="var(--env)" class="lift"/><path d="M18 124Q70 178 146 236M262 124Q206 178 128 236" fill="none" stroke="var(--foil)" stroke-width="1.2" opacity=".8"/><path d="M121 262H161L160 282H120Z" fill="var(--accent)"/><g class="lift" fill="var(--accent)"><path d="M140 272C126 250 102 248 100 262C100 278 124 280 140 272ZM140 272C154 250 178 248 180 262C180 278 156 280 140 272Z"/><path d="M136 274L112 316L122 314L128 322L142 278ZM144 274L166 318L157 315L150 322L138 278Z" fill="var(--accent-d)"/><rect x="131" y="263" width="18" height="17" rx="6"/></g>')}</div>${tag}</div>`;
}

/* ---------- 新增布景 ---------- */
// 祥云：三段错开的圆头长条，一端卷成云头。
const cloud = (x, y, w, tone, flip) => `<g transform="translate(${flip ? x + w : x} ${y}) scale(${flip ? -1 : 1} 1)"><g class="lift" fill="var(--${tone})"><rect x="${f1(w * 0.2)}" width="${f1(w * 0.46)}" height="20" rx="10"/><rect y="17" width="${f1(w * 0.8)}" height="20" rx="10"/><rect x="${f1(w * 0.3)}" y="34" width="${f1(w * 0.7)}" height="20" rx="10"/><circle cx="${f1(w * 0.46)}" cy="13" r="21"/></g><path d="M${f1(w * 0.46 - 12)} 15a12 12 0 1 1 12 11a7 7 0 1 1 5 -12M12 27H${f1(w * 0.3)}M${f1(w * 0.62)} 27H${f1(w * 0.74)}M${f1(w * 0.42)} 44H${f1(w * 0.92)}" fill="none" stroke="var(--foil)" stroke-width="1.3" stroke-linecap="round" opacity=".75"/></g>`;
const moonrise = () => `<div class="prop disc">${svg(320, 320, '<defs><radialGradient id="mg"><stop offset=".55" stop-color="var(--moon)" stop-opacity=".5"/><stop offset="1" stop-color="var(--moon)" stop-opacity="0"/></radialGradient></defs><circle cx="160" cy="160" r="230" fill="url(#mg)"/><circle cx="160" cy="160" r="150" fill="var(--moon)"/><g fill="var(--foil)" opacity=".26"><circle cx="104" cy="108" r="24"/><circle cx="216" cy="86" r="13"/><circle cx="232" cy="176" r="30"/><circle cx="82" cy="196" r="14"/></g>')}</div>
  <div class="ground clouds"><i></i>${svg(1680, 90, Array.from({ length: 9 }, (_, i) => cloud(i * 196 - 30, 0, 210, 'cloud2', i % 2) + cloud(i * 196 - 128, 34, 220, 'cloud1', !(i % 2))).join(''))}</div><div class="prop cloud-a">${svg(170, 60, cloud(0, 0, 170, 'cloud1'))}</div><div class="prop cloud-b">${svg(150, 60, cloud(0, 0, 150, 'cloud2', true))}</div>`;
function ridges() {
  // 几组缓急不同的正弦叠加成山脊，远处平缓，近处低矮。
  const line = (seed, base, amp) => {
    let d = 'M0 260';
    for (let x = 0; x <= 420; x += 6) {
      const u = (x / 420) * 6.283;
      const y = Math.sin(u * 1.1 + seed) * 0.5 + Math.sin(u * 2.3 + seed * 2.1) * 0.32 + Math.abs(Math.sin(u * 1.7 + seed * 1.3)) * -0.5 + Math.sin(u * 6.1 + seed) * 0.05;
      d += `L${x} ${f1(base + y * amp)}`;
    }
    return d + 'L420 260Z';
  };
  return `<div class="prop day">${svg(110, 110, '<circle cx="55" cy="55" r="46" fill="var(--moon)"/><circle cx="55" cy="55" r="53" fill="none" stroke="var(--moon)" stroke-width="1" opacity=".6"/>')}</div><div class="prop birds">${svg(90, 40, '<path d="M4 20q9 -9 15 0q7 -9 15 0M40 9q7 -7 12 0q6 -7 12 0M58 28q6 -6 10 0q5 -6 10 0" fill="none" stroke="var(--string)" stroke-width="2" stroke-linecap="round"/>')}</div>
  <div class="ground range">${svg(420, 260, [['wave1', 0.6, 84, 44, 0.45], ['wave1', 2.4, 124, 40, 1], ['wave2', 4.4, 166, 32, 1], ['bg3', 1.5, 204, 18, 1]].map(([tone, seed, base, amp, o]) => `<path d="${line(seed, base, amp)}" fill="var(--${tone})" opacity="${o}"/>`).join(''), '', 'preserveAspectRatio="none"')}</div>`;
}
function tulips(w, h, count, seed) {
  const rand = seeded(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = 16 + (i / (count - 1)) * (w - 32) + (rand() - 0.5) * 12;
    const top = 26 + rand() * h * 0.42;
    const tone = ['accent', 'bloom1', 'flag1', 'bloom2'][i % 4];
    const lean = (rand() - 0.5) * 14;
    out += `<g class="lift"><path d="M${f1(x + lean)} ${f1(top + 22)}Q${f1(x + lean * 0.2)} ${f1((top + h) / 2)} ${f1(x)} ${h}" fill="none" stroke="var(--leaf2)" stroke-width="3.4"/><path d="M${f1(x)} ${h}Q${f1(x - 26)} ${f1(h - 40)} ${f1(x - 15)} ${f1(top + 62)}Q${f1(x + 1)} ${f1(h - 54)} ${f1(x)} ${h}ZM${f1(x)} ${h}Q${f1(x + 24)} ${f1(h - 34)} ${f1(x + 17)} ${f1(top + 78)}Q${f1(x - 1)} ${f1(h - 46)} ${f1(x)} ${h}Z" fill="var(--leaf${(i % 3) + 1})"/>
      <g transform="translate(${f1(x + lean)} ${f1(top)}) rotate(${f1(lean)})"><path d="M-14 -8Q-17 24 0 26Q17 24 14 -8Q7 -3 6 4Q3 -12 0 -15Q-3 -12 -6 4Q-7 -3 -14 -8Z" fill="var(--${tone})"/><path d="M-6 4Q-7 18 0 26Q7 18 6 4Q3 -12 0 -15Q-3 -12 -6 4Z" fill="#fff" opacity=".16"/></g></g>`;
  }
  return svg(w, h, out);
}
const garden = () => `<div class="ground">${hills()}</div><div class="prop bed-a">${tulips(190, 230, 7, 7)}</div><div class="prop bed-b">${tulips(190, 230, 7, 29)}</div>`;
function starfall() {
  const rand = seeded(17);
  const star = (x, y, r) => {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283 - 1.571;
      d += (i ? 'L' : 'M') + f1(x + Math.cos(a) * r * (i % 2 ? 0.46 : 1)) + ' ' + f1(y + Math.sin(a) * r * (i % 2 ? 0.46 : 1));
    }
    return `<path d="${d}Z" fill="var(--flag1)" stroke="var(--flag1)" stroke-width="3" stroke-linejoin="round" class="lift"/>`;
  };
  let out = '';
  for (let i = 0; i < 11; i++) {
    const x = 20 + i * 40;
    const edge = Math.abs(i - 5) / 5;
    const y = 58 + edge * 150 + rand() * 46;
    out += `<path d="M${x} -200V${f1(y)}" stroke="var(--string)" stroke-width="1" opacity=".7"/>` + (i % 3 === 1 ? `<circle cx="${x}" cy="${f1(y)}" r="9" fill="var(--flag2)" class="lift"/>` : star(x, y, 9 + rand() * 7)) + (rand() > 0.4 ? `<circle cx="${x}" cy="${f1(y * 0.52)}" r="4" fill="var(--flag3)"/>` : '');
  }
  return `<div class="prop mobile">${svg(440, 260, out)}</div>`;
}

/* ---------- 新增画窗 ---------- */
const polaroid = () => svg(236, 264, '<path fill-rule="evenodd" d="M2 0H234V262H2ZM16 14V218H220V14Z" fill="var(--stamp)" class="lift"/>', 'polaroid') + '<i class="tape"></i>';
function film() {
  let holes = '';
  for (let i = 0; i < 16; i++) for (const y of [7, 193]) holes += `<rect x="${6 + i * 20}" y="${y}" width="11" height="10" rx="2.4"/>`;
  return svg(318, 210, `<defs><mask id="fm"><rect width="318" height="210" fill="#fff"/><g fill="#000">${holes}<rect x="42" y="24" width="234" height="162" rx="4"/></g></mask></defs><rect width="318" height="210" fill="#1f1a1b" mask="url(#fm)"/><g fill="var(--foil)" opacity=".34"><rect y="24" width="34" height="162" rx="3"/><rect x="284" y="24" width="34" height="162" rx="3"/></g>`, 'film');
}
function lattice() {
  // 冰裂与回纹太密会挡住夜景，只在四角做步步锦，中间留白。
  const corner = '<path d="M8 74H40V40H74V8M8 56H24V24H56V8M40 74V58H58V40H74"/>';
  return svg(236, 236, `<g fill="none" stroke="var(--accent-d)" stroke-width="3.6" stroke-linejoin="round"><rect x="8" y="8" width="220" height="220" rx="12" stroke-width="7"/>${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 118 118)">${corner}</g>`).join('')}</g><rect x="2" y="2" width="232" height="232" rx="17" fill="none" stroke="var(--foil)" stroke-width="1.4"/>`, 'lattice');
}
function curtain() {
  let folds = '';
  for (let i = 0; i < 4; i++) folds += `<path d="M${9 + i * 13} 20Q${8 + i * 12} 110 ${5 + i * 7} 172" fill="none" stroke="#1c0503" stroke-opacity=".28" stroke-width="3"/>`;
  const drape = `<path d="M0 14H62Q60 112 26 168Q34 190 38 222H0Z" fill="var(--accent)" class="lift"/>${folds}<path d="M0 162Q18 178 32 164L30 174Q16 186 0 173Z" fill="var(--foil)"/>`;
  const hem = 'q-22.6 32 -45.3 0'.repeat(6);
  return svg(264, 228, `${drape}<g transform="translate(264 0) scale(-1 1)">${drape}</g><path d="M-4 0H268V26${hem}Z" fill="var(--accent)" class="lift"/><path d="M268 26${hem}" fill="none" stroke="var(--foil)" stroke-width="2.4"/><rect x="-7" y="-5" width="278" height="9" rx="4.5" fill="var(--foil)"/><rect x="-7" y="220" width="278" height="7" rx="2" fill="var(--foil)"/>`, 'curtain');
}
function wreath() {
  let out = '';
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * 360;
    out += `<g transform="rotate(${f1(a)} 130 130) translate(130 ${i % 2 ? 24 : 31})"><ellipse rx="15" ry="6.4" transform="rotate(${i % 2 ? -32 : 26})" fill="var(--leaf${(i % 3) + 1})"/></g>`;
  }
  const at = (deg, r = 103) => [130 + Math.cos((deg * Math.PI) / 180) * r, 130 + Math.sin((deg * Math.PI) / 180) * r].map(Math.round);
  const flowers = [[62, 17, 'accent'], [88, 20, 'bloom2'], [114, 16, 'flag2'], [238, 14, 'bloom1'], [260, 16, 'accent']].map(([a, r, t]) => rose(...at(a), r, `var(--${t})`)).join('');
  return svg(260, 260, `<g class="lift">${out}</g>${flowers}${[38, 140, 215, 284, 330].map((a) => `<circle cx="${at(a)[0]}" cy="${at(a)[1]}" r="4.6" fill="var(--accent)"/>`).join('')}`, 'wreath');
}

/* ---------- 信纸 ---------- */
const motifs = () => {
  let out = '';
  for (let y = 0; y < 15; y++) for (let x = 0; x < 9; x++) out += burst(x * 40 + (y % 2) * 20, y * 40, 9, 'var(--foil)', 1);
  return svg(318, 556, `<g opacity=".34">${out}</g>`, 'fill');
};
const corners = () => svg(318, 556, `<rect x="5" y="5" width="308" height="546" rx="3" fill="none" stroke="var(--accent)" stroke-width="7"/><rect x="14" y="14" width="290" height="528" fill="none" stroke="var(--foil)" stroke-width="1.2"/>${[[14, 14, 0], [304, 14, 90], [304, 542, 180], [14, 542, 270]].map(([x, y, a]) => `<g transform="translate(${x} ${y}) rotate(${a})" fill="none" stroke="var(--foil)" stroke-width="1.4"><path d="M0 26Q22 22 26 0M0 16Q13 13 16 0"/></g>`).join('')}`, 'fill');

/* ---------- 部件目录 ----------
   surface：提示文字与按钮压在哪种颜色上，用来自动保证对比度。
   floor：布景自带台面；没有台面时，立着的礼物脚下补一个圆形展台。 */
const baseGifts = {
  box: { name: '礼盒', draw: box, hint: '拉开丝带', axis: [0, 1], open: 2500, spark: 850, stands: 192 },
  calendar: { name: '日历', draw: calendar, hint: '撕下这一页', axis: [0, 1], open: 2300, spark: 850 },
  packet: { name: '红包', draw: packet, hint: '掀开封口', axis: [0, -1], open: 2500, spark: 850, layered: true },
  cake: { name: '蛋糕', draw: cake, hint: '许个愿，吹灭蜡烛', axis: [1, 0], open: 3000, spark: 1500, stands: 228 },
  envelope: { name: '信封', draw: envelope, hint: '揭开火漆', axis: [0, -1], open: 2600, spark: 850, layered: true },
  matchbox: { name: '火柴盒', draw: matchbox, hint: '推开火柴盒', axis: [0, 1], open: 2400, spark: 900, layered: true },
  pouch: { name: '锦囊', draw: pouch, hint: '解开绳结', axis: [0, 1], open: 2500, spark: 900, layered: true, stands: 170 },
  bouquet: { name: '花束', draw: bouquet, hint: '抽出卡片', axis: [0, -1], open: 2400, spark: 900, layered: true }
};
const baseSets = {
  snow: { name: '雪松', surface: 'ground1', floor: true, draw: () => `<div class="ground">${hills()}</div><div class="prop pine-a">${pine(170, 300, 4, 11, true)}</div><div class="prop pine-b">${pine(150, 240, 4, 23)}</div><div class="prop pine-c">${pine(180, 330, 5, 37, true)}</div>` },
  sill: { name: '晨窗', surface: 'shelf', draw: () => `<div class="sunlight"><i></i><i></i><i></i><i></i></div><div class="shelf"></div><div class="prop fruit">${persimmon()}</div>` },
  lanterns: { name: '灯梅', surface: 'wave1', draw: () => `<div class="ground waves">${waves()}</div><div class="prop plum">${plum(300, 220, 5)}</div><div class="prop lantern-a">${lantern()}</div><div class="prop lantern-b">${lantern()}</div>` },
  party: { name: '彩旗', surface: 'ground2', floor: true, draw: () => `<div class="ground cloth">${cloth()}</div><div class="prop bunting">${bunting()}</div>` },
  leaves: { name: '枝叶', surface: 'bg2', draw: () => `<div class="prop leaf-a">${leaves(260, 240, 9, 3)}</div><div class="prop leaf-b">${leaves(260, 240, 9, 19)}</div>` },
  moon: { name: '圆月', surface: 'cloud1', draw: moonrise },
  ridge: { name: '远山', surface: 'bg3', draw: ridges },
  garden: { name: '花圃', surface: 'ground1', floor: true, draw: garden },
  stars: { name: '星串', surface: 'bg3', draw: starfall }
};
const baseFrames = {
  arch: { name: '窗格', draw: () => arch() + `<div class="sprig">${sprig(290, 100, 9)}</div>` },
  sun: { name: '朝阳', draw: () => rays() },
  moongate: { name: '月洞', draw: () => ring(104) + `<div class="plum-small">${plum(300, 220, 8)}</div>` },
  garland: { name: '花边', draw: () => garland() },
  stamp: { name: '邮票', draw: (card) => stampFrame() + postmark(card) },
  polaroid: { name: '相纸', draw: polaroid },
  film: { name: '胶片', draw: film },
  lattice: { name: '花窗', draw: lattice },
  curtain: { name: '幕布', draw: curtain },
  wreath: { name: '花环', draw: wreath }
};
const basePapers = {
  plain: { name: '素笺' }, band: { name: '红头' }, gold: { name: '洒金', draw: flecks }, lines: { name: '信格' }, grid: { name: '方格' },
  motif: { name: '暗纹', draw: motifs }, border: { name: '描边', draw: corners }, night: { name: '夜笺' }
};
const baseAirs = { none: { name: '无' }, snow: { name: '落雪' }, petal: { name: '花瓣' }, dust: { name: '微光' }, foil: { name: '金箔' }, leaf: { name: '落叶' } };

// 顺序：场合、礼物、布景、画窗、信纸、排版、飘落物、配色。
const baseSuites = {
  christmas: ['雪夜来信', 'christmas', 'box', 'snow', 'arch', 'plain', 'left', 'snow', 'pine'],
  newyear: ['晨光日历', 'newyear', 'calendar', 'sill', 'sun', 'band', 'left', 'none', 'dawn'],
  spring: ['朱门迎春', 'spring', 'packet', 'lanterns', 'moongate', 'gold', 'left', 'petal', 'cinnabar'],
  moon: ['月下锦囊', 'moon', 'pouch', 'moon', 'moongate', 'night', 'vertical', 'foil', 'indigo'],
  match: ['火柴与山', 'thanks', 'matchbox', 'ridge', 'polaroid', 'lines', 'left', 'none', 'persimmon'],
  theatre: ['午夜剧场', 'birthday', 'box', 'stars', 'curtain', 'night', 'center', 'foil', 'ink'],
  porcelain: ['青花小笺', 'spring', 'packet', 'lanterns', 'lattice', 'border', 'vertical', 'petal', 'porcelain']
};
