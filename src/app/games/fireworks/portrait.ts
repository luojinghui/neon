import { VISION_ROOT, visionFileset } from '@/app/doodle/visionRuntime';
import { locatePeople, prepareSampling } from './sampling';
import { thumbnail } from './media';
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

type Detector = Awaited<ReturnType<typeof createPortraitDetector>>;
type Region = { x: number; y: number; w: number; h: number };
const closeUp = 640;

function detectFaces(canvas: HTMLCanvasElement, detector?: Detector) {
  try {
    return detector?.face?.detect(canvas).faceLandmarks ?? [];
  } catch {
    // Body segmentation also works on profiles and back views.
    return [];
  }
}

function inspect(context: CanvasRenderingContext2D, detector?: Detector) {
  const { canvas } = context;
  const { width, height } = canvas;
  let confidence: Float32Array | undefined;
  try {
    detector?.body?.segment(canvas, ({ confidenceMasks }) => {
      const mask = confidenceMasks?.[0];
      // MediaPipe owns this memory and releases it when the callback returns.
      if (mask?.width === width && mask.height === height) confidence = mask.getAsFloat32Array().slice();
    });
  } catch {
    // The sampler handles a missing mask using face locations or image content.
  }
  return { width, height, data: context.getImageData(0, 0, width, height).data, faces: detectFaces(canvas, detector), confidence };
}
type Inspection = ReturnType<typeof inspect>;

// Move normalized landmarks from one crop of the source to another.
const reframe = (faces: Inspection['faces'], from: Region, to: Region) =>
  faces.map((face) =>
    face.map((p) => ({ ...p, x: (from.x + p.x * from.w - to.x) / to.w, y: (from.y + p.y * from.h - to.y) / to.h }))
  );

// The models see a small, fixed-size input. Locate the people in the whole
// frame, then run both again on a close-up from the full-resolution source, so
// a distant face still has eyes and the outline isn't a few stair-steps.
function approach(source: HTMLCanvasElement, region: Region, overview: Inspection, detector: Detector): Inspection | undefined {
  const found = locatePeople(overview);
  if (!found) return;
  const scale = region.w / overview.width;
  const frame = { x: region.x + found.x * scale, y: region.y + found.y * scale, w: found.w * scale, h: found.h * scale };
  const view = inspect(thumbnail(source, frame, closeUp), detector);
  if (!view.faces.length) view.faces = reframe(overview.faces, region, frame);
  if (!view.faces.length) {
    // Full-length shots: look once more at the top of the figure only.
    const size = Math.min(frame.w, frame.h, Math.max(frame.w, frame.h) * 0.45);
    const head = { x: frame.x + (frame.w - size) / 2, y: frame.y, w: size, h: size };
    view.faces = reframe(detectFaces(thumbnail(source, head, closeUp).canvas, detector), head, frame);
  }
  return view;
}

export function analysePhoto(source: HTMLCanvasElement, region: Region, detector?: Detector, context = thumbnail(source, region)) {
  const overview = inspect(context, detector);
  const view = detector && approach(source, region, overview, detector);
  let field = view && prepareSampling(view);
  // Keep the first reading if the close-up lost the subject.
  if (!field?.detected) field = prepareSampling(overview);
  const { detected, sample } = field;
  return {
    detected,
    sample(detail: number) {
      const positions = sample(detail);
      return positions.length ? encodeParticles(positions) : '';
    }
  };
}
