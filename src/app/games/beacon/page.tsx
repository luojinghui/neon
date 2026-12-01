import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = { title: '守住最后一盏灯 · 星游' };

export default function Page() {
  return <SoloGameShell title="守住最后一盏灯" wide><GameStageRenderer gameId="beacon"/></SoloGameShell>;
}
