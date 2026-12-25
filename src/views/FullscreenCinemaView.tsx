import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Shuffle,
  Sparkles,
  Repeat,
  Repeat1,
  MessageSquareQuote,
  Image as ImageIcon,
  Users,
  Sliders,
  Download,
  Check,
  Loader2,
  ListMusic,
  Columns2,
  Maximize,
} from 'lucide-react';
import {
  AUDIO_EFFECT_TEMPLATES,
  formatDuration,
  upgradeArtworkURL,
  type AudioEffectTemplateId,
  type LyricsTranslateLang,
  type RepeatMode,
  type ShuffleMode,
  type Track,
  type TrackLyrics,
} from '../types/music';
import {
  AURORA_SPRINGS,
  AmbientMeshBackdrop,
  LiveAudioVisualizerBars,
  MarqueeText,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';
import {
  FullPlayerCoverArtwork,
  FullPlayerStage,
  type FullPlayerCenterMode,
} from '../components/FullPlayerStage';

export type { FullPlayerCenterMode };

interface FullscreenCinemaViewProps {
  track: Track | null;
  lyrics: TrackLyrics | null;
  isLoadingLyrics: boolean;
  lyricsTimingOffsetSeconds: number;
  translateLang: LyricsTranslateLang;
  translatedLines: string[] | null;
  isTranslatingLyrics: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  streamBadge: string;
  playbackRate: number;
  effectTemplate: AudioEffectTemplateId;
  shuffleToast: string | null;
  initialMode?: FullPlayerCenterMode;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  queue: Track[];
  currentIndex: number;
  onJumpToQueue: (idx: number) => void;
  onRemoveFromQueue: (idx: number) => void;
  onReorderQueue: (fromIdx: number, toIdx: number) => void;
  onClearUpNext: () => void;
  onNudgeLyricsOffset: (deltaSec: number) => void;
  onResetLyricsOffset: () => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: () => void;
  onCycleShuffle: () => void;
  onCycleRepeat: () => void;
  onBeginSeek: (sec: number) => void;
  onSeekTo: (sec: number) => void;
  onSeekAndPlay: (sec: number) => void;
  onTranslateChange: (lang: LyricsTranslateLang) => void;
  onDownloadOffline: () => void;
  onOpenPoster: () => void;
  onOpenAudioFX: () => void;
  onOpenQueue: () => void;
  onOpenSync: () => void;
}

/**
 * Apple Music macOS-Grade Widescreen Split Full Player (Windows Desktop Exclusive):
 * - Balanced 2-column desktop stage (Left: Artwork + Title + Matte White Scrubber + Transport;
 *   Right: Live Synced Lyrics / Antrean / Chord) so widescreen monitors NEVER look empty!
 * - Auto-switches right pane to `Antrean` when the track has no verified synced lyrics.
 * - Zero neon glow — matte white Apple Music scrubber & clean studio shadows.
 */
export const FullscreenCinemaView: React.FC<FullscreenCinemaViewProps> = ({
  track,
  lyrics,
  isLoadingLyrics,
  lyricsTimingOffsetSeconds,
  translateLang,
  translatedLines,
  isTranslatingLyrics,
  isPlaying,
  currentTime,
  duration,
  streamBadge: _streamBadge,
  playbackRate,
  effectTemplate,
  shuffleToast,
  initialMode = 'cover',
  isLiked,
  isOffline,
  isDownloading,
  shuffleMode,
  repeatMode,
  queue,
  currentIndex,
  onJumpToQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onClearUpNext,
  onNudgeLyricsOffset,
  onResetLyricsOffset,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleLike,
  onCycleShuffle,
  onCycleRepeat,
  onBeginSeek,
  onSeekTo,
  onSeekAndPlay,
  onTranslateChange,
  onDownloadOffline,
  onOpenPoster,
  onOpenAudioFX,
  onOpenQueue,
  onOpenSync,
}) => {
  const layoutGroupId = useId();
  const [desktopLayout, setDesktopLayout] = useState<'split' | 'focus'>('split');
  const [rightPaneTab, setRightPaneTab] = useState<'lyrics' | 'queue' | 'chords'>(
    initialMode === 'chords' ? 'chords' : initialMode === 'queue' ? 'queue' : 'lyrics'
  );
  const [focusMode, setFocusMode] = useState<FullPlayerCenterMode>(initialMode);
  const [userPinnedRightTab, setUserPinnedRightTab] = useState(
    initialMode === 'queue' || initialMode === 'chords'
  );

  const scrubberRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const scrubRafRef = useRef<number | null>(null);
  const pendingScrubSecRef = useRef<number | null>(null);
  const currentTimeRef = useRef(currentTime);
  const onSeekToRef = useRef(onSeekTo);
  currentTimeRef.current = currentTime;
  onSeekToRef.current = onSeekTo;

  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [isHoveringBar, setIsHoveringBar] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);

  useEffect(() => {
    setFocusMode(initialMode);
    if (initialMode === 'lyrics' || initialMode === 'chords' || initialMode === 'queue') {
      setRightPaneTab(initialMode);
      if (initialMode === 'queue' || initialMode === 'chords') {
        setUserPinnedRightTab(true);
      }
    }
  }, [initialMode]);

  const prevTrackIdRef = useRef(track?.id);
  useEffect(() => {
    if (prevTrackIdRef.current !== track?.id) {
      prevTrackIdRef.current = track?.id;
      setUserPinnedRightTab(false);
    }
  }, [track?.id]);

  // Smart fallback: if a track finishes loading lyrics and has NONE verified, switch right pane to Antrean cleanly!
  useEffect(() => {
    if (userPinnedRightTab || isLoadingLyrics) return;
    if (lyrics && lyrics.lines.length > 0) {
      setRightPaneTab('lyrics');
    } else {
      setRightPaneTab('queue');
    }
  }, [lyrics, isLoadingLyrics, track?.id, userPinnedRightTab]);

  useEffect(() => {
    return () => {
      if (scrubRafRef.current !== null) {
        window.cancelAnimationFrame(scrubRafRef.current);
        scrubRafRef.current = null;
      }
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        onSeekToRef.current(pendingScrubSecRef.current ?? currentTimeRef.current);
      }
    };
  }, []);

  const activeEffectLabel = useMemo(() => {
    if (effectTemplate !== 'original') {
      const found = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === effectTemplate);
      if (found) return found.label;
    }
    if (Math.abs(playbackRate - 1) > 0.02) {
      return `${playbackRate.toFixed(2)}×`;
    }
    return null;
  }, [effectTemplate, playbackRate]);

  if (!track) return null;
  const art = upgradeArtworkURL(track.thumbnailURL, track.id);
  const safeDur = Math.max(1, duration || track.durationSeconds || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));
  const remaining = Math.max(0, safeDur - currentTime);

  const computeSeekFromClientX = (clientX: number): { xPct: number; sec: number } => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { xPct: 0, sec: 0 };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { xPct: ratio * 100, sec: ratio * safeDur };
  };

  const handleScrubDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    setIsDraggingBar(true);
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    pendingScrubSecRef.current = info.sec;
    onBeginSeek(info.sec);
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    if (isDraggingRef.current) {
      pendingScrubSecRef.current = info.sec;
      if (scrubRafRef.current === null) {
        scrubRafRef.current = window.requestAnimationFrame(() => {
          scrubRafRef.current = null;
          if (isDraggingRef.current && pendingScrubSecRef.current !== null) {
            onBeginSeek(pendingScrubSecRef.current);
          }
        });
      }
    }
  };

  const handleScrubUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (scrubRafRef.current !== null) {
      window.cancelAnimationFrame(scrubRafRef.current);
      scrubRafRef.current = null;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const info = computeSeekFromClientX(e.clientX);
    pendingScrubSecRef.current = null;
    onSeekTo(info.sec);
  };

  const handleScrubCancel = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (scrubRafRef.current !== null) {
      window.cancelAnimationFrame(scrubRafRef.current);
      scrubRafRef.current = null;
    }
    if (e && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const target = pendingScrubSecRef.current ?? currentTime;
    pendingScrubSecRef.current = null;
    onSeekTo(target);
  };

  const scrubberActive = isDraggingBar || isHoveringBar;

  const controlsCluster = (
    <div className="w-full space-y-4">
      {/* Title + Artist + Spring Heart Circle */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <MarqueeText
            text={track.title}
            className="font-display text-[22px] font-bold tracking-[-0.025em] text-white"
          />
          <p className="text-[14.5px] text-white/70 truncate mt-0.5">{track.artist}</p>
        </div>
        <TactileBounceButton
          onClick={onToggleLike}
          className={`w-10 h-10 rounded-full backdrop-blur-2xl border flex items-center justify-center shrink-0 transition-colors ${
            isLiked
              ? 'bg-[#FA2D55]/[0.20] border-[#FA2D55]/45'
              : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.12]'
          }`}
          aria-label={isLiked ? 'Hapus dari Disukai' : 'Sukai lagu'}
        >
          <motion.span
            key={isLiked ? 'liked' : 'unliked'}
            initial={false}
            animate={isLiked ? { scale: [1, 1.32, 0.92, 1] } : { scale: 1 }}
            transition={AURORA_SPRINGS.heartBurst}
            className="flex items-center justify-center"
          >
            <Heart
              className={`w-[18px] h-[18px] ${
                isLiked ? 'text-[#FA2D55] fill-[#FA2D55]' : 'text-white/[0.88]'
              }`}
            />
          </motion.span>
        </TactileBounceButton>
      </div>

      {/* Matte Apple Music Scrubber (ZERO alay neon glow / shimmer!) */}
      <div className="space-y-1.5">
        <div
          ref={scrubberRef}
          tabIndex={0}
          role="slider"
          aria-label="Posisi lagu"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeDur)}
          aria-valuenow={Math.round(currentTime)}
          onPointerEnter={() => setIsHoveringBar(true)}
          onPointerDown={handleScrubDown}
          onPointerMove={handleScrubMove}
          onPointerUp={handleScrubUp}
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
              onSeekTo(Math.min(safeDur, currentTime + 5));
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              e.stopPropagation();
              onSeekTo(Math.max(0, currentTime - 5));
            } else if (e.key === 'Home') {
              e.preventDefault();
              e.stopPropagation();
              onSeekTo(0);
            } else if (e.key === 'End') {
              e.preventDefault();
              e.stopPropagation();
              onSeekTo(safeDur);
            }
          }}
          className="relative h-7 flex items-center cursor-pointer outline-none"
        >
          <AnimatePresence>
            {hoverSeek && (
              <motion.div
                initial={{ opacity: 0, x: '-50%', y: 4, scale: 0.9 }}
                animate={{ opacity: 1, x: '-50%', y: 0, scale: 1 }}
                exit={{ opacity: 0, x: '-50%', y: 4, scale: 0.9 }}
                transition={AURORA_SPRINGS.scrubber}
                style={{ left: `${hoverSeek.xPct}%` }}
                className="absolute -top-7 px-2.5 py-0.5 rounded-full bg-white text-black font-mono-num text-[11px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.45)] pointer-events-none"
              >
                {formatDuration(hoverSeek.sec)}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            animate={{ scaleY: isDraggingBar ? 1 : isHoveringBar ? 0.78 : 0.52 }}
            transition={AURORA_SPRINGS.scrubber}
            className="w-full h-[9px] rounded-full bg-white/[0.20] overflow-hidden origin-center will-change-transform"
          >
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-white"
            />
          </motion.div>

          <motion.div
            initial={false}
            animate={{
              x: '-50%',
              scale: isDraggingBar ? 1.12 : scrubberActive ? 0.95 : 0,
              opacity: scrubberActive ? 1 : 0,
            }}
            transition={AURORA_SPRINGS.scrubber}
            style={{ left: `${progressPct}%` }}
            className="absolute w-[15px] h-[15px] rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.55)] pointer-events-none"
          />
        </div>
        <div className="flex justify-between font-mono-num text-[12px] text-white/60">
          <span>{formatDuration(currentTime)}</span>
          <span>-{formatDuration(remaining)}</span>
        </div>
      </div>

      {/* Clean Matte Transport Row (ZERO glowing white bloom halo!) */}
      <div className="flex items-center justify-between px-1">
        <div className="relative flex flex-col items-center">
          <TactileBounceButton
            onClick={onCycleShuffle}
            aria-label="Mode Acak"
            className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              shuffleMode === 'smart'
                ? 'text-[#4BE3AC] bg-[#4BE3AC]/[0.12]'
                : shuffleMode === 'standard'
                  ? 'text-[#4CC9F0]'
                  : 'text-white/75 hover:text-white'
            }`}
          >
            <Shuffle className="w-[18px] h-[18px]" />
            <AnimatePresence>
              {shuffleMode === 'smart' && (
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={AURORA_SPRINGS.heartBurst}
                  className="absolute top-1 right-1"
                >
                  <Sparkles className="w-2.5 h-2.5 text-[#4BE3AC]" />
                </motion.span>
              )}
            </AnimatePresence>
          </TactileBounceButton>
          <motion.span
            animate={{
              scale: shuffleMode !== 'off' ? 1 : 0,
              opacity: shuffleMode !== 'off' ? 1 : 0,
            }}
            transition={AURORA_SPRINGS.tactileBounce}
            className={`w-1 h-1 rounded-full -mt-0.5 ${
              shuffleMode === 'smart' ? 'bg-[#4BE3AC]' : 'bg-[#4CC9F0]'
            }`}
          />
        </div>

        <TactileBounceButton
          onClick={onPrev}
          aria-label="Lagu Sebelumnya"
          className="w-11 h-11 rounded-full text-white hover:bg-white/[0.10] flex items-center justify-center transition-colors"
        >
          <SkipBack className="w-6 h-6 fill-current" />
        </TactileBounceButton>

        <TactileBounceButton
          pressedScale={0.88}
          hoverScale={1.05}
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Jeda' : 'Putar'}
          className="relative z-10 w-[64px] h-[64px] rounded-full bg-white text-black shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center"
        >
          <AnimatePresence mode="wait" initial={false}>
            {isPlaying ? (
              <motion.span
                key="pause-icon"
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.65, opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <Pause className="w-6 h-6 fill-current" />
              </motion.span>
            ) : (
              <motion.span
                key="play-icon"
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.65, opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <Play className="w-6 h-6 fill-current ml-0.5" />
              </motion.span>
            )}
          </AnimatePresence>
        </TactileBounceButton>

        <TactileBounceButton
          onClick={onNext}
          aria-label="Lagu Berikutnya"
          className="w-11 h-11 rounded-full text-white hover:bg-white/[0.10] flex items-center justify-center transition-colors"
        >
          <SkipForward className="w-6 h-6 fill-current" />
        </TactileBounceButton>

        <div className="relative flex flex-col items-center">
          <TactileBounceButton
            onClick={onCycleRepeat}
            aria-label="Mode Ulang"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              repeatMode !== 'off' ? 'text-[#4CC9F0]' : 'text-white/75 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-[18px] h-[18px]" />
            ) : (
              <Repeat className="w-[18px] h-[18px]" />
            )}
          </TactileBounceButton>
          <motion.span
            animate={{
              scale: repeatMode !== 'off' ? 1 : 0,
              opacity: repeatMode !== 'off' ? 1 : 0,
            }}
            transition={AURORA_SPRINGS.tactileBounce}
            className="w-1 h-1 rounded-full -mt-0.5 bg-[#4CC9F0]"
          />
        </div>
      </div>

      {/* 6-Icon Translucent Utility Capsule */}
      <div className="flex items-center justify-between px-4 py-2 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/[0.12]">
        <TactileBounceButton
          onClick={() => {
            if (desktopLayout === 'split') {
              setUserPinnedRightTab(true);
              setRightPaneTab('lyrics');
            } else {
              setFocusMode(focusMode === 'lyrics' ? 'cover' : 'lyrics');
            }
          }}
          className={`p-1.5 rounded-full transition-colors ${
            (desktopLayout === 'split' ? rightPaneTab === 'lyrics' : focusMode === 'lyrics')
              ? 'text-[#4CC9F0] bg-white/[0.12]'
              : 'text-white/[0.80] hover:text-white'
          }`}
          title="Lirik Lagu"
          aria-label="Lirik Lagu"
        >
          <MessageSquareQuote className="w-[18px] h-[18px]" />
        </TactileBounceButton>

        <TactileBounceButton
          onClick={() => {
            onClose();
            onOpenPoster();
          }}
          className="p-1.5 rounded-full text-white/[0.80] hover:text-white transition-colors"
          title="Buat Poster 3D"
          aria-label="Buat Poster 3D"
        >
          <ImageIcon className="w-[18px] h-[18px]" />
        </TactileBounceButton>

        <TactileBounceButton
          onClick={() => {
            onClose();
            onOpenSync();
          }}
          className="p-1.5 rounded-full text-white/[0.80] hover:text-white transition-colors"
          title="Dengar Bersama"
          aria-label="Dengar Bersama"
        >
          <Users className="w-[18px] h-[18px]" />
        </TactileBounceButton>

        <TactileBounceButton
          onClick={() => {
            onClose();
            onOpenAudioFX();
          }}
          className="p-1.5 rounded-full text-white/[0.80] hover:text-white transition-colors"
          title="Atur Suara & Efek"
          aria-label="Atur Suara & Efek"
        >
          <Sliders className="w-[18px] h-[18px]" />
        </TactileBounceButton>

        <TactileBounceButton
          disabled={isOffline || isDownloading}
          onClick={onDownloadOffline}
          className={`p-1.5 rounded-full transition-colors ${
            isOffline ? 'text-[#4BE3AC]' : 'text-white/[0.80] hover:text-white'
          }`}
          title={isOffline ? 'Tersimpan Offline' : 'Simpan Offline'}
          aria-label={isOffline ? 'Tersimpan Offline' : 'Simpan Offline'}
        >
          {isDownloading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin text-[#4CC9F0]" />
          ) : isOffline ? (
            <Check className="w-[18px] h-[18px]" />
          ) : (
            <Download className="w-[18px] h-[18px]" />
          )}
        </TactileBounceButton>

        <TactileBounceButton
          onClick={() => {
            if (desktopLayout === 'split') {
              setUserPinnedRightTab(true);
              setRightPaneTab('queue');
            } else {
              onClose();
              onOpenQueue();
            }
          }}
          className={`p-1.5 rounded-full transition-colors ${
            desktopLayout === 'split' && rightPaneTab === 'queue'
              ? 'text-[#4CC9F0] bg-white/[0.12]'
              : 'text-white/[0.80] hover:text-white'
          }`}
          title="Antrean"
          aria-label="Antrean"
        >
          <ListMusic className="w-[18px] h-[18px]" />
        </TactileBounceButton>
      </div>
    </div>
  );

  return (
    <LayoutGroup id={layoutGroupId}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Pemutar Layar Penuh"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={AURORA_SPRINGS.glass}
        className="titlebar-no-drag isolate fixed inset-0 z-[70] bg-[#08090c] flex flex-col overflow-hidden"
      >
        <AmbientMeshBackdrop artworkUrl={art} isPlaying={isPlaying} />

        {/* Top Bar — Clean & purposeful (no vanity brand pill) */}
        <div className="relative z-20 flex items-center justify-between px-6 pt-4 pb-2 max-w-[1100px] w-full mx-auto">
          <TactileBounceButton
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-md flex items-center justify-center text-white transition-colors"
            aria-label="Tutup pemutar"
          >
            <ChevronDown className="w-5 h-5" />
          </TactileBounceButton>

          {activeEffectLabel ? (
            <TactileGlassButton
              pressedScale={0.95}
              hoverLift={-1}
              onClick={() => {
                onClose();
                onOpenAudioFX();
              }}
              className="px-3 py-1 rounded-full bg-white/[0.09] hover:bg-white/[0.15] backdrop-blur-md flex items-center gap-2 transition-colors"
              title="Atur Suara & Efek Audio"
            >
              <LiveAudioVisualizerBars
                isPlaying={isPlaying}
                barCount={4}
                barWidth={2}
                maxHeight={11}
                tint="#4be3ac"
              />
              <span className="text-[12px] font-semibold text-[#4be3ac]">
                {activeEffectLabel}
              </span>
            </TactileGlassButton>
          ) : (
            <div />
          )}

          {/* Split vs Focus Desktop Layout Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.08] backdrop-blur-md">
            <button
              type="button"
              onClick={() => setDesktopLayout('split')}
              className={`relative px-3 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                desktopLayout === 'split' ? 'text-black' : 'text-white/70 hover:text-white'
              }`}
              title="Tampilan Dua Kolom"
            >
              {desktopLayout === 'split' && (
                <motion.span
                  layoutId="desktopLayoutPill"
                  transition={AURORA_SPRINGS.navLens}
                  className="absolute inset-0 rounded-full bg-white"
                />
              )}
              <Columns2 className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Dua Kolom</span>
            </button>
            <button
              type="button"
              onClick={() => setDesktopLayout('focus')}
              className={`relative px-3 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                desktopLayout === 'focus' ? 'text-black' : 'text-white/70 hover:text-white'
              }`}
              title="Tampilan Fokus Tengah"
            >
              {desktopLayout === 'focus' && (
                <motion.span
                  layoutId="desktopLayoutPill"
                  transition={AURORA_SPRINGS.navLens}
                  className="absolute inset-0 rounded-full bg-white"
                />
              )}
              <Maximize className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Fokus</span>
            </button>
          </div>
        </div>

        {/* Shuffle Toast Pill */}
        <div className="h-0 relative z-30 w-full flex justify-center pointer-events-none">
          <AnimatePresence>
            {shuffleToast && (
              <motion.div
                key={shuffleToast}
                initial={{ opacity: 0, y: -6, scale: 0.9 }}
                animate={{ opacity: 1, y: 2, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.92 }}
                transition={AURORA_SPRINGS.tactileGlass}
                className="absolute top-0 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#12141c]/[0.92] backdrop-blur-2xl border border-white/[0.14] shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
              >
                {shuffleMode === 'smart' ? (
                  <Sparkles className="w-3.5 h-3.5 text-[#4BE3AC]" />
                ) : (
                  <Shuffle
                    className={`w-3.5 h-3.5 ${
                      shuffleMode === 'standard' ? 'text-[#4CC9F0]' : 'text-white/70'
                    }`}
                  />
                )}
                <span className="text-[12px] font-semibold text-white whitespace-nowrap">
                  {shuffleToast}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Main Content: Apple Music macOS Split Widescreen vs Focus Mode */}
        {desktopLayout === 'split' ? (
          <div className="relative z-10 flex-1 min-h-0 max-w-[1100px] w-full mx-auto px-7 pb-5 pt-1 grid grid-cols-1 lg:grid-cols-[minmax(300px,370px)_minmax(0,1fr)] gap-8 lg:gap-10 items-center">
            {/* LEFT COLUMN: Artwork + Track Metadata + Matte Scrubber + Controls */}
            <div className="flex flex-col items-center justify-center gap-6 w-full max-w-[420px] mx-auto">
              <FullPlayerCoverArtwork
                track={track}
                art={art}
                isPlaying={isPlaying}
                isLiked={isLiked}
                compact
                onPrev={onPrev}
                onNext={onNext}
                onToggleLike={onToggleLike}
              />
              {controlsCluster}
            </div>

            {/* RIGHT COLUMN: Live Pane (`Lirik | Antrean | Chord`) — Single clean header */}
            <div className="hidden lg:flex flex-col h-full max-h-[590px] min-h-0 rounded-[20px] bg-white/[0.045] backdrop-blur-lg px-5 py-4 overflow-hidden">
              <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08] mb-3 shrink-0">
                <div className="inline-flex items-center p-1 rounded-full bg-white/[0.08]">
                  {(
                    [
                      { id: 'lyrics', label: 'Lirik' },
                      { id: 'queue', label: 'Antrean' },
                      { id: 'chords', label: 'Chord' },
                    ] as Array<{ id: 'lyrics' | 'queue' | 'chords'; label: string }>
                  ).map((tab) => {
                    const active = rightPaneTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setUserPinnedRightTab(true);
                          setRightPaneTab(tab.id);
                        }}
                        className={`relative px-4 py-1 rounded-full text-[12.5px] font-semibold transition-colors ${
                          active ? 'text-black' : 'text-white/[0.72] hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="splitRightTabPill"
                            transition={AURORA_SPRINGS.navLens}
                            className="absolute inset-0 rounded-full bg-white"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                {rightPaneTab === 'lyrics' && lyrics && (
                  <span className="text-[12px] text-white/[0.58]">
                    {lyrics.source || (lyrics.isSynced ? 'Lirik Sinkron' : 'Lirik YT Music')}
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 flex">
                <FullPlayerStage
                  centerMode={rightPaneTab}
                  track={track}
                  art={art}
                  lyrics={lyrics}
                  isLoadingLyrics={isLoadingLyrics}
                  lyricsTimingOffsetSeconds={lyricsTimingOffsetSeconds}
                  playbackRate={playbackRate}
                  translateLang={translateLang}
                  translatedLines={translatedLines}
                  isTranslatingLyrics={isTranslatingLyrics}
                  isPlaying={isPlaying}
                  isLiked={isLiked}
                  currentTime={currentTime}
                  safeDur={safeDur}
                  queue={queue}
                  currentIndex={currentIndex}
                  onPrev={onPrev}
                  onNext={onNext}
                  onToggleLike={onToggleLike}
                  onSeekAndPlay={onSeekAndPlay}
                  onTranslateChange={onTranslateChange}
                  onNudgeLyricsOffset={onNudgeLyricsOffset}
                  onResetLyricsOffset={onResetLyricsOffset}
                  onJumpToQueue={onJumpToQueue}
                  onRemoveFromQueue={onRemoveFromQueue}
                  onReorderQueue={onReorderQueue}
                  onClearUpNext={onClearUpNext}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex-1 min-h-0 flex flex-col">
            <div className="flex justify-center pb-3">
              <div className="inline-flex items-center p-1 rounded-full bg-white/[0.08] backdrop-blur-2xl">
                {(
                  [
                    { id: 'cover', label: 'Sampul' },
                    { id: 'lyrics', label: 'Lirik' },
                    { id: 'queue', label: 'Antrean' },
                    { id: 'chords', label: 'Chord' },
                  ] as Array<{ id: FullPlayerCenterMode; label: string }>
                ).map((tab) => {
                  const active = focusMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFocusMode(tab.id)}
                      className={`relative px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                        active ? 'text-black' : 'text-white/[0.75] hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="focusModePill"
                          transition={AURORA_SPRINGS.navLens}
                          className="absolute inset-0 rounded-full bg-white"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 max-w-[660px] w-full mx-auto px-8 pb-3 flex">
              <FullPlayerStage
                centerMode={focusMode}
                track={track}
                art={art}
                lyrics={lyrics}
                isLoadingLyrics={isLoadingLyrics}
                lyricsTimingOffsetSeconds={lyricsTimingOffsetSeconds}
                playbackRate={playbackRate}
                translateLang={translateLang}
                translatedLines={translatedLines}
                isTranslatingLyrics={isTranslatingLyrics}
                isPlaying={isPlaying}
                isLiked={isLiked}
                currentTime={currentTime}
                safeDur={safeDur}
                queue={queue}
                currentIndex={currentIndex}
                onPrev={onPrev}
                onNext={onNext}
                onToggleLike={onToggleLike}
                onSeekAndPlay={onSeekAndPlay}
                onTranslateChange={onTranslateChange}
                onNudgeLyricsOffset={onNudgeLyricsOffset}
                onResetLyricsOffset={onResetLyricsOffset}
                onJumpToQueue={onJumpToQueue}
                onRemoveFromQueue={onRemoveFromQueue}
                onReorderQueue={onReorderQueue}
                onClearUpNext={onClearUpNext}
              />
            </div>

            <div className="w-full max-w-[500px] mx-auto px-8 pb-7">{controlsCluster}</div>
          </div>
        )}
      </motion.div>
    </LayoutGroup>
  );
};
