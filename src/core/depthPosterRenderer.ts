import {
  formatDuration,
  type DepthCardPlacement,
  type DepthLayoutPresetId,
  type PosterAspectId,
  type PosterEmojiSticker,
  type PosterThemeId,
  type Track,
} from '../types/music';

export interface DepthPosterRenderOptions {
  aspect: PosterAspectId;
  photoImg: HTMLImageElement | null;
  cutoutImg: HTMLImageElement | null;
  artworkMap: Map<string, HTMLImageElement>;
  cards: DepthCardPlacement[];
  emojis: PosterEmojiSticker[];
  cardTheme: PosterThemeId;
  bgBlur: number;
  liquidIntensity: number; // 0.2 .. 1.0
  glintIntensity: number; // 0 .. 1.0
  subjectDepthShadow: number; // 0 .. 1.0
  subjectPopOut: boolean;
  /** @deprecated Watermark is always rendered permanently in Aurora v1.5.0 */
  showWatermark?: boolean;
  /** 0..1 continuous cyclic phase for Live Photo 3D floating panels */
  animPhase: number;
  /** Explicit Live Photo active flag (when false/omitted and animPhase==0, cards rest neutrally) */
  isLiveMotion?: boolean;
  /** Optional real glossy Aurora brand PNG assets */
  watermarkImg?: HTMLImageElement | null;
  cardIconImg?: HTMLImageElement | null;
  /** 0..1 AI reveal sweep (1 = fully popped forward) */
  revealProgress?: number;
  /** Editor-only selection highlight (always null during PNG/MP4 export!) */
  selectedItemId?: string | null;
}

const CARD_W = 420;
const CARD_H = 624;
const CARD_CORNER_R = 44;
const SHADOW_PAD = 76;

const THEME_TINTS: Record<PosterThemeId, { r: number; g: number; b: number }> = {
  auto: { r: 196, g: 204, b: 218 },
  mocha: { r: 186, g: 158, b: 146 },
  obsidian: { r: 64, g: 70, b: 86 },
  midnight: { r: 102, g: 128, b: 186 },
  forest: { r: 96, g: 148, b: 132 },
  rose: { r: 186, g: 118, b: 142 },
};

export interface LivingParallaxMotion {
  bgScale: number;
  bgTx: number;
  bgTy: number;
  fgScale: number;
  fgTx: number;
  fgTy: number;
  fgRotDeg: number;
}

/**
 * Computes subtle cyclic living parallax for Live Photo 3D v2:
 * - Foreground cutout: depth breathing (amplitude ±0.010), tx ±4px, ty ±5px, rot ±0.35deg
 * - Background image: gentle counter-parallax (scale 1.024, opposite tx/ty ±3px)
 */
export function computeLivingParallaxMotion(
  animPhase: number,
  isLive: boolean,
  W: number,
  H: number
): LivingParallaxMotion {
  if (!isLive) {
    return {
      bgScale: 1,
      bgTx: 0,
      bgTy: 0,
      fgScale: 1,
      fgTx: 0,
      fgTy: 0,
      fgRotDeg: 0,
    };
  }
  const theta = clamp(animPhase, 0, 1) * Math.PI * 2;
  const sx = W / 1080;
  const sy = H / 1920;
  const sinShift = Math.sin(theta + 0.35);
  const cosMain = Math.cos(theta);
  return {
    bgScale: 1.024,
    bgTx: -sinShift * 3 * sx,
    bgTy: -cosMain * 3 * sy,
    // Base 1.018 overscan keeps subject edges sealed while breathing cleanly ±0.010
    fgScale: 1.018 + 0.01 * Math.sin(theta),
    fgTx: sinShift * 4 * sx,
    fgTy: cosMain * 5 * sy,
    fgRotDeg: Math.sin(theta + 0.6) * 0.35,
  };
}

// ============================================================================
// PERFORMANCE CACHES (ZERO PER-FRAME GPU READBACKS / BLURS / CANVAS ALLOCS)
// ============================================================================

const dominantColorCache = new WeakMap<HTMLImageElement, { r: number; g: number; b: number }>();

interface CachedBackdropEntry {
  key: string;
  photoImg: HTMLImageElement | null;
  W: number;
  H: number;
  baseWithVignette: HTMLCanvasElement;
  frostedBackdrop: HTMLCanvasElement | null;
}

let cachedBackdrop: CachedBackdropEntry | null = null;

interface CachedSubjectShadowEntry {
  cutoutImg: HTMLImageElement;
  W: number;
  H: number;
  canvas: HTMLCanvasElement;
}

let cachedSubjectShadow: CachedSubjectShadowEntry | null = null;

/**
 * Pre-baked soft feathered dark silhouette of the foreground AI cutout (~22px blur at 1080w).
 * Projected between the 3D music cards and foreground cutout so the subject casts a real
 * drop/contact shadow onto the cards behind it with ZERO per-frame blur overhead.
 */
function getOrBuildSubjectShadowCanvas(
  cutoutImg: HTMLImageElement,
  W: number,
  H: number
): HTMLCanvasElement {
  if (
    cachedSubjectShadow &&
    cachedSubjectShadow.cutoutImg === cutoutImg &&
    cachedSubjectShadow.W === W &&
    cachedSubjectShadow.H === H
  ) {
    return cachedSubjectShadow.canvas;
  }

  // Build crisp pure-black silhouette matching drawCoverImage(cutoutImg, 0, 0, W, H)
  const sil = document.createElement('canvas');
  sil.width = W;
  sil.height = H;
  const sctx = sil.getContext('2d');
  if (sctx) {
    drawCoverImage(sctx, cutoutImg, 0, 0, W, H);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#000000';
    sctx.fillRect(0, 0, W, H);
  }

  // Apply soft ~22px Gaussian feather onto cached shadow canvas once
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const octx = out.getContext('2d');
  if (octx) {
    const blurPx = Math.max(12, Math.round(22 * (W / 1080)));
    octx.save();
    octx.filter = `blur(${blurPx}px)`;
    octx.drawImage(sil, 0, 0);
    octx.restore();
  }

  cachedSubjectShadow = { cutoutImg, W, H, canvas: out };
  return out;
}

interface CachedFlatCardEntry {
  canvas: HTMLCanvasElement;
  artImg: HTMLImageElement | null;
  cardIconImg: HTMLImageElement | null;
}

