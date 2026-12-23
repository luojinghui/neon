import { visionAsset, visionFileset } from '../visionRuntime';
import { detectFaces } from './faces';
import { PortraitRenderer } from './renderer';

export type PortraitAnalysis = { renderer: PortraitRenderer | null; faceCount: number; segmented: boolean };

/** Each stage may fail on its own. The caller offers whichever effects remain available. */
export async function analyzePortrait(source: HTMLCanvasElement, onProgress?: (progress: number) => void): Promise<PortraitAnalysis> {
  onProgress?.(8);
  let renderer: PortraitRenderer;
  try { renderer = new PortraitRenderer(source); } catch { return { renderer: null, faceCount: 0, segmented: false }; }
  try { await renderer.prepareStickers(); } catch { /* The caller retries missing artwork. */ }
  onProgress?.(15);
  try { renderer.faces = await detectFaces(source, ratio => onProgress?.(20 + ratio * 25)); } catch { /* Backgrounds still work without landmarks. */ }
  onProgress?.(55);
  try {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const vision = await visionFileset();
    const modelAssetBuffer = await visionAsset('selfie_multiclass.tflite', (loaded, total) => onProgress?.(55 + (total ? Math.min(1, loaded / total) * 25 : 0)));
    onProgress?.(82);
    const segmenter = await ImageSegmenter.createFromOptions(vision, { canvas: renderer.canvas, baseOptions: { modelAssetBuffer, delegate: 'GPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    try { segmenter.segment(source, result => renderer.captureMask(result)); } finally { segmenter.close(); }
  } catch { /* Stickers still work without a silhouette. */ }
  onProgress?.(88);
  return { renderer, faceCount: renderer.faces.length, segmented: renderer.segmented };
}
