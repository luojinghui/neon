import { Suspense } from 'react';
import Fireworks from './Fireworks';

export const metadata = { title: '花火 · 星游', description: '赴一场湖畔烟花之约' };

export default function Page() {
  return (
    <Suspense>
      <Fireworks />
    </Suspense>
  );
}
