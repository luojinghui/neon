import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { player } from '../player';
import { shore } from '../landscape';
import type { Show } from '../show';
import { loadBackdrop } from '.';
import { defaultTones, followTheme, newFraming, type Backdrop, type Framing, type SceneKey, type ToneKey } from './choice';
import { preparePhoto, type BackdropPhoto } from './photo';

type Applied = { value?: Backdrop; photo?: BackdropPhoto; alive: boolean };
const place = (value?: Backdrop) => (value && value.scene !== 'photo' ? value.scene + value.tone : (value?.scene ?? 'lakedusk'));

/** 存进本机草稿的选择。 */
export type BackdropMemory = { picked: boolean; tones: typeof defaultTones; framing: Framing };

/** 作品的背景：把当前选择画到夜空里，并记住每个场景用过的天色和照片的取景。 */
export function useBackdrop(
  engine: RefObject<ReturnType<typeof player> | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  value: Backdrop | undefined,
  setShow: (change: (show: Show) => Show) => void,
  // 新编排的作品用会动的背景。
  alive = false,
  saved?: BackdropMemory & { photo?: BackdropPhoto }
) {
  const [photo, setPhoto] = useState(saved?.photo);
  const [error, setError] = useState('');
  const picked = useRef(saved?.picked ?? false);
  const tones = useRef({ ...defaultTones, ...saved?.tones });
  const framing = useRef(saved?.framing ?? newFraming);
  const applied = useRef<Applied>({ alive: false });

  const apply = useCallback(
    async (value?: Backdrop, photo?: BackdropPhoto, alive = false) => {
      if (value?.scene !== 'photo') photo = undefined;
      const before = applied.current;
      if (before.value === value && before.photo === photo && before.alive === alive) return;
      const request = (applied.current = { value, photo, alive });
      try {
        const painter = await loadBackdrop(value, photo, alive);
        if (applied.current !== request) return;
        // 拖动取景和调亮度时直接跟手，换场景、天色或照片时淡入。
        engine.current?.backdrop(painter, place(before.value) !== place(value) || before.photo !== photo);
        setError('');
      } catch {
        if (applied.current === request) {
          applied.current = before;
          setError('背景加载失败，请重试');
        }
      }
    },
    [engine]
  );
  useEffect(() => void apply(value, photo, alive), [apply, value, photo, alive]);

  const set = (backdrop: Backdrop) => setShow((show) => ({ ...show, backdrop }));
  function choose(scene: SceneKey, tone?: ToneKey) {
    picked.current = true;
    if (scene === 'photo') return set({ scene, photo: framing.current });
    tones.current = { ...tones.current, [scene]: tone ?? tones.current[scene] };
    set({ scene, tone: tones.current[scene] });
  }
  function adjust(change: Partial<Framing>) {
    framing.current = { ...framing.current, ...change };
    set({ scene: 'photo', photo: framing.current });
  }
  /** 按画面上的像素距离移动照片。 */
  function drag(dx: number, dy: number) {
    if (!photo || !canvas.current) return;
    const { x, y, zoom, base } = framing.current;
    const { image } = photo;
    const w = canvas.current.clientWidth * 1.24,
      h = canvas.current.clientHeight * 1.24 * (base === 'none' ? 1 : shore);
    const fit = Math.max(w / image.width, h / image.height) * zoom;
    const slide = (at: number, delta: number, slack: number) => (slack > 1 ? Math.max(0, Math.min(1, at - delta / slack)) : at);
    adjust({ x: slide(x, dx, image.width * fit - w), y: slide(y, dy, image.height * fit - h) });
  }
  async function load(file: File) {
    const next = await preparePhoto(file);
    // 换照片时重新取景，保留已选的底部轮廓。
    framing.current = { ...newFraming, base: framing.current.base };
    setPhoto(next);
    choose('photo');
  }
  return {
    value,
    photo,
    error,
    // 每次修改都会更新作品并重新渲染，直接读当前值即可。
    picked: picked.current,
    tones: tones.current,
    framing: framing.current,
    choose,
    adjust,
    drag,
    load,
    // 收件人打开链接时，先画好背景，再和作品一起放进状态。
    apply,
    setPhoto,
    follow: (theme: NonNullable<Show['theme']>) => followTheme(theme, value, picked.current)
  };
}
export type BackdropDraft = ReturnType<typeof useBackdrop>;
