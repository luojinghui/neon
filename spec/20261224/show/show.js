// 编排：开场 → 三句话 → 名字 → 渐强 → 许愿 → 齐放 → 定格。时间单位为秒，拍点间隔 0.6。
const Show = (() => {
  const palettes = {
    dream: { name: '粉紫', set: ['#ff6fbd', '#a98bff', '#ffc2e6', '#ffd58a'], text: ['#ff8fcb', '#b79bff', '#ffd9a0'] },
    peach: { name: '蜜桃汽水', set: ['#ff7f86', '#ffb35c', '#ff9fc6', '#fff0c4'], text: ['#ff8f9c', '#ffc479', '#ffe0a8'] },
    ice: { name: '冰蓝', set: ['#59cdff', '#8c96ff', '#b9fff0', '#ffffff'], text: ['#7fdcff', '#a9a4ff', '#d8f6ff'] }
  };
  const WISH = 42;
  // 结尾从松手算起：光点升空后静一秒，再开始齐放。
  const BLAST = 1.8, LAST = BLAST + 7.2, SIGN = LAST + 1.5, END = LAST + 9;
  const chapters = [['礼物', 'gift'], ['卡片', 'card'], ['开场', 0], ['文字', 6.6], ['名字', 26.4], ['许愿', 40.6], ['齐放', 'blast'], ['收好', 'kept']];

  function build({ to, lines, palette, motif }) {
    const [a, b, d, e] = palettes[palette].set;
    const other = Object.entries(palettes).filter(([k]) => k !== palette).map(([, p]) => p.set);
    const mixes = [[a, b, d], [b, a, e], [d, a, b], [a, d, e], [e, a, b]];
    const guests = [...mixes, ...other.map(([p, q, r]) => [p, q, r])];
    const gold = ['#ffd38a', '#ffb35c', '#ff8f5a'];
    let track = [], n = 0;
    const put = (at, kind, x, y, size, colors, extra) => {
      n++;
      track.push({ at, kind, x, y, size, colors: colors ?? mixes[n % mixes.length], seed: (n * 0.6180339) % 1, rise: kind === 'mine' ? 0 : 0.95, ...extra });
    };
    const cute = { heart: [a, d, e], bow: [a, d, e], cat: ['#ffd9b8', a, '#fff3c9'], butterfly: [b, a, e], sakura: ['#ff9fce', '#ffd3e8', '#ffd27a'] };
    const fig = (at, kind, x, y, size, extra) => put(at, kind, x, y, size, cute[kind], extra);

    // 开场：第一朵就铺满画面，三秒内出现爱心。
    put(1.2, 'chrys', 0.5, 0.33, 1.75, [a, b, d], { rise: 1.2, hero: 1 });
    put(1.2, 'peony', 0.5, 0.33, 0.95, [e, d, a], { rise: 0, mute: 1 });
    put(1.95, 'peony', 0.17, 0.45, 0.72, mixes[1]);
    put(1.95, 'peony', 0.83, 0.45, 0.72, mixes[2]);
    fig(2.7, 'heart', 0.5, 0.2, 0.72);
    fig(2.85, 'heart', 0.2, 0.31, 0.56, { spin: -0.2 });
    fig(2.85, 'heart', 0.8, 0.31, 0.56, { spin: 0.2 });
    put(3.6, 'saturn', 0.32, 0.36, 1, mixes[3]);
    put(3.9, 'saturn', 0.72, 0.27, 1, mixes[1]);
    put(4.2, 'mine', 0.12, 0, 1.2, mixes[0]);
    put(4.2, 'mine', 0.88, 0, 1.2, mixes[1]);
    put(4.8, 'willow', 0.5, 0.25, 1.25, gold);
    fig(5.4, 'sakura', 0.24, 0.4, 0.66);
    fig(5.7, 'sakura', 0.77, 0.36, 0.72);

    const words = [
      { at: 7.2, hold: 3.6, text: lines[0], row: 8 },
      { at: 13.8, hold: 3.7, text: lines[1], row: 8 },
      { at: 20.4, hold: 4.3, text: lines[2], row: 3, zoom: 0.16, key: 1 }
    ].filter((w) => w.text.trim());
    // 文字两侧和上方一直有陪衬，按拍点左右呼应。
    for (const { at, hold, key } of words)
      for (let i = 0, t = at + 0.9; t < at + hold; i++, t += 0.6) {
        const side = i % 2 ? 1 : -1;
        put(t, i % 3 === 2 ? 'mine' : 'peony', 0.5 + side * 0.41, 0.53 + 0.04 * (i % 3), i % 3 === 2 ? 0.75 : 0.42, null, { soft: 0.75 });
        if (i % 2 === 1) put(t + 0.3, 'core', 0.5 - side * (0.2 + 0.1 * (i % 3)), key ? 0.075 : 0.13, 0.4, null, { soft: 0.7 });
      }
    // 句子之间各有一个主角图案。
    // 礼物里的主角最先飞上天，另外两个图案跟在后面。
    const lead = ['cat', 'bow', 'butterfly'].filter((k) => k !== motif);
    fig(12, motif, 0.5, 0.28, 1.12);
    put(12.45, 'peony', 0.15, 0.45, 0.6);
    put(12.45, 'peony', 0.85, 0.45, 0.6);
    put(12.9, 'core', 0.3, 0.17, 0.5);
    put(12.9, 'core', 0.7, 0.17, 0.5);
    fig(18.6, lead[0], 0.5, 0.29, 1.12);
    fig(19.05, 'heart', 0.14, 0.42, 0.36, { spin: -0.25 });
    fig(19.05, 'heart', 0.86, 0.42, 0.36, { spin: 0.25 });
    fig(19.5, 'sakura', 0.24, 0.16, 0.4);
    fig(19.5, 'sakura', 0.76, 0.16, 0.4);
    fig(25.2, lead[1], 0.5, 0.28, 1.12);
    put(25.65, 'saturn', 0.14, 0.46, 0.6);
    put(25.65, 'saturn', 0.86, 0.46, 0.6);

    // 名字：先静下来，一束金光慢慢升空，再炸成全场最大最亮的两个字。
    if (to.trim()) words.push({ at: 28.8, hold: 4.6, text: to, row: 4, name: 1, zoom: 0.07 });
    put(28.8, 'chrys', 0.5, 0.3, 1.45, [e, a, b], { rise: 1.9, hero: 1, soft: 0.6 });
    for (const [i, x] of [0.14, 0.86, 0.26, 0.74].entries()) fig(30.3 + i * 0.6, 'heart', x, i < 2 ? 0.5 : 0.12, i < 2 ? 0.44 : 0.36, { spin: (x - 0.5) * 0.6 });
    put(31.8, 'mine', 0.06, 0, 1.1, mixes[0]);
    put(31.8, 'mine', 0.94, 0, 1.1, mixes[1]);

    // 渐强：从左扫到右，再从两侧收向中间，间隔越来越短。
    for (let i = 0; i < 7; i++) put(33.6 + i * 0.13, 'mine', 0.05 + i * 0.15, 0, 1.15 + 0.3 * Math.sin((i / 6) * Math.PI), guests[i % guests.length], { quiet: i % 2 });
    put(34.5, 'palm', 0.5, 0.27, 1.3, guests[7]);
    put(35.1, 'chrys', 0.3, 0.3, 1.05, mixes[0]);
    put(35.4, 'chrys', 0.73, 0.36, 1, mixes[1]);
    fig(36, 'bow', 0.5, 0.17, 0.6);
    put(36.6, 'saturn', 0.2, 0.4, 0.85, guests[5]);
    put(36.9, 'saturn', 0.8, 0.24, 0.9, guests[6]);
    put(37.2, 'willow', 0.5, 0.22, 1.15, [d, a, b]);
    for (let i = 0; i < 9; i++) put(37.8 + i * 0.27, i % 3 ? 'peony' : 'palm', [0.18, 0.82, 0.38, 0.64, 0.26, 0.76, 0.12, 0.9, 0.5][i], [0.42, 0.34, 0.2, 0.44, 0.26, 0.17, 0.3, 0.45, 0.3][i], [0.6, 0.62, 0.68, 0.6, 0.74, 0.7, 0.66, 0.7, 1.25][i], guests[i % guests.length]);
    const first = track;

    // 齐放：先对称铺开，再全场爱心，最后越来越密，所有颜色一起上。
    track = [];
    const spread = [[0.5, 0.3], [0.22, 0.4], [0.78, 0.4], [0.35, 0.18], [0.65, 0.18], [0.1, 0.26], [0.9, 0.26], [0.5, 0.45], [0.28, 0.3], [0.72, 0.3], [0.14, 0.48], [0.86, 0.48], [0.5, 0.13]];
    put(BLAST, 'chrys', 0.5, 0.32, 2, [a, b, d], { rise: 0, hero: 1 });
    put(BLAST, 'palm', 0.5, 0.32, 1.35, [e, '#ffd38a', '#ff9f6a'], { rise: 0, mute: 1 });
    put(BLAST, 'core', 0.5, 0.32, 0.8, ['#ffffff', d, a], { rise: 0, mute: 1 });
    for (let t = BLAST + 0.6, i = 0; t < LAST - 0.75; i++) {
      const p = (t - BLAST) / 7.2, [x, y] = spread[(i * 5) % spread.length];
      const hearts = t > BLAST + 2.4 && t < BLAST + 3.6;
      const kind = hearts ? 'heart' : ['chrys', 'peony', 'saturn', 'peony', 'palm', 'chrys', 'sakura', 'peony'][i % 8];
      put(t, kind, x + (((i * 0.37) % 1) - 0.5) * 0.08, y, hearts ? 0.62 + 0.2 * (i % 2) : 0.78 + 0.42 * ((i * 0.618) % 1), cute[kind] ?? guests[i % guests.length], { spin: hearts ? (x - 0.5) * 0.5 : undefined, quiet: i % 2 });
      if (i % 9 === 4) for (const s of [-1, 0, 1]) put(t, 'mine', 0.5 + s * 0.42, 0, 1.3, guests[(i + s + 2) % guests.length], { quiet: 1 });
      t += 0.21 - 0.12 * p;
    }
    fig(BLAST + 5.1, motif, 0.5, 0.27, 1.2);
    for (const [i, x] of [0.5, 0.16, 0.84, 0.33, 0.67].entries()) put(LAST + i * 0.09, 'willow', x, [0.2, 0.3, 0.3, 0.13, 0.13][i], i ? 1.25 : 1.9, i % 2 ? gold : ['#ffe2ac', '#ffc06a', '#ff9a62'], { hero: !i, quiet: i > 2 });
    fig(LAST + 5.4, 'heart', 0.17, 0.44, 0.3, { spin: -0.25, soft: 0.8 });
    fig(LAST + 6, 'heart', 0.83, 0.42, 0.3, { spin: 0.25, soft: 0.8 });
    const hit = [28.8, (t) => Music.hit(t)];
    const music = Music.bars([3, 2, 2, 1, 1, 1, 1, 1, 2, 2, 2, 0, 1, 2, 3, 3, 3], 0).concat([hit]);
    const finale = [...Music.bars([3, 3, 3], BLAST), ...Music.closing(LAST)];
    const order = (list) => list.sort((p, q) => p.at - q.at);
    return { first: order(first), finale: order(track), words, music: music.sort((p, q) => p[0] - q[0]), closing: finale.sort((p, q) => p[0] - q[0]) };
  }
  return { palettes, build, chapters, WISH, BLAST, LAST, SIGN, END };
})();
