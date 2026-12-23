import { compress } from '../backdrop/photo';

/** 画窗照片：blob 随链接上传，url 供页面显示。 */
export type Picture = { blob: Blob; url: string };
/** 可移动范围内的位置，0 到 1。人像的脸多在上半部分，默认略偏上。 */
export type Focus = { x: number; y: number };
export const newFocus: Focus = { x: 0.5, y: 0.35 };

/** 先解码再显示，照片不会晚于卡片出现。 */
export async function openPicture(blob: Blob): Promise<Picture> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return { blob, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
export async function preparePicture(file: File) {
  return openPicture(await compress(file, [[960, 0.8], [960, 0.64], [720, 0.7], [720, 0.5], [560, 0.5]], 160 * 1024));
}
/** 照片铺满画窗后，按画面上的像素距离移动。 */
export function moveFocus(focus: Focus, dx: number, dy: number, photo: { width: number; height: number }, box: { width: number; height: number }): Focus {
  const fit = Math.max(box.width / photo.width, box.height / photo.height);
  const slide = (at: number, delta: number, slack: number) => (slack > 1 ? Math.max(0, Math.min(1, at - delta / slack)) : at);
  return { x: slide(focus.x, dx, photo.width * fit - box.width), y: slide(focus.y, dy, photo.height * fit - box.height) };
}
