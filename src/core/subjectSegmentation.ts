export interface SegmentationResult {
  image: HTMLImageElement;
  mode: 'ai-neural' | 'fallback-center';
}

const cutoutCache = new Map<string, SegmentationResult>();

function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Downscales huge camera photos to max 1080px on the longest edge before neural
 * segmentation so ONNX inference completes fast (2-5s) and stays crisp on 1080p posters.
 */
async function prepareImageBlobForAI(img: HTMLImageElement): Promise<Blob> {
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(64, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode photo for AI segmentation'))),
      'image/png'
    );
  });
}

/**
 * Graceful offline-only fallback: builds a soft organic center-subject cutout mask
 * if ONNX neural weights cannot be fetched while offline.
 */
function buildOfflineCenterFallback(img: HTMLImageElement): Promise<HTMLImageElement> {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(img);

  ctx.drawImage(img, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';

  // Soft portrait silhouette ellipse (head + torso centered in lower 72% of frame)
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d');
  if (mctx) {
    const grad = mctx.createRadialGradient(
      w * 0.5,
      h * 0.56,
      Math.min(w, h) * 0.14,
      w * 0.5,
      h * 0.58,
      Math.min(w, h) * 0.44
    );
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.72, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, w, h);
    ctx.drawImage(maskCanvas, 0, 0);
  }
  ctx.globalCompositeOperation = 'source-over';

  return new Promise((resolve) => {
    const out = new Image();
    out.onload = () => resolve(out);
    out.onerror = () => resolve(img);
    out.src = canvas.toDataURL('image/png');
  });
}

/**
 * Runs real on-device neural foreground subject segmentation (`@imgly/background-removal` ISNet ONNX)
 * so the main subject in the uploaded photo pops cleanly IN FRONT of the 1-5 floating 3D song cards.
 */
export async function segmentForegroundSubject(
  cacheKey: string,
  sourceImage: HTMLImageElement,
  onProgress?: (pct: number, stage: string) => void
): Promise<SegmentationResult> {
  const cached = cutoutCache.get(cacheKey);
  if (cached) {
    onProgress?.(100, 'Subjek AI siap');
    return cached;
  }

  try {
    onProgress?.(10, 'Memuat model AI pemisah subjek...');
    const mod = await import('@imgly/background-removal');
    const inputBlob = await prepareImageBlobForAI(sourceImage);

    onProgress?.(25, 'AI mendeteksi objek tengah foto...');
    const cutoutBlob = await mod.removeBackground(inputBlob, {
      model: 'isnet_fp16',
      output: { format: 'image/png', quality: 0.95 },
      progress: (_key: string, current: number, total: number) => {
        if (total > 0) {
          const pct = Math.min(95, Math.round(25 + (current / total) * 68));
          onProgress?.(pct, 'AI memisahkan objek utama...');
        }
      },
    });

    const cutoutImg = await blobToImage(cutoutBlob);
    const result: SegmentationResult = { image: cutoutImg, mode: 'ai-neural' };
    cutoutCache.set(cacheKey, result);
    if (cutoutCache.size > 12) {
      const oldest = cutoutCache.keys().next().value;
      if (oldest) cutoutCache.delete(oldest);
    }
    onProgress?.(100, 'AI Subjek Timbul aktif');
    return result;
  } catch {
    onProgress?.(90, 'Mode depth lokal aktif...');
    const fallbackImg = await buildOfflineCenterFallback(sourceImage);
    const result: SegmentationResult = { image: fallbackImg, mode: 'fallback-center' };
    cutoutCache.set(cacheKey, result);
    if (cutoutCache.size > 12) {
      const oldest = cutoutCache.keys().next().value;
      if (oldest) cutoutCache.delete(oldest);
    }
    onProgress?.(100, 'Mode depth lokal siap');
    return result;
  }
}
