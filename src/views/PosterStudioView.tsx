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
  { id: 'fotolive', label: 'Fotolive', tag: 'Viral TT' },
  { id: 'vinyl', label: 'Vinyl', tag: 'Piringan' },
  { id: 'polaroid', label: 'Polaroid', tag: 'Retro' },
  { id: 'receipt', label: 'Struk', tag: 'Receiptify' },
  { id: 'cdjewel', label: 'CD Y2K', tag: '2000s' },
  { id: 'magazine', label: 'Magazine', tag: 'Editorial' },
  { id: 'lockscreen', label: 'Lockscreen 26', tag: 'iOS 26' },
  { id: 'neon', label: 'Neon', tag: 'Aura' },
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

export const PosterStudioView: React.FC<PosterStudioViewProps> = ({
  track,
  lyrics,
  currentTime,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<PosterTemplateId>('fotolive');
  const [aspect, setAspect] = useState<PosterAspectId>('9x16');
  const [customPhoto, setCustomPhoto] = useState<string | null>(null);
  const [depthCutout, setDepthCutout] = useState(true);
  const [quote, setQuote] = useState('');
  const [debouncedQuote, setDebouncedQuote] = useState('');
  const [clipStart, setClipStart] = useState(Math.floor(currentTime));
  const [clipDuration, setClipDuration] = useState(12);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExportingMP4, setIsExportingMP4] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuote(quote), 120);
    return () => window.clearTimeout(t);
  }, [quote]);

  useEffect(() => {
    const maxStart = Math.max(0, Math.floor((track?.durationSeconds || 180) - 15));
    setClipStart(Math.min(maxStart, Math.max(0, Math.floor(currentTime))));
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
      const H = aspect === '9x16' ? 1920 : 1350;
      canvas.width = W;
      canvas.height = H;

      const artUrl = track ? upgradeArtworkURL(track.thumbnailURL, track.id) : '';
      const [artImg, photoImg] = await Promise.all([
        loadImage(artUrl),
        customPhoto ? loadImage(customPhoto) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const title = track?.title || 'Teh Hijau';
      const artist = track?.artist || 'Tulus';
      const durText = formatDuration(track?.durationSeconds || 240);

      // Base background per template
      ctx.save();
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      if (template === 'receipt') {
        bgGrad.addColorStop(0, '#f4efe6');
        bgGrad.addColorStop(1, '#e6dfd3');
      } else if (template === 'polaroid') {
        bgGrad.addColorStop(0, '#18141c');
        bgGrad.addColorStop(1, '#09090d');
      } else if (template === 'neon') {
        bgGrad.addColorStop(0, '#070812');
        bgGrad.addColorStop(0.5, '#131634');
        bgGrad.addColorStop(1, '#06151c');
      } else {
        bgGrad.addColorStop(0, '#0c101b');
        bgGrad.addColorStop(0.5, '#121829');
        bgGrad.addColorStop(1, '#05060a');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const bgSource = photoImg || artImg;
      if (bgSource && template !== 'receipt') {
        ctx.save();
        ctx.filter = template === 'fotolive' || template === 'lockscreen' ? 'blur(18px) brightness(0.62)' : 'blur(42px) brightness(0.45)';
        const scale = Math.max(W / bgSource.width, H / bgSource.height);
        const dw = bgSource.width * scale;
        const dh = bgSource.height * scale;
        ctx.drawImage(bgSource, (W - dw) / 2, (H - dh) / 2, dw, dh);
        ctx.restore();
      }

      // Template-specific layouts (all 8 Auvalys TikTok templates)
      if (template === 'fotolive') {
        if (photoImg) {
          const scale = Math.max(W / photoImg.width, H / photoImg.height);
          const dw = photoImg.width * scale;
          const dh = photoImg.height * scale;
          ctx.drawImage(photoImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
        }
        // Subtle editorial vignette
        const vig = ctx.createLinearGradient(0, 0, 0, H);
        vig.addColorStop(0, 'rgba(0,0,0,0.42)');
        vig.addColorStop(0.45, 'rgba(0,0,0,0.08)');
        vig.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        // Giant Depth Typography behind/over subject (auto-fit so it never clips horizontally)
        const headline = title.slice(0, 18).toUpperCase();
        let headSize = 124;
        ctx.font = `800 ${headSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        while (headSize > 64 && ctx.measureText(headline).width > W - 120) {
          headSize -= 6;
          ctx.font = `800 ${headSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        }
        ctx.fillStyle = depthCutout ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.96)';
        ctx.textAlign = 'center';
        ctx.fillText(headline, W / 2, H * 0.22, W - 120);

        // Glass music widget pill at bottom
        drawRoundedRect(ctx, 84, H - 460, W - 168, 340, 48);
        ctx.fillStyle = 'rgba(14, 17, 28, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 3;
        ctx.stroke();

        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, 128, H - 412, 180, 180, 28);
          ctx.clip();
          ctx.drawImage(artImg, 128, H - 412, 180, 180);
          ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 22), 336, H - 332);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(artist.slice(0, 28), 336, H - 280);
        ctx.fillStyle = '#6ef3c5';
        ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(activeQuote.slice(0, 46), 128, H - 170);
      } else if (template === 'vinyl') {
        // Spinning Vinyl disc peeking out from sleeve
        const cy = H * 0.43;
        const discX = W * 0.63;
        const discR = 310;
        ctx.beginPath();
        ctx.arc(discX, cy, discR, 0, Math.PI * 2);
        ctx.fillStyle = '#09090d';
        ctx.fill();
        for (let r = 130; r < discR; r += 16) {
          ctx.beginPath();
          ctx.arc(discX, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(discX, cy, 96, 0, Math.PI * 2);
        ctx.fillStyle = '#5ce1e6';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(discX, cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#09090d';
        ctx.fill();

        // Album sleeve
        const sleeveSize = 560;
        const sx = 120;
        const sy = cy - sleeveSize / 2;
        ctx.save();
        drawRoundedRect(ctx, sx, sy, sleeveSize, sleeveSize, 24);
        ctx.clip();
        if (artImg) ctx.drawImage(artImg, sx, sy, sleeveSize, sleeveSize);
        else {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(sx, sy, sleeveSize, sleeveSize);
        }
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 26), W / 2, H * 0.78);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(artist.slice(0, 32), W / 2, H * 0.825);
        ctx.fillStyle = '#6ef3c5';
        ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(activeQuote.slice(0, 48), W / 2, H * 0.88);
      } else if (template === 'polaroid') {
        const cardW = 780;
        const cardH = 980;
        const cx = (W - cardW) / 2;
        const cy = (H - cardH) / 2 - 40;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-0.03);
        ctx.translate(-W / 2, -H / 2);
        ctx.fillStyle = '#f8f6f2';
        drawRoundedRect(ctx, cx, cy, cardW, cardH, 16);
        ctx.fill();
        const frameSrc = photoImg || artImg;
        if (frameSrc) {
          ctx.drawImage(frameSrc, cx + 44, cy + 44, cardW - 88, cardW - 88);
        }
        ctx.fillStyle = '#18181b';
        ctx.textAlign = 'left';
        ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 24), cx + 48, cy + cardW + 34);
        ctx.fillStyle = '#52525b';
        ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${artist}  •  ${durText}`, cx + 48, cy + cardW + 86);
        ctx.fillStyle = '#0f766e';
        ctx.font = 'italic 28px Georgia, serif';
        ctx.fillText(activeQuote.slice(0, 42), cx + 48, cy + cardW + 144);
        ctx.restore();
      } else if (template === 'receipt') {
        const rx = 160;
        const rw = W - 320;
        const ry = 180;
        const rh = H - 360;
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.fillStyle = '#171717';
        ctx.textAlign = 'center';
        ctx.font = '700 48px "JetBrains Mono", monospace';
        ctx.fillText('AURORA MUSIC RECEIPT', W / 2, ry + 110);
        ctx.font = '500 26px "JetBrains Mono", monospace';
        ctx.fillText('ORDER #AUR-101  •  AD-FREE', W / 2, ry + 165);
        ctx.fillText('--------------------------------', W / 2, ry + 220);

        ctx.textAlign = 'left';
        ctx.font = '700 34px "JetBrains Mono", monospace';
        ctx.fillText(`01  ${title.slice(0, 22)}`, rx + 56, ry + 310);
        ctx.font = '500 26px "JetBrains Mono", monospace';
        ctx.fillText(`    ARTIST : ${artist.slice(0, 22)}`, rx + 56, ry + 365);
        ctx.fillText(`    LENGTH : ${durText}`, rx + 56, ry + 415);
        ctx.fillText(`    QUALITY: AAC LOSSLESS`, rx + 56, ry + 465);

        ctx.textAlign = 'center';
        ctx.fillText('--------------------------------', W / 2, ry + 545);
        ctx.font = '600 28px "JetBrains Mono", monospace';
        ctx.fillText(activeQuote.slice(0, 38), W / 2, ry + 630);
        // Barcode bars
        for (let i = 0; i < 42; i++) {
          const bw = i % 3 === 0 ? 10 : 5;
          ctx.fillRect(rx + 120 + i * 13, ry + rh - 220, bw, 110);
        }
        ctx.font = '500 22px "JetBrains Mono", monospace';
        ctx.fillText('THANK YOU FOR LISTENING ON AURORA', W / 2, ry + rh - 65);
      } else if (template === 'cdjewel') {
        const size = 720;
        const x = (W - size) / 2;
        const y = H * 0.22;
        drawRoundedRect(ctx, x - 36, y - 16, size + 52, size + 32, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Left plastic jewel hinge spine
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x - 36, y - 16, 48, size + 32);

        if (artImg) {
          ctx.drawImage(artImg, x + 12, y, size, size);
        }
        // Y2K diagonal plastic glare
        const glare = ctx.createLinearGradient(x, y, x + size, y + size);
        glare.addColorStop(0, 'rgba(255,255,255,0.28)');
        glare.addColorStop(0.35, 'rgba(255,255,255,0.02)');
        glare.addColorStop(0.6, 'rgba(92,225,230,0.16)');
        glare.addColorStop(1, 'rgba(255,255,255,0.18)');
        ctx.fillStyle = glare;
        ctx.fillRect(x + 12, y, size, size);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 26), W / 2, y + size + 120);
        ctx.fillStyle = '#5ce1e6';
        ctx.font = '600 32px "JetBrains Mono", monospace';
        ctx.fillText(`${artist.toUpperCase()} // COMPACT DISC`, W / 2, y + size + 180);
      } else if (template === 'magazine') {
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '900 138px Georgia, serif';
        ctx.fillText('AURORA', W / 2, 220);
        ctx.font = '600 28px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText('ISSUE 01  •  MUSIC & CULTURE  •  EDITION 2026', W / 2, 275);

        const imgSrc = photoImg || artImg;
        if (imgSrc) {
          ctx.save();
          drawRoundedRect(ctx, 110, 330, W - 220, H - 720, 12);
          ctx.clip();
          const sc = Math.max((W - 220) / imgSrc.width, (H - 720) / imgSrc.height);
          ctx.drawImage(
            imgSrc,
            W / 2 - (imgSrc.width * sc) / 2,
            330 + (H - 720 - imgSrc.height * sc) / 2,
            imgSrc.width * sc,
            imgSrc.height * sc
          );
          ctx.restore();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 62px Georgia, serif';
        ctx.fillText(title.slice(0, 22), 110, H - 260);
        ctx.fillStyle = '#6ef3c5';
        ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(artist, 110, H - 200);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = 'italic 30px Georgia, serif';
        ctx.fillText(activeQuote.slice(0, 48), 110, H - 130);
      } else if (template === 'lockscreen') {
        // iOS 26 Lockscreen clock + Liquid Glass music card
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Senin, 8 Desember', W / 2, 240);
        ctx.font = '800 198px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('21:08', W / 2, 430);

        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, 210, 520, 660, 660, 48);
          ctx.clip();
          ctx.drawImage(artImg, 210, 520, 660, 660);
          ctx.restore();
        }

        drawRoundedRect(ctx, 96, H - 420, W - 192, 260, 48);
        ctx.fillStyle = 'rgba(18, 22, 34, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 26), 148, H - 325);
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(artist, 148, H - 275);
        // Progress line
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        drawRoundedRect(ctx, 148, H - 224, W - 296, 12, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, 148, H - 224, (W - 296) * 0.42, 12, 6);
        ctx.fill();
      } else {
        // Neon Aura
        const glow = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.42, 520);
        glow.addColorStop(0, 'rgba(92, 225, 230, 0.48)');
        glow.addColorStop(0.55, 'rgba(140, 123, 255, 0.25)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        if (artImg) {
          ctx.save();
          drawRoundedRect(ctx, 190, H * 0.19, 700, 700, 44);
          ctx.clip();
          ctx.drawImage(artImg, 190, H * 0.19, 700, 700);
          ctx.restore();
          ctx.strokeStyle = 'rgba(110, 243, 197, 0.65)';
          ctx.lineWidth = 5;
          drawRoundedRect(ctx, 190, H * 0.19, 700, 700, 44);
          ctx.stroke();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(title.slice(0, 24), W / 2, H * 0.72);
        ctx.fillStyle = '#5ce1e6';
        ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(artist, W / 2, H * 0.77);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(activeQuote.slice(0, 46), W / 2, H * 0.84);
      }

      // Subtle watermark
      ctx.textAlign = 'center';
      ctx.fillStyle = template === 'receipt' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.42)';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText('AURORA MUSIC • v1.0.1', W / 2, H - 42);
      ctx.restore();
    };

    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [track, template, aspect, customPhoto, depthCutout, activeQuote]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      const filename = `Aurora-${(track?.title || 'Poster').replace(/[^a-zA-Z0-9_-]/g, '_')}-${template}`;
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
      setExportStatus('Ekspor Video MP4 + Musik tersedia di aplikasi desktop Aurora-Windows.');
      return;
    }
    setIsExportingMP4(true);
    setExportStatus('Merender Video 1080p MP4 + potongan audio lagu (FFmpeg)...');
    try {
      const res = await window.auroraAPI.poster.exportMP4({
        pngDataUrl: canvas.toDataURL('image/png'),
        trackId: track.id,
        trackTitle: track.title,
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

  return (
    <div className="px-7 py-4 space-y-4 pb-10 max-w-[1040px]">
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
          1080 × {aspect === '9x16' ? '1920' : '1350'} px
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[296px_1fr] gap-5 items-start">
        {/* Live Canvas Preview */}
        <div className="flex flex-col items-center gap-2.5 p-3.5 rounded-[18px] ios-card">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[260px] rounded-[14px] border border-white/[0.08] bg-black"
            style={{ aspectRatio: aspect === '9x16' ? '9 / 16' : '4 / 5' }}
          />
          <span className="text-[11px] font-mono-num text-white/45">
            Pratinjau langsung
          </span>
        </div>

        {/* Studio Controls */}
        <div className="space-y-4 p-4 rounded-[18px] ios-card">
          {/* 8 Templates Grid */}
          <div className="space-y-2.5">
            <div className="text-[12.5px] font-semibold text-white/60">
              Template Poster
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TEMPLATES.map((t) => {
                const active = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`aurora-press px-3 py-2.5 rounded-[12px] text-left transition-colors ${
                      active
                        ? 'bg-white text-black'
                        : 'bg-[#212229] text-white/80 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    <div className="text-[13px] font-bold leading-tight">{t.label}</div>
                    <div className={`text-[11px] mt-0.5 ${active ? 'text-black/60' : 'text-white/45'}`}>
                      {t.tag}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio + Custom Photo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-[12.5px] font-semibold text-white/60">Rasio Kanvas</div>
              <div className="grid grid-cols-2 gap-2">
                {(['9x16', '4x5'] as PosterAspectId[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAspect(a)}
                    className={`aurora-press py-2 rounded-full text-[12.5px] font-semibold ${
                      aspect === a
                        ? 'bg-white text-black'
                        : 'bg-[#212229] text-white/75 hover:text-white'
                    }`}
                  >
                    {a === '9x16' ? '9:16 Story' : '4:5 Feed'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12.5px] font-semibold text-white/60">Foto Latar</div>
              <div className="flex items-center gap-2">
                <label className="aurora-press flex-1 py-2 px-3 rounded-full bg-[#212229] hover:bg-white/[0.14] text-[12.5px] font-semibold text-white flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-white/80" />
                  <span>{customPhoto ? 'Ganti Foto' : 'Upload Foto'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {customPhoto && (
                  <button
                    type="button"
                    onClick={() => setCustomPhoto(null)}
                    className="aurora-press px-3.5 py-2 rounded-full bg-[#212229] hover:bg-white/[0.14] text-[12.5px] text-white/70 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Lyrics Quote */}
          <div className="space-y-2">
            <div className="text-[12.5px] font-semibold text-white/60">Kutipan Lirik</div>
            <input
              type="text"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder={defaultQuote}
              className="w-full h-10 px-3.5 rounded-[12px] bg-[#212229] border border-white/[0.08] focus:border-white/25 text-[13px] text-white placeholder:text-white/35 outline-none"
            />
          </div>

          {/* Depth Cutout Toggle (Apple Switch) */}
          <div className="flex items-center justify-between py-1">
            <div>
              <div className="text-[13.5px] font-semibold text-white">Depth Cutout Typography</div>
              <div className="text-[12px] text-white/50">Teks judul berlapis untuk template Fotolive</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={depthCutout}
              onClick={() => setDepthCutout((prev) => !prev)}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                depthCutout ? 'bg-[#6bdcff]' : 'bg-white/20'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  depthCutout ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* MP4 Audio Clip Trimmer */}
          <div className="p-4 rounded-[14px] bg-[#212229] space-y-3">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-white">Potongan Audio Video MP4</span>
              <span className="font-mono-num text-[12px] text-white/70">
                Mulai {formatDuration(clipStart)} · {clipDuration} dtk
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-[11.5px] text-white/50">Mulai Detik</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(15, Math.floor((track?.durationSeconds || 180) - 15))}
                  value={clipStart}
                  onChange={(e) => setClipStart(parseInt(e.target.value, 10))}
                  className="aurora-slider w-full"
                />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11.5px] text-white/50">Durasi Klip (10–15 dtk)</span>
                <input
                  type="range"
                  min={10}
                  max={15}
                  value={clipDuration}
                  onChange={(e) => setClipDuration(parseInt(e.target.value, 10))}
                  className="aurora-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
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
            <div className="p-3 rounded-[12px] bg-[#212229] border border-white/[0.08] text-[12.5px] text-white/85 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#47ebad]" />
              <span className="break-all">{exportStatus}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
