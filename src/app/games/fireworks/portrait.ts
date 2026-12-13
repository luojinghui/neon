import { visionFileset } from '@/app/doodle/visionRuntime';

// Load the site's selfie model only for photo imports. One instance per batch,
// and only a small CPU mask survives while the user adjusts the detail slider.
export async function createPortraitDetector() {
  const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
  return ImageSegmenter.createFromOptions(await visionFileset(), {
    baseOptions: { modelAssetPath: '/virtual/model/v1.0.1/xylink_segmenter.tflite' },
    runningMode: 'IMAGE',
    outputConfidenceMasks: true,
    outputCategoryMask: false
  });
}

export function portraitMask(detector: Awaited<ReturnType<typeof createPortraitDetector>>, canvas: HTMLCanvasElement) {
  let foreground: Uint8Array | undefined;
  detector.segment(canvas, ({ confidenceMasks }) => {
    const mask = confidenceMasks?.[0];
    if (!mask || mask.width !== canvas.width || mask.height !== canvas.height) return;
    const confidence = mask.getAsFloat32Array();
    let strong = 0;
    const pixels = Uint8Array.from(confidence, (value) => {
      if (value > 0.85) strong++;
      return Number(value >= 0.5);
    });
    // Reject uncertain detections on landscapes, drawings and other non-portraits.
    if (strong > pixels.length * 0.025 && strong < pixels.length * 0.97) foreground = pixels;
  });
  return foreground;
}
