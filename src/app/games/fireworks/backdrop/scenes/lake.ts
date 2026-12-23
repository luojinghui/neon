import { landscape } from '../../landscape';
import { aurora, tones, type Scene } from '../kit';

// 沿用现有夜景的画法，只换天色。落款背后不加暗底，与原来一致。
const paint: Scene = (s, width, height, scale) => {
  const draw = landscape(width, height, scale, s.tone);
  if (s.tone === tones.aurora) aurora(s);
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
