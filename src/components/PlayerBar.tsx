import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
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
  MessageSquareQuote,
  Sliders,
  Image as ImageIcon,
  Download,
  Check,
  Loader2,
  ListMusic,
  Users,
  RefreshCw,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type RepeatMode,
  type RightPanelTab,
  type ShuffleMode,
  type Track,
} from '../types/music';
import {
  AURORA_SPRINGS,
  LiveAudioVisualizerBars,
  MarqueeText,
  TactileBounceButton,
} from './AuroraMotion';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  isLoadingStream: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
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
  onOpenAudioFX: () => void;
  onOpenPanelTab: (tab: RightPanelTab) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onOpenFullPlayer: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  isPlaying,
  isLoadingStream,
  playbackError,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffleMode,
  repeatMode,
  isLiked,
  isOffline,
  isDownloading,
  rightPanelOpen,
  rightPanelTab,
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
  onOpenAudioFX,
  onOpenPanelTab,
  onVolumeChange,
  onToggleMute,
  onOpenFullPlayer,
}) => {
  const prefersReduced = useReducedMotion();
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [isHoveringBar, setIsHoveringBar] = useState(false);
  const isDraggingRef = useRef(false);
  const currentTimeRef = useRef(currentTime);
  const onCommitSeekRef = useRef(onCommitSeek);
  currentTimeRef.current = currentTime;
  onCommitSeekRef.current = onCommitSeek;

  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        onCommitSeekRef.current(currentTimeRef.current);
      }
    };
  }, []);

  const safeDuration = Math.max(1, duration || track?.durationSeconds || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const remaining = Math.max(0, safeDuration - currentTime);

  const computeSeekFromClientX = (clientX: number): { xPct: number; sec: number } => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { xPct: 0, sec: 0 };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { xPct: ratio * 100, sec: ratio * safeDuration };
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    setIsDraggingBar(true);
    const { sec } = computeSeekFromClientX(e.clientX);
    onBeginSeek(sec);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    if (isDraggingRef.current) {
      onBeginSeek(info.sec);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const { sec } = computeSeekFromClientX(e.clientX);
    onCommitSeek(sec);
  };

  const handleScrubCancel = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (e && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    onCommitSeek(currentTime);
  };

  const art = track ? upgradeArtworkURL(track.thumbnailURL, track.id) : '';
  const shuffleTitle =
    shuffleMode === 'smart'
      ? 'Acak Pintar (Smart Shuffle)'
      : shuffleMode === 'standard'
        ? 'Acak Aktif'
        : 'Urut';
  const scrubberActive = isDraggingBar || isHoveringBar;
  const animateLive = isPlaying && !prefersReduced;

  return (
    <footer className="h-[82px] shrink-0 border-t border-white/[0.08] bg-[#0a0b10]/[0.94] backdrop-blur-2xl px-4 flex items-center z-40">
      <div className="w-full grid grid-cols-[minmax(220px,1fr)_minmax(340px,1.55fr)_minmax(240px,1fr)] items-center gap-4">
        {/* LEFT: Track info (exact Aurora-iOS mini-cover + live cyan EQ bars badge + MarqueeText + spring Heart) */}
        <div className="flex items-center gap-3 min-w-0">
          <TactileBounceButton
            pressedScale={0.93}
            hoverScale={1.04}
            disabled={!track}
            onClick={onOpenFullPlayer}
            aria-label="Buka Pemutar Penuh"
            className="relative w-12 h-12 rounded-[10px] overflow-hidden bg-[#18191e] border border-white/[0.10] shrink-0 group disabled:cursor-default"
            title="Buka Pemutar Penuh"
          >
            {art ? (
              <img src={art} alt={track?.title || 'Artwork'} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/30 text-sm">♪</div>
            )}
            {/* Exact Aurora-iOS mini-player live equalizer bars badge in bottom-right of cover */}
            {track && (
              <div className="absolute right-1 bottom-1 px-1 py-0.5 rounded-[5px] bg-black/70 backdrop-blur-sm flex items-center justify-center group-hover:opacity-0 transition-opacity">
                <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.2} maxHeight={10} />
              </div>
            )}
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </TactileBounceButton>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              disabled={!track}
              onClick={onOpenFullPlayer}
              className="block w-full text-left hover:underline disabled:no-underline disabled:cursor-default"
            >
              <MarqueeText
                text={track?.title || 'Belum ada lagu diputar'}
                className="text-[13.5px] font-semibold text-white"
              />
            </button>
            <div className="text-[12px] text-white/60 truncate">
              {track?.artist || 'Pilih lagu dari Beranda atau Cari'}
            </div>
            {playbackError && (
              <button
                type="button"
                onClick={onRetryStream}
                className="mt-0.5 text-[11px] text-[#6bdcff] hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                <span>Coba putar ulang</span>
              </button>
            )}
          </div>

          {track && (
            <TactileBounceButton
              onClick={onToggleLike}
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                isLiked ? 'text-[#ff578a]' : 'text-white/55 hover:text-white'
              }`}
              title={isLiked ? 'Hapus dari Disukai' : 'Sukai Lagu'}
              aria-label={isLiked ? 'Hapus dari Disukai' : 'Sukai Lagu'}
            >
              <motion.span
                key={isLiked ? 'liked' : 'unliked'}
                initial={false}
                animate={isLiked ? { scale: [1, 1.32, 0.92, 1] } : { scale: 1 }}
                transition={AURORA_SPRINGS.heartBurst}
              >
                <Heart className={`w-[18px] h-[18px] ${isLiked ? 'fill-[#ff578a]' : ''}`} />
              </motion.span>
            </TactileBounceButton>
          )}
        </div>

        {/* CENTER: Exact Aurora-iOS spring transport + living glass scrubber */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-4">
            <div className="relative flex flex-col items-center">
              <TactileBounceButton
                onClick={onCycleShuffle}
                title={shuffleTitle}
                aria-label={shuffleTitle}
                className={`relative w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  shuffleMode === 'smart'
                    ? 'text-[#47ebad]'
                    : shuffleMode === 'standard'
                      ? 'text-[#6bdcff]'
                      : 'text-white/55 hover:text-white'
                }`}
              >
                <Shuffle className="w-4 h-4" />
                {shuffleMode === 'smart' && (
                  <Sparkles className="w-2.5 h-2.5 absolute top-1 right-0.5 text-[#47ebad]" />
                )}
              </TactileBounceButton>
              <motion.span
                animate={{
                  scale: shuffleMode !== 'off' ? 1 : 0,
                  opacity: shuffleMode !== 'off' ? 1 : 0,
                }}
                transition={AURORA_SPRINGS.tactileBounce}
                className={`w-1 h-1 rounded-full -mt-0.5 ${
                  shuffleMode === 'smart' ? 'bg-[#47ebad]' : 'bg-[#6bdcff]'
                }`}
              />
            </div>

            <TactileBounceButton
              onClick={onPrev}
              className="w-8 h-8 rounded-full text-white/85 hover:text-white flex items-center justify-center transition-colors"
              title="Sebelumnya (Shift + P)"
              aria-label="Sebelumnya"
            >
              <SkipBack className="w-[18px] h-[18px] fill-current" />
            </TactileBounceButton>

            {/* Play/Pause with subtle halo bloom + smooth icon morph */}
            <div className="relative flex items-center justify-center">
              <motion.div
                aria-hidden="true"
                animate={
                  animateLive
                    ? { opacity: [0.16, 0.28, 0.16], scale: [0.95, 1.12, 0.95] }
                    : { opacity: isPlaying ? 0.22 : 0, scale: isPlaying ? 1 : 0.85 }
                }
                transition={
                  animateLive
                    ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.28 }
                }
                className="pointer-events-none absolute w-11 h-11 rounded-full bg-white blur-[12px]"
              />
              <TactileBounceButton
                pressedScale={0.86}
                hoverScale={1.08}
                onClick={onTogglePlay}
                className="relative z-10 w-9 h-9 rounded-full bg-white text-black shadow-[0_4px_14px_rgba(255,255,255,0.22)] flex items-center justify-center"
                title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isLoadingStream ? (
                    <motion.span
                      key="loading"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </motion.span>
                  ) : isPlaying ? (
                    <motion.span
                      key="pause"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Pause className="w-4 h-4 fill-current" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="play"
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </TactileBounceButton>
            </div>

            <TactileBounceButton
              onClick={onNext}
              className="w-8 h-8 rounded-full text-white/85 hover:text-white flex items-center justify-center transition-colors"
              title="Berikutnya (Shift + N)"
              aria-label="Berikutnya"
            >
              <SkipForward className="w-[18px] h-[18px] fill-current" />
            </TactileBounceButton>

            <div className="relative flex flex-col items-center">
              <TactileBounceButton
                onClick={onCycleRepeat}
                title={`Ulangi: ${repeatMode === 'one' ? '1 Lagu' : repeatMode === 'all' ? 'Semua' : 'Mati'}`}
                aria-label="Mode Ulang"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  repeatMode !== 'off' ? 'text-[#6bdcff]' : 'text-white/55 hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              </TactileBounceButton>
              <motion.span
                animate={{
                  scale: repeatMode !== 'off' ? 1 : 0,
                  opacity: repeatMode !== 'off' ? 1 : 0,
                }}
                transition={AURORA_SPRINGS.tactileBounce}
                className="w-1 h-1 rounded-full -mt-0.5 bg-[#6bdcff]"
              />
            </div>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="font-mono-num text-[11px] text-white/50 w-9 text-right">
              {formatDuration(currentTime)}
            </span>

            <div
              ref={scrubberRef}
              tabIndex={0}
              onPointerEnter={() => setIsHoveringBar(true)}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={handleScrubPointerUp}
              onPointerCancel={handleScrubCancel}
              onLostPointerCapture={handleScrubCancel}
              onPointerLeave={() => {
                setIsHoveringBar(false);
                if (!isDraggingRef.current) setHoverSeek(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(Math.min(safeDuration, currentTime + 5));
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(Math.max(0, currentTime - 5));
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(0);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(safeDuration);
                }
              }}
              className="relative flex-1 h-4 flex items-center cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#6bdcff] rounded-full"
              role="slider"
              aria-label="Progres pemutaran"
              aria-valuemin={0}
              aria-valuemax={Math.round(safeDuration)}
              aria-valuenow={Math.round(currentTime)}
            >
              <AnimatePresence>
                {hoverSeek && (
                  <motion.div
                    initial={{ opacity: 0, x: '-50%', y: 4, scale: 0.88 }}
                    animate={{ opacity: 1, x: '-50%', y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: '-50%', y: 4, scale: 0.88 }}
                    transition={AURORA_SPRINGS.scrubber}
                    style={{ left: `${hoverSeek.xPct}%` }}
                    className="absolute -top-7 px-2 py-0.5 rounded-full bg-white text-black font-mono-num text-[10.5px] font-bold shadow-md pointer-events-none"
                  >
                    {formatDuration(hoverSeek.sec)}
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.div
                animate={{ scaleY: isDraggingBar ? 1 : isHoveringBar ? 0.84 : 0.56 }}
                transition={AURORA_SPRINGS.scrubber}
                className="w-full h-[7px] rounded-full bg-white/[0.18] overflow-hidden origin-center will-change-transform"
              >
                <div
                  style={{ width: `${progressPct}%` }}
                  className={`h-full rounded-full ${
                    isPlaying
                      ? 'aurora-scrubber-fill-live shadow-[0_0_12px_rgba(107,220,255,0.55)]'
                      : 'bg-gradient-to-r from-white to-[#6bdcff]'
                  }`}
                />
              </motion.div>
              <motion.div
                initial={false}
                animate={{
                  x: '-50%',
                  scale: isDraggingBar ? 1.15 : scrubberActive ? 1 : 0,
                  opacity: scrubberActive ? 1 : 0,
                }}
                transition={AURORA_SPRINGS.scrubber}
                style={{ left: `${progressPct}%` }}
                className="absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_rgba(107,220,255,0.85)] pointer-events-none"
              />
            </div>

            <span className="font-mono-num text-[11px] text-white/50 w-10">
              -{formatDuration(remaining)}
            </span>
          </div>
        </div>

        {/* RIGHT: Exact Aurora-iOS utility controls + volume */}
        <div className="flex items-center justify-end gap-1 min-w-0">
          <TactileBounceButton
            onClick={() => onOpenPanelTab('lyrics')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              rightPanelOpen && rightPanelTab === 'lyrics'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Lirik & Chord"
            aria-label="Lirik & Chord"
          >
            <MessageSquareQuote className="w-[16px] h-[16px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={onOpenPoster}
            className="w-8 h-8 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
            title="Poster & Story Lirik"
            aria-label="Poster & Story Lirik"
          >
            <ImageIcon className="w-[16px] h-[16px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={() => onOpenPanelTab('sync')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              rightPanelOpen && rightPanelTab === 'sync'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Dengar Bersama"
            aria-label="Dengar Bersama"
          >
            <Users className="w-[16px] h-[16px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={onOpenAudioFX}
            className="w-8 h-8 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
            title="Ekualiser & Tempo / Pitch"
            aria-label="Ekualiser & Tempo / Pitch"
          >
            <Sliders className="w-[16px] h-[16px]" />
          </TactileBounceButton>

          {track && (
            <TactileBounceButton
              onClick={onDownloadOffline}
              disabled={isOffline || isDownloading}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                isOffline ? 'text-[#47ebad]' : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
              title={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
              aria-label={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
            >
              {isDownloading ? (
                <Loader2 className="w-[15px] h-[15px] animate-spin text-[#6bdcff]" />
              ) : isOffline ? (
                <Check className="w-[16px] h-[16px]" />
              ) : (
                <Download className="w-[16px] h-[16px]" />
              )}
            </TactileBounceButton>
          )}

          <TactileBounceButton
            onClick={() => onOpenPanelTab('queue')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              rightPanelOpen && rightPanelTab === 'queue'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Antrean (Q)"
            aria-label="Antrean"
          >
            <ListMusic className="w-[16px] h-[16px]" />
          </TactileBounceButton>

          <div className="flex items-center gap-2 ml-1.5 mr-1 shrink-0">
            <TactileBounceButton
              onClick={onToggleMute}
              className="text-white/60 hover:text-white transition-colors shrink-0"
              title={isMuted ? 'Bunyikan (M)' : 'Bisukan (M)'}
              aria-label={isMuted ? 'Bunyikan' : 'Bisukan'}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </TactileBounceButton>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="aurora-slider w-[76px] min-w-0 shrink-0"
              aria-label="Volume"
            />
          </div>

          <TactileBounceButton
            disabled={!track}
            onClick={onOpenFullPlayer}
            className="w-8 h-8 shrink-0 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center disabled:opacity-40 transition-colors"
            title="Layar Penuh (F)"
            aria-label="Layar Penuh"
          >
            <Maximize2 className="w-[15px] h-[15px]" />
          </TactileBounceButton>
        </div>
      </div>
    </footer>
  );
};
