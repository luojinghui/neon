import { visionAsset, visionFileset } from '../visionRuntime';

/** Normalized face landmarks, shared by the portrait effects and the makeup tools. */
export async function detectFaces(source: HTMLCanvasElement, onProgress?: (ratio: number) => void) {
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await visionFileset();
  const modelAssetBuffer = await visionAsset('face_landmarker.task', (loaded, total) => onProgress?.(total ? Math.min(1, loaded / total) : 0));
  const create = (delegate: 'GPU' | 'CPU') =>
    FaceLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer, delegate }, runningMode: 'IMAGE', numFaces: 3 });
  const landmarker = await create('GPU').catch(() => create('CPU'));
  try {
    return landmarker.detect(source).faceLandmarks;
  } finally {
    landmarker.close();
  }
}
