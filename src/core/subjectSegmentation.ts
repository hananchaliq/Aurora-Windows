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
 * Downscales huge camera photos to max 1280px on the longest edge before neural
 * segmentation so ONNX inference preserves narrow interior holes (arm gaps) and held objects
 * (phones) crisply while completing fast on desktop.
 */
async function prepareImageBlobForAI(img: HTMLImageElement): Promise<Blob> {
  const maxDim = 1280;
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
 * Hole-preserving, anti-halo alpha matte refinement (immutable — returns a new RGBA buffer):
 * - Preserves interior transparent holes (e.g., arm-to-torso gaps on anime/Free Fire characters)
 *   without ever dilating holes shut.
 * - Keeps solid foreground objects (such as held phones) intact and crisp.
 * - Decontaminates semi-transparent edge RGB pixels against background halo bleed.
 * - Applies gentle 1px anti-aliased edge feathering strictly on non-zero boundary pixels.
 */
export function refineCutoutAlphaMatte(
  src: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(src);
  if (width < 3 || height < 3 || src.length < totalPixels * 4) {
    return out;
  }

  // Pass 1: Extract raw alpha and perform hole-preserving matte cleanup
  const alphaPass1 = new Uint8Array(totalPixels);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const a = src[idx * 4 + 3];
      if (a <= 28) {
        alphaPass1[idx] = 0;
        continue;
      }
      if (a >= 225) {
        alphaPass1[idx] = 255;
        continue;
      }

      // Inspect 8-neighborhood to distinguish hazy interior holes from solid object highlights
      let transparentNeighbors = 0;
      let solidNeighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        const nRow = ny * width;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const na = src[(nRow + nx) * 4 + 3];
          if (na <= 28) transparentNeighbors++;
          else if (na >= 200) solidNeighbors++;
        }
      }

      // Smooth Hermite S-curve across (28..225)
      const t = (a - 28) / (225 - 28);
      let refined = (t * t * (3 - 2 * t)) * 255;

      if (a < 130 && transparentNeighbors >= 3) {
        // Clear faint background haze inside narrow arm gaps / outer fringe
        refined *= 0.68;
      } else if (a >= 95 && solidNeighbors >= 6) {
        // Reinforce tiny 1px glossy reflection pinholes inside held phones/objects
        refined = Math.min(255, refined * 1.2 + 18);
      }

      alphaPass1[idx] = refined <= 18 ? 0 : refined >= 244 ? 255 : Math.round(refined);
    }
  }

  // Pass 2: Hole-safe 1px anti-aliased edge smoothing (NEVER bleeds alpha into a === 0 holes!)
  const alphaFinal = new Uint8Array(alphaPass1);
  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOff + x;
      const center = alphaPass1[idx];
      // Strictly preserve transparent interior holes and fully solid interiors
      if (center === 0 || center === 255) continue;

      let sum = center * 4;
      let weight = 4;
      let touchesTransparent = false;

      const n0 = alphaPass1[idx - width];
      const n1 = alphaPass1[idx + width];
      const n2 = alphaPass1[idx - 1];
      const n3 = alphaPass1[idx + 1];
      if (n0 === 0 || n1 === 0 || n2 === 0 || n3 === 0) touchesTransparent = true;

      if (touchesTransparent) {
        sum += (n0 + n1 + n2 + n3) * 1.5;
        weight += 6;
        alphaFinal[idx] = Math.min(255, Math.max(0, Math.round(sum / weight)));
      }
    }
  }

  // Pass 3: Anti-halo edge RGB decontamination (pull boundary pixel color from nearby solid subject)
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const a = alphaFinal[idx];
      const p4 = idx * 4;
      out[p4 + 3] = a;

      if (a === 0) {
        // Clear hidden RGB in fully transparent pixels to prevent bilinear halo bleed during scaling
        out[p4] = 0;
        out[p4 + 1] = 0;
        out[p4 + 2] = 0;
        continue;
      }

      if (a < 235) {
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const nRow = ny * width;
          for (let dx = -2; dx <= 2; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = nRow + nx;
            const na = alphaFinal[nIdx];
            if (na < 225) continue;
            const distSq = dx * dx + dy * dy;
            const w = (na / 255) / (1 + distSq);
            const np4 = nIdx * 4;
            rSum += src[np4] * w;
            gSum += src[np4 + 1] * w;
            bSum += src[np4 + 2] * w;
            wSum += w;
          }
        }

        if (wSum > 0) {
          const blend = Math.min(0.85, ((235 - a) / 235) * 0.9);
          const inv = 1 - blend;
          out[p4] = Math.round(src[p4] * inv + (rSum / wSum) * blend);
          out[p4 + 1] = Math.round(src[p4 + 1] * inv + (gSum / wSum) * blend);
          out[p4 + 2] = Math.round(src[p4 + 2] * inv + (bSum / wSum) * blend);
        }
      }
    }
  }

  return out;
}

function applyCutoutRefinementToImage(img: HTMLImageElement): Promise<HTMLImageElement> {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return Promise.resolve(img);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return Promise.resolve(img);
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const refined = refineCutoutAlphaMatte(imgData.data, w, h);
    imgData.data.set(refined);
    ctx.putImageData(imgData, 0, 0);
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(img);
            return;
          }
          void blobToImage(blob)
            .then(resolve)
            .catch(() => resolve(img));
        },
        'image/png'
      );
    });
  } catch {
    return Promise.resolve(img);
  }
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

    const rawCutoutImg = await blobToImage(cutoutBlob);
    onProgress?.(96, 'Menghaluskan tepi subjek & menjaga celah transparan...');
    const cutoutImg = await applyCutoutRefinementToImage(rawCutoutImg);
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
