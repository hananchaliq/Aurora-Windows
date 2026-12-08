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
  /** 0..1 continuous phase for Live Photo floating animation & sparkling glint */
  animPhase: number;
  /** 0..1 AI reveal sweep (1 = fully popped forward) */
  revealProgress?: number;
  /** Editor-only selection highlight (always null during PNG/MP4 export!) */
  selectedItemId?: string | null;
}

const THEME_TINTS: Record<PosterThemeId, { r: number; g: number; b: number; border: string }> = {
  auto: { r: 78, g: 70, b: 74, border: 'rgba(255,255,255,0.68)' },
  mocha: { r: 108, g: 82, b: 80, border: 'rgba(255,240,235,0.68)' },
  obsidian: { r: 28, g: 31, b: 40, border: 'rgba(255,255,255,0.52)' },
  midnight: { r: 38, g: 52, b: 92, border: 'rgba(186,225,255,0.68)' },
  forest: { r: 36, g: 68, b: 56, border: 'rgba(165,245,215,0.64)' },
  rose: { r: 112, g: 66, b: 78, border: 'rgba(255,210,224,0.68)' },
};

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

  const layouts: Record<DepthLayoutPresetId, Record<number, Array<{ x: number; y: number; scale: number; tiltX: number; tiltY: number; rotateZ: number }>>> = {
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
        { x: 0.22, y: 0.30, scale: 0.92, tiltX: 5, tiltY: 16, rotateZ: -7.5 },
        { x: 0.78, y: 0.27, scale: 0.92, tiltX: 5, tiltY: -16, rotateZ: 7 },
        { x: 0.21, y: 0.72, scale: 0.90, tiltX: -4, tiltY: 15, rotateZ: -6.5 },
        { x: 0.79, y: 0.70, scale: 0.90, tiltX: -4, tiltY: -15, rotateZ: 6.5 },
      ],
      5: [
        { x: 0.50, y: 0.19, scale: 0.78, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.20, y: 0.35, scale: 0.86, tiltX: 4, tiltY: 18, rotateZ: -8.5 },
        { x: 0.80, y: 0.33, scale: 0.86, tiltX: 4, tiltY: -18, rotateZ: 8 },
        { x: 0.20, y: 0.74, scale: 0.86, tiltX: -4, tiltY: 16, rotateZ: -7 },
        { x: 0.80, y: 0.73, scale: 0.86, tiltX: -4, tiltY: -16, rotateZ: 7 },
      ],
    },
    diagonalCascade: {
      1: [{ x: 0.5, y: 0.45, scale: 1.1, tiltX: 6, tiltY: 12, rotateZ: -6 }],
      2: [
        { x: 0.27, y: 0.29, scale: 0.96, tiltX: 6, tiltY: 15, rotateZ: -9 },
        { x: 0.74, y: 0.67, scale: 0.96, tiltX: -5, tiltY: -15, rotateZ: 8 },
      ],
      3: [
        { x: 0.23, y: 0.24, scale: 0.90, tiltX: 6, tiltY: 16, rotateZ: -10 },
        { x: 0.76, y: 0.46, scale: 0.92, tiltX: 2, tiltY: -16, rotateZ: 8 },
        { x: 0.24, y: 0.74, scale: 0.90, tiltX: -6, tiltY: 15, rotateZ: -8 },
      ],
      4: [
        { x: 0.22, y: 0.22, scale: 0.86, tiltX: 6, tiltY: 17, rotateZ: -11 },
        { x: 0.76, y: 0.36, scale: 0.88, tiltX: 4, tiltY: -17, rotateZ: 9 },
        { x: 0.24, y: 0.61, scale: 0.88, tiltX: -3, tiltY: 16, rotateZ: -9 },
        { x: 0.78, y: 0.77, scale: 0.86, tiltX: -6, tiltY: -16, rotateZ: 10 },
      ],
      5: [
        { x: 0.21, y: 0.20, scale: 0.80, tiltX: 7, tiltY: 17, rotateZ: -11 },
        { x: 0.77, y: 0.28, scale: 0.82, tiltX: 5, tiltY: -17, rotateZ: 9 },
        { x: 0.21, y: 0.50, scale: 0.82, tiltX: 0, tiltY: 16, rotateZ: -7 },
        { x: 0.79, y: 0.60, scale: 0.82, tiltX: -3, tiltY: -16, rotateZ: 8 },
        { x: 0.25, y: 0.80, scale: 0.80, tiltX: -6, tiltY: 15, rotateZ: -10 },
      ],
    },
    crownArc: {
      1: [{ x: 0.5, y: 0.32, scale: 1.06, tiltX: 8, tiltY: 0, rotateZ: 0 }],
      2: [
        { x: 0.25, y: 0.29, scale: 0.96, tiltX: 6, tiltY: 16, rotateZ: -11 },
        { x: 0.75, y: 0.29, scale: 0.96, tiltX: 6, tiltY: -16, rotateZ: 11 },
      ],
      3: [
        { x: 0.20, y: 0.34, scale: 0.90, tiltX: 5, tiltY: 18, rotateZ: -13 },
        { x: 0.50, y: 0.21, scale: 0.92, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.80, y: 0.34, scale: 0.90, tiltX: 5, tiltY: -18, rotateZ: 13 },
      ],
      4: [
        { x: 0.19, y: 0.42, scale: 0.85, tiltX: 4, tiltY: 19, rotateZ: -15 },
        { x: 0.37, y: 0.22, scale: 0.86, tiltX: 7, tiltY: 10, rotateZ: -6 },
        { x: 0.63, y: 0.22, scale: 0.86, tiltX: 7, tiltY: -10, rotateZ: 6 },
        { x: 0.81, y: 0.42, scale: 0.85, tiltX: 4, tiltY: -19, rotateZ: 15 },
      ],
      5: [
        { x: 0.18, y: 0.48, scale: 0.80, tiltX: 3, tiltY: 20, rotateZ: -16 },
        { x: 0.29, y: 0.25, scale: 0.82, tiltX: 6, tiltY: 12, rotateZ: -9 },
        { x: 0.50, y: 0.18, scale: 0.82, tiltX: 8, tiltY: 0, rotateZ: 0 },
        { x: 0.71, y: 0.25, scale: 0.82, tiltX: 6, tiltY: -12, rotateZ: 9 },
        { x: 0.82, y: 0.48, scale: 0.80, tiltX: 3, tiltY: -20, rotateZ: 16 },
      ],
    },
    dualSide: {
      1: [{ x: 0.74, y: 0.44, scale: 1.05, tiltX: 4, tiltY: -16, rotateZ: 6 }],
      2: [
        { x: 0.21, y: 0.48, scale: 0.98, tiltX: 2, tiltY: 18, rotateZ: -6 },
        { x: 0.79, y: 0.48, scale: 0.98, tiltX: 2, tiltY: -18, rotateZ: 6 },
      ],
      3: [
        { x: 0.20, y: 0.32, scale: 0.92, tiltX: 4, tiltY: 18, rotateZ: -6 },
        { x: 0.20, y: 0.70, scale: 0.90, tiltX: -4, tiltY: 17, rotateZ: -4 },
        { x: 0.80, y: 0.48, scale: 0.96, tiltX: 2, tiltY: -18, rotateZ: 6 },
      ],
      4: [
        { x: 0.20, y: 0.30, scale: 0.88, tiltX: 4, tiltY: 18, rotateZ: -5 },
        { x: 0.20, y: 0.69, scale: 0.88, tiltX: -4, tiltY: 17, rotateZ: -4 },
        { x: 0.80, y: 0.30, scale: 0.88, tiltX: 4, tiltY: -18, rotateZ: 5 },
        { x: 0.80, y: 0.69, scale: 0.88, tiltX: -4, tiltY: -17, rotateZ: 4 },
      ],
      5: [
        { x: 0.19, y: 0.25, scale: 0.80, tiltX: 5, tiltY: 18, rotateZ: -6 },
        { x: 0.19, y: 0.54, scale: 0.80, tiltX: 0, tiltY: 18, rotateZ: -4 },
        { x: 0.19, y: 0.81, scale: 0.78, tiltX: -5, tiltY: 17, rotateZ: -5 },
        { x: 0.81, y: 0.34, scale: 0.86, tiltX: 4, tiltY: -18, rotateZ: 6 },
        { x: 0.81, y: 0.70, scale: 0.86, tiltX: -4, tiltY: -18, rotateZ: 5 },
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

function sampleDominantRGB(img?: HTMLImageElement | null): { r: number; g: number; b: number } {
  if (!img) return { r: 92, g: 88, b: 96 };
  try {
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 12;
    const ctx = c.getContext('2d');
    if (!ctx) return { r: 92, g: 88, b: 96 };
    ctx.drawImage(img, 0, 0, 12, 12);
    const data = ctx.getImageData(0, 0, 12, 12).data;
    let r = 0;
    let g = 0;
    let b = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    return {
      r: Math.min(200, Math.round((r / n) * 0.65 + 42)),
      g: Math.min(200, Math.round((g / n) * 0.65 + 42)),
      b: Math.min(205, Math.round((b / n) * 0.65 + 46)),
    };
  } catch {
    return { r: 92, g: 88, b: 96 };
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

function drawFourPointStarGlint(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  intensity: number
) {
  if (intensity <= 0.02) return;
  ctx.save();
  ctx.translate(cx, cy);

  // Soft optical bloom core
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.65);
  core.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * intensity).toFixed(3)})`);
  core.addColorStop(0.32, `rgba(255, 255, 255, ${(0.42 * intensity).toFixed(3)})`);
  core.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.65, 0, Math.PI * 2);
  ctx.fill();

  // Sharp primary + secondary optical flare rays (matches reference frame_014.png!)
  const drawRay = (angleRad: number, length: number, thickness: number, alpha: number) => {
    ctx.save();
    ctx.rotate(angleRad);
    const g = ctx.createLinearGradient(-length, 0, length, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.46, `rgba(255,255,255,${(alpha * 0.85 * intensity).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(255,255,255,${(alpha * intensity).toFixed(3)})`);
    g.addColorStop(0.54, `rgba(255,255,255,${(alpha * 0.85 * intensity).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, -thickness, length, 0);
    ctx.quadraticCurveTo(0, thickness, -length, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawRay(0.28, radius * 1.18, radius * 0.048, 0.96);
  drawRay(Math.PI / 2 + 0.28, radius * 1.18, radius * 0.048, 0.96);
  drawRay(Math.PI / 4 + 0.28, radius * 0.62, radius * 0.032, 0.58);
  drawRay((3 * Math.PI) / 4 + 0.28, radius * 0.62, radius * 0.032, 0.58);

  ctx.restore();
}

/**
 * Renders one authentic reference-grade Liquid Glass Music Card to an offscreen canvas (420x660).
 */
function renderLiquidMusicCardOffscreen(
  card: DepthCardPlacement,
  artImg: HTMLImageElement | null,
  cardTheme: PosterThemeId,
  liquidIntensity: number
): HTMLCanvasElement {
  const CW = 420;
  const CH = 664;
  const radius = 44;
  const off = document.createElement('canvas');
  off.width = CW;
  off.height = CH;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const rgb = cardTheme === 'auto' ? sampleDominantRGB(artImg) : THEME_TINTS[cardTheme];
  const baseAlpha = 0.58 + (1 - liquidIntensity) * 0.24; // More liquid = more frosted glass translucency

  // 1. Frosted tinted glass body
  ctx.save();
  drawRoundedRect(ctx, 2, 2, CW - 4, CH - 4, radius);
  ctx.clip();

  const bodyGrad = ctx.createLinearGradient(0, 0, CW, CH);
  bodyGrad.addColorStop(0, `rgba(${Math.min(255, rgb.r + 36)}, ${Math.min(255, rgb.g + 34)}, ${Math.min(255, rgb.b + 38)}, ${(baseAlpha + 0.08).toFixed(3)})`);
  bodyGrad.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${baseAlpha.toFixed(3)})`);
  bodyGrad.addColorStop(1, `rgba(${Math.max(12, rgb.r - 28)}, ${Math.max(12, rgb.g - 28)}, ${Math.max(16, rgb.b - 24)}, ${(baseAlpha + 0.14).toFixed(3)})`);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, CW, CH);

  // 2. Refractive diagonal Liquid Glass sheen
  const sheen = ctx.createLinearGradient(0, 0, CW * 0.9, CH * 0.85);
  sheen.addColorStop(0, `rgba(255, 255, 255, ${(0.34 * liquidIntensity).toFixed(3)})`);
  sheen.addColorStop(0.24, `rgba(255, 255, 255, ${(0.08 * liquidIntensity).toFixed(3)})`);
  sheen.addColorStop(0.62, 'rgba(255, 255, 255, 0.01)');
  sheen.addColorStop(1, `rgba(255, 255, 255, ${(0.12 * liquidIntensity).toFixed(3)})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CW, CH);

  // Inner top-edge liquid glass highlight band
  const topHighlight = ctx.createRadialGradient(54, 40, 12, 110, 80, 240);
  topHighlight.addColorStop(0, `rgba(255, 255, 255, ${(0.30 * liquidIntensity).toFixed(3)})`);
  topHighlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topHighlight;
  ctx.fillRect(0, 0, CW, CH);
  ctx.restore();

  // 3. Double glass bevel rim (outer soft dark hairline + bright top-left refractive white rim)
  drawRoundedRect(ctx, 2, 2, CW - 4, CH - 4, radius);
  const rimGrad = ctx.createLinearGradient(0, 0, CW, CH);
  rimGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.55 + 0.35 * liquidIntensity).toFixed(3)})`);
  rimGrad.addColorStop(0.32, `rgba(255, 255, 255, ${(0.24 + 0.18 * liquidIntensity).toFixed(3)})`);
  rimGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
  rimGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.32 + 0.2 * liquidIntensity).toFixed(3)})`);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 4. Mini Header: [Aurora wave icon + "Aurora"] ... [•••]
  const pad = 32;
  drawAuroraTransparentIcon(ctx, pad + 14, 38, 22, 0.92, true);
  ctx.fillStyle = 'rgba(255,255,255,0.90)';
  ctx.font = '700 18px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Aurora', pad + 32, 44);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(CW - pad - 18 + i * 8, 38, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Rounded Square Album Artwork
  const artSize = CW - pad * 2;
  const artX = pad;
  const artY = 66;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, artX, artY, artSize, artSize, 24);
  ctx.fillStyle = '#181920';
  ctx.fill();
  ctx.restore();

  if (artImg) {
    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 24);
    ctx.clip();
    drawCoverImage(ctx, artImg, artX, artY, artSize, artSize);
    ctx.restore();
  }

  // 6. Track Title + Artist + Heart
  const metaY = artY + artSize + 44;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  const rawTitle = card.track.title;
  const displayTitle = rawTitle.length > 20 ? `${rawTitle.slice(0, 19)}…` : rawTitle;
  ctx.fillText(displayTitle, artX, metaY, artSize - 42);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '500 19px "Inter", -apple-system, sans-serif';
  ctx.fillText(card.track.artist.slice(0, 26), artX, metaY + 29, artSize - 42);

  // Heart icon on right
  ctx.save();
  ctx.translate(artX + artSize - 14, metaY + 8);
  const hs = 0.92;
  ctx.beginPath();
  ctx.moveTo(0, 7 * hs);
  ctx.bezierCurveTo(-12 * hs, -1 * hs, -13 * hs, -10 * hs, -6 * hs, -10 * hs);
  ctx.bezierCurveTo(-2 * hs, -10 * hs, 0, -6.5 * hs, 0, -5 * hs);
  ctx.bezierCurveTo(0, -6.5 * hs, 2 * hs, -10 * hs, 6 * hs, -10 * hs);
  ctx.bezierCurveTo(13 * hs, -10 * hs, 12 * hs, -1 * hs, 0, 7 * hs);
  ctx.closePath();
  if (card.liked) {
    ctx.fillStyle = '#FA2D55';
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
  ctx.restore();

  // 7. Thin Matte White Scrubber + Circular Dot + Timestamps
  const barY = metaY + 54;
  drawRoundedRect(ctx, artX, barY, artSize, 5, 2.5);
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.fill();

  const ratio = Math.max(0.08, Math.min(0.92, card.progressRatio));
  const fillW = Math.max(12, artSize * ratio);
  drawRoundedRect(ctx, artX, barY, fillW, 5, 2.5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(artX + fillW, barY + 2.5, 6.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const totalDur = Math.max(60, card.track.durationSeconds || 212);
  const elapsed = totalDur * ratio;
  const remain = Math.max(0, totalDur - elapsed);
  ctx.font = '600 13.5px "Inter", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.textAlign = 'left';
  ctx.fillText(formatDuration(elapsed), artX, barY + 24);
  ctx.textAlign = 'right';
  ctx.fillText(`-${formatDuration(remain)}`, artX + artSize, barY + 24);

  // 8. Transport Row: <<   ||   >>
  const ctrlY = barY + 56;
  const cx = CW / 2;
  ctx.fillStyle = '#ffffff';
  // Prev <<
  for (const dx of [-13, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx - 78 + dx, ctrlY);
    ctx.lineTo(cx - 78 + dx + 14, ctrlY - 10);
    ctx.lineTo(cx - 78 + dx + 14, ctrlY + 10);
    ctx.closePath();
    ctx.fill();
  }
  // Pause ||
  drawRoundedRect(ctx, cx - 10, ctrlY - 15, 7, 30, 3.5);
  ctx.fill();
  drawRoundedRect(ctx, cx + 3, ctrlY - 15, 7, 30, 3.5);
  ctx.fill();
  // Next >>
  for (const dx of [-14, 0]) {
    ctx.beginPath();
    ctx.moveTo(cx + 78 + dx + 14, ctrlY);
    ctx.lineTo(cx + 78 + dx, ctrlY - 10);
    ctx.lineTo(cx + 78 + dx, ctrlY + 10);
    ctx.closePath();
    ctx.fill();
  }

  // 9. Signature Tiny Bottom Volume Bar (matches frame_014.png!)
  const volY = CH - 30;
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.beginPath();
  ctx.arc(artX + 4, volY, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(artX + artSize - 4, volY, 4.2, 0, Math.PI * 2);
  ctx.fill();
  drawRoundedRect(ctx, artX + 18, volY - 2, artSize - 36, 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  drawRoundedRect(ctx, artX + 18, volY - 2, (artSize - 36) * 0.64, 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fill();

  return off;
}

/**
 * Projects an offscreen card with true 3D trapezoid foreshortening (`tiltX`, `tiltY`, `rotateZ`)
 * onto the destination canvas, returning the transformed top-left corner position for the corner glint.
 */
function drawProjected3DCard(
  ctx: CanvasRenderingContext2D,
  cardCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  targetW: number,
  targetH: number,
  tiltXDeg: number,
  tiltYDeg: number,
  rotateZDeg: number
): { glintX: number; glintY: number } {
  const radX = (Math.max(-32, Math.min(32, tiltXDeg)) * Math.PI) / 180;
  const radY = (Math.max(-34, Math.min(34, tiltYDeg)) * Math.PI) / 180;
  const radZ = (rotateZDeg * Math.PI) / 180;

  const cosY = Math.cos(radY);
  const sinY = Math.sin(radY);
  const cosX = Math.cos(radX);
  const sinX = Math.sin(radX);

  const projW = targetW * Math.max(0.68, cosY);
  const projH = targetH * Math.max(0.72, cosX);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(radZ);

  // Realistic depth drop shadow cast onto background photo
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetX = -sinY * 18;
  ctx.shadowOffsetY = 22 + sinX * 12;
  drawRoundedRect(ctx, -projW / 2 + 6, -projH / 2 + 6, projW - 12, projH - 12, 36);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fill();
  ctx.restore();

  // Seamless non-overlapping integer-aligned trapezoid strips (ZERO alpha-doubling stripes!)
  const leftEdge = -projW / 2;
  const totalPx = Math.max(24, Math.round(projW));
  const stripStep = 2; // 2px strips -> ultra-smooth glass curve with zero seams
  const perspY = sinY * 0.22;
  const skewY = sinX * 0.08;

  for (let px = 0; px < totalPx; px += stripStep) {
    const pxEnd = Math.min(totalPx, px + stripStep);
    const dstW = pxEnd - px;
    if (dstW <= 0) continue;

    const u0 = px / totalPx;
    const u1 = pxEnd / totalPx;
    const t = (u0 + u1) * 0.5 - 0.5;
    const scaleH = 1 + t * perspY;
    const hHere = projH * scaleH;
    const dx = Math.round(leftEdge) + px;
    const dy = -hHere / 2 + t * projH * skewY;

    const srcX = u0 * cardCanvas.width;
    const srcW = Math.max(0.5, (u1 - u0) * cardCanvas.width);

    ctx.drawImage(
      cardCanvas,
      srcX,
      0,
      srcW,
      cardCanvas.height,
      dx,
      dy,
      dstW,
      hHere
    );
  }

  ctx.restore();

  // Compute exact world position of top-left corner curve for the signature 4-point star glint
  const localGx = -projW / 2 + projW * 0.075;
  const leftScaleH = 1 - 0.5 * perspY;
  const localGy = -(projH * leftScaleH) / 2 - 0.5 * projH * skewY + projH * 0.045;
  const cosZ = Math.cos(radZ);
  const sinZ = Math.sin(radZ);
  return {
    glintX: cx + localGx * cosZ - localGy * sinZ,
    glintY: cy + localGx * sinZ + localGy * cosZ,
  };
}

/**
 * Draws an editorial default mountain-cloud atmospheric scene + crisp silhouette subject
 * ONLY when user has not uploaded a custom photo yet so Poster Studio looks iconic immediately!
 */
function drawDefaultAtmosphericBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#4d5d7a');
  sky.addColorStop(0.35, '#8696b2');
  sky.addColorStop(0.68, '#b8c3d6');
  sky.addColorStop(1, '#2f3545');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Soft volumetric cloud wisps
  const clouds = [
    { x: W * 0.22, y: H * 0.22, r: W * 0.55, a: 0.28 },
    { x: W * 0.78, y: H * 0.34, r: W * 0.62, a: 0.24 },
    { x: W * 0.5, y: H * 0.62, r: W * 0.75, a: 0.36 },
  ];
  for (const cl of clouds) {
    const g = ctx.createRadialGradient(cl.x, cl.y, 10, cl.x, cl.y, cl.r);
    g.addColorStop(0, `rgba(242,247,255,${cl.a})`);
    g.addColorStop(1, 'rgba(242,247,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

export function renderDepthCollagePoster(
  ctx: CanvasRenderingContext2D,
  opts: DepthPosterRenderOptions
): void {
  const { W, H } = getCanvasDimensions(opts.aspect);
  const phaseRad = opts.animPhase * Math.PI * 2;
  const baseCardW = opts.aspect === '1x1' ? 310 : opts.aspect === '4x5' ? 350 : 395;
  const baseCardH = Math.round(baseCardW * (664 / 420));

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. Background Photo Layer
  if (opts.photoImg) {
    ctx.save();
    if (opts.bgBlur > 0) {
      ctx.filter = `blur(${Math.round(opts.bgBlur * 0.45)}px)`;
      drawCoverImage(ctx, opts.photoImg, -24, -24, W + 48, H + 48);
    } else {
      drawCoverImage(ctx, opts.photoImg, 0, 0, W, H);
    }
    ctx.restore();
  } else {
    drawDefaultAtmosphericBackdrop(ctx, W, H);
  }

  // Subtle vignette for optical contrast without crushing the photo
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, 'rgba(8,10,16,0.16)');
  vig.addColorStop(0.5, 'rgba(8,10,16,0.03)');
  vig.addColorStop(1, 'rgba(8,10,16,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // 2. Behind-Subject Emoji Stickers
  const drawEmojis = (inFront: boolean) => {
    for (const st of opts.emojis) {
      if (st.inFrontOfSubject !== inFront) continue;
      const ex = st.x * W;
      const ey = st.y * H + Math.sin(phaseRad + st.x * 6) * (opts.animPhase > 0 ? 7 : 0);
      const fontSize = Math.round(92 * st.scale);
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

  // 3. Floating 1-5 3D Tilted Liquid Glass Music Player Cards
  opts.cards.forEach((card, idx) => {
    const artImg = opts.artworkMap.get(card.track.id) || null;
    const offCard = renderLiquidMusicCardOffscreen(card, artImg, opts.cardTheme, opts.liquidIntensity);

    // Subtle organic 3D floating bob & tilt breathe for Live Photo / Motion preview
    const liveAmp = opts.animPhase > 0 ? 1 : 0;
    const floatY = Math.sin(phaseRad + idx * 1.45) * 11 * liveAmp;
    const floatTiltY = Math.cos(phaseRad + idx * 1.1) * 2.8 * liveAmp;
    const floatTiltX = Math.sin(phaseRad + idx * 0.9) * 2.0 * liveAmp;
    const floatRotZ = Math.sin(phaseRad + idx * 1.3) * 1.2 * liveAmp;

    const cx = card.x * W;
    const cy = card.y * H + floatY;
    const w = baseCardW * card.scale;
    const h = baseCardH * card.scale;

    const { glintX, glintY } = drawProjected3DCard(
      ctx,
      offCard,
      cx,
      cy,
      w,
      h,
      card.tiltX + floatTiltX,
      card.tiltY + floatTiltY,
      card.rotateZ + floatRotZ
    );

    // Signature 4-point specular corner star glint (twinkles gently in Live Photo mode)
    const twinkle = liveAmp ? 0.78 + 0.22 * Math.sin(phaseRad * 2 + idx * 1.9) : 1;
    drawFourPointStarGlint(ctx, glintX, glintY, 64 * card.scale, opts.glintIntensity * twinkle);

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

  // 4. AI Foreground Subject Cutout Layer (Pops cleanly IN FRONT of the floating cards!)
  const reveal = opts.revealProgress ?? 1;
  if (opts.subjectPopOut && opts.cutoutImg && reveal > 0.01) {
    ctx.save();
    if (reveal < 0.99) {
      // Phase 1 -> Phase 2 smooth vertical AI pop-out reveal wipe
      const clipTop = H * (1 - reveal);
      ctx.beginPath();
      ctx.rect(0, clipTop, W, H - clipTop);
      ctx.clip();
    }

    // Cast realistic soft depth shadow from subject onto the floating cards behind it
    if (opts.subjectDepthShadow > 0.02) {
      ctx.shadowColor = `rgba(0, 0, 0, ${(0.56 * opts.subjectDepthShadow).toFixed(3)})`;
      ctx.shadowBlur = Math.round(42 * opts.subjectDepthShadow);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(14 * opts.subjectDepthShadow);
    }
    drawCoverImage(ctx, opts.cutoutImg, 0, 0, W, H);
    ctx.restore();
  }

  // 5. Front-of-Subject Emoji Stickers
  drawEmojis(true);

  // 6. Official Transparent-Background Aurora Icon Watermark at Bottom-Right-Center
  if (opts.showWatermark) {
    const wmSize = opts.aspect === '1x1' ? 74 : 88;
    const wmX = opts.aspect === '1x1' ? W - 92 : W - 122;
    const wmY = opts.aspect === '1x1' ? H - 62 : H - 94;
    drawAuroraTransparentIcon(ctx, wmX, wmY, wmSize, 0.9, false);
  }

  ctx.restore();
}
