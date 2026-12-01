import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = { title: '月背维修局 · 星游' };

export default function Page() {
  return <SoloGameShell title="月背维修局" wide><GameStageRenderer gameId="repair"/></SoloGameShell>;
}
