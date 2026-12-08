import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Film,
  Upload,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type PosterAspectId,
  type PosterTemplateId,
  type PosterThemeId,
  type Track,
  type TrackLyrics,
} from '../types/music';

interface PosterStudioViewProps {
  track: Track | null;
  lyrics: TrackLyrics | null;
  currentTime: number;
  onBack: () => void;
}

const TEMPLATES: Array<{ id: PosterTemplateId; label: string; tag: string }> = [
  { id: 'auvalysCard', label: 'Auvalys Card', tag: 'Viral TT' },
  { id: 'auroraFloat', label: 'Aurora 3D', tag: 'Eksklusif' },
  { id: 'fotolive', label: 'Fotolive', tag: 'Depth' },
  { id: 'lyricCinema', label: 'Lyric Cinema', tag: 'Karaoke' },
  { id: 'vinyl', label: 'Vinyl', tag: 'Piringan' },
  { id: 'cdjewel', label: 'CD Y2K', tag: '2000s' },
  { id: 'cassette', label: 'Cassette', tag: 'Kaset' },
  { id: 'polaroid', label: 'Polaroid', tag: 'Retro' },
  { id: 'magazine', label: 'Magazine', tag: 'Editorial' },
  { id: 'receipt', label: 'Struk', tag: 'Receiptify' },
  { id: 'lockscreen', label: 'Lockscreen', tag: 'iOS 26' },
  { id: 'neon', label: 'Neon Aura', tag: 'Glow' },
];