const flatCardCache = new Map<string, CachedFlatCardEntry>();
const MAX_FLAT_CARD_CACHE = 20;

let cachedCardMaskCanvas: HTMLCanvasElement | null = null;
let cachedCardShadowCanvas: HTMLCanvasElement | null = null;
let reusableGlassScratch: HTMLCanvasElement | null = null;
let reusableWarpScratch: HTMLCanvasElement | null = null;

function getCanonicalCardMask(): HTMLCanvasElement {
  if (cachedCardMaskCanvas) return cachedCardMaskCanvas;
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, CARD_CORNER_R);
    ctx.fill();
  }
  cachedCardMaskCanvas = c;
  return c;
}

/**
 * Pre-baked Gaussian-blurred rounded-corner shadow silhouette (572×816) computed ONCE.
 * Guarantees 100% silky feathered rounded 3D floating shadows with ZERO pointed trapezoid corners
 * and ZERO per-frame `ctx.shadowBlur` overhead!
 */
function getCanonicalCardShadow(): HTMLCanvasElement {
  if (cachedCardShadowCanvas) return cachedCardShadowCanvas;
  const sw = CARD_W + SHADOW_PAD * 2;
  const sh = CARD_H + SHADOW_PAD * 2;
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.filter = 'blur(26px)';
    ctx.fillStyle = '#000000';
    drawRoundedRect(ctx, SHADOW_PAD + 4, SHADOW_PAD + 4, CARD_W - 8, CARD_H - 8, CARD_CORNER_R);
    ctx.fill();
    ctx.restore();
  }
  cachedCardShadowCanvas = c;
  return c;
}

function getGlassScratchCanvas(W: number, H: number): HTMLCanvasElement {
  if (!reusableGlassScratch) {
    reusableGlassScratch = document.createElement('canvas');
  }
  if (reusableGlassScratch.width !== W || reusableGlassScratch.height !== H) {
    reusableGlassScratch.width = W;
    reusableGlassScratch.height = H;
  }
  return reusableGlassScratch;
}

function getWarpScratchCanvas(W: number, H: number): HTMLCanvasElement {
  if (!reusableWarpScratch) {
    reusableWarpScratch = document.createElement('canvas');
  }
  if (reusableWarpScratch.width !== W || reusableWarpScratch.height !== H) {
    reusableWarpScratch.width = W;
    reusableWarpScratch.height = H;
  }
  return reusableWarpScratch;
}

export function clearDepthPosterCaches(): void {
  cachedBackdrop = null;
  cachedSubjectShadow = null;
  flatCardCache.clear();
}

export function getCanvasDimensions(aspect: PosterAspectId): { W: number; H: number } {
  if (aspect === '4x5') return { W: 1080, H: 1350 };
  if (aspect === '1x1') return { W: 1080, H: 1080 };
  return { W: 1080, H: 1920 };
}

/**
 * Generates balanced, reference-faithful 3D floating card placements for 1 to 5 songs.
 */
