import { VISION_ROOT, visionFileset } from '@/app/doodle/visionRuntime';
import { prepareSampling } from './sampling';
import { encodeParticles } from './particlesCodec';

// Initialize the WASM tasks in sequence. A browser that can run only one of
// them can still isolate the body or prioritize facial features.
export async function createPortraitDetector() {
  const { FaceLandmarker, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const vision = await visionFileset();
  const body = await ImageSegmenter.createFromOptions(vision, {
    baseOptions: { modelAssetPath: '/virtual/model/v1.0.1/xylink_segmenter.tflite', delegate: 'CPU' },
    runningMode: 'IMAGE',
    outputConfidenceMasks: true,
    outputCategoryMask: false
  }).catch(() => undefined);
  const face = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: VISION_ROOT + '/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'IMAGE',
    numFaces: 4,
    minFaceDetectionConfidence: 0.42,
    minFacePresenceConfidence: 0.48
  }).catch(() => undefined);
  return {
    body,
    face,
    close() {
      for (const task of [body, face]) {
        try {
          task?.close();
        } catch {
          // A lost graphics context may already have disposed the task.
        }
      }
    }
  };
}

export function analysePortrait(
  canvas: HTMLCanvasElement,
  detector?: Awaited<ReturnType<typeof createPortraitDetector>>,
  data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
) {
  const { width, height } = canvas;
  let faces;
  let confidence: Float32Array | undefined;
  try {
    faces = detector?.face?.detect(canvas).faceLandmarks;
  } catch {
    // Body segmentation also works on profiles and back views.
  }
  try {
    detector?.body?.segment(canvas, ({ confidenceMasks }) => {
      const mask = confidenceMasks?.[0];
      // MediaPipe owns this memory and releases it when the callback returns.
      if (mask?.width === width && mask.height === height) confidence = mask.getAsFloat32Array().slice();
    });
  } catch {
    // The sampler handles a missing mask using face locations or image content.
  }
  const { detected, sample } = prepareSampling({ width, height, data, faces, confidence });
  return {
    detected,
    sample(detail: number) {
      const positions = sample(detail);
      return positions.length ? encodeParticles(positions) : '';
    }
  };
}
