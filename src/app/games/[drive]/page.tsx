import { notFound } from 'next/navigation';
import { SoloGameShell } from '../SoloGameShell';
import { driveIds, drives, isDriveId } from '../drives/collection';
import { GameStageRenderer } from '../GameStageRenderer';

type Props = { params: Promise<{ drive: string }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return driveIds.map(drive => ({ drive }));
}

export async function generateMetadata({ params }: Props) {
  const { drive } = await params;
  if (!isDriveId(drive)) notFound();
  return { title: `${drives[drive].title} · 星游`, description: drives[drive].tagline };
}

export default async function DrivePage({ params }: Props) {
  const { drive } = await params;
  if (!isDriveId(drive)) notFound();
  return <SoloGameShell title={drives[drive].title} wide><GameStageRenderer gameId={drive} /></SoloGameShell>;
}
