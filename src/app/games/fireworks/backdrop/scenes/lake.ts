import { landscape } from '../../landscape';
import { stageOf } from '../cast';
import { aurora, disc, dot, tones, type Scene } from '../kit';

// 沿用现有夜景的画法，只换天色。落款背后不加暗底，与原来一致。
const paint: Scene = (s, width, height, scale) => {
  const draw = landscape(width, height, scale, s.tone);
  if (s.tone === tones.aurora) aurora(s);
  if (s.alive) {
    // 河灯随着剧情一盏盏亮起。
    const { w, H, k } = s;
    s.live(1.28, (c, t, mood) => {
      const { near, hold } = stageOf(mood);
      for (let i = 0; i < 9; i++) {
        const on = 0.3 + 0.7 * Math.max(0, Math.min(1, (near + hold) * 5 - i * 0.55 + 0.6));
        const x = w * (0.17 + 0.0825 * i) + k * 0.02 * Math.sin(t * 0.3 + i * 2), ly = H + k * (0.05 + 0.19 * ((i * 0.618) % 1)) + k * 0.003 * Math.sin(t * 1.4 + i);
        dot(c, x, ly, k * 0.05, '#ffb25e', 0.6 * on);
        dot(c, x, ly + k * 0.016, k * 0.026, '#ffb25e', 0.3 * on);
        c.globalAlpha = 0.5 + 0.5 * on;
        disc(c, x, ly, k * 0.008, '#ffd9a0', k * 0.0055);
        disc(c, x, ly - k * 0.004, k * 0.0035, '#fff6dc');
      }
      c.globalAlpha = 1;
    }, { over: true });
    s.petals = true;
  }
  const rest = s.done();
  return {
    ...rest,
    back(c, x, y, mood) {
      draw(c, x, y);
      rest.back(c, x, y, mood);
    },
    mirror: 1,
    shade: 0
  };
};

export default paint;
