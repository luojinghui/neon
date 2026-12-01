import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = {
  title: '山顶放学啦 · 星游',
  description: '从山顶学校滑向冰棍摊，压坡蓄力，跃上屋顶，刷新你的放学路纪录。'
};

export default function DownhillPage() {
  return (
    <SoloGameShell title="山顶放学啦" playfield="arena">
      <GameStageRenderer gameId="downhill" />
    </SoloGameShell>
  );
}
