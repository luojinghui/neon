import type { Metadata } from 'next';
import { SoloGameShell } from '../SoloGameShell';

export const metadata: Metadata = {
  title: '霓虹特工 · 星游',
  description: '俯视角波次射击：自动瞄准开火，只管走位和冲刺，每五波迎战一个 Boss。'
};

export default function ArenaGamePage() {
  return <SoloGameShell title="霓虹特工" gameId="arena" playfield="arena" />;
}
