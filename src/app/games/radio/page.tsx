import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = { title: '默契电台 · 星游' };

export default function Page() {
  return <SoloGameShell title="默契电台" wide><GameStageRenderer gameId="radio"/></SoloGameShell>;
}
