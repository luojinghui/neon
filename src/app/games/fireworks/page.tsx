import Fireworks from './Fireworks';

export const metadata = { title: '烟花 · 星游', description: '赴一场湖畔烟花之约' };

export default async function Page({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  const { invite } = await searchParams;
  return <Fireworks id={(Array.isArray(invite) ? invite[0] : invite) || ''} />;
}
