'use client';

import dynamic from 'next/dynamic';
import { useRef, useState, type ChangeEvent } from 'react';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { useMessage } from '@/components/ui/message';
import { Art } from './art';
import { loadImage } from './loadImage';
import s from './studio.module.css';

const Camera = dynamic(() => import('./Camera'));
const Studio = dynamic(() => import('./Studio'), {
  loading: () => (
    <main className={s.studio}>
      <EntryBar />
      <div className={s.start}>
        <Icon name="loading" label="正在打开照片" size={28} />
      </div>
    </main>
  )
});

function EntryBar() {
  return (
    <TopBar
      position="sticky"
      className="shrink-0"
      middle="画镜"
      right={
        <>
          <ProfileShortcut returnTo="/doodle" />
          <ThemeToggle />
        </>
      }
    />
  );
}

function CameraMark() {
  return (
    <svg viewBox="0 0 320 222" className={s.cameraMark} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="160" cy="197" rx="69" ry="6" fill="hsl(var(--primary) / .13)" />
      <g stroke="hsl(var(--primary))" strokeWidth="3.5">
        <path d="M70 68 55 60m23-3-9-16m21 9 1-11" />
        <path d="M74 157c-39 1-52-20-37-27 13-6 17 14-4 18-12 2-20-3-25-11" strokeWidth="2.5" strokeDasharray="4 6" />
        <path d="M252 131c20 4 32 1 44-10" strokeWidth="2.5" strokeDasharray="4 6" />
      </g>
      <g transform="rotate(-9 160 115)" stroke="currentColor" strokeWidth="4">
        <rect x="97" y="56" width="28" height="16" rx="5" fill="hsl(var(--accent))" />
        <path
          d="M104 68h22l9-14q3-5 10-5h34q7 0 10 5l9 14h20q22 0 22 22v62q0 22-22 22H104q-23 0-23-22V90q0-22 23-22Z"
          fill="hsl(var(--primary))"
        />
        <path d="M86 149q1 19 20 19h109q15 0 19-11" stroke="hsl(var(--shadow-color) / .14)" strokeWidth="8" />
        <path d="M90 96v-6q0-13 15-13h21" stroke="hsl(var(--primary-foreground) / .75)" strokeWidth="5" />
        <circle cx="161" cy="119" r="46" fill="hsl(var(--primary-soft))" />
        <circle cx="161" cy="119" r="36" fill="hsl(var(--surface))" strokeWidth="3.5" />
        <path d="M145 111v5m24-6q5-4 9 1m-30 17q12 16 25 0" strokeWidth="4.5" />
        <path d="M136 124h5m39 0h5" stroke="hsl(var(--accent))" strokeWidth="5" />
        <rect x="205" y="81" width="21" height="13" rx="4" strokeWidth="3" fill="hsl(var(--primary-foreground))" />
        <path d="M105 103h1" strokeWidth="8" />
      </g>
      <g fill="hsl(var(--warning))" stroke="currentColor" strokeWidth="2.5">
        <path d="M240 14q3 20 20 22-16 3-20 22-3-19-20-22 17-3 20-22Z" />
        <path d="M65 165q2 11 12 13-10 2-12 13-2-11-12-13 10-2 12-13Z" />
      </g>
      <path d="M273 153q-11-12-16-3-5 10 16 21 23-14 14-23-6-5-14 5Z" fill="hsl(var(--accent))" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="47" cy="91" r="4" fill="hsl(var(--accent))" />
      <circle cx="273" cy="63" r="4" fill="hsl(var(--primary))" />
    </svg>
  );
}

export default function PhotoEntry() {
  const [photo, setPhoto] = useState<{ image: HTMLImageElement; captured: boolean }>();
  const [dialog, open] = useState<'change' | 'camera' | null>(null);
  const [reading, setReading] = useState(false);
  const album = useRef<HTMLInputElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const message = useMessage();

  async function accept(file: File, captured: boolean) {
    if (reading) return;
    setReading(true);
    open(null);
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      // A cancelled picker or a failed decode must leave the previous session intact.
      setPhoto({ image, captured });
    } catch {
      message.error('无法读取，请换张照片');
    } finally {
      URL.revokeObjectURL(url);
      setReading(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (file) void accept(file, input === native.current);
  }

  const actions = (
    <div className={s.pickActions}>
      <Button
        size="lg"
        data-pill=""
        variant="primary"
        icon={<Art name="album" size={21} />}
        disabled={reading}
        onClick={() => album.current?.click()}
      >
        选图
      </Button>
      <Button size="lg" data-pill="" icon={<Icon name="camera" size={21} />} disabled={reading} onClick={() => open('camera')}>
        拍照
      </Button>
    </div>
  );

  return (
    <>
      <input ref={album} type="file" accept="image/*" hidden onChange={choose} />
      <input ref={native} type="file" accept="image/*" capture="user" hidden onChange={choose} />
      {photo ? (
        <Studio
          key={photo.image.src}
          image={photo.image}
          captured={photo.captured}
          picking={reading || dialog !== null}
          onBack={() => setPhoto(undefined)}
          onReplace={() => open('change')}
        />
      ) : (
        <main className={s.studio} inert={dialog !== null}>
          <EntryBar />
          <section className={s.start} aria-label="选择照片" aria-busy={reading}>
            <CameraMark />
            {actions}
            {reading && (
              <span role="status" className={s.reading}>
                <Icon name="loading" label="读取中" size={22} />
              </span>
            )}
          </section>
        </main>
      )}
      {dialog === 'change' && (
        <Modal open width={380} centered title="换图" footer={null} onCancel={() => open(null)}>
          <div className={s.sheet}>
            {actions}
            <p>换图会清空当前编辑</p>
          </div>
        </Modal>
      )}
      {dialog === 'camera' && (
        <Camera
          onCapture={(file) => accept(file, true)}
          onClose={() => open(null)}
          onAlbum={() => {
            open(null);
            album.current?.click();
          }}
          onNative={() => {
            open(null);
            native.current?.click();
          }}
        />
      )}
    </>
  );
}
