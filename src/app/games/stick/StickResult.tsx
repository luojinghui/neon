import Image from 'next/image';
import styles from './bridge.module.css';
import * as React from 'react';
import { create as qr } from 'qrcode';
import { Button } from '@/components/ui/button';
import { drawHero } from './renderer';
import { drawVista, drawColumn } from './scenery';
import { getStationTheme, getHeroSkin } from './themes';
import { stationOf } from './engine';
import { challengeLink, type ScoreCard } from './challenge';
function titleOf(d: ScoreCard) {
  return d.record
    ? '纪录创造者'
    : d.perfect >= 3
      ? '摘星高手'
      : d.perfect
        ? '红心猎手'
        : d.bridges >= 10
          ? '远行者'
          : d.bridges
            ? '云端漫步者'
            : '初次启程';
}
function measure(d: ScoreCard) {
  return d.score + ' 分';
}
// 海报为独立可下载的画布，使用印刷配色和场景原画。
function poster(d: ScoreCard) {
  const image = document.createElement('canvas');
  image.width = 1080;
  image.height = 1368;
  const c = image.getContext('2d')!,
    s = getStationTheme(d.place, stationOf(d.bridges)),
    p = getHeroSkin(d.skin);
  c.scale(3, 3);
  function gradient(h: number, colors: string[]) {
    let g = c.createLinearGradient(0, 0, 0, h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  const ink = '#1a162c',
    ivory = '#fff9ed',
    gold = '#ffdf9d';
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    color = ivory,
    weight = 600,
    align: CanvasTextAlign = 'center'
  ) {
    c.fillStyle = color;
    c.textAlign = align;
    c.font = weight + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillText(str, x, y);
  }
  c.save();
  c.scale(0.55, 0.55);
  drawVista(c, { ...s, celestial: { ...s.celestial, xRatio: 0.79 } }, 654.6, 2, 1);
  c.restore();
  c.fillStyle = gradient(224, ['#161b42dd', '#161b4200']);
  c.fillRect(0, 0, 360, 224);
  const star = (x: number, y: number, r: number, color: string) => {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.fillStyle = color;
    c.fill(new Path2D('M0 -1Q.12 -.1 .78 0Q.12 .1 0 1Q-.12 .1 -.78 0Q-.12 -.1 0 -1'));
    c.restore();
  };
  drawColumn(c, s, d.column || 0, 121, 228, 118, 90, 1);
  c.fillStyle = ink;
  c.fillRect(0, 271, 360, 185);
  c.save();
  c.translate(180, 228);
  c.scale(2.2, 2.2);
  drawHero(
    c,
    { x: 0, y: 0, walking: false, time: 0.45, rotation: 0, flipAnim: 1, squash: 0, walkCycle: 0, aura: null },
    p,
    s.pillarRim
  );
  c.restore();
  text('星  桥', 24, 32, 16, ivory, 600, 'left');
  text(s.name, 336, 32, 13, ivory, 500, 'right');
  text(titleOf(d), 180, 65, 17, gold);
  for (const k of [-1, 1]) {
    star(180 + 68 * k, 58, 6, gold);
    star(180 + 92 * k, 104, 4, ivory);
    star(180 + 63 * k, 195, 5, gold);
  }
  text(String(d.score), 180, 134, d.score > 999 ? 48 : 70);
  c.fillStyle = '#19132ce0';
  c.beginPath();
  c.roundRect(134, 236, 92, 24, 12);
  c.fill();
  text(p.name, 180, 253, 14, ivory);
  const stats: [string, string | number][] = [
    ['过桥', d.bridges],
    ['完美', d.perfect],
    ['星币', '+' + d.coins]
  ];
  stats.forEach(([label, n], i) => {
    text(n + '', 60 + i * 120, 302, 20);
    text(label, 60 + i * 120, 324, 13, '#dbcee7', 500);
  });
  c.fillStyle = ivory;
  c.fillRect(0, 342, 360, 114);
  text('来星桥挑战我', 24, 388, 21, ink, 600, 'left');
  text('扫码走同一条路，比比谁分高', 24, 416, 14, '#604d68', 500, 'left');
  const matrix = qr(challengeLink(d), { errorCorrectionLevel: 'M' }).modules;
  c.resetTransform();
  const unit = Math.floor(306 / (matrix.size + 8)),
    side = unit * (matrix.size + 8),
    ox = Math.round(870 - side / 2),
    oy = Math.round(1197 - side / 2);
  c.fillStyle = '#ffffff';
  c.fillRect(ox, oy, side, side);
  c.fillStyle = '#110c1b';
  for (let j = 0; j < matrix.size; j++)
    for (let i = 0; i < matrix.size; i++)
      if (matrix.get(j, i)) c.fillRect(ox + (i + 4) * unit, oy + (j + 4) * unit, unit, unit);
  return image;
}
export function StickResult({ d, room }: { d: ScoreCard; room: () => void }) {
  const [msg, set] = React.useState(''),
    [loading, busy] = React.useState(false);
  const obj = React.useMemo(() => {
    const page = poster(d);
    return { page, url: challengeLink(d), pic: page.toDataURL('image/png') };
  }, [d]);
  const { page, url, pic } = obj;
  const savePic = () => {
    let a = document.createElement('a');
    a.href = pic;
    a.download = '星桥-' + d.score + '.png';
    a.click();
    set('也可长按海报保存');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      set('挑战链接已复制');
    } catch {
      set(url);
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    busy(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => page.toBlob(blob => (blob ? resolve(blob) : reject())));
      const file = new File([blob], '星桥.png', { type: 'image/png' });
      const text = '星桥 · ' + measure(d) + '，来挑战我！';
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: text + ' ' + url });
      else await navigator.share({ title: '星桥挑战', text, url });
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) await copy();
    } finally {
      busy(false);
    }
  };
  return (
    <div className={styles['sharecard']}>
      <Image
        unoptimized
        width={1080}
        height={1368}
        src={pic}
        alt={'星桥战绩 · ' + measure(d) + '，' + titleOf(d) + '，扫码挑战'}
      />
      <footer>
        <Button size="sm" variant="ghost" onClick={savePic}>
          保存
        </Button>
        <Button size="sm" variant="ghost" onClick={copy}>
          复制链接
        </Button>
        <Button size="sm" variant="ghost" onClick={room}>
          发到聊天
        </Button>
        <Button variant="primary" loading={loading} onClick={share}>
          分享
        </Button>
      </footer>
      {msg && (
        <div className={styles['feedback']} role="status">
          {msg}
        </div>
      )}
    </div>
  );
}
