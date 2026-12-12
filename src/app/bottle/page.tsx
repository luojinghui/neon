'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { message } from '@/components/ui/message';
import { SocketChatError } from '../soul/core/socketTransport';
import { ProfileShortcut } from '../profile/components/ProfileShortcut';
import { useSocialStore, bottleAction } from '../social/client';
import { BottleDialog, LetterInput, errorText } from './BottleDialog';
import { paintOcean } from './ocean';
import styles from './bottle.module.css';

function daylight() {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18;
}

export default function BottlePage() {
  const ready = useSocialStore((s) => s.ready);
  const notifications = useSocialStore((s) => s.notifications);
  const [day, setDay] = useState(true);
  const [panel, setPanel] = useState<'history' | 'compose' | 'rules' | 'letter'>();
  const [selected, setSelected] = useState<string>();
  const [draft, setDraft] = useState('');
  const [motion, setMotion] = useState<'cast' | 'pick'>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<{ cast: number; pick: number }>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const noticeTimer = useRef<number>(0);
  const timer = useRef<number>(0);
  const token = useRef({ cast: '', pick: '' });

  useEffect(() => {
    setDay(daylight());
    return () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(noticeTimer.current);
    };
  }, []);
  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) paintOcean(el, day, !!motion);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [day, motion]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    bottleAction('quota')
      .then((data) => {
        if (active) setLeft(data.left);
      })
      .catch((e) => {
        if (active) message.error(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [ready, notifications]);

  const showNotice = (text: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2000);
  };

  const perform = async (action: 'cast' | 'pick') => {
    if (busy || motion) return;
    setBusy(true);
    try {
      const requestId = (token.current[action] ||= crypto.getRandomValues(new Uint32Array(4)).join('-'));
      const result = await bottleAction(action, { token: requestId, body: action === 'cast' ? draft : undefined });
      setNotice('');
      token.current[action] = '';
      setLeft(result.left);
      setPanel(undefined);
      setMotion(action);
      if (action === 'cast') setDraft('');
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      timer.current = window.setTimeout(
        () => {
          setMotion(undefined);
          if (action === 'pick') {
            setSelected(result.item?.id);
            setPanel('letter');
          } else showNotice('已寄出');
        },
        reduced ? 1 : action === 'cast' ? 1530 : 550
      );
    } catch (e) {
      if (e instanceof SocketChatError && e.code === 'BOTTLE_EMPTY') showNotice(e.message);
      else message.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const quota = !ready ? '连接中…' : left ? `今日剩余　扔 ${left.cast} · 捞 ${left.pick}` : '加载中…';
  const switchLabel = day ? '切换月夜' : '切换晨光';
  const locked = !ready || busy || !!motion;
  return (
    <main className={`app-screen ${styles.sea} ${day ? 'light' : 'dark'}`} data-day={day}>
      <canvas className={styles.scene} ref={canvas} aria-hidden="true" />
      <header className={styles.top}>
        <Link href="/soul" className={buttonClassName({ variant: 'ghost', feedback: 'none' })}>
          <Icon name="left" />
          星球
        </Link>
        <div className="flex-1" />
        <Button variant="ghost" feedback="none" icon={<Icon name="history" />} onClick={() => setPanel('history')} disabled={locked}>
          漂流记录
        </Button>
        <Button feedback="none" variant="ghost" icon={<Icon name="info-circle" />} title="玩法" aria-label="玩法" onClick={() => setPanel('rules')} />
        <Button feedback="none" variant="ghost" icon={<Icon name={day ? 'moon' : 'sun'} />} title={switchLabel} aria-label={switchLabel} onClick={() => setDay(!day)} />
        <ProfileShortcut returnTo="/bottle" />
      </header>
      <div className={styles.title} data-casting={motion === 'cast'}>
        <h1>漂流瓶</h1>
      </div>
      <div className={styles.float} data-motion={motion}>
        <Button variant="ghost" data-ui-surface aria-label="捞起海上的漂流瓶" disabled={locked || left?.pick === 0} onClick={() => perform('pick')}>
          <Image priority unoptimized src="/bottle.svg" width={180} height={286} className={styles.glass} alt="" />
        </Button>
      </div>
      {!motion && <div aria-hidden="true" className={styles.reflection} />}
      {motion === 'cast' && (
        <div className={styles.splash} aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ transform: 'rotate(' + (i * 10 - 65) + 'deg)', height: 20 + ((i * 31) % 34) + 'px' }} />
          ))}
        </div>
      )}
      <div className={`bottle-actions ${styles.bottom}`}>
        <div className={`light ${styles.actions}`}>
          <Button size="lg" data-pill="" variant="primary" disabled={locked || left?.cast === 0} onClick={() => setPanel('compose')} icon={<Icon name="edit" />}>
            扔一个
          </Button>
          <Button
            size="lg"
            data-pill=""
            disabled={locked || left?.pick === 0}
            onClick={() => perform('pick')}
            icon={
              <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round">
                <path d="M2 6q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 18q2.5-3 5 0t5 0 5 0 5 0" />
              </svg>
            }
          >
            捞一个
          </Button>
        </div>
        <p role="status" className="mt-4 text-body">
          {notice || quota}
        </p>
      </div>
      {panel === 'compose' && (
        <Modal
          open
          centered
          classNames={{ mask: styles.mask }}
          title={<span className={styles.heading}>写封信</span>}
          width={510}
          footer={null}
          onCancel={() => {
            if (!busy) setPanel(undefined);
          }}
        >
          <LetterInput
            value={draft}
            change={(v) => {
              token.current.cast = '';
              setDraft(v);
            }}
            disabled={busy}
          />
          <div className="mt-3 flex items-center justify-between border-t border-border pt-4">
            <span className="text-caption text-foreground-muted">{draft.length} / 300</span>
            <Button data-pill="" variant="primary" icon={<Icon name="send" />} loading={busy} disabled={!draft.trim() || locked} onClick={() => perform('cast')}>
              扔向大海
            </Button>
          </div>
        </Modal>
      )}
      {panel === 'rules' && (
        <Modal open centered classNames={{ mask: styles.mask }} title="玩法" width={380} footer={null} onCancel={() => setPanel(undefined)}>
          <div className="space-y-3 text-body text-foreground-secondary">
            <p>每天可扔、捞各 66 次。</p>
            <p>瓶子最多漂 7 天，捞起后最多保留 24 小时。</p>
            <p>匿名回信，对方接受后即可私聊。</p>
          </div>
        </Modal>
      )}
      {(panel === 'history' || panel === 'letter') && (
        <BottleDialog scene={day ? 'light' : 'dark'} initialId={panel === 'letter' ? selected : undefined} close={() => setPanel(undefined)} />
      )}
    </main>
  );
}
