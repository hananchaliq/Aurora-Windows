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
  showWatermark: boolean;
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
const CARD_H = 664;
const CARD_CORNER_R = 44;
const SHADOW_PAD = 76;
const SPOTIFY_EMERALD = '#1ED760';

const THEME_TINTS: Record<PosterThemeId, { r: number; g: number; b: number }> = {
  auto: { r: 158, g: 168, b: 184 },
  mocha: { r: 173, g: 143, b: 133 },
  obsidian: { r: 51, g: 56, b: 71 },
  midnight: { r: 87, g: 112, b: 168 },
  forest: { r: 82, g: 133, b: 117 },
  rose: { r: 168, g: 97, b: 122 },
};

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
      liked: idx % 2 === 1,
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
    const avgR = count > 0 ? r / count / 255 : 0.62;
    const avgG = count > 0 ? g / count / 255 : 0.66;
    const avgB = count > 0 ? b / count / 255 : 0.72;
    const result = {
      r: Math.round(clamp(avgR * 0.62 + 0.28, 0.3, 0.84) * 255),
      g: Math.round(clamp(avgG * 0.62 + 0.28, 0.3, 0.84) * 255),
      b: Math.round(clamp(avgB * 0.62 + 0.3, 0.32, 0.86) * 255),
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
    const blurPx = Math.max(14, Math.round((24 + liquidIntensity * 16) * (W / 1080)));
    fctx.save();
    fctx.filter = `blur(${blurPx}px) saturate(1.18) brightness(1.06)`;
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

function drawSpotifyLikedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  liked: boolean
) {
  ctx.save();
  if (liked) {
    ctx.fillStyle = SPOTIFY_EMERALD;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgb(12, 14, 18)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.08, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.46, cy - r * 0.3);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.86)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy);
    ctx.lineTo(cx + r * 0.42, cy);
    ctx.moveTo(cx, cy - r * 0.42);
    ctx.lineTo(cx, cy + r * 0.42);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpotifySkip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  h: number,
  forward: boolean
) {
  const dir = forward ? 1 : -1;
  ctx.fillStyle = '#ffffff';
  const barX = cx + dir * h * 0.62;
  drawRoundedRect(ctx, barX - 2.3, cy - h * 0.84, 4.6, h * 1.68, 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(barX - dir * 2.5, cy);
  ctx.lineTo(cx - dir * h * 0.72, cy - h * 0.84);
  ctx.lineTo(cx - dir * h * 0.72, cy + h * 0.84);
  ctx.closePath();
  ctx.fill();
}

function drawShuffleGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.strokeStyle = SPOTIFY_EMERALD;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - s, cy + s * 0.52);
  ctx.bezierCurveTo(cx - s * 0.2, cy + s * 0.52, cx + s * 0.2, cy - s * 0.52, cx + s, cy - s * 0.52);
  ctx.moveTo(cx - s, cy - s * 0.52);
  ctx.bezierCurveTo(cx - s * 0.2, cy - s * 0.52, cx + s * 0.2, cy + s * 0.52, cx + s, cy + s * 0.52);
  ctx.stroke();
  ctx.restore();
}

function drawRepeatGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawRoundedRect(ctx, cx - s, cy - s * 0.56, s * 2, s * 1.12, s * 0.42);
  ctx.stroke();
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
  const topAlpha = clamp(0.26 + (1 - glass) * 0.42, 0.22, 0.86);
  const botAlpha = clamp(0.4 + (1 - glass) * 0.36, 0.32, 0.91);

  // 1. Translucent frosted pastel cover-mist body (real blurred sky refracts cleanly behind!)
  ctx.save();
  drawRoundedRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, CARD_CORNER_R);
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bodyGrad.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${topAlpha.toFixed(3)})`);
  bodyGrad.addColorStop(
    1,
    `rgba(${Math.round(rgb.r * 0.62)}, ${Math.round(rgb.g * 0.62)}, ${Math.round(rgb.b * 0.66)}, ${botAlpha.toFixed(3)})`
  );
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Lower contrast scrim so white Spotify controls pop over bright daylight skies
  const scrim = ctx.createLinearGradient(0, CARD_H * 0.56, 0, CARD_H);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Crystalline Apple Liquid Glass specular refraction sheen sweep
  const sheen = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  sheen.addColorStop(0, `rgba(255,255,255,${(0.42 * glass).toFixed(3)})`);
  sheen.addColorStop(0.28, `rgba(255,255,255,${(0.14 * glass).toFixed(3)})`);
  sheen.addColorStop(0.66, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, `rgba(255,255,255,${(0.16 * glass).toFixed(3)})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();

  // 2. Thick Apple Liquid Glass Dual-Rim Specular Bevel
  ctx.save();
  drawRoundedRect(ctx, 5.5, 5.5, CARD_W - 11, CARD_H - 11, CARD_CORNER_R - 3);
  ctx.strokeStyle = `rgba(255,255,255,${(0.18 * glass).toFixed(3)})`;
  ctx.lineWidth = 4.0;
  ctx.stroke();

  drawRoundedRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, CARD_CORNER_R);
  ctx.strokeStyle = `rgba(255,255,255,${clamp(0.64 + 0.26 * glass, 0.55, 0.93).toFixed(3)})`;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.restore();

  // 3. Header: [Real Glossy Aurora Icon + "Aurora"] ... [LOSSLESS frosted pill]
  const topBarY = 33;
  if (cardIconImg) {
    ctx.drawImage(cardIconImg, pad, topBarY - 13, 26, 26);
  } else {
    drawAuroraTransparentIcon(ctx, pad + 13, topBarY, 22, 0.94, true);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = '700 17px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Aurora', pad + 32, topBarY + 6);

  // LOSSLESS frosted capsule pill
  const pillW = 88;
  const pillH = 22;
  const pillX = CARD_W - pad - pillW;
  const pillY = topBarY - 11;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 11);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 10.5px "Inter", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LOSSLESS', pillX + pillW / 2, pillY + 14.8);

  // 4. Crisp Rounded-Square Album Cover (364 × 364) with Hairline Glass Specular Ring
  const artSide = CARD_W - pad * 2;
  const artX = pad;
  const artY = 58;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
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

  // 5. Spotify Track Header Row: Bold Title + Artist + Emerald Checkmark Pill
  const metaTop = artY + artSide + 18;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 25px "Plus Jakarta Sans", -apple-system, sans-serif';
  const rawTitle = card.track.title;
  const displayTitle = rawTitle.length > 20 ? `${rawTitle.slice(0, 19)}…` : rawTitle;
  ctx.fillText(displayTitle, pad, metaTop + 23, artSide - 46);

  ctx.fillStyle = 'rgba(255,255,255,0.80)';
  ctx.font = '500 17.5px "Inter", -apple-system, sans-serif';
  const rawArtist = card.track.artist;
  const displayArtist = rawArtist.length > 25 ? `${rawArtist.slice(0, 24)}…` : rawArtist;
  ctx.fillText(displayArtist, pad, metaTop + 49, artSide - 46);

  drawSpotifyLikedBadge(ctx, CARD_W - pad - 17, metaTop + 28, 16, card.liked);

  // 6. Spotify Precision Scrubber + Pure-White Thumb + Monospace Timestamps
  const barY = metaTop + 68;
  const barH = 6.0;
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
  ctx.arc(pad + fillW, barY + barH / 2, 7.5, 0, Math.PI * 2);
  ctx.fill();

  const totalDur = Math.max(60, card.track.durationSeconds || 212);
  const elapsed = totalDur * ratio;
  const remain = Math.max(0, totalDur - elapsed);
  ctx.font = '600 13.5px ui-monospace, "Cascadia Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.76)';
  ctx.textAlign = 'left';
  ctx.fillText(formatDuration(elapsed), pad, barY + 25);
  ctx.textAlign = 'right';
  ctx.fillText(`-${formatDuration(remain)}`, CARD_W - pad, barY + 25);

  // 7. Spotify Signature 5-Control Transport Row: [Shuffle]  [|◄]  [( || )]  [►|]  [Repeat]
  const ctrlY = barY + 64;
  const midX = CARD_W * 0.5;
  const playR = 31;

  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.arc(midX, ctrlY + 5, playR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(midX, ctrlY, playR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgb(20, 23, 31)';
  drawRoundedRect(ctx, midX - 10.5, ctrlY - 13, 7.5, 26, 2.5);
  ctx.fill();
  drawRoundedRect(ctx, midX + 3.0, ctrlY - 13, 7.5, 26, 2.5);
  ctx.fill();

  drawSpotifySkip(ctx, midX - 78, ctrlY, 15, false);
  drawSpotifySkip(ctx, midX + 78, ctrlY, 15, true);

  drawShuffleGlyph(ctx, pad + 16, ctrlY, 11.5);
  ctx.fillStyle = SPOTIFY_EMERALD;
  ctx.beginPath();
  ctx.arc(pad + 16, ctrlY + 19.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  drawRepeatGlyph(ctx, CARD_W - pad - 16, ctrlY, 11.5);

  // 8. Spotify Bottom Device Strip ("Aurora Spatial Audio" + 3-bar queue icon)
  const footY = ctrlY + 46;
  ctx.fillStyle = SPOTIFY_EMERALD;
  ctx.beginPath();
  ctx.arc(pad + 3.5, footY - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 12.5px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillText('Aurora Spatial Audio', pad + 13, footY);

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  for (let row = 0; row < 3; row++) {
    const lw = row === 2 ? 12 : 18;
    const ly = footY - 9 + row * 5.2;
    drawRoundedRect(ctx, CARD_W - pad - 18, ly, lw, 2.2, 1.1);
    ctx.fill();
  }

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
  liquidIntensity: number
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
  const shadowShiftY = targetH * (0.056 + altitude * 0.018);
  const ambientAlpha = clamp(0.48 - altitude * 0.08, 0.3, 0.56);
  const contactAlpha = clamp(0.22 - altitude * 0.04, 0.12, 0.28);
  const shadowScale = 1 + altitude * 0.032;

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
      sctx.drawImage(frostedBackdrop, 0, 0);
      sctx.restore();

      ctx.save();
      ctx.globalAlpha = clamp(0.45 + liquidIntensity * 0.55, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
    }
  }

  // Step C: Composite the translucent frosted Spotify Liquid Glass UI card right over the refracted blur!
  // Axis-aligned warp -> single rotated hardware drawImage -> razor-crisp cover art with ZERO moiré lines!
  const cardWarp = warpQuadAxisAligned(cardCanvas, projW, projH, perspY, skewY);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(radZ);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cardWarp.canvas, -cardWarp.halfW, -cardWarp.halfH);
  ctx.restore();

  // Compute exact world position of top-left curved shoulder for optical lens flare
  const leftH = projH * (1 - 0.5 * perspY);
  const leftMidY = -0.5 * projH * skewY;
  const localGx = -projW / 2 + projW * 0.068;
  const localGy = -(leftH / 2) + leftMidY + leftH * 0.048;
  const cosZ = Math.cos(radZ);
  const sinZ = Math.sin(radZ);
  return {
    glintX: cx + localGx * cosZ - localGy * sinZ,
    glintY: cy + localGx * sinZ + localGy * cosZ,
  };
}

// ============================================================================
// COMPLETE POSTER FRAME RENDER (100% STATIC BG/SUBJECT + 3D FLOATING PANELS!)
// ============================================================================

export function renderDepthCollagePoster(
  ctx: CanvasRenderingContext2D,
  opts: DepthPosterRenderOptions
): void {
  const { W, H } = getCanvasDimensions(opts.aspect);
  const isLive = opts.isLiveMotion ?? opts.animPhase > 0;
  const theta = clamp(opts.animPhase, 0, 1) * Math.PI * 2;
  const baseCardW = opts.aspect === '1x1' ? W * 0.27 : opts.aspect === '4x5' ? W * 0.32 : W * 0.38;
  const baseCardH = baseCardW * (CARD_H / CARD_W);

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. Rock-Solid Static Background Photo + Vignette (cached ONCE — ZERO zoom/drift/distortion!)
  const backdrop = getOrBuildStaticBackdrop(W, H, opts.photoImg, opts.bgBlur, opts.liquidIntensity);
  ctx.drawImage(backdrop.baseWithVignette, 0, 0);

  // 2. Behind-Subject Emoji Stickers
  const drawEmojis = (inFront: boolean) => {
    for (const st of opts.emojis) {
      if (st.inFrontOfSubject !== inFront) continue;
      const ex = clamp(st.x, 0.06, 0.94) * W;
      const bob = isLive ? Math.sin(theta + st.x * 6) * 8 * (H / 1920) : 0;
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

  // 3. Floating 1-5 3D Tilted Translucent Liquid Glass Music Cards (ONLY these levitate!)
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
    // Edge-safe attenuation keeps floating strictly within safe frame margins (never ruins/clips screen!)
    const edgeMarginX = Math.min(normX, 1 - normX);
    const edgeMarginY = Math.min(normY, 1 - normY);
    const dampX = clamp((edgeMarginX - 0.14) / 0.12, 0.25, 1.0);
    const dampY = clamp((edgeMarginY - 0.14) / 0.12, 0.35, 1.0);

    const bobNorm = isLive ? Math.sin(theta + idx * 1.65) : 0;
    const altitude = -bobNorm; // +1 at peak float lift, -1 at lowest dip
    const floatY = isLive ? bobNorm * 20 * (H / 1920) * dampY : 0;
    const floatX = isLive ? Math.cos(theta + idx * 1.25) * 6.0 * (W / 1080) * dampX : 0;
    const floatTiltY = isLive ? Math.sin(theta + idx * 1.15) * 6.2 : 0;
    const floatTiltX = isLive ? Math.cos(theta + idx * 0.95) * 4.4 : 0;
    const floatRotZ = isLive ? Math.sin(theta + idx * 1.4) * 2.0 : 0;
    const twinkle = isLive ? 0.84 + 0.16 * Math.sin(theta * 2 + idx * 1.9) : 1.0;

    const cx = normX * W + floatX;
    const cy = normY * H + floatY;
    const cardScale = clamp(card.scale, 0.6, 1.38);
    const w = baseCardW * cardScale;
    const h = baseCardH * cardScale;

    const { glintX, glintY } = drawProjected3DCard(
      ctx,
      offCard,
      backdrop.frostedBackdrop,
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
      opts.liquidIntensity
    );

    // Photographic Anamorphic Optical Lens Flare on projected top-left curved shoulder
    const flareStrength = opts.glintIntensity * twinkle;
    if (flareStrength > 0.04) {
      drawOpticalLensFlare(
        ctx,
        glintX,
        glintY,
        w * 0.4 * (0.65 + 0.35 * clamp(flareStrength, 0, 1.2)),
        clamp(flareStrength, 0, 1),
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

  // 4. AI Foreground Subject Cutout — 100% STATIC (pixel-locked to background photo!)
  const reveal = opts.revealProgress ?? 1;
  if (opts.subjectPopOut && opts.cutoutImg && reveal > 0.01) {
    ctx.save();
    if (reveal < 0.99) {
      const clipTop = H * (1 - reveal);
      ctx.beginPath();
      ctx.rect(0, clipTop, W, H - clipTop);
      ctx.clip();
    }

    if (opts.subjectDepthShadow > 0.02) {
      ctx.shadowColor = `rgba(0, 0, 0, ${(0.48 * opts.subjectDepthShadow).toFixed(3)})`;
      ctx.shadowBlur = Math.round(W * 0.026 * opts.subjectDepthShadow);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(H * 0.008 * opts.subjectDepthShadow);
    }
    drawCoverImage(ctx, opts.cutoutImg, 0, 0, W, H);
    ctx.restore();
  }

  // 5. Front-of-Subject Emoji Stickers
  drawEmojis(true);

  // 6. Real Glossy Transparent+Fog Aurora Watermark at TOP-CENTER (100% STATIC, matches iOS & Android!)
  if (opts.showWatermark) {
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
  }

  ctx.restore();
}
