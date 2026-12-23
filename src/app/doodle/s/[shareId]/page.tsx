import type { Metadata } from 'next';
import { CameraOutlined, ClockCircleOutlined, StarFilled } from '@ant-design/icons';
import Image from 'next/image';
import { ImagePreview } from '@/components/image-viewer/ImagePreview';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button-styles';
import { TopBar } from '@/components/topbar';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { doodleShareRepository } from '@/server/doodle/shareRepository';
import ShareActions from './ShareActions';
import '../../doodle.css';

export const dynamic = 'force-dynamic';

type SharePageProps = { params: Promise<{ shareId: string }> };

function getShare(id: string) {
  try {
    return doodleShareRepository.getShare(id);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { shareId } = await params;
  const share = getShare(shareId);
  const active = share?.state === 'active';
  return {
    title: active ? `${share.title} · 画镜` : '这张涂鸦已经离开星球',
    description: active ? `查收我的今日角色：${share.title}` : '这条画镜分享已经失效。',
    robots: { index: false, follow: false }
  };
}

export default async function DoodleSharePage({ params }: SharePageProps) {
  const { shareId } = await params;
  const share = getShare(shareId);
  const isGone = share && share.state !== 'active';

  if (!share || isGone) {
    return (
      <main className="app-page doodle-page flex items-center justify-center px-5 py-12 text-[#201a17] dark:text-[#fff8ee]">
        <div className="w-full max-w-xl text-center">
          <div className="mx-auto flex h-28 w-28 rotate-6 items-center justify-center rounded-xl bg-[#ff7ba8]/60 text-5xl text-[#201a17]">
            <StarFilled />
          </div>
          <h1 className="mt-10 text-4xl font-black sm:text-5xl">作品已失效</h1>
          <p className="mt-4 font-semibold text-[#6f5f57] dark:text-[#cbb9ae]">{isGone ? '已到期或被销毁' : '请检查链接是否完整'}</p>
          <Link href="/doodle" className={buttonClassName({ variant: 'primary', className: 'mt-8' })}><CameraOutlined />去画镜</Link>
        </div>
      </main>
    );
  }

  const createdAt = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(share.createdAt));
  const expiresAt = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(share.expiresAt));
  const pageUrl = `/doodle/s/${share.id}`;

  return (
    <main className="app-page doodle-page text-[#201a17] dark:text-[#fff8ee]">
      <TopBar middle="画镜" backHref="/doodle" backLabel="画镜" right={<><ProfileShortcut returnTo="/doodle" /><ThemeToggle /></>} />

      <div className="app-content-width grid items-center gap-8 pb-6 pt-[var(--app-page-top)] lg:grid-cols-[minmax(0,1fr)_360px] lg:pb-8 lg:pt-[calc(var(--app-page-top)+0.5rem)]">
        <div className="mx-auto w-full max-w-[560px] overflow-hidden rounded-xl border-[6px] border-[#201a17] bg-white shadow-[12px_12px_0_#201a17]">
          <ImagePreview images={[{ id: share.id, url: share.imageUrl, name: share.title }]} imageId={share.id} title="画镜" className="w-full">
            <Image src={share.imageUrl} alt={`漫画涂鸦：${share.title}`} width={1080} height={1440} unoptimized className="doodle-result-image block h-auto w-full" />
          </ImagePreview>
        </div>

        <section className="rounded-lg border border-border/70 bg-surface/75 p-5">
          <h1 className="text-4xl font-black leading-tight sm:text-5xl">{share.title}</h1>
          <p className="mt-4 font-semibold text-[#6f5f57] dark:text-[#cbb9ae]">{createdAt}</p>
          <div className="mt-6 rounded-lg bg-[#fff0b8] p-4 text-sm font-bold text-[#5d4c43]">
            <ClockCircleOutlined className="mr-2" />有效至 {expiresAt}
          </div>
          <ShareActions id={share.id} title={share.title} imageUrl={share.imageUrl} pageUrl={pageUrl} />
          <Link href="/doodle" className={buttonClassName({ block: true, className: 'mt-8' })}><CameraOutlined />我也拍一张</Link>
        </section>
      </div>
    </main>
  );
}
