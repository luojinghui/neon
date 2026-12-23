import { DOODLE_TEMPLATES } from '../poster';
import { clean, type Edit } from './image';

const looks = [
  { style: 'cool', doodle: 'summer', theme: 2, title: '阳光库存管理员' },
  { style: 'film', doodle: 'film', theme: 6, title: '周末提前体验官' },
  { style: 'comic', doodle: 'cat', theme: 0, title: '猫耳星球特派员' },
  { style: 'watercolor', doodle: 'love', theme: 1, title: '随机浪漫制造机' },
  { style: 'pop', doodle: 'party', theme: 4, title: '气氛组常驻嘉宾' },
  { style: 'bw', doodle: 'cosmic', theme: 7, title: '银河系松弛代表' },
  { style: 'sunset', doodle: 'cosmic', theme: 5, title: '宇宙夸夸小队长' },
  { style: 'sketch', doodle: 'love', theme: 3, title: '今日宜大胆做梦' },
  { style: 'cream', doodle: 'cat', theme: 1, title: '快乐能量补给官' },
  { style: 'hongkong', doodle: 'film', theme: 6, title: '今日闪耀限定角色' },
  { style: 'forest', doodle: 'summer', theme: 2, title: '不赶时间探险家' },
  { style: 'cyber', doodle: 'party', theme: 7, title: '灵感暴走艺术家' }
] as const;

export function inspiration(edit: Edit): Partial<Edit> {
  const count = DOODLE_TEMPLATES.length;
  const options = looks.filter((look) => look.style !== edit.style && look.doodle !== edit.doodle);
  const chosen = options[Math.floor(Math.random() * options.length)];
  return {
    ...chosen,
    intensity: chosen.style === 'bw' ? 100 : 90,
    adjustments: { ...clean.adjustments, grain: chosen.style === 'film' ? 30 : 0, saturation: chosen.style === 'bw' ? 0 : 10 },
    ...(edit.poster >= 0 ? { poster: (edit.poster + 1 + Math.floor(Math.random() * (count - 1))) % count } : {})
  };
}
