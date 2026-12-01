'use client';

import dynamic from 'next/dynamic';
import { Icon } from '@/components/ui/icon';
import type { GameId } from './catalog';
import type { EmbeddedGameProps } from './types';
import { isDriveId } from './drives/collection';

function GameLoading() {
  return (
    <div className="flex min-h-[320px] items-center justify-center text-foreground-muted">
      <Icon name="loading" />
    </div>
  );
}

const DrivingGame = dynamic(() => import('./drives/DrivingGame'), { ssr: false, loading: GameLoading });

const MeowGame = dynamic(() => import('@/app/soul/games/meow/MeowGame').then((m) => m.MeowGame), {
  ssr: false,
  loading: GameLoading
});

const BlocksGame = dynamic(() => import('@/app/soul/games/blocks/BlocksGame').then((m) => m.BlocksGame), {
  ssr: false,
  loading: GameLoading
});

const StickGame = dynamic(() => import('./stick/StickGame').then((m) => m.StickGame), {
  ssr: false,
  loading: GameLoading
});

const OrbitGame = dynamic(() => import('./orbit/OrbitGame').then((m) => m.OrbitGame), {
  ssr: false,
  loading: GameLoading
});

const ArenaGame = dynamic(() => import('./arena/ArenaGame').then((m) => m.ArenaGame), {
  ssr: false,
  loading: GameLoading
});

const PoolGame = dynamic(() => import('./pool/PoolGame').then((m) => m.PoolGame), {
  ssr: false,
  loading: GameLoading
});

const Harbor = dynamic(() => import('./voyage/Harbor'), { ssr: false, loading: GameLoading });
const Beacon = dynamic(() => import('./voyage/Beacon'), { ssr: false, loading: GameLoading });
const Duet = dynamic(() => import('./voyage/Duet'), { ssr: false, loading: GameLoading });
const Downhill = dynamic(() => import('./downhill/DownhillGame'), { ssr: false, loading: GameLoading });
const ToyClub = dynamic(() => import('./toy-club/ToyClubGame'), { ssr: false, loading: GameLoading });

export function GameStageRenderer({
  gameId,
  ...props
}: EmbeddedGameProps & { gameId: GameId }) {
  switch (gameId) {
    case 'downhill': return <Downhill {...props} />;
    case 'toy-club': return <ToyClub {...props} />;
    case 'harbor': return <Harbor {...props}/>;
    case 'beacon': return <Beacon {...props}/>;
    case 'radio':
    case 'repair': return <Duet key={gameId} game={gameId} {...props}/>;
    case 'meow':
      return <MeowGame {...props} />;
    case 'blocks':
      return <BlocksGame {...props} />;
    case 'stick':
      return <StickGame {...props} />;
    case 'orbit':
      return <OrbitGame {...props} />;
    case 'arena':
      return <ArenaGame {...props} />;
    case 'pool':
      return <PoolGame {...props} />;
    default:
      return isDriveId(gameId) ? <DrivingGame key={gameId} id={gameId} {...props} /> : null;
  }
}
