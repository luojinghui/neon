import { useEffect, useMemo, useState } from 'react';
import { characters } from '@/lib/fireworksText';
import { limits } from '@/lib/fireworksCard';
import type { Show } from '../show';
import { recommended, replyTo, suiteLook, suites, wording, type Card, type Look, type Occasion } from './model';
import { newFocus, openPicture, preparePicture, type Picture } from './photo';

/** Keep pasted text within the shared limits without splitting an emoji. */
export function clip(value: string, limit: number) {
  return characters(value.slice(0, limit * 32).replace(/\p{Cc}/gu, ' ')).slice(0, limit).join('');
}

/** 存进本机草稿的部分；没动过的项留空，下次仍跟着主题走。 */
export type CardMemory = { picked?: Look; occasion?: Occasion; edits: Partial<Omit<Card, 'look'>> };

/** 发送者的卡片草稿：没动过的部分跟着烟花主题和场合走，改过的一直保留。 */
export function useCard(theme: Show['theme'], received?: Card, saved?: CardMemory & { picture?: Blob }) {
  const [reply] = useState(() => received && replyTo(received));
  const [picked, setPicked] = useState<Look | undefined>(reply?.look ?? saved?.picked);
  const [occasion, setOccasion] = useState<Occasion | undefined>(reply ? 'reply' : saved?.occasion);
  const [edits, setEdits] = useState<Partial<Omit<Card, 'look'>>>(reply?.edits ?? saved?.edits ?? {});
  const [picture, setPicture] = useState<Picture>();
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);
  // 临时地址会随组件卸载失效，所以存下的照片在挂载后再打开。
  const pending = saved?.picture;
  const [restoring, setRestoring] = useState(!!pending);
  useEffect(() => {
    if (!pending) return;
    let live = true;
    openPicture(pending).then(
      (next) => {
        if (!live) return URL.revokeObjectURL(next.url);
        setPicture(next);
        setRestoring(false);
      },
      () => {
        if (!live) return;
        setEdits((now) => ({ ...now, photo: undefined }));
        setRestoring(false);
      }
    );
    return () => {
      live = false;
    };
  }, [pending]);
  const memory = useMemo<CardMemory>(() => ({ picked, occasion, edits }), [picked, occasion, edits]);
  const [past, setPast] = useState<{ look: Look; occasion: Occasion }[]>([]);
  const suggestion = recommended[theme ?? 'birthday'];
  const topic = occasion ?? suites[suggestion][2];
  const look = useMemo(() => picked ?? suiteLook(suggestion), [picked, suggestion]);
  const card = useMemo<Card>(
    () => ({ look, to: '小婷', from: '小初', dateStyle: 'solar', ...wording(topic), ...edits }),
    [look, topic, edits]
  );
  function choose(next: Look, about = topic) {
    setPast([...past.slice(-29), { look, occasion: topic }]);
    setPicked(next);
    setOccasion(about);
  }
  function undo() {
    const last = past[past.length - 1];
    setPast(past.slice(0, -1));
    setPicked(last.look);
    setOccasion(last.occasion);
  }
  const edit = (value: Partial<Omit<Card, 'look'>>) => setEdits((old) => ({ ...old, ...value }));
  async function addPhoto(file: File) {
    setPicture(await preparePicture(file));
    edit({ photo: newFocus });
  }
  function removePhoto() {
    setPicture(undefined);
    edit({ photo: undefined });
  }
  function snapshot(): Card {
    const { to, title, body, from, time, calendar, ...rest } = card;
    return {
      ...rest,
      to: clip(to, limits.to).trim(),
      title: clip(title, limits.title).trim(),
      body: clip(body, limits.body).trim(),
      from: clip(from, limits.from).trim(),
      ...(time && { time }),
      ...(calendar && look.gift === 'calendar' && { calendar })
    };
  }
  return {
    memory,
    restoring,
    card,
    occasion: topic,
    setOccasion,
    edit,
    picture,
    // 收件人打开链接时，照片取回后也放在这里。
    setPicture,
    addPhoto,
    removePhoto,
    choose,
    undo: past.length ? undo : undefined,
    snapshot
  };
}
export type Draft = ReturnType<typeof useCard>;
