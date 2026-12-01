import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = { title: '星港挪挪船 · 星游' };

export default function Page() {
  return <SoloGameShell title="星港挪挪船" wide><GameStageRenderer gameId="harbor"/></SoloGameShell>;
}