export function buildDefaultDepthPlacements(
  tracks: Track[],
  preset: DepthLayoutPresetId
): DepthCardPlacement[] {
  const safeTracks = tracks.slice(0, 5);
  const count = safeTracks.length;
  if (count === 0) return [];

  const layouts: Record<
    DepthLayoutPresetId,
    Record<
      number,
      Array<{ x: number; y: number; scale: number; tiltX: number; tiltY: number; rotateZ: number }>
    >
  > = {
    viralFloat: {
      1: [{ x: 0.5, y: 0.44, scale: 1.12, tiltX: 4, tiltY: -10, rotateZ: -4 }],
      2: [
        { x: 0.24, y: 0.34, scale: 0.98, tiltX: 5, tiltY: 16, rotateZ: -7.5 },
        { x: 0.77, y: 0.31, scale: 0.98, tiltX: 4, tiltY: -16, rotateZ: 7 },
      ],
      3: [
        { x: 0.22, y: 0.35, scale: 0.96, tiltX: 4, tiltY: 16, rotateZ: -7 },
        { x: 0.78, y: 0.31, scale: 0.98, tiltX: 5, tiltY: -16, rotateZ: 6.5 },
        { x: 0.21, y: 0.75, scale: 0.92, tiltX: -4, tiltY: 14, rotateZ: -9.5 },
      ],
      4: [
        { x: 0.22, y: 0.3, scale: 0.92, tiltX: 5, tiltY: 16, rotateZ: -7.5 },
        { x: 0.78, y: 0.27, scale: 0.92, tiltX: 5, tiltY: -16, rotateZ: 7 },
        { x: 0.21, y: 0.72, scale: 0.9, tiltX: -4, tiltY: 15, rotateZ: -6.5 },
        { x: 0.79, y: 0.7, scale: 0.9, tiltX: -4, tiltY: -15, rotateZ: 6.5 },
      ],
      5: [
        { x: 0.5, y: 0.19, scale: 0.78, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.2, y: 0.35, scale: 0.86, tiltX: 4, tiltY: 18, rotateZ: -8.5 },
        { x: 0.8, y: 0.33, scale: 0.86, tiltX: 4, tiltY: -18, rotateZ: 8 },
        { x: 0.2, y: 0.74, scale: 0.86, tiltX: -4, tiltY: 16, rotateZ: -7 },
        { x: 0.8, y: 0.73, scale: 0.86, tiltX: -4, tiltY: -16, rotateZ: 7 },
      ],
    },
    diagonalCascade: {
      1: [{ x: 0.5, y: 0.45, scale: 1.1, tiltX: 6, tiltY: 12, rotateZ: -6 }],
      2: [
        { x: 0.27, y: 0.29, scale: 0.96, tiltX: 6, tiltY: 15, rotateZ: -9 },
        { x: 0.74, y: 0.67, scale: 0.96, tiltX: -5, tiltY: -15, rotateZ: 8 },
      ],
      3: [
        { x: 0.23, y: 0.24, scale: 0.9, tiltX: 6, tiltY: 16, rotateZ: -10 },
        { x: 0.76, y: 0.46, scale: 0.92, tiltX: 2, tiltY: -16, rotateZ: 8 },
        { x: 0.24, y: 0.74, scale: 0.9, tiltX: -6, tiltY: 15, rotateZ: -8 },
      ],
      4: [
        { x: 0.22, y: 0.22, scale: 0.86, tiltX: 6, tiltY: 17, rotateZ: -11 },
        { x: 0.76, y: 0.36, scale: 0.88, tiltX: 4, tiltY: -17, rotateZ: 9 },
        { x: 0.24, y: 0.61, scale: 0.88, tiltX: -3, tiltY: 16, rotateZ: -9 },
        { x: 0.78, y: 0.77, scale: 0.86, tiltX: -6, tiltY: -16, rotateZ: 10 },
      ],
      5: [
        { x: 0.21, y: 0.2, scale: 0.8, tiltX: 7, tiltY: 17, rotateZ: -11 },
        { x: 0.77, y: 0.28, scale: 0.82, tiltX: 5, tiltY: -17, rotateZ: 9 },
        { x: 0.21, y: 0.5, scale: 0.82, tiltX: 0, tiltY: 16, rotateZ: -7 },
        { x: 0.79, y: 0.6, scale: 0.82, tiltX: -3, tiltY: -16, rotateZ: 8 },
        { x: 0.25, y: 0.8, scale: 0.8, tiltX: -6, tiltY: 15, rotateZ: -10 },
      ],
    },
    crownArc: {
      1: [{ x: 0.5, y: 0.32, scale: 1.06, tiltX: 8, tiltY: 0, rotateZ: 0 }],
      2: [
        { x: 0.25, y: 0.29, scale: 0.96, tiltX: 6, tiltY: 16, rotateZ: -11 },
        { x: 0.75, y: 0.29, scale: 0.96, tiltX: 6, tiltY: -16, rotateZ: 11 },
      ],
      3: [
        { x: 0.2, y: 0.34, scale: 0.9, tiltX: 5, tiltY: 18, rotateZ: -13 },
        { x: 0.5, y: 0.21, scale: 0.92, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.8, y: 0.34, scale: 0.9, tiltX: 5, tiltY: -18, rotateZ: 13 },
      ],
      4: [
        { x: 0.19, y: 0.42, scale: 0.85, tiltX: 4, tiltY: 19, rotateZ: -15 },
        { x: 0.37, y: 0.22, scale: 0.86, tiltX: 7, tiltY: 10, rotateZ: -6 },
        { x: 0.63, y: 0.22, scale: 0.86, tiltX: 7, tiltY: -10, rotateZ: 6 },
        { x: 0.81, y: 0.42, scale: 0.85, tiltX: 4, tiltY: -19, rotateZ: 15 },
      ],
      5: [
        { x: 0.18, y: 0.48, scale: 0.8, tiltX: 3, tiltY: 20, rotateZ: -16 },
        { x: 0.29, y: 0.25, scale: 0.82, tiltX: 6, tiltY: 12, rotateZ: -9 },
        { x: 0.5, y: 0.18, scale: 0.82, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.71, y: 0.25, scale: 0.82, tiltX: 6, tiltY: -12, rotateZ: 9 },
        { x: 0.82, y: 0.48, scale: 0.8, tiltX: 3, tiltY: -20, rotateZ: 16 },
      ],
    },
    dualSide: {
      1: [{ x: 0.74, y: 0.44, scale: 1.05, tiltX: 4, tiltY: -16, rotateZ: 6 }],
      2: [
        { x: 0.21, y: 0.48, scale: 0.98, tiltX: 2, tiltY: 18, rotateZ: -6 },
        { x: 0.79, y: 0.48, scale: 0.98, tiltX: 2, tiltY: -18, rotateZ: 6 },
      ],
      3: [
        { x: 0.2, y: 0.32, scale: 0.92, tiltX: 4, tiltY: 18, rotateZ: -6 },
        { x: 0.2, y: 0.7, scale: 0.9, tiltX: -4, tiltY: 17, rotateZ: -4 },
        { x: 0.8, y: 0.48, scale: 0.96, tiltX: 2, tiltY: -18, rotateZ: 6 },
      ],
      4: [
        { x: 0.2, y: 0.3, scale: 0.88, tiltX: 4, tiltY: 18, rotateZ: -5 },
        { x: 0.2, y: 0.69, scale: 0.88, tiltX: -4, tiltY: 17, rotateZ: -4 },
        { x: 0.8, y: 0.3, scale: 0.88, tiltX: 4, tiltY: -18, rotateZ: 5 },
        { x: 0.8, y: 0.69, scale: 0.88, tiltX: -4, tiltY: -17, rotateZ: 4 },
      ],
      5: [
        { x: 0.19, y: 0.25, scale: 0.8, tiltX: 5, tiltY: 18, rotateZ: -6 },
        { x: 0.19, y: 0.54, scale: 0.8, tiltX: 0, tiltY: 18, rotateZ: -4 },
        { x: 0.19, y: 0.81, scale: 0.78, tiltX: -5, tiltY: 17, rotateZ: -5 },
        { x: 0.81, y: 0.34, scale: 0.86, tiltX: 4, tiltY: -18, rotateZ: 6 },
        { x: 0.81, y: 0.7, scale: 0.86, tiltX: -4, tiltY: -18, rotateZ: 5 },
      ],
    },
  };

  const slots = layouts[preset][count] || layouts.viralFloat[Math.min(count, 5)];
  return safeTracks.map((track, idx) => {
    const slot = slots[idx] || slots[slots.length - 1];
    return {
      id: `card_${track.id}_${idx}`,
      track,
      x: slot.x,
      y: slot.y,
      scale: slot.scale,
      tiltX: slot.tiltX,
      tiltY: slot.tiltY,
      rotateZ: slot.rotateZ,
      progressRatio: 0.28 + ((idx * 17) % 45) / 100,
      liked: false,
    };
  });
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/**
 * Luminous frosted pastel dominant cover extraction (cached per HTMLImageElement via WeakMap
 * so 60fps Live Photo preview triggers ZERO GPU `getImageData` readbacks!).
 */
function sampleDominantRGB(img?: HTMLImageElement | null): { r: number; g: number; b: number } {
  if (!img) return { r: 158, g: 168, b: 184 };
  const cached = dominantColorCache.get(img);
  if (cached) return cached;
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d');
    if (!ctx) return { r: 158, g: 168, b: 184 };
    ctx.drawImage(img, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        const i = (y * 16 + x) * 4;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        count++;
      }
    }
    const avgR = count > 0 ? r / count / 255 : 0.72;
    const avgG = count > 0 ? g / count / 255 : 0.74;
    const avgB = count > 0 ? b / count / 255 : 0.78;
    // Soft airy album-warmth lift so glass panels stay luminous and never muddy
    const result = {
      r: Math.round(clamp(avgR * 0.48 + 0.44, 0.46, 0.92) * 255),
      g: Math.round(clamp(avgG * 0.48 + 0.43, 0.45, 0.91) * 255),
      b: Math.round(clamp(avgB * 0.48 + 0.45, 0.47, 0.93) * 255),
    };
    dominantColorCache.set(img, result);
    return result;
  } catch {
    return { r: 158, g: 168, b: 184 };
  }
}

