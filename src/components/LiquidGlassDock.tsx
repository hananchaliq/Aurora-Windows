import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Sparkles,
  Repeat,
  Repeat1,
  Heart,
  Volume2,
  VolumeX,
  Maximize2,
  PanelRight,
  Captions,
  Image as ImageIcon,
  Download,
  Check,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type LiquidGlassConfig,
  type RepeatMode,
  type ShuffleMode,
  type Track,
} from '../types/music';
import { generateLiquidLoupeMaps } from '../core/liquidOptics';

interface LiquidGlassDockProps {
  track: Track | null;
  isPlaying: boolean;
  isLoadingStream: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  streamBadge: string;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  floatingLyricsEnabled: boolean;
  rightPanelOpen: boolean;
  liquidGlass: LiquidGlassConfig;
  onTogglePlay: () => void;
  onRetryStream: () => void;
  onPrev: () => void;
  onNext: () => void;
  onBeginSeek: (sec: number) => void;
  onCommitSeek: (sec: number) => void;
  onCycleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onDownloadOffline: () => void;
  onOpenPoster: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleFloatingLyrics: () => void;
  onToggleRightPanel: () => void;
  onOpenCinema: () => void;
}

export const LiquidGlassDock: React.FC<LiquidGlassDockProps> = ({
  track,
  isPlaying,
  isLoadingStream,
  playbackError,
  currentTime,
  duration,
  volume,
  isMuted,
  streamBadge,
  shuffleMode,
  repeatMode,
  isLiked,
  isOffline,
  isDownloading,
  floatingLyricsEnabled,
  rightPanelOpen,
  liquidGlass,
  onTogglePlay,
  onRetryStream,
  onPrev,
  onNext,
  onBeginSeek,
  onCommitSeek,
  onCycleShuffle,
  onCycleRepeat,
  onToggleLike,
  onDownloadOffline,
  onOpenPoster,
  onVolumeChange,
  onToggleMute,
  onToggleFloatingLyrics,
  onToggleRightPanel,
  onOpenCinema,
}) => {
  const dockRef = useRef<HTMLDivElement>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const optics = useMemo(
    () => generateLiquidLoupeMaps(360, 82, Math.max(0.08, liquidGlass.bezelWidth / 100), 1.5),
    [liquidGlass.bezelWidth]
  );

  const safeDuration = Math.max(1, duration || track?.durationSeconds || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPointerPos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  const computeSeekFromClientX = (clientX: number): { xPct: number; sec: number } => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { xPct: 0, sec: 0 };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { xPct: ratio * 100, sec: ratio * safeDuration };
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingBar(true);
    const { sec } = computeSeekFromClientX(e.clientX);
    onBeginSeek(sec);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    if (isDraggingBar) {
      onBeginSeek(info.sec);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingBar) return;
    setIsDraggingBar(false);
    const { sec } = computeSeekFromClientX(e.clientX);
    onCommitSeek(sec);
  };

  const handleScrubCancel = () => {
    if (!isDraggingBar) return;
    setIsDraggingBar(false);
    onCommitSeek(currentTime);
  };

  const art = track ? upgradeArtworkURL(track.thumbnailURL, track.id) : '';
  const refractionScale = Math.max(0, liquidGlass.refraction * 0.9);
  const chromaticOffset = Math.max(0, liquidGlass.chromatic * 0.55);
  const tintAlpha = Math.max(0.12, Math.min(0.85, liquidGlass.tintOpacity / 100));
  const bgTone = liquidGlass.overLight
    ? `rgba(242, 245, 255, ${tintAlpha})`
    : `rgba(11, 13, 21, ${Math.min(0.92, tintAlpha + 0.34)})`;

  const shuffleLabel =
    shuffleMode === 'smart'
      ? 'Acak Pintar ✨ (Spotify Smart Shuffle)'
      : shuffleMode === 'standard'
        ? 'Acak Aktif'
        : 'Urut (Nonaktif)';

  return (
    <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 w-[min(1220px,calc(100vw-28px))] z-50 pointer-events-none">
      {/* Hidden SVG Snell's Law Liquid Refraction Filter */}
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <filter id="aurora-liquid-dock-filter" colorInterpolationFilters="sRGB">
            <feImage href={optics.displacementUrl} result="dispMap" preserveAspectRatio="none" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="dispMap"
              scale={refractionScale}
              xChannelSelector="R"
              yChannelSelector="G"
              result="refracted"
            />
            <feOffset in="refracted" dx={chromaticOffset * 0.25} dy="0" result="rShift" />
            <feOffset in="refracted" dx={-chromaticOffset * 0.25} dy="0" result="bShift" />
            <feBlend in="rShift" in2="bShift" mode="screen" />
          </filter>
        </defs>
      </svg>

      <div
        ref={dockRef}
        onPointerMove={handleDockPointerMove}
        onPointerLeave={() => setPointerPos((p) => ({ ...p, active: false }))}
        style={{
          background: bgTone,
          backdropFilter: `blur(${Math.max(8, liquidGlass.barBlur + 10)}px) saturate(${liquidGlass.saturation}%)`,
          boxShadow:
            '0 24px 60px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(255, 255, 255, 0.06)',
          transform: pointerPos.active
            ? `scale(${1 + (liquidGlass.loupePop - 1) * 0.14})`
            : 'scale(1)',
          transition: `transform ${Math.round(280 + liquidGlass.jelly * 140)}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
        className="pointer-events-auto relative rounded-[26px] border border-white/[0.16] px-4 py-2.5 overflow-hidden"
      >
        {/* Specular optical rim highlight from Snell map with live SVG refraction */}
        {optics.specularUrl && (
          <img
            src={optics.specularUrl}
            alt=""
            aria-hidden="true"
            style={{ filter: 'url(#aurora-liquid-dock-filter)' }}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none opacity-45 mix-blend-screen"
          />
        )}

        {/* Interactive pointer caustic ripple */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: pointerPos.active || liquidGlass.alwaysShowLens ? 1 : 0,
            background: `radial-gradient(240px circle at ${pointerPos.x}% ${pointerPos.y}%, rgba(110, 243, 197, 0.16), rgba(140, 123, 255, 0.08) 42%, transparent 72%)`,
          }}
        />

        <div className="relative z-10 grid grid-cols-[minmax(220px,1.15fr)_minmax(340px,1.7fr)_minmax(200px,1fr)] items-center gap-4">
          {/* LEFT: Now Playing track metadata + quick actions */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenCinema}
              className="tactile-btn relative w-12 h-12 rounded-xl overflow-hidden bg-white/[0.08] border border-white/15 shrink-0 group"
              title="Buka Mode Sinema Layar Penuh"
            >
              {art ? (
                <img src={art} alt={track?.title || 'Artwork'} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white/30 text-xs">♪</div>
              )}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Maximize2 className="w-4 h-4 text-white" />
              </div>
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-bold text-white truncate">
                  {track?.title || 'Pilih lagu untuk mulai'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/55 truncate">
                <span className="truncate">{track?.artist || 'Aurora Desktop v1.0.1'}</span>
                <span className="text-white/25">•</span>
                <span className="text-[10px] font-mono-num text-cyan-200/80 shrink-0">{streamBadge}</span>
              </div>
              {playbackError && (
                <button
                  type="button"
                  onClick={onRetryStream}
                  className="mt-0.5 text-[10px] text-amber-300 hover:text-amber-200 flex items-center gap-1"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  <span>Muat ulang stream</span>
                </button>
              )}
            </div>

            {track && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleLike}
                  className={`tactile-btn w-8 h-8 rounded-full flex items-center justify-center ${
                    isLiked ? 'text-rose-400 bg-rose-500/15' : 'text-white/55 hover:text-white hover:bg-white/10'
                  }`}
                  title={isLiked ? 'Hapus dari Disukai' : 'Sukai Lagu'}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-400' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onOpenPoster}
                  className="tactile-btn w-8 h-8 rounded-full text-white/55 hover:text-cyan-200 hover:bg-white/10 flex items-center justify-center"
                  title="Buat Poster & Video TikTok Auvalys"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onDownloadOffline}
                  disabled={isOffline || isDownloading}
                  className={`tactile-btn w-8 h-8 rounded-full flex items-center justify-center ${
                    isOffline
                      ? 'text-emerald-300 bg-emerald-500/15'
                      : 'text-white/55 hover:text-white hover:bg-white/10'
                  }`}
                  title={isOffline ? 'Tersimpan Offline (.m4a)' : 'Unduh Offline (.m4a)'}
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
                  ) : isOffline ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* CENTER: Transport controls + Zero-stall interactive scrubber */}
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-3">
              {/* 3-Mode Spotify Smart Shuffle */}
              <button
                type="button"
                onClick={onCycleShuffle}
                title={shuffleLabel}
                className={`tactile-btn relative h-8 px-2 rounded-full flex items-center gap-1 text-[11px] font-semibold ${
                  shuffleMode === 'smart'
                    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/35 shadow-[0_0_16px_rgba(110,243,197,0.22)]'
                    : shuffleMode === 'standard'
                      ? 'bg-cyan-400/15 text-cyan-200 border border-cyan-300/30'
                      : 'text-white/55 hover:text-white hover:bg-white/10 border border-transparent'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                {shuffleMode === 'smart' && <Sparkles className="w-3 h-3 text-emerald-200" />}
              </button>

              <button
                type="button"
                onClick={onPrev}
                className="tactile-btn w-8 h-8 rounded-full text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center"
                title="Sebelumnya"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="tactile-btn w-10 h-10 rounded-full bg-white text-[#080a10] hover:bg-cyan-50 shadow-[0_6px_24px_rgba(255,255,255,0.28)] flex items-center justify-center"
                title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
              >
                {isLoadingStream ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                className="tactile-btn w-8 h-8 rounded-full text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center"
                title="Berikutnya"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                title={`Ulangi: ${repeatMode === 'one' ? '1 Lagu' : repeatMode === 'all' ? 'Semua' : 'Mati'}`}
                className={`tactile-btn w-8 h-8 rounded-full flex items-center justify-center ${
                  repeatMode !== 'off'
                    ? 'text-cyan-200 bg-cyan-400/15 border border-cyan-300/30'
                    : 'text-white/55 hover:text-white hover:bg-white/10 border border-transparent'
                }`}
              >
                {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              </button>
            </div>

            {/* Zero-stall interactive scrubber with floating hover timestamp */}
            <div className="w-full flex items-center gap-2.5">
              <span className="font-mono-num text-[11px] text-white/55 w-9 text-right">
                {formatDuration(currentTime)}
              </span>

              <div
                ref={scrubberRef}
                tabIndex={0}
                onPointerDown={handleScrubPointerDown}
                onPointerMove={handleScrubPointerMove}
                onPointerUp={handleScrubPointerUp}
                onPointerCancel={handleScrubCancel}
                onLostPointerCapture={handleScrubCancel}
                onPointerLeave={() => setHoverSeek(null)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    onCommitSeek(Math.min(safeDuration, currentTime + 5));
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onCommitSeek(Math.max(0, currentTime - 5));
                  }
                }}
                className="relative flex-1 h-5 flex items-center cursor-pointer group outline-none focus-visible:ring-1 focus-visible:ring-cyan-300/60 rounded-full"
                role="slider"
                aria-label="Progres pemutaran"
                aria-valuemin={0}
                aria-valuemax={Math.round(safeDuration)}
                aria-valuenow={Math.round(currentTime)}
              >
                {hoverSeek && (
                  <div
                    style={{ left: `${hoverSeek.xPct}%` }}
                    className="absolute -top-6 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/85 border border-white/15 font-mono-num text-[10px] text-white pointer-events-none shadow-lg"
                  >
                    {formatDuration(hoverSeek.sec)}
                  </div>
                )}
                <div className="w-full h-1.5 group-hover:h-2 transition-all rounded-full bg-white/[0.15] overflow-hidden">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-emerald-300 to-white transition-[width] duration-75"
                  />
                </div>
                <div
                  style={{ left: `${progressPct}%` }}
                  className={`absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_rgba(110,243,197,0.8)] transition-transform ${
                    isDraggingBar ? 'scale-125' : 'scale-0 group-hover:scale-100'
                  }`}
                />
              </div>

              <span className="font-mono-num text-[11px] text-white/55 w-9">
                {formatDuration(safeDuration)}
              </span>
            </div>
          </div>

          {/* RIGHT: Floating lyrics, volume, panel & cinema */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onToggleFloatingLyrics}
              className={`tactile-btn w-8 h-8 rounded-full flex items-center justify-center ${
                floatingLyricsEnabled
                  ? 'text-cyan-200 bg-cyan-400/15 border border-cyan-300/30'
                  : 'text-white/55 hover:text-white hover:bg-white/10'
              }`}
              title="Dynamic Island Kapsul Lirik Melayang"
            >
              <Captions className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 w-28">
              <button
                type="button"
                onClick={onToggleMute}
                className="text-white/60 hover:text-white transition-colors"
                title={isMuted ? 'Bunyikan' : 'Bisukan'}
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="aurora-slider flex-1"
                aria-label="Volume"
              />
            </div>

            <button
              type="button"
              onClick={onToggleRightPanel}
              className={`tactile-btn w-8 h-8 rounded-full flex items-center justify-center ${
                rightPanelOpen
                  ? 'text-cyan-200 bg-white/12 border border-white/15'
                  : 'text-white/55 hover:text-white hover:bg-white/10'
              }`}
              title="Panel Lirik, Chord, Antrean & Dengar Bersama"
            >
              <PanelRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenCinema}
              className="tactile-btn w-8 h-8 rounded-full text-white/55 hover:text-white hover:bg-white/10 flex items-center justify-center"
              title="Mode Sinema Layar Penuh"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
