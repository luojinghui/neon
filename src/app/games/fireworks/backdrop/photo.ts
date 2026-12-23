import { photoLimits } from '@/lib/fireworksBackdrop';
import { surface } from '../landscape';

/** level 是较亮四分位的亮度，mean 是平均色：压暗程度和底部轮廓的颜色由它们决定。 */
export type BackdropPhoto = { image: HTMLCanvasElement; blob: Blob; level: number; mean: string };

async function draw(blob: Blob, edge: number) {
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try {
    await img.decode();
    const ratio = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    const pen = surface(Math.max(1, Math.round(img.naturalWidth * ratio)), Math.max(1, Math.round(img.naturalHeight * ratio)));
    const { canvas } = pen;
    pen.fillStyle = '#04060f';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

/** 解码处理后的照片并量出明暗。发送者和收件人都从同一份文件得到画面。 */
export async function openPhoto(blob: Blob): Promise<BackdropPhoto> {
  const image = await draw(blob, photoLimits.edge);
  const probe = surface(32, 32);
  probe.drawImage(image, 0, 0, 32, 32);
  const { data } = probe.getImageData(0, 0, 32, 32);
  const values: number[] = [];
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    values.push((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255);
    for (let n = 0; n < 3; n++) sum[n] += data[i + n];
  }
  // 取较亮的四分位，避免大片暗部把高光藏起来。
  values.sort((a, b) => a - b);
  const mean = '#' + sum.map((v) => Math.round(v / values.length).toString(16).padStart(2, '0')).join('');
  return { image, blob, level: values[values.length * 0.75], mean };
}

/** 在本机缩小并重新编码，拍摄位置等信息随之去除，原图不会离开设备。steps 从最清晰的一档试起，每档是最长边和画质。 */
export async function compress(file: File, steps: [edge: number, quality: number][], target: number) {
  if (file.size > 10 * 1024 * 1024 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error('请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片');
  let best: Blob | undefined;
  try {
    for (const [edge, quality] of steps) {
      const canvas = await draw(file, Math.min(edge, photoLimits.edge));
      const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
      // Safari 不能编码 WebP，会给回 PNG，这时改用 JPEG。
      let blob = await encode('image/webp');
      if (blob?.type !== 'image/webp') blob = await encode('image/jpeg');
      if (!blob) continue;
      best = blob;
      if (blob.size <= target) break;
    }
    if (best && best.size <= photoLimits.bytes) return best;
  } catch {
    // 解码失败与编码失败对用户是同一件事。
  }
  throw Error('图片无法读取，换一张试试');
}

export async function preparePhoto(file: File) {
  return openPhoto(await compress(file, [[1280, 0.82], [1280, 0.68], [1280, 0.5], [960, 0.6], [720, 0.5]], 300 * 1024));
}