export function drawAuroraTransparentIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  alpha = 0.9,
  monochrome = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  const s = size / 100;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(-42 * s, 10 * s);
    ctx.lineTo(-27 * s, 30 * s);
    ctx.lineTo(-2 * s, -30 * s);
    ctx.lineTo(24 * s, 30 * s);
    ctx.lineTo(42 * s, 8 * s);
  };

  if (monochrome) {
    trace();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 11.5 * s;
    ctx.stroke();
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 12 * s;
    ctx.shadowOffsetY = 3 * s;
    const grad = ctx.createLinearGradient(-44 * s, 0, 44 * s, 0);
    grad.addColorStop(0, '#4CC9F0');
    grad.addColorStop(0.5, '#4BE3AC');
    grad.addColorStop(1, '#7B6EF6');
    trace();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 12.5 * s;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    trace();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Exact 1:1 port of iOS/Android `drawOpticalLensFlare`:
 * Razor-thin tapered star-filter light needles + airy circular mist bloom in `'screen'` blend mode.
 */
function drawOpticalLensFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
  angleDeg: number
) {
  if (radius <= 4 || alpha <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // 1. Airy soft luminous mist bloom
  const mist = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.44);
  mist.addColorStop(0, `rgba(255,255,255,${(0.95 * alpha).toFixed(3)})`);
  mist.addColorStop(0.22, `rgba(255,255,255,${(0.46 * alpha).toFixed(3)})`);
  mist.addColorStop(0.54, `rgba(255,255,255,${(0.14 * alpha).toFixed(3)})`);
  mist.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // 2. Razor-thin tapered optical needles
  const drawNeedle = (halfLen: number, maxHalfW: number, deg: number, a: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((deg * Math.PI) / 180);
    const grad = ctx.createLinearGradient(-halfLen, 0, halfLen, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.28, `rgba(255,255,255,${(0.32 * a).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`);
    grad.addColorStop(0.72, `rgba(255,255,255,${(0.32 * a).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(0, -maxHalfW);
    ctx.lineTo(halfLen, 0);
    ctx.lineTo(0, maxHalfW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawNeedle(radius * 1.08, Math.max(1.1, radius * 0.015), angleDeg, 0.96 * alpha);
  drawNeedle(radius * 0.86, Math.max(1.0, radius * 0.013), angleDeg + 90, 0.9 * alpha);
  drawNeedle(radius * 0.4, Math.max(0.75, radius * 0.008), angleDeg + 45, 0.34 * alpha);
  drawNeedle(radius * 0.4, Math.max(0.75, radius * 0.008), angleDeg - 45, 0.34 * alpha);

  ctx.restore();
}

// ============================================================================
// STATIC BACKDROP & FROSTED GLASS CACHE (PRE-RENDERED ONCE PER SCENE CHANGE)
// ============================================================================

function drawDefaultAtmosphericBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#708ab8');
  sky.addColorStop(0.52, '#94a3c2');
  sky.addColorStop(1, '#3d4a63');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
}

function getOrBuildStaticBackdrop(
  W: number,
  H: number,
  photoImg: HTMLImageElement | null,
  bgBlur: number,
  liquidIntensity: number
): CachedBackdropEntry {
  const blurQ = Math.round(bgBlur * 2);
  const liqQ = Math.round(liquidIntensity * 25);
  const key = `${W}x${H}_${blurQ}_${liqQ}_${photoImg ? 'img' : 'sky'}`;

  if (cachedBackdrop && cachedBackdrop.key === key && cachedBackdrop.photoImg === photoImg) {
    return cachedBackdrop;
  }

  // 1. Base backdrop (100% static — ZERO zoom or drift)
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const bctx = baseCanvas.getContext('2d')!;
  if (photoImg) {
    bctx.save();
    if (bgBlur > 0.5) {
      bctx.filter = `blur(${Math.round(bgBlur * 0.45)}px)`;
      drawCoverImage(bctx, photoImg, -24, -24, W + 48, H + 48);
    } else {
      drawCoverImage(bctx, photoImg, 0, 0, W, H);
    }
    bctx.restore();
  } else {
    drawDefaultAtmosphericBackdrop(bctx, W, H);
  }

  // 2. Genuine heavily frosted Apple Liquid Glass backdrop (blurred + soft vibrancy lift) computed ONCE!
  let frostedBackdrop: HTMLCanvasElement | null = null;
  if (liquidIntensity > 0.08) {
    frostedBackdrop = document.createElement('canvas');
    frostedBackdrop.width = W;
    frostedBackdrop.height = H;
    const fctx = frostedBackdrop.getContext('2d')!;
    const blurPx = Math.max(16, Math.round((26 + liquidIntensity * 16) * (W / 1080)));
    fctx.save();
    fctx.filter = `blur(${blurPx}px) saturate(1.24) brightness(1.08)`;
    // Slight bleed overscan prevents dark edge falloff from CSS blur filter
    fctx.drawImage(baseCanvas, -blurPx, -blurPx, W + blurPx * 2, H + blurPx * 2);
    fctx.restore();
  }

  // 3. Bake airy daylight vignette onto static backdrop once
  const vig = bctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, 'rgba(0,0,0,0.10)');
  vig.addColorStop(0.5, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.24)');
  bctx.fillStyle = vig;
  bctx.fillRect(0, 0, W, H);

  cachedBackdrop = {
    key,
    photoImg,
    W,
    H,
    baseWithVignette: baseCanvas,
    frostedBackdrop,
  };
  return cachedBackdrop;
}

// ============================================================================
// CANONICAL 420×664 TRANSLUCENT LIQUID GLASS SPOTIFY-GRADE MUSIC CARD (CACHED!)
// ============================================================================

function getOrBuildFlatLiquidCard(
  card: DepthCardPlacement,
  artImg: HTMLImageElement | null,
  cardTheme: PosterThemeId,
  liquidIntensity: number,
  cardIconImg: HTMLImageElement | null
): HTMLCanvasElement {
  const key = [
    card.id,
    card.track.id,
    card.track.title,
    card.track.artist,
    Math.round(card.progressRatio * 100),
    card.liked ? 1 : 0,
    cardTheme,
    Math.round(liquidIntensity * 50),
  ].join('|');

  const hit = flatCardCache.get(key);
  if (hit && hit.artImg === artImg && hit.cardIconImg === cardIconImg) {
    return hit.canvas;
  }

  const canvas = renderFlatLiquidCardOffscreen(card, artImg, cardTheme, liquidIntensity, cardIconImg);
  if (flatCardCache.size >= MAX_FLAT_CARD_CACHE) {
    const oldestKey = flatCardCache.keys().next().value;
    if (oldestKey) flatCardCache.delete(oldestKey);
  }
  flatCardCache.set(key, { canvas, artImg, cardIconImg });
  return canvas;
}

function drawMinimalistOutlineHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  liked: boolean
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.beginPath();
  ctx.moveTo(0, 7.5 * s);
  ctx.bezierCurveTo(-11.8 * s, -0.8 * s, -12.8 * s, -9.8 * s, -5.8 * s, -9.8 * s);
  ctx.bezierCurveTo(-2.1 * s, -9.8 * s, 0, -6.5 * s, 0, -5.0 * s);
  ctx.bezierCurveTo(0, -6.5 * s, 2.1 * s, -9.8 * s, 5.8 * s, -9.8 * s);
  ctx.bezierCurveTo(12.8 * s, -9.8 * s, 11.8 * s, -0.8 * s, 0, 7.5 * s);
  ctx.closePath();

  if (liked) {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 2.3 * s;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawDoubleChevronTransport(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  forward: boolean
) {
  ctx.save();
  const dir = forward ? 1 : -1;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const offsets = forward ? [-size * 0.56, size * 0.14] : [size * 0.56, -size * 0.14];
  for (const ox of offsets) {
    ctx.beginPath();
    ctx.moveTo(cx + ox + dir * size * 0.72, cy);
    ctx.lineTo(cx + ox - dir * size * 0.12, cy - size * 0.58);
    ctx.lineTo(cx + ox - dir * size * 0.12, cy + size * 0.58);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderFlatLiquidCardOffscreen(
  card: DepthCardPlacement,
  artImg: HTMLImageElement | null,
  cardTheme: PosterThemeId,
  liquidIntensity: number,
  cardIconImg: HTMLImageElement | null
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = CARD_W;
  off.height = CARD_H;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const pad = 28;
  const glass = clamp(liquidIntensity, 0, 1);
  const rgb = cardTheme === 'auto' ? sampleDominantRGB(artImg) : THEME_TINTS[cardTheme];
  // Airy translucent frosted glass inheriting underlying photo color + subtle album warmth (no muddy dark slab!)
  const topAlpha = clamp(0.14 + (1 - glass) * 0.28, 0.12, 0.54);
  const botAlpha = clamp(0.24 + (1 - glass) * 0.28, 0.18, 0.62);

  // 1. Translucent frosted glass body (underlying blurred photo color shines naturally through!)
  ctx.save();
  drawRoundedRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, CARD_CORNER_R);
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bodyGrad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${topAlpha.toFixed(3)})`);
  bodyGrad.addColorStop(
    1,
    `rgba(${Math.round(rgb.r * 0.74)}, ${Math.round(rgb.g * 0.74)}, ${Math.round(rgb.b * 0.78)}, ${botAlpha.toFixed(3)})`
  );
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Airy luminous frosted milk veil (clean Apple/Auvalys glass tint)
  const frostVeil = ctx.createLinearGradient(0, 0, 0, CARD_H);
  frostVeil.addColorStop(0, `rgba(255,255,255,${(0.16 * glass).toFixed(3)})`);
  frostVeil.addColorStop(0.55, `rgba(255,255,255,${(0.05 * glass).toFixed(3)})`);
  frostVeil.addColorStop(1, 'rgba(12,14,20,0.18)');
  ctx.fillStyle = frostVeil;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Crystalline Apple Liquid Glass specular refraction sheen sweep
  const sheen = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  sheen.addColorStop(0, `rgba(255,255,255,${(0.38 * glass).toFixed(3)})`);
  sheen.addColorStop(0.26, `rgba(255,255,255,${(0.11 * glass).toFixed(3)})`);
  sheen.addColorStop(0.64, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, `rgba(255,255,255,${(0.14 * glass).toFixed(3)})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();

  // 2. Refined Apple Liquid Glass Dual-Rim Specular Bevel
  ctx.save();
  drawRoundedRect(ctx, 5.5, 5.5, CARD_W - 11, CARD_H - 11, CARD_CORNER_R - 3);
  ctx.strokeStyle = `rgba(255,255,255,${(0.16 * glass).toFixed(3)})`;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  drawRoundedRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, CARD_CORNER_R);
  ctx.strokeStyle = `rgba(255,255,255,${clamp(0.58 + 0.28 * glass, 0.5, 0.88).toFixed(3)})`;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // 3. Minimalist Auvalys/Aurora Header: [Mini Aurora Logo + "Aurora"] ... [clean "..." dots]
  const topBarY = 34;
  if (cardIconImg) {
    ctx.drawImage(cardIconImg, pad, topBarY - 12, 24, 24);
  } else {
    drawAuroraTransparentIcon(ctx, pad + 12, topBarY, 20, 0.94, true);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.font = '700 17px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Aurora', pad + 30, topBarY + 6);

  // Clean minimalist "..." ellipsis menu glyph
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(CARD_W - pad - 20 + i * 8, topBarY, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Crisp Rounded-Square Album Cover (364 × 364) with Hairline Glass Specular Ring
  const artSide = CARD_W - pad * 2;
  const artX = pad;
  const artY = 58;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  drawRoundedRect(ctx, artX, artY + 8, artSide, artSide + 2, 24);
  ctx.fill();

  drawRoundedRect(ctx, artX, artY, artSide, artSide, 24);
  ctx.clip();
  if (artImg) {
    drawCoverImage(ctx, artImg, artX, artY, artSide, artSide);
  } else {
    ctx.fillStyle = '#383a42';
    ctx.fillRect(artX, artY, artSide, artSide);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, artX, artY, artSide, artSide, 24);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 5. Minimalist Track Header Row: Bold Title + Artist + Clean Outline Heart
  const metaTop = artY + artSide + 20;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24.5px "Plus Jakarta Sans", -apple-system, sans-serif';
  const rawTitle = card.track.title;
  const displayTitle = rawTitle.length > 20 ? `${rawTitle.slice(0, 19)}…` : rawTitle;
  ctx.fillText(displayTitle, pad, metaTop + 23, artSide - 44);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '500 17px "Inter", -apple-system, sans-serif';
  const rawArtist = card.track.artist;
  const displayArtist = rawArtist.length > 25 ? `${rawArtist.slice(0, 24)}…` : rawArtist;
  ctx.fillText(displayArtist, pad, metaTop + 48, artSide - 44);

  drawMinimalistOutlineHeart(ctx, CARD_W - pad - 15, metaTop + 28, 22, card.liked);

  // 6. Thin Crisp White Scrubber + Refined Timestamps
  const barY = metaTop + 70;
  const barH = 4.5;
  const barW = CARD_W - pad * 2;
  const ratio = clamp(card.progressRatio, 0.06, 0.94);
  const fillW = barW * ratio;

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  drawRoundedRect(ctx, pad, barY, barW, barH, barH / 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, pad, barY, fillW, barH, barH / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pad + fillW, barY + barH / 2, 5.8, 0, Math.PI * 2);
  ctx.fill();

  const totalDur = Math.max(60, card.track.durationSeconds || 212);
  const elapsed = totalDur * ratio;
  const remain = Math.max(0, totalDur - elapsed);
  ctx.font = '600 13px ui-monospace, "Cascadia Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.textAlign = 'left';
  ctx.fillText(formatDuration(elapsed), pad, barY + 23);
  ctx.textAlign = 'right';
  ctx.fillText(`-${formatDuration(remain)}`, CARD_W - pad, barY + 23);

  // 7. Clean Minimalist Transport Row: <<   ||   >>
  const ctrlY = barY + 58;
  const midX = CARD_W * 0.5;

  drawDoubleChevronTransport(ctx, midX - 78, ctrlY, 20, false);

  // Crisp pure-white pause bars with subtle shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  drawRoundedRect(ctx, midX - 12, ctrlY - 14, 8.5, 32, 4);
  ctx.fill();
  drawRoundedRect(ctx, midX + 3.5, ctrlY - 14, 8.5, 32, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, midX - 12, ctrlY - 16, 8.5, 32, 4);
  ctx.fill();
  drawRoundedRect(ctx, midX + 3.5, ctrlY - 16, 8.5, 32, 4);
  ctx.fill();
  ctx.restore();

  drawDoubleChevronTransport(ctx, midX + 78, ctrlY, 20, true);

  return off;
}

// ============================================================================
// TRUE 3D PERSPECTIVE GLASS CARD + DYNAMIC FLOATING SHADOW + FROSTED REFRACTION
// ============================================================================

/**
 * Draws an axis-aligned 3D perspective trapezoid warp onto a dedicated scratch canvas BEFORE rotation,
 * so every integer vertical strip sits 100% on the pixel grid (ZERO moiré seams & ZERO alpha-doubling!).
 */
function warpQuadAxisAligned(
  srcCanvas: HTMLCanvasElement,
  projW: number,
  projH: number,
  perspY: number,
  skewY: number
): { canvas: HTMLCanvasElement; halfW: number; halfH: number } {
  const maxScaleH = 1 + Math.abs(perspY) * 0.55;
  const maxSkew = Math.abs(skewY) * 0.55;
  const outW = Math.max(32, Math.ceil(projW) + 8);
  const outH = Math.max(32, Math.ceil(projH * (maxScaleH + maxSkew)) + 8);
  const scratch = getWarpScratchCanvas(outW, outH);
  const sctx = scratch.getContext('2d')!;
  sctx.clearRect(0, 0, outW, outH);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';

  const totalPx = Math.max(24, Math.round(projW));
  const startX = Math.floor((outW - totalPx) / 2);
  const midY = outH / 2;
  const stripStep = 2;

  for (let px = 0; px < totalPx; px += stripStep) {
    const pxEnd = Math.min(totalPx, px + stripStep);
    const dstW = pxEnd - px;
    if (dstW <= 0) continue;

    const u0 = px / totalPx;
    const u1 = pxEnd / totalPx;
    const t = (u0 + u1) * 0.5 - 0.5;
    const scaleH = 1 + t * perspY;
    const hHere = projH * scaleH;
    const dy = midY - hHere / 2 + t * projH * skewY;

    const srcX = u0 * srcCanvas.width;
    const srcW = Math.max(0.5, (u1 - u0) * srcCanvas.width);
    sctx.drawImage(srcCanvas, srcX, 0, srcW, srcCanvas.height, startX + px, dy, dstW, hHere);
  }

  return { canvas: scratch, halfW: outW / 2, halfH: outH / 2 };
}

function drawProjected3DCard(
  ctx: CanvasRenderingContext2D,
  cardCanvas: HTMLCanvasElement,
  frostedBackdrop: HTMLCanvasElement | null,
  bgMotion: LivingParallaxMotion,
  canvasW: number,
  canvasH: number,
  cx: number,
  cy: number,
  targetW: number,
  targetH: number,
  tiltXDeg: number,
  tiltYDeg: number,
  rotateZDeg: number,
  altitude: number,
  liquidIntensity: number,
  glintSlideOffset = 0
): { glintX: number; glintY: number } {
  const clampedTiltX = clamp(tiltXDeg, -36, 36);
  const clampedTiltY = clamp(tiltYDeg, -40, 40);
  const radX = (clampedTiltX * Math.PI) / 180;
  const radY = (clampedTiltY * Math.PI) / 180;
  const radZ = (rotateZDeg * Math.PI) / 180;

  const cosY = Math.cos(radY);
  const sinY = Math.sin(radY);
  const cosX = Math.cos(radX);
  const sinX = Math.sin(radX);

  const projW = targetW * Math.max(0.66, cosY);
  const projH = targetH * Math.max(0.7, cosX);
  const perspY = sinY * 0.22;
  const skewY = sinX * 0.08;

  // Step A: Dynamic Dual-Layer Feathered Rounded 3D Floating Shadow (ZERO sharp polygon corners!)
  const shadowShiftX = -sinY * targetW * 0.1;
  const shadowShiftY = targetH * (0.052 + altitude * 0.016);
  const ambientAlpha = clamp(0.42 - altitude * 0.07, 0.26, 0.5);
  const contactAlpha = clamp(0.18 - altitude * 0.03, 0.1, 0.24);
  const shadowScale = 1 + altitude * 0.028;

  const padRatioW = (CARD_W + SHADOW_PAD * 2) / CARD_W;
  const padRatioH = (CARD_H + SHADOW_PAD * 2) / CARD_H;
  const shadowWarp = warpQuadAxisAligned(
    getCanonicalCardShadow(),
    projW * padRatioW,
    projH * padRatioH,
    perspY,
    skewY
  );

  // 1. Far ambient feathered floating penumbra (shifts opposite tiltY & softens with elevation!)
  ctx.save();
  ctx.translate(cx + shadowShiftX, cy + shadowShiftY);
  ctx.rotate(radZ);
  ctx.scale(shadowScale, shadowScale);
  ctx.globalAlpha = ambientAlpha;
  ctx.drawImage(shadowWarp.canvas, -shadowWarp.halfW, -shadowWarp.halfH);
  ctx.restore();

  // 2. Tighter near-contact 3D depth shadow right beneath glass slab
  ctx.save();
  ctx.translate(cx + shadowShiftX * 0.35, cy + targetH * 0.02);
  ctx.rotate(radZ);
  ctx.globalAlpha = contactAlpha;
  ctx.drawImage(shadowWarp.canvas, -shadowWarp.halfW, -shadowWarp.halfH);
  ctx.restore();

  // Step B: Genuine Frosted Blurred Backdrop refracting INSIDE the exact 3D-projected rounded card!
  if (frostedBackdrop && liquidIntensity > 0.08) {
    const maskWarp = warpQuadAxisAligned(getCanonicalCardMask(), projW, projH, perspY, skewY);
    const scratch = getGlassScratchCanvas(canvasW, canvasH);
    const sctx = scratch.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, canvasW, canvasH);
      sctx.save();
      sctx.translate(cx, cy);
      sctx.rotate(radZ);
      sctx.drawImage(maskWarp.canvas, -maskWarp.halfW, -maskWarp.halfH);
      sctx.restore();

      sctx.save();
      sctx.globalCompositeOperation = 'source-in';
      sctx.translate(canvasW * 0.5 + bgMotion.bgTx, canvasH * 0.5 + bgMotion.bgTy);
      sctx.scale(bgMotion.bgScale, bgMotion.bgScale);
      sctx.drawImage(frostedBackdrop, -canvasW * 0.5, -canvasH * 0.5);
      sctx.restore();

      ctx.save();
      ctx.globalAlpha = clamp(0.55 + liquidIntensity * 0.45, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
    }
  }

  // Step C: Composite the translucent frosted Auvalys/Aurora Liquid Glass UI card right over the refracted blur!
  const cardWarp = warpQuadAxisAligned(cardCanvas, projW, projH, perspY, skewY);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(radZ);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cardWarp.canvas, -cardWarp.halfW, -cardWarp.halfH);
  ctx.restore();

  // Compute traveling world position along top-left curved shoulder for specular glint
  const leftH = projH * (1 - 0.5 * perspY);
  const leftMidY = -0.5 * projH * skewY;
  const localGx = -projW / 2 + projW * (0.075 + glintSlideOffset * 0.055);
  const localGy = -(leftH / 2) + leftMidY + leftH * (0.046 + Math.abs(glintSlideOffset) * 0.012);
  const cosZ = Math.cos(radZ);
  const sinZ = Math.sin(radZ);
  return {
    glintX: cx + localGx * cosZ - localGy * sinZ,
    glintY: cy + localGx * sinZ + localGy * cosZ,
  };
}

// ============================================================================
// COMPLETE POSTER FRAME RENDER (LIVE PHOTO 3D V2: SUBTLE PARALLAX + REAL SUBJECT SHADOW)
// ============================================================================

export function renderDepthCollagePoster(
  ctx: CanvasRenderingContext2D,
  opts: DepthPosterRenderOptions
): void {
  const { W, H } = getCanvasDimensions(opts.aspect);
  const isLive = opts.isLiveMotion ?? opts.animPhase > 0;
  const theta = clamp(opts.animPhase, 0, 1) * Math.PI * 2;
  const motion = computeLivingParallaxMotion(opts.animPhase, isLive, W, H);
  const baseCardW = opts.aspect === '1x1' ? W * 0.27 : opts.aspect === '4x5' ? W * 0.32 : W * 0.38;
  const baseCardH = baseCardW * (CARD_H / CARD_W);

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. Background Photo + Vignette with subtle counter-parallax in Live Photo mode
  const backdrop = getOrBuildStaticBackdrop(W, H, opts.photoImg, opts.bgBlur, opts.liquidIntensity);
  ctx.save();
  ctx.translate(W * 0.5 + motion.bgTx, H * 0.5 + motion.bgTy);
  ctx.scale(motion.bgScale, motion.bgScale);
  ctx.drawImage(backdrop.baseWithVignette, -W * 0.5, -H * 0.5);
  ctx.restore();

  // 2. Behind-Subject Emoji Stickers
  const drawEmojis = (inFront: boolean) => {
    for (const st of opts.emojis) {
      if (st.inFrontOfSubject !== inFront) continue;
      const ex = clamp(st.x, 0.06, 0.94) * W;
      const bob = isLive ? Math.sin(theta + st.x * 6) * 7 * (H / 1920) : 0;
      const ey = clamp(st.y, 0.06, 0.94) * H + bob;
      const fontSize = Math.round(W * 0.098 * clamp(st.scale, 0.5, 2.2));
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.font = `${fontSize}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.36)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      ctx.fillText(st.emoji, 0, 0);
      if (opts.selectedItemId === st.id) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#4CC9F0';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(-fontSize * 0.62, -fontSize * 0.62, fontSize * 1.24, fontSize * 1.24);
      }
      ctx.restore();
    }
  };

  drawEmojis(false);

  // 3. Floating 1-5 3D Tilted Natural Translucent Glass Music Cards
  opts.cards.slice(0, 5).forEach((card, idx) => {
    const artImg = opts.artworkMap.get(card.track.id) || null;
    const offCard = getOrBuildFlatLiquidCard(
      card,
      artImg,
      opts.cardTheme,
      opts.liquidIntensity,
      opts.cardIconImg ?? null
    );

    const normX = clamp(card.x, 0.06, 0.94);
    const normY = clamp(card.y, 0.08, 0.94);
    const edgeMarginX = Math.min(normX, 1 - normX);
    const edgeMarginY = Math.min(normY, 1 - normY);
    const dampX = clamp((edgeMarginX - 0.14) / 0.12, 0.25, 1.0);
    const dampY = clamp((edgeMarginY - 0.14) / 0.12, 0.35, 1.0);

    // Smooth out-of-phase 3D levitation (ty ±12px, subtle tilt sway + traveling corner specular glint)
    const bobNorm = isLive ? Math.sin(theta + idx * 1.65) : 0;
    const altitude = -bobNorm;
    const floatY = isLive ? bobNorm * 12.5 * (H / 1920) * dampY : 0;
    const floatX = isLive ? Math.cos(theta + idx * 1.25) * 4.5 * (W / 1080) * dampX : 0;
    const floatTiltY = isLive ? Math.sin(theta + idx * 1.15) * 4.8 : 0;
    const floatTiltX = isLive ? Math.cos(theta + idx * 0.95) * 3.4 : 0;
    const floatRotZ = isLive ? Math.sin(theta + idx * 1.4) * 1.5 : 0;
    const glintSlide = isLive ? Math.sin(theta + idx * 1.35) : 0;
    const twinkle = isLive ? 0.8 + 0.2 * Math.sin(theta * 2 + idx * 1.9) : 1.0;

    const cx = normX * W + floatX;
    const cy = normY * H + floatY;
    const cardScale = clamp(card.scale, 0.6, 1.38);
    const w = baseCardW * cardScale;
    const h = baseCardH * cardScale;

    const { glintX, glintY } = drawProjected3DCard(
      ctx,
      offCard,
      backdrop.frostedBackdrop,
      motion,
      W,
      H,
      cx,
      cy,
      w,
      h,
      card.tiltX + floatTiltX,
      card.tiltY + floatTiltY,
      card.rotateZ + floatRotZ,
      altitude,
      opts.liquidIntensity,
      glintSlide
    );

    // Soft traveling specular glint at top-left curved glass edge
    const flareStrength = opts.glintIntensity * twinkle;
    if (flareStrength > 0.04) {
      drawOpticalLensFlare(
        ctx,
        glintX,
        glintY,
        w * 0.36 * (0.68 + 0.32 * clamp(flareStrength, 0, 1.15)),
        clamp(flareStrength * 0.92, 0, 1),
        card.rotateZ + floatRotZ + 18
      );
    }

    // Subtle editor selection indicator (never rendered in PNG/MP4 exports)
    if (opts.selectedItemId === card.id) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((card.rotateZ + floatRotZ) * Math.PI) / 180);
      ctx.strokeStyle = '#4CC9F0';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      drawRoundedRect(ctx, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 46);
      ctx.stroke();
      ctx.restore();
    }
  });

  // 4A. Real Projected Subject Drop/Contact Shadow — cast BETWEEN the 3D music cards & foreground cutout!
  const reveal = opts.revealProgress ?? 1;
  if (opts.subjectPopOut && opts.cutoutImg && reveal > 0.01) {
    const sx = W / 1080;
    const sy = H / 1920;

    if (opts.subjectDepthShadow > 0.02) {
      const shadowCanvas = getOrBuildSubjectShadowCanvas(opts.cutoutImg, W, H);
      const shadowAlpha = clamp(0.42 * opts.subjectDepthShadow, 0, 0.46);
      const shadowOffX = 8 * sx * clamp(opts.subjectDepthShadow, 0.4, 1.2);
      const shadowOffY = 12 * sy * clamp(opts.subjectDepthShadow, 0.4, 1.2);

      ctx.save();
      if (reveal < 0.99) {
        const clipTop = H * (1 - reveal);
        ctx.beginPath();
        ctx.rect(0, clipTop, W, H - clipTop);
        ctx.clip();
      }
      ctx.globalAlpha = shadowAlpha;
      ctx.translate(W * 0.5 + motion.fgTx + shadowOffX, H * 0.5 + motion.fgTy + shadowOffY);
      ctx.rotate((motion.fgRotDeg * Math.PI) / 180);
      ctx.scale(motion.fgScale, motion.fgScale);
      ctx.drawImage(shadowCanvas, -W * 0.5, -H * 0.5);
      ctx.restore();
    }

    // 4B. AI Foreground Subject Cutout with subtle living depth breathing parallax
    ctx.save();
    if (reveal < 0.99) {
      const clipTop = H * (1 - reveal);
      ctx.beginPath();
      ctx.rect(0, clipTop, W, H - clipTop);
      ctx.clip();
    }
    ctx.translate(W * 0.5 + motion.fgTx, H * 0.5 + motion.fgTy);
    ctx.rotate((motion.fgRotDeg * Math.PI) / 180);
    ctx.scale(motion.fgScale, motion.fgScale);
    drawCoverImage(ctx, opts.cutoutImg, -W * 0.5, -H * 0.5, W, H);
    ctx.restore();
  }

  // 5. Front-of-Subject Emoji Stickers
  drawEmojis(true);

  // 6. Permanent Unremovable Aurora Watermark at TOP-CENTER (always rendered on preview, PNG, and video!)
  if (opts.watermarkImg && opts.watermarkImg.naturalWidth > 0) {
    const wmRatio = opts.watermarkImg.naturalHeight / Math.max(1, opts.watermarkImg.naturalWidth);
    const wmW = Math.min(W * 0.22, (H * 0.088) / Math.max(0.1, wmRatio));
    const wmH = wmW * wmRatio;
    const wmCenterY = Math.max(wmH * 0.5 + H * 0.024, H * 0.068);
    ctx.save();
    ctx.globalAlpha = 0.96;
    ctx.drawImage(opts.watermarkImg, (W - wmW) * 0.5, wmCenterY - wmH * 0.5, wmW, wmH);
    ctx.restore();
  } else {
    const wmSize = opts.aspect === '1x1' ? 74 : 88;
    drawAuroraTransparentIcon(ctx, W * 0.5, H * 0.068, wmSize, 0.94, false);
  }

  ctx.restore();
}
