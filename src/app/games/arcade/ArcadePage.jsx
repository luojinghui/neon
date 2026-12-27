'use client';
import dynamic from 'next/dynamic';
import { Icon } from '@/components/ui/icon';

const engines = {
  city: () => import('./city'),
  ink: () => import('./ink'),
  road: () => import('./town'),
  merge: () => import('./space')
};

// Keep the 3D engine off the merge page, and all game engines off the library.
function load(id) {
  return dynamic(
    async () => {
      const [{ default: Arcade }, engine, scene] = await Promise.all([
        import('./Arcade'),
        engines[id](),
        id === 'merge' ? null : import('./stage')
      ]);
      return function Game() {
        return <Arcade id={id} stage={scene?.stage} make={engine[id]} />;
      };
    },
    {
      ssr: false,
      loading: () => (
        <div className="app-screen grid place-items-center">
          <Icon name="loading" spin label="游戏加载中" />
        </div>
      )
    }
  );
}

const pages = { city: load('city'), ink: load('ink'), road: load('road'), merge: load('merge') };
export function ArcadePage({ id }) {
  const Page = pages[id];
  return <Page />;
}