const CARD_THEMES: Array<{ id: PosterThemeId; label: string; tint: string; border: string; swatch: string }> = [
  { id: 'auto', label: 'Auto', tint: 'rgba(54, 46, 44, 0.72)', border: 'rgba(255,255,255,0.22)', swatch: 'linear-gradient(135deg,#6bdcff,#ff578a)' },
  { id: 'mocha', label: 'Mocha', tint: 'rgba(78, 56, 54, 0.76)', border: 'rgba(255,235,228,0.24)', swatch: '#59403e' },
  { id: 'obsidian', label: 'Obsidian', tint: 'rgba(20, 22, 28, 0.80)', border: 'rgba(255,255,255,0.18)', swatch: '#18191e' },
  { id: 'midnight', label: 'Midnight', tint: 'rgba(26, 36, 68, 0.76)', border: 'rgba(147,197,253,0.26)', swatch: '#1e2c52' },
  { id: 'forest', label: 'Forest', tint: 'rgba(26, 52, 42, 0.76)', border: 'rgba(110,243,197,0.24)', swatch: '#1e3c31' },
  { id: 'rose', label: 'Velvet', tint: 'rgba(72, 28, 46, 0.76)', border: 'rgba(255,152,188,0.26)', swatch: '#4f1e33' },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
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
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/**
 * Draws the official Aurora wave-ribbon 'A' icon with a 100% transparent background
 * (no opaque box, crisp cyan -> mint -> violet glass ribbon + subtle specular highlight)
 */
function drawAuroraTransparentIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  alpha = 0.88,
  monochrome = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  const s = size / 100;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawWavePath = () => {
    ctx.beginPath();
    ctx.moveTo(-42 * s, 10 * s);
    ctx.lineTo(-27 * s, 30 * s);
    ctx.lineTo(-2 * s, -30 * s);
    ctx.lineTo(24 * s, 30 * s);
    ctx.lineTo(42 * s, 8 * s);
  };

  if (monochrome) {
    drawWavePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 11 * s;
    ctx.stroke();
  } else {
    // Soft ambient shadow for legibility on any photo without adding a background box
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 14 * s;
    ctx.shadowOffsetY = 4 * s;

    const grad = ctx.createLinearGradient(-44 * s, 0, 44 * s, 0);
    grad.addColorStop(0, '#5de6ff');
    grad.addColorStop(0.45, '#5cf2c2');
    grad.addColorStop(1, '#9d7dff');

    drawWavePath();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 12.5 * s;
    ctx.stroke();

    // Inner specular ridge
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    drawWavePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3.2 * s;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayerHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  filled: boolean
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.beginPath();
  ctx.moveTo(0, 7 * s);
  ctx.bezierCurveTo(-12 * s, -1 * s, -13 * s, -10 * s, -6 * s, -10 * s);
  ctx.bezierCurveTo(-2 * s, -10 * s, 0, -6.5 * s, 0, -5 * s);
  ctx.bezierCurveTo(0, -6.5 * s, 2 * s, -10 * s, 6 * s, -10 * s);
  ctx.bezierCurveTo(13 * s, -10 * s, 12 * s, -1 * s, 0, 7 * s);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = '#ff578a';
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayerControls(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1) {
  ctx.save();
  ctx.fillStyle = '#ffffff';

  // Prev (double left arrows)
  const px = cx - 125 * scale;
  for (const dx of [-16 * scale, 4 * scale]) {
    ctx.beginPath();
    ctx.moveTo(px + dx, cy);
    ctx.lineTo(px + dx + 20 * scale, cy - 15 * scale);
    ctx.lineTo(px + dx + 20 * scale, cy + 15 * scale);
    ctx.closePath();
    ctx.fill();
  }

  // Pause (two rounded bars)
  drawRoundedRect(ctx, cx - 15 * scale, cy - 22 * scale, 10 * scale, 44 * scale, 5 * scale);
  ctx.fill();
  drawRoundedRect(ctx, cx + 5 * scale, cy - 22 * scale, 10 * scale, 44 * scale, 5 * scale);
  ctx.fill();

  // Next (double right arrows)
  const nx = cx + 125 * scale;
  for (const dx of [-20 * scale, 0]) {
    ctx.beginPath();
    ctx.moveTo(nx + dx + 20 * scale, cy);
    ctx.lineTo(nx + dx, cy - 15 * scale);
    ctx.lineTo(nx + dx, cy + 15 * scale);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function extractDominantTint(img: HTMLImageElement | null): string {
  if (!img) return 'rgba(64, 52, 50, 0.78)';
  try {
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 16;
    const sctx = sample.getContext('2d');
    if (!sctx) return 'rgba(64, 52, 50, 0.78)';
    sctx.drawImage(img, 0, 0, 16, 16);
    const data = sctx.getImageData(0, 0, 16, 16).data;
    let r = 0;
    let g = 0;
    let b = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    r = Math.round((r / n) * 0.62 + 16);
    g = Math.round((g / n) * 0.62 + 16);
    b = Math.round((b / n) * 0.62 + 18);
    return `rgba(${r}, ${g}, ${b}, 0.78)`;
  } catch {
    return 'rgba(64, 52, 50, 0.78)';
  }
}

export const PosterStudioView: React.FC<PosterStudioViewProps> = ({
  track,
  lyrics,
  currentTime,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<PosterTemplateId>('auvalysCard');
  const [aspect, setAspect] = useState<PosterAspectId>('9x16');
  const [cardTheme, setCardTheme] = useState<PosterThemeId>('auto');
  const [customPhoto, setCustomPhoto] = useState<string | null>(null);
  const [bgBlur, setBgBlur] = useState(26);
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [quote, setQuote] = useState('');
  const [debouncedQuote, setDebouncedQuote] = useState('');
  const [progressRatio, setProgressRatio] = useState(0.42);
  const [showControls, setShowControls] = useState(true);
  const [showHeart, setShowHeart] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [depthCutout, setDepthCutout] = useState(true);
  const [clipStart, setClipStart] = useState(Math.floor(currentTime));
  const [clipDuration, setClipDuration] = useState(12);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExportingMP4, setIsExportingMP4] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuote(quote), 100);
    return () => window.clearTimeout(t);
  }, [quote]);

  useEffect(() => {
    const maxStart = Math.max(0, Math.floor((track?.durationSeconds || 180) - 15));
    setClipStart(Math.min(maxStart, Math.max(0, Math.floor(currentTime))));
    if (track && track.durationSeconds > 1) {
      setProgressRatio(Math.max(0.08, Math.min(0.92, currentTime / track.durationSeconds)));
    }
  }, [track?.id]);

  useEffect(() => {
    return () => {
      if (customPhoto && customPhoto.startsWith('blob:')) {
        URL.revokeObjectURL(customPhoto);
      }
    };
  }, [customPhoto]);

  const defaultQuote =
    lyrics?.lines?.[0]?.text || '“Biarkan melodi mengalir di bawah cahaya Aurora.”';
  const activeQuote = debouncedQuote.trim() || defaultQuote;

  useEffect(() => {
    let cancelled = false;

    const renderPoster = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 1080;
      const H = aspect === '9x16' ? 1920 : aspect === '4x5' ? 1350 : 1080;
      canvas.width = W;
      canvas.height = H;

      const artUrl = track ? upgradeArtworkURL(track.thumbnailURL, track.id) : '';
      const [artImg, photoImg] = await Promise.all([
        loadImage(artUrl),
        customPhoto ? loadImage(customPhoto) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const title = customTitle.trim() || track?.title || 'Blinding Lights';
      const artist = customArtist.trim() || track?.artist || 'The Weeknd';
      const totalDur = Math.max(30, track?.durationSeconds || 210);
      const elapsedSec = totalDur * progressRatio;
      const remainSec = Math.max(0, totalDur - elapsedSec);
      const durText = formatDuration(totalDur);
      const themeSpec = CARD_THEMES.find((c) => c.id === cardTheme) ?? CARD_THEMES[0];
      const resolvedCardTint =
        cardTheme === 'auto' ? extractDominantTint(photoImg || artImg) : themeSpec.tint;

      ctx.save();
      // Base background
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      if (template === 'receipt') {
        bgGrad.addColorStop(0, '#f4efe6');
        bgGrad.addColorStop(1, '#e6dfd3');
      } else if (template === 'auroraFloat') {
        bgGrad.addColorStop(0, '#07080d');
        bgGrad.addColorStop(0.5, '#121520');
        bgGrad.addColorStop(1, '#05060a');
      } else {
        bgGrad.addColorStop(0, '#0c0d14');
        bgGrad.addColorStop(0.5, '#131622');
        bgGrad.addColorStop(1, '#05060a');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const bgSource = photoImg || artImg;
      if (bgSource && template !== 'receipt' && template !== 'auroraFloat') {
        ctx.save();
        const blurPx =
          template === 'fotolive' && photoImg
            ? Math.max(0, Math.round(bgBlur * 0.2))
            : Math.max(4, bgBlur);
        ctx.filter = `blur(${blurPx}px) saturate(1.45) brightness(0.62)`;
        drawCoverImage(ctx, bgSource, -40, -40, W + 80, H + 80);
        ctx.restore();

        // Subtle atmospheric darkening scrim
        const scrim = ctx.createLinearGradient(0, 0, 0, H);
        scrim.addColorStop(0, 'rgba(6,7,11,0.34)');
        scrim.addColorStop(0.5, 'rgba(6,7,11,0.22)');
        scrim.addColorStop(1, 'rgba(5,6,10,0.68)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, W, H);
      }

      // Reusable exact Auvalys Player Card renderer (faithful to TikTok showcase Image 2!)
      const drawAuvalysCardBody = (cx: number, cy: number, cardW: number, cardH: number) => {
        const x = cx - cardW / 2;
        const y = cy - cardH / 2;
        const radius = 58;

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.52)';
        ctx.shadowBlur = 72;
        ctx.shadowOffsetY = 26;
        drawRoundedRect(ctx, x, y, cardW, cardH, radius);
        ctx.fillStyle = resolvedCardTint;
        ctx.fill();
        ctx.restore();

        // Soft glossy inner glass gradient highlight
        ctx.save();
        drawRoundedRect(ctx, x, y, cardW, cardH, radius);
        ctx.clip();
        const glassSheen = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
        glassSheen.addColorStop(0, 'rgba(255,255,255,0.16)');
        glassSheen.addColorStop(0.35, 'rgba(255,255,255,0.03)');
        glassSheen.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = glassSheen;
        ctx.fillRect(x, y, cardW, cardH);
        ctx.restore();

        // Crisp translucent bezel stroke
        drawRoundedRect(ctx, x, y, cardW, cardH, radius);
        ctx.strokeStyle = themeSpec.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Top mini header inside card: [Aurora transparent icon + "Aurora"] ... [•••]
        const pad = 54;
        drawAuroraTransparentIcon(ctx, x + pad + 20, y + 58, 34, 0.92, true);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '700 28px -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('Aurora', x + pad + 48, y + 67);

        // Three dots on right
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(x + cardW - pad - 24 + i * 12, y + 58, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Large rounded square artwork
        const artSize = cardW - pad * 2;
        const artX = x + pad;
        const artY = y + 104;
        const artSrc = artImg || photoImg;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 30;
        ctx.shadowOffsetY = 12;
        drawRoundedRect(ctx, artX, artY, artSize, artSize, 36);
        ctx.fillStyle = '#18191e';
        ctx.fill();
        ctx.restore();

        if (artSrc) {
          ctx.save();
          drawRoundedRect(ctx, artX, artY, artSize, artSize, 36);
          ctx.clip();
          drawCoverImage(ctx, artSrc, artX, artY, artSize, artSize);
          ctx.restore();
        }

        // Song Title + Artist + Heart
        const metaY = artY + artSize + 68;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 44px -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(title.slice(0, 24), artX, metaY, artSize - 70);

        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '500 31px -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(artist.slice(0, 32), artX, metaY + 46, artSize - 70);

        if (showHeart) {
          drawPlayerHeart(ctx, artX + artSize - 22, metaY + 12, 34, false);
        }

        // Progress Bar + Timestamps
        const barY = metaY + 96;
        drawRoundedRect(ctx, artX, barY, artSize, 10, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();

        const filledW = Math.max(16, artSize * progressRatio);
        drawRoundedRect(ctx, artX, barY, filledW, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.font = '600 23px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.textAlign = 'left';
        ctx.fillText(formatDuration(elapsedSec), artX, barY + 42);
        ctx.textAlign = 'right';
        ctx.fillText(`-${formatDuration(remainSec)}`, artX + artSize, barY + 42);

        // Transport Controls
        if (showControls) {
          drawPlayerControls(ctx, cx, barY + 108, 1.0);
        }
      };

      // Render selected template
      if (template === 'auvalysCard') {
        const footerH = showControls ? 310 : 230;
        const maxCardH = aspect === '1x1' ? H - 150 : Math.min(H - 180, showControls ? 1160 : 1060);
        const cardW = Math.min(aspect === '1x1' ? 630 : 810, maxCardH - footerH);
        const cardH = cardW + footerH;
        const centerY = aspect === '9x16' ? H / 2 - 44 : aspect === '1x1' ? H / 2 - 26 : H / 2 - 22;
        drawAuvalysCardBody(W / 2, centerY, cardW, cardH);

        // Optional lyric quote below card on 9:16
        if (aspect === '9x16' && debouncedQuote.trim()) {
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = '600 32px -apple-system, "Segoe UI", sans-serif';
          ctx.fillText(`“${activeQuote.slice(0, 44)}”`, W / 2, H - 220, W - 120);
        }
      } else if (template === 'auroraFloat') {
        // Kinetic monochrome op-art wave lines inspired by TikTok showcase + tilted 3D Aurora Glass Card!
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2.5;
        for (let row = -120; row < H + 120; row += 22) {
          ctx.beginPath();
          for (let px = 0; px <= W; px += 36) {
            const wave = Math.sin(px * 0.008 + row * 0.015) * 44 + Math.cos(row * 0.009) * 26;
            if (px === 0) ctx.moveTo(px, row + wave);
            else ctx.lineTo(px, row + wave);
          }
          ctx.stroke();
        }
        // Colored ambient bloom behind floating card
        const bloom = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 560);
        bloom.addColorStop(0, 'rgba(107,220,255,0.30)');
        bloom.addColorStop(0.55, 'rgba(157,125,255,0.18)');
        bloom.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bloom;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        ctx.save();
        ctx.translate(W / 2, H / 2 - 20);
        ctx.rotate(-0.045);
        ctx.translate(-W / 2, -(H / 2 - 20));
        const footerH = showControls ? 310 : 230;
        const maxCardH = aspect === '1x1' ? H - 210 : Math.min(H - 220, showControls ? 1080 : 980);
        const cardW = Math.min(aspect === '1x1' ? 580 : 760, maxCardH - footerH);
        const cardH = cardW + footerH;
        drawAuvalysCardBody(W / 2, H / 2 - 20, cardW, cardH);
        ctx.restore();
      } else if (template === 'fotolive') {
        if (photoImg) {
          drawCoverImage(ctx, photoImg, 0, 0, W, H);
        }
        const vig = ctx.createLinearGradient(0, 0, 0, H);
        vig.addColorStop(0, 'rgba(0,0,0,0.44)');
        vig.addColorStop(0.45, 'rgba(0,0,0,0.08)');
        vig.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        const headline = title.slice(0, 18).toUpperCase();
        let headSize = 124;
        ctx.font = `800 ${headSize}px -apple-system, "Segoe UI", sans-serif`;
        while (headSize > 64 && ctx.measureText(headline).width > W - 120) {
          headSize -= 6;
          ctx.font = `800 ${headSize}px -apple-system, "Segoe UI", sans-serif`;
        }
        ctx.fillStyle = depthCutout ? 'rgba(255,255,255,0.88)' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(headline, W / 2, H * 0.22, W - 120);

        drawRoundedRect(ctx, 84, H - 460, W - 168, 330, 46);
        ctx.fillStyle = resolvedCardTint;
        ctx.fill();
        ctx.strokeStyle = themeSpec.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, 128, H - 412, 176, 176, 28);
          ctx.clip();
          drawCoverImage(ctx, artImg, 128, H - 412, 176, 176);
          ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 42px -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(title.slice(0, 22), 332, H - 332, W - 460);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '600 30px -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(artist.slice(0, 28), 332, H - 282, W - 460);
        ctx.fillStyle = '#6bdcff';
        ctx.font = '500 28px -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(activeQuote.slice(0, 48), 128, H - 175, W - 256);
      } else if (template === 'lyricCinema') {
        const displayLines =
          lyrics?.lines?.slice(0, 4).map((l) => l.text) || [activeQuote, 'Di bawah cahaya Aurora'];
        const startY = H * 0.26;
        ctx.textAlign = 'left';
        displayLines.forEach((ln, idx) => {
          ctx.fillStyle = idx === 1 ? '#ffffff' : 'rgba(255,255,255,0.42)';
          ctx.font = idx === 1 ? '800 58px -apple-system, sans-serif' : '700 46px -apple-system, sans-serif';
          ctx.fillText(ln.slice(0, 32), 96, startY + idx * 108, W - 192);
        });

        // Bottom frosted mini pill
        drawRoundedRect(ctx, 96, H - 310, W - 192, 176, 36);
        ctx.fillStyle = resolvedCardTint;
        ctx.fill();
        ctx.strokeStyle = themeSpec.border;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, 126, H - 280, 116, 116, 22);
          ctx.clip();
          drawCoverImage(ctx, artImg, 126, H - 280, 116, 116);
          ctx.restore();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 36px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 24), 268, H - 226, W - 420);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '500 28px -apple-system, sans-serif';
        ctx.fillText(artist.slice(0, 28), 268, H - 182, W - 420);
      } else if (template === 'vinyl') {
        const cy = H * 0.43;
        const discX = W * 0.64;
        const discR = 290;
        ctx.beginPath();
        ctx.arc(discX, cy, discR, 0, Math.PI * 2);
        ctx.fillStyle = '#09090d';
        ctx.fill();
        for (let r = 125; r < discR; r += 16) {
          ctx.beginPath();
          ctx.arc(discX, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(discX, cy, 92, 0, Math.PI * 2);
        ctx.fillStyle = '#6bdcff';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(discX, cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#09090d';
        ctx.fill();

        const sleeveSize = 540;
        const sx = 120;
        const sy = cy - sleeveSize / 2;
        ctx.save();
        drawRoundedRect(ctx, sx, sy, sleeveSize, sleeveSize, 26);
        ctx.clip();
        if (artImg) drawCoverImage(ctx, artImg, sx, sy, sleeveSize, sleeveSize);
        else {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(sx, sy, sleeveSize, sleeveSize);
        }
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 56px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 26), W / 2, H * 0.78, W - 120);
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '600 34px -apple-system, sans-serif';
        ctx.fillText(artist.slice(0, 32), W / 2, H * 0.83, W - 120);
        ctx.fillStyle = '#6bdcff';
        ctx.font = '500 28px -apple-system, sans-serif';
        ctx.fillText(activeQuote.slice(0, 48), W / 2, H * 0.885, W - 120);
      } else if (template === 'cassette') {
        const cw = 840;
        const ch = 530;
        const cx = (W - cw) / 2;
        const cy = H * 0.44 - ch / 2;
        drawRoundedRect(ctx, cx, cy, cw, ch, 38);
        ctx.fillStyle = resolvedCardTint;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Top paper label strip
        drawRoundedRect(ctx, cx + 52, cy + 44, cw - 104, 155, 18);
        ctx.fillStyle = '#f5f2ea';
        ctx.fill();
        ctx.fillStyle = '#14151a';
        ctx.textAlign = 'left';
        ctx.font = '800 40px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 24), cx + 82, cy + 114, cw - 164);
        ctx.fillStyle = '#52525b';
        ctx.font = '600 28px "JetBrains Mono", monospace';
        ctx.fillText(`SIDE A  •  ${artist.slice(0, 24)}`, cx + 82, cy + 162, cw - 164);

        // Tape reels window
        drawRoundedRect(ctx, cx + 120, cy + 238, cw - 240, 175, 24);
        ctx.fillStyle = 'rgba(6,8,12,0.78)';
        ctx.fill();
        for (const rx of [cx + 270, cx + cw - 270]) {
          ctx.beginPath();
          ctx.arc(rx, cy + 325, 62, 0, Math.PI * 2);
          ctx.fillStyle = '#212229';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(rx, cy + 325, 22, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }

        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '600 32px -apple-system, sans-serif';
        ctx.fillText(activeQuote.slice(0, 44), W / 2, cy + ch + 110, W - 120);
      } else if (template === 'polaroid') {
        const cardW = 760;
        const cardH = Math.min(H - 180, 960);
        const cx = (W - cardW) / 2;
        const cy = (H - cardH) / 2 - 20;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-0.03);
        ctx.translate(-W / 2, -H / 2);
        ctx.fillStyle = '#f8f6f2';
        drawRoundedRect(ctx, cx, cy, cardW, cardH, 16);
        ctx.fill();
        const frameSrc = photoImg || artImg;
        const photoSize = cardW - 88;
        if (frameSrc) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cx + 44, cy + 44, photoSize, Math.min(photoSize, cardH - 250));
          ctx.clip();
          drawCoverImage(ctx, frameSrc, cx + 44, cy + 44, photoSize, Math.min(photoSize, cardH - 250));
          ctx.restore();
        }
        const textBase = cy + Math.min(photoSize, cardH - 250) + 102;
        ctx.fillStyle = '#18181b';
        ctx.textAlign = 'left';
        ctx.font = '800 42px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 24), cx + 48, textBase, cardW - 96);
        ctx.fillStyle = '#52525b';
        ctx.font = '600 28px -apple-system, sans-serif';
        ctx.fillText(`${artist}  •  ${durText}`, cx + 48, textBase + 48, cardW - 96);
        ctx.fillStyle = '#0f766e';
        ctx.font = 'italic 26px Georgia, serif';
        ctx.fillText(activeQuote.slice(0, 42), cx + 48, textBase + 98, cardW - 96);
        ctx.restore();
      } else if (template === 'receipt') {
        const rx = 160;
        const rw = W - 320;
        const ry = 120;
        const rh = H - 240;
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.fillStyle = '#171717';
        ctx.textAlign = 'center';
        ctx.font = '700 44px "JetBrains Mono", monospace';
        ctx.fillText('AURORA RECEIPT', W / 2, ry + 100);
        ctx.font = '500 24px "JetBrains Mono", monospace';
        ctx.fillText('ORDER #AUR-110  •  AD-FREE', W / 2, ry + 152);
        ctx.fillText('------------------------------', W / 2, ry + 200);

        ctx.textAlign = 'left';
        ctx.font = '700 32px "JetBrains Mono", monospace';
        ctx.fillText(`01  ${title.slice(0, 22)}`, rx + 52, ry + 280);
        ctx.font = '500 24px "JetBrains Mono", monospace';
        ctx.fillText(`    ARTIST : ${artist.slice(0, 22)}`, rx + 52, ry + 332);
        ctx.fillText(`    LENGTH : ${durText}`, rx + 52, ry + 378);
        ctx.fillText(`    QUALITY: LOSSLESS DSP`, rx + 52, ry + 424);

        ctx.textAlign = 'center';
        ctx.fillText('------------------------------', W / 2, ry + 492);
        ctx.font = '600 26px "JetBrains Mono", monospace';
        ctx.fillText(activeQuote.slice(0, 36), W / 2, ry + 560, rw - 80);
        for (let i = 0; i < 40; i++) {
          const bw = i % 3 === 0 ? 10 : 5;
          ctx.fillRect(rx + 120 + i * 13, ry + rh - 200, bw, 96);
        }
      } else if (template === 'cdjewel') {
        const size = Math.min(680, H - 380);
        const x = (W - size) / 2;
        const y = H * 0.16;
        drawRoundedRect(ctx, x - 36, y - 16, size + 52, size + 32, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x - 36, y - 16, 48, size + 32);
        if (artImg) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 12, y, size, size);
          ctx.clip();
          drawCoverImage(ctx, artImg, x + 12, y, size, size);
          ctx.restore();
        }
        const glare = ctx.createLinearGradient(x, y, x + size, y + size);
        glare.addColorStop(0, 'rgba(255,255,255,0.28)');
        glare.addColorStop(0.35, 'rgba(255,255,255,0.02)');
        glare.addColorStop(0.6, 'rgba(107,220,255,0.16)');
        glare.addColorStop(1, 'rgba(255,255,255,0.18)');
        ctx.fillStyle = glare;
        ctx.fillRect(x + 12, y, size, size);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 50px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 26), W / 2, y + size + 106, W - 120);
        ctx.fillStyle = '#6bdcff';
        ctx.font = '600 28px "JetBrains Mono", monospace';
        ctx.fillText(`${artist.toUpperCase()} // COMPACT DISC`, W / 2, y + size + 160, W - 120);
      } else if (template === 'magazine') {
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '900 128px Georgia, serif';
        ctx.fillText('AURORA', W / 2, 190);
        ctx.font = '600 25px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('ISSUE 11  •  MUSIC & CULTURE  •  EDITION 2026', W / 2, 240);

        const imgSrc = photoImg || artImg;
        if (imgSrc) {
          ctx.save();
          drawRoundedRect(ctx, 110, 290, W - 220, Math.max(360, H - 620), 14);
          ctx.clip();
          drawCoverImage(ctx, imgSrc, 110, 290, W - 220, Math.max(360, H - 620));
          ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 56px Georgia, serif';
        ctx.fillText(title.slice(0, 24), 110, H - 230, W - 220);
        ctx.fillStyle = '#6bdcff';
        ctx.font = '600 32px -apple-system, sans-serif';
        ctx.fillText(artist, 110, H - 175, W - 220);
      } else if (template === 'lockscreen') {
        const isSquare = aspect === '1x1';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '600 30px -apple-system, sans-serif';
        ctx.fillText('Senin, 8 Desember', W / 2, isSquare ? 110 : 165);
        ctx.font = `800 ${isSquare ? 118 : 168}px -apple-system, sans-serif`;
        ctx.fillText('21:08', W / 2, isSquare ? 225 : 325);

        const coverTop = isSquare ? 260 : 375;
        const cardTop = H - 365;
        const coverSz = Math.min(540, Math.max(220, cardTop - coverTop - 44));
        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, (W - coverSz) / 2, coverTop, coverSz, coverSz, 38);
          ctx.clip();
          drawCoverImage(ctx, artImg, (W - coverSz) / 2, coverTop, coverSz, coverSz);
          ctx.restore();
        }

        drawRoundedRect(ctx, 96, cardTop, W - 192, 220, 44);
        ctx.fillStyle = resolvedCardTint;
        ctx.fill();
        ctx.strokeStyle = themeSpec.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 42px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 26), 148, cardTop + 82, W - 300);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '600 30px -apple-system, sans-serif';
        ctx.fillText(artist, 148, cardTop + 130, W - 300);
        drawRoundedRect(ctx, 148, cardTop + 168, W - 296, 10, 5);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
        drawRoundedRect(ctx, 148, cardTop + 168, (W - 296) * progressRatio, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else {
        // Neon Aura
        const glow = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.42, 520);
        glow.addColorStop(0, 'rgba(107, 220, 255, 0.48)');
        glow.addColorStop(0.55, 'rgba(157, 125, 255, 0.28)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        const artSz = Math.min(640, H - 400);
        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, (W - artSz) / 2, H * 0.16, artSz, artSz, 42);
          ctx.clip();
          drawCoverImage(ctx, artImg, (W - artSz) / 2, H * 0.16, artSz, artSz);
          ctx.restore();
          ctx.strokeStyle = 'rgba(107, 220, 255, 0.65)';
          ctx.lineWidth = 4;
          drawRoundedRect(ctx, (W - artSz) / 2, H * 0.16, artSz, artSz, 42);
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 54px -apple-system, sans-serif';
        ctx.fillText(title.slice(0, 24), W / 2, H * 0.74, W - 120);
        ctx.fillStyle = '#6bdcff';
        ctx.font = '600 32px -apple-system, sans-serif';
        ctx.fillText(artist, W / 2, H * 0.79, W - 120);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = '500 28px -apple-system, sans-serif';
        ctx.fillText(activeQuote.slice(0, 46), W / 2, H * 0.855, W - 120);
      }

      // Official Transparent-Background Aurora App Icon Watermark at Bottom-Right-Center (kanan tengah bawah)!
      if (showWatermark) {
        const wmSize = aspect === '1x1' ? 76 : 92;
        const wmX = aspect === '1x1' ? W - 96 : W - 126;
        const wmY = aspect === '1x1' ? H - 64 : H - 96;
        drawAuroraTransparentIcon(ctx, wmX, wmY, wmSize, 0.90, false);
      }
      ctx.restore();
    };

    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [
    track,
    lyrics,
    template,
    aspect,
    cardTheme,
    customPhoto,
    bgBlur,
    customTitle,
    customArtist,
    progressRatio,
    showControls,
    showHeart,
    showWatermark,
    depthCutout,
    activeQuote,
    debouncedQuote,
  ]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setExportStatus('Ukuran foto maksimal 20 MB.');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    setCustomPhoto(objUrl);
  };

  const handleSavePNG = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const filename = `Aurora-${(customTitle || track?.title || 'Poster').replace(/[^a-zA-Z0-9_-]/g, '_')}-${template}`;
      if (window.auroraAPI) {
        const res = await window.auroraAPI.poster.savePNG(dataUrl, filename);
        if (res.saved) setExportStatus(`PNG HD tersimpan ke: ${res.filePath}`);
        else if (res.error) setExportStatus(`Gagal menyimpan PNG: ${res.error}`);
      } else {
        const link = document.createElement('a');
        link.download = `${filename}.png`;
        link.href = dataUrl;
        link.click();
        setExportStatus('PNG HD berhasil diunduh.');
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Gagal menyimpan poster PNG.');
    }
  };

  const handleExportMP4 = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !track) return;
    if (!window.auroraAPI) {
      setExportStatus('Ekspor Video MP4 + Musik tersedia di aplikasi desktop Aurora.');
      return;
    }
    setIsExportingMP4(true);
    setExportStatus('Merender Video 1080p MP4 + potongan audio lagu (FFmpeg)...');
    try {
      const res = await window.auroraAPI.poster.exportMP4({
        pngDataUrl: canvas.toDataURL('image/png'),
        trackId: track.id,
        trackTitle: customTitle.trim() || track.title,
        clipStartSeconds: clipStart,
        clipDurationSeconds: clipDuration,
        aspect,
      });
      if (res.saved) {
        setExportStatus(`Video MP4 + Musik berhasil diekspor: ${res.filePath}`);
      } else if (res.error) {
        setExportStatus(`Gagal ekspor MP4: ${res.error}`);
      } else {
        setExportStatus('Ekspor dibatalkan.');
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Gagal mengekspor MP4.');
    } finally {
      setIsExportingMP4(false);
    }
  };

  const maxClipStart = Math.max(0, Math.floor((track?.durationSeconds || 180) - clipDuration));

  return (
    <div className="px-7 py-4 space-y-4 pb-10 max-w-[1100px]">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kamu</span>
          </button>
          <h1 className="text-[24px] font-bold tracking-tight text-white">
            Poster &amp; Story Studio
          </h1>
        </div>
        <span className="text-[12px] font-mono-num text-white/45">
          1080 × {aspect === '9x16' ? '1920' : aspect === '4x5' ? '1350' : '1080'} px
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[296px_1fr] gap-5 items-start">
        {/* Live Canvas Preview */}
        <div className="flex flex-col items-center gap-2.5 p-3.5 rounded-[18px] ios-card">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[260px] rounded-[14px] border border-white/[0.08] bg-black"
            style={{
              aspectRatio: aspect === '9x16' ? '9 / 16' : aspect === '4x5' ? '4 / 5' : '1 / 1',
            }}
          />
          <span className="text-[11px] font-mono-num text-white/45">
            Watermark Ikon Aurora • Transparan
          </span>
        </div>

        {/* Studio Controls */}
        <div className="space-y-4 p-4 rounded-[18px] ios-card">
          {/* 12 Templates Grid */}
          <div className="space-y-2">
            <div className="text-[12.5px] font-semibold text-white/60">
              12 Template Poster (Auvalys &amp; Aurora Originals)
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {TEMPLATES.map((t) => {
                const active = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`aurora-press px-2.5 py-2 rounded-[11px] text-left transition-colors ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-[#212229] text-white/80 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    <div className="text-[12.5px] font-bold leading-tight truncate">{t.label}</div>
                    <div className={`text-[10.5px] mt-0.5 ${active ? 'text-black/60' : 'text-white/45'}`}>
                      {t.tag}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card Tint + Aspect Ratio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-2">
              <div className="text-[12px] font-semibold text-white/60">Warna Kartu</div>
              <div className="flex flex-wrap gap-1.5">
                {CARD_THEMES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCardTheme(c.id)}
                    className={`aurora-press px-2.5 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 ${
                      cardTheme === c.id
                        ? 'bg-white text-black'
                        : 'bg-[#212229] text-white/75 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25"
                      style={{ background: c.swatch }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-semibold text-white/60">Rasio &amp; Foto Latar</div>
              <div className="flex items-center gap-1.5">
                {(['9x16', '4x5', '1x1'] as PosterAspectId[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAspect(a)}
                    className={`aurora-press px-3 py-1.5 rounded-full text-[12px] font-semibold ${
                      aspect === a
                        ? 'bg-white text-black'
                        : 'bg-[#212229] text-white/75 hover:text-white'
                    }`}
                  >
                    {a === '9x16' ? '9:16' : a === '4x5' ? '4:5' : '1:1'}
                  </button>
                ))}
                <label className="aurora-press flex-1 py-1.5 px-3 rounded-full bg-[#212229] hover:bg-white/[0.14] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-white/80" />
                  <span>{customPhoto ? 'Ganti' : 'Foto'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {customPhoto && (
                  <button
                    type="button"
                    onClick={() => setCustomPhoto(null)}
                    className="aurora-press px-2.5 py-1.5 rounded-full bg-[#212229] text-[11.5px] text-white/65 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Editable Title / Artist / Quote */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={track?.title || 'Judul lagu kustom'}
              className="h-9 px-3 rounded-[11px] bg-[#212229] border border-white/[0.08] focus:border-white/25 text-[12.5px] text-white placeholder:text-white/35 outline-none"
            />
            <input
              type="text"
              value={customArtist}
              onChange={(e) => setCustomArtist(e.target.value)}
              placeholder={track?.artist || 'Artis kustom'}
              className="h-9 px-3 rounded-[11px] bg-[#212229] border border-white/[0.08] focus:border-white/25 text-[12.5px] text-white placeholder:text-white/35 outline-none"
            />
            <input
              type="text"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="Kutipan lirik (opsional)"
              className="h-9 px-3 rounded-[11px] bg-[#212229] border border-white/[0.08] focus:border-white/25 text-[12.5px] text-white placeholder:text-white/35 outline-none"
            />
          </div>

          {/* Sliders: Background Blur + Progress Bar Position + Element Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[14px] bg-[#212229]">
            <div className="space-y-1">
              <div className="flex justify-between text-[11.5px] text-white/60">
                <span>Blur Latar</span>
                <span className="font-mono-num text-white/85">{bgBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                value={bgBlur}
                onChange={(e) => setBgBlur(parseInt(e.target.value, 10))}
                className="aurora-slider w-full"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11.5px] text-white/60">
                <span>Posisi Garis Lagu</span>
                <span className="font-mono-num text-white/85">{Math.round(progressRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={Math.round(progressRatio * 100)}
                onChange={(e) => setProgressRatio(parseInt(e.target.value, 10) / 100)}
                className="aurora-slider w-full"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['Kontrol Player', showControls, setShowControls],
                ['Ikon Hati', showHeart, setShowHeart],
                ['Watermark Ikon', showWatermark, setShowWatermark],
                ['Depth Cutout', depthCutout, setDepthCutout],
              ] as Array<[string, boolean, React.Dispatch<React.SetStateAction<boolean>>]>
            ).map(([label, enabled, setter]) => (
              <button
                key={label}
                type="button"
                onClick={() => setter((v) => !v)}
                className={`aurora-press px-3 py-1 rounded-full text-[11.5px] font-semibold border ${
                  enabled
                    ? 'bg-white text-black border-white'
                    : 'bg-[#212229] text-white/65 border-white/[0.08] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* MP4 Audio Clip Trimmer */}
          <div className="p-3 rounded-[14px] bg-[#212229] space-y-2">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-white">Potongan Audio Video MP4</span>
              <span className="font-mono-num text-[11.5px] text-white/70">
                Mulai {formatDuration(clipStart)} · {clipDuration} dtk
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="range"
                min={0}
                max={Math.max(1, maxClipStart)}
                value={Math.min(clipStart, Math.max(1, maxClipStart))}
                onChange={(e) => setClipStart(parseInt(e.target.value, 10))}
                className="aurora-slider w-full"
                aria-label="Detik mulai klip video"
              />
              <input
                type="range"
                min={10}
                max={15}
                value={clipDuration}
                onChange={(e) => setClipDuration(parseInt(e.target.value, 10))}
                className="aurora-slider w-full"
                aria-label="Durasi klip video"
              />
            </div>
          </div>

          {/* Export Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleSavePNG()}
              className="aurora-press py-2.5 px-4 rounded-full bg-[#212229] hover:bg-white/[0.14] text-[13px] font-semibold text-white flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 text-white/80" />
              <span>Simpan PNG 1080p</span>
            </button>

            <button
              type="button"
              disabled={!track || isExportingMP4}
              onClick={() => void handleExportMP4()}
              className="aurora-press py-2.5 px-4 rounded-full bg-white hover:bg-white/90 text-black text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {isExportingMP4 ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Film className="w-4 h-4" />
              )}
              <span>Ekspor Video MP4 + Musik</span>
            </button>
          </div>

          {exportStatus && (
            <div className="p-2.5 rounded-[12px] bg-[#212229] border border-white/[0.08] text-[12px] text-white/85 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#47ebad]" />
              <span className="break-all">{exportStatus}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
