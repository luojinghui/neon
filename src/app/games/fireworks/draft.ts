// 创作草稿只存在本机：照片和音乐放不进 localStorage，所以用 IndexedDB。
import { useCallback, useEffect, useRef, useState } from 'react';
import { openPhoto, type BackdropPhoto } from './backdrop/photo';
import type { BackdropMemory } from './backdrop/useBackdrop';
import type { CardMemory } from './card/useCard';
import type { Photo } from './Editor';
import { surface } from './landscape';
import { initial, type Show } from './show';

export type Track = { file: Blob; beats: number[] };
type State = {
  show: Show;
  card: CardMemory;
  backdrop: BackdropMemory;
  settings: { fx: boolean; music: boolean; soft?: boolean };
};
/** 分开存放，改一个字时不必重写照片和音乐。 */
export type Parts = { state: State; photos: Photo[]; song?: Track; picture?: Blob; scenery?: Blob };
export type Saved = State & { photos: Photo[]; song?: Track; picture?: Blob; scenery?: BackdropPhoto };
type StoredPhoto = Omit<Photo, 'source' | 'sample'> & { source: Blob };

const table = 'parts';
const keys = ['state', 'photos', 'song', 'picture', 'scenery'] as const;

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('neon-fireworks', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(table);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T) {
  const db = await connect();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(table, mode);
      const result = work(tx.objectStore(table));
      tx.oncomplete = () => resolve(result());
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
// 读写依次进行，离开页面前的最后一次保存总在下一次读取之前完成。
let tail: Promise<unknown> = Promise.resolve();
function queue<T>(work: () => Promise<T>) {
  const run = tail.then(work);
  tail = run.catch(() => undefined);
  return run;
}

const encoded = new WeakMap<HTMLCanvasElement, Promise<Blob>>();
function encode(source: HTMLCanvasElement) {
  let blob = encoded.get(source);
  if (!blob) {
    blob = new Promise((resolve, reject) => source.toBlob((b) => (b ? resolve(b) : reject(Error('照片保存失败'))), 'image/webp', 0.92));
    encoded.set(source, blob);
  }
  return blob;
}
async function decode(blob: Blob) {
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    const pen = surface(image.naturalWidth, image.naturalHeight);
    pen.drawImage(image, 0, 0);
    encoded.set(pen.canvas, Promise.resolve(blob));
    return pen.canvas;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

function write(next: Parts, before: Parts) {
  return queue(async () => {
    const photos =
      next.photos !== before.photos &&
      (await Promise.all(
        next.photos.map(async ({ source, crop, preview, density, points }): Promise<StoredPhoto> => ({ source: await encode(source), crop, preview, density, points }))
      ));
    await transact('readwrite', (store) => {
      store.put(next.state, 'state');
      if (photos) store.put(photos, 'photos');
      for (const key of ['song', 'picture', 'scenery'] as const) {
        if (next[key] === before[key]) continue;
        if (next[key]) store.put(next[key], key);
        else store.delete(key);
      }
      return () => undefined;
    });
  });
}
export function clearDraft() {
  return queue(() => transact('readwrite', (store) => (store.clear(), () => undefined)));
}
export function readDraft() {
  return queue(async (): Promise<Saved | undefined> => {
    const [state, photos = [], song, picture, scenery] = await transact('readonly', (store) => {
      const requests = keys.map((key) => store.get(key));
      return () => requests.map((r) => r.result) as [State?, StoredPhoto[]?, Track?, Blob?, Blob?];
    });
    if (!state) return undefined;
    const [sources, backdrop] = await Promise.all([
      Promise.all(photos.map((photo) => decode(photo.source).catch(() => undefined))),
      scenery && openPhoto(scenery).catch(() => undefined)
    ]);
    const show: Show = { ...initial, ...state.show };
    // 取不回来的照片连同它在顺序里的位置一起去掉，其余照旧。
    const gallery = photos.map((photo, i) => ({ photo, source: sources[i] })).filter(({ photo }) => photo.points);
    const kept = gallery.filter(({ source }) => source);
    show.sequence = show.sequence!.flatMap((item): (string | number)[] => {
      if (typeof item === 'string') return [item];
      const at = kept.indexOf(gallery[item]);
      return at < 0 ? [] : [at];
    });
    show.outlines = kept.map(({ photo }) => photo.points);
    if (show.backdrop?.scene === 'photo' && !backdrop) delete show.backdrop;
    return {
      ...state,
      show,
      photos: photos.flatMap((photo, i) => (sources[i] ? [{ ...photo, source: sources[i] }] : [])),
      song,
      picture,
      scenery: backdrop
    };
  });
}

/** 停手片刻后保存，切到后台或离开页面时立即保存。on 为 false 时只记录起点，不写入。 */
export function useAutosave(parts: Parts, on: boolean) {
  const stored = useRef(parts);
  const latest = useRef(parts);
  const stopped = useRef(false);
  const [failed, setFailed] = useState(false);
  const flush = useCallback(() => {
    const next = latest.current, before = stored.current;
    if (stopped.current || next === before) return;
    stored.current = next;
    write(next, before).then(
      () => setFailed(false),
      () => {
        // 下次连同这一次没写进去的部分一起重试。
        stored.current = before;
        setFailed(true);
      }
    );
  }, []);
  useEffect(() => {
    latest.current = parts;
    if (!on) {
      stored.current = parts;
      return;
    }
    const timer = setTimeout(flush, 400);
    return () => clearTimeout(timer);
  }, [parts, on, flush]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  /** 清空存档，之后这个页面实例不再写入。 */
  const clear = useCallback(async () => {
    stopped.current = true;
    try {
      await clearDraft();
    } catch (error) {
      stopped.current = false;
      throw error;
    }
  }, []);
  return { failed, clear };
}
