import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import {
  ChevronDown,
  MoreHorizontal,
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
  MarqueeText,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';
import {
  FullPlayerStage,
  type FullPlayerCenterMode,
} from '../components/FullPlayerStage';

export type { FullPlayerCenterMode };

interface FullscreenCinemaViewProps {
  track: Track | null;
  lyrics: TrackLyrics | null;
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
 * Exact 1:1 Desktop Port of Aurora-iOS `FullPlayerView.swift` & `SyncedLyricsView.swift`:
 * - Living 3-color MeshGradient + breathing blurred album artwork (`AmbientMeshBackdrop`)
 * - Shared-element `layoutId` gliding pills (`Cover | Lirik | Chord`)
 * - Interactive `FullPlayerStage` (120Hz 3D swipeable cover, unboxed depth-blur karaoke, chords)
 * - Sleek iOS glass scrubber (clean bar at rest -> spring expand + glowing knob + glass time bubble on hover/drag)
 * - Blooming white halo glow behind Play/Pause + Play<->Pause icon morph + Shuffle Toast Pill
 */
export const FullscreenCinemaView: React.FC<FullscreenCinemaViewProps> = ({
  track,
  lyrics,
  translateLang,
  translatedLines,
  isTranslatingLyrics,
  isPlaying,
  currentTime,
  duration,
  streamBadge,
  playbackRate,
  effectTemplate,
  shuffleToast,
  initialMode = 'cover',
  isLiked,
  isOffline,
  isDownloading,
  shuffleMode,
  repeatMode,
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
  const prefersReduced = useReducedMotion();
  const [centerMode, setCenterMode] = useState<FullPlayerCenterMode>(initialMode);

  // Interactive Living Scrubber state
  const scrubberRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const currentTimeRef = useRef(currentTime);
  const onSeekToRef = useRef(onSeekTo);
  currentTimeRef.current = currentTime;
  onSeekToRef.current = onSeekTo;

  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [isHoveringBar, setIsHoveringBar] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);

  useEffect(() => {
    setCenterMode(initialMode);
  }, [initialMode]);

  // Prevent stuck isSeeking if Full Player unmounts mid-drag (e.g., pressing Escape or F)
  useEffect(() => {
    return () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        onSeekToRef.current(currentTimeRef.current);
      }
    };
  }, []);

  const activeEffectLabel = useMemo(() => {
    if (effectTemplate !== 'original') {
      const found = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === effectTemplate);
      if (found) return found.label.toUpperCase();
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
    onBeginSeek(info.sec);
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    if (isDraggingRef.current) {
      onBeginSeek(info.sec);
    }
  };

  const handleScrubUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const info = computeSeekFromClientX(e.clientX);
    onSeekTo(info.sec);
  };

  const handleScrubCancel = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    if (e && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    onSeekTo(currentTime);
  };

  const scrubberActive = isDraggingBar || isHoveringBar;
  const animateLive = isPlaying && !prefersReduced;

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
      className="isolate fixed inset-0 z-[70] bg-[#050508] flex flex-col overflow-hidden"
    >
      {/* Exact 1:1 Aurora-iOS Living MeshGradient + Breathing Blurred Album Photo */}
      <AmbientMeshBackdrop artworkUrl={art} isPlaying={isPlaying} />

      {/* Top Bar (Exact Aurora iOS glass circles + centered codec pill) */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-6 pb-2.5 max-w-[780px] w-full mx-auto">
        <TactileBounceButton
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-2xl border border-white/[0.14] flex items-center justify-center text-white transition-colors"
          aria-label="Tutup pemutar"
        >
          <ChevronDown className="w-5 h-5" />
        </TactileBounceButton>

        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={-1}
          onClick={() => {
            onClose();
            onOpenAudioFX();
          }}
          className="px-4 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-2xl border border-white/[0.14] flex items-center gap-2 transition-colors"
          title="Buka Efek Audio & Equalizer"
        >
          <motion.span
            animate={
              animateLive
                ? { opacity: [0.65, 1, 0.65], scale: [0.9, 1.18, 0.9] }
                : { opacity: 0.78, scale: 1 }
            }
            transition={
              animateLive
                ? { duration: 1.9, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.25 }
            }
            className="w-1.5 h-1.5 rounded-full bg-[#6bdcff] shadow-[0_0_8px_#6bdcff]"
          />
          <span className="font-mono-num text-[11px] font-bold tracking-[0.06em] text-white/90">
            {streamBadge}
          </span>
          {activeEffectLabel && (
            <>
              <span className="text-white/30">•</span>
              <span className="font-mono-num text-[10.5px] font-bold tracking-[0.05em] text-[#47ebad]">
                {activeEffectLabel}
              </span>
            </>
          )}
        </TactileGlassButton>

        <TactileBounceButton
          onClick={() => {
            onClose();
            onOpenPoster();
          }}
          className="w-11 h-11 rounded-full bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-2xl border border-white/[0.14] flex items-center justify-center text-white transition-colors"
          title="Poster & Story Studio"
          aria-label="Poster & Story Studio"
        >
          <MoreHorizontal className="w-5 h-5" />
        </TactileBounceButton>
      </div>

      {/* Centered Segmented Switcher (`Cover | Lirik | Chord`) with Framer Motion shared-element gliding pill */}
      <div className="relative z-20 flex flex-col items-center pb-3.5">
        <div className="inline-flex items-center p-1 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/[0.14]">
          {(
            [
              { id: 'cover', label: 'Cover' },
              { id: 'lyrics', label: 'Lirik' },
              { id: 'chords', label: 'Chord' },
            ] as Array<{ id: FullPlayerCenterMode; label: string }>
          ).map((tab) => {
            const active = centerMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCenterMode(tab.id)}
                className={`relative px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                  active ? 'text-black' : 'text-white/75 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="centerModePill"
                    transition={AURORA_SPRINGS.navLens}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_4px_14px_rgba(255,255,255,0.22)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Exact Aurora-iOS Shuffle Toast Pill dropping gracefully beneath segmented control */}
        <div className="h-0 relative w-full flex justify-center pointer-events-none">
          <AnimatePresence>
            {shuffleToast && (
              <motion.div
                key={shuffleToast}
                initial={{ opacity: 0, y: -6, scale: 0.9 }}
                animate={{ opacity: 1, y: 4, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.92 }}
                transition={AURORA_SPRINGS.tactileGlass}
                className="absolute top-0 z-30 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#12141c]/[0.92] backdrop-blur-2xl border border-white/[0.16] shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
              >
                {shuffleMode === 'smart' ? (
                  <Sparkles className="w-3.5 h-3.5 text-[#47ebad]" />
                ) : (
                  <Shuffle
                    className={`w-3.5 h-3.5 ${
                      shuffleMode === 'standard' ? 'text-[#6bdcff]' : 'text-white/70'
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
      </div>

      {/* Center Stage (Cover 3D Swipe / Unboxed Floating Karaoke / Chords) */}
      <FullPlayerStage
        centerMode={centerMode}
        track={track}
        art={art}
        lyrics={lyrics}
        translateLang={translateLang}
        translatedLines={translatedLines}
        isTranslatingLyrics={isTranslatingLyrics}
        isPlaying={isPlaying}
        isLiked={isLiked}
        currentTime={currentTime}
        safeDur={safeDur}
        onPrev={onPrev}
        onNext={onNext}
        onToggleLike={onToggleLike}
        onSeekAndPlay={onSeekAndPlay}
        onTranslateChange={onTranslateChange}
        onClose={onClose}
        onOpenPoster={onOpenPoster}
      />

      {/* Bottom Controls Container (Exact Aurora-iOS `05_player.png` proportions & feel) */}
      <div className="relative z-10 w-full max-w-[540px] mx-auto px-8 pb-8 space-y-4">
        {/* Title (MarqueeText) + Artist + Spring Heart Circle */}
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <MarqueeText
              text={track.title}
              className="text-[22px] font-bold tracking-tight text-white"
            />
            <p className="text-[14.5px] text-white/75 truncate mt-0.5">{track.artist}</p>
          </div>
          <TactileBounceButton
            onClick={onToggleLike}
            className={`w-11 h-11 rounded-full backdrop-blur-2xl border flex items-center justify-center shrink-0 transition-colors ${
              isLiked
                ? 'bg-[#ff578a]/[0.22] border-[#ff578a]/45'
                : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.14]'
            }`}
            aria-label={isLiked ? 'Hapus dari Disukai' : 'Sukai lagu'}
          >
            <motion.span
              key={isLiked ? 'liked' : 'unliked'}
              initial={false}
              animate={isLiked ? { scale: [1, 1.35, 0.92, 1] } : { scale: 1 }}
              transition={AURORA_SPRINGS.heartBurst}
              className="flex items-center justify-center"
            >
              <Heart
                className={`w-5 h-5 ${
                  isLiked ? 'text-[#ff578a] fill-[#ff578a]' : 'text-white/[0.88]'
                }`}
              />
            </motion.span>
          </TactileBounceButton>
        </div>

        {/* Exact Aurora-iOS Living Glass Scrubber (clean bar at rest -> spring expand + glowing knob on hover/drag!) */}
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
            {/* Spring-animated floating glass timestamp bubble (Motion x: '-50%' preserves exact centering) */}
            <AnimatePresence>
              {hoverSeek && (
                <motion.div
                  initial={{ opacity: 0, x: '-50%', y: 4, scale: 0.88 }}
                  animate={{ opacity: 1, x: '-50%', y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: '-50%', y: 4, scale: 0.88 }}
                  transition={AURORA_SPRINGS.scrubber}
                  style={{ left: `${hoverSeek.xPct}%` }}
                  className="absolute -top-7 px-2.5 py-0.5 rounded-full bg-white text-black font-mono-num text-[11px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.45)] pointer-events-none"
                >
                  {formatDuration(hoverSeek.sec)}
                </motion.div>
              )}
            </AnimatePresence>

            {/* GPU-accelerated Expanding Glass Track (scaleY: 0.55 rest -> 0.80 hover -> 1.0 drag on 10px track) */}
            <motion.div
              animate={{ scaleY: isDraggingBar ? 1 : isHoveringBar ? 0.8 : 0.55 }}
              transition={AURORA_SPRINGS.scrubber}
              className="w-full h-[10px] rounded-full bg-white/[0.22] overflow-hidden origin-center will-change-transform"
            >
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full ${
                  isPlaying
                    ? 'aurora-scrubber-fill-live shadow-[0_0_16px_rgba(107,220,255,0.68)]'
                    : 'bg-gradient-to-r from-white to-[#6bdcff]'
                }`}
              />
            </motion.div>

            {/* Glowing White Handle — dead-centered with Motion x: '-50%', pops ONLY on hover/drag! */}
            <motion.div
              initial={false}
              animate={{
                x: '-50%',
                scale: isDraggingBar ? 1.12 : scrubberActive ? 0.94 : 0,
                opacity: scrubberActive ? 1 : 0,
              }}
              transition={AURORA_SPRINGS.scrubber}
              style={{ left: `${progressPct}%` }}
              className="absolute w-[18px] h-[18px] rounded-full bg-white shadow-[0_0_18px_rgba(107,220,255,0.92)] pointer-events-none"
            />
          </div>
          <div className="flex justify-between font-mono-num text-[12px] text-white/65">
            <span>{formatDuration(currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>
        </div>

        {/* Exact Aurora-iOS Transport Row (blooming halo Play/Pause + icon morph + active dots) */}
        <div className="flex items-center justify-between px-2">
          <div className="relative flex flex-col items-center">
            <TactileBounceButton
              onClick={onCycleShuffle}
              aria-label="Mode Acak"
              className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                shuffleMode === 'smart'
                  ? 'text-[#47ebad] bg-[#47ebad]/[0.12]'
                  : shuffleMode === 'standard'
                    ? 'text-[#6bdcff]'
                    : 'text-white/80 hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
              <AnimatePresence>
                {shuffleMode === 'smart' && (
                  <motion.span
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={AURORA_SPRINGS.heartBurst}
                    className="absolute top-1.5 right-1.5"
                  >
                    <Sparkles className="w-3 h-3 text-[#47ebad]" />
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
              className={`w-1.5 h-1.5 rounded-full -mt-1 ${
                shuffleMode === 'smart' ? 'bg-[#47ebad]' : 'bg-[#6bdcff]'
              }`}
            />
          </div>

          <TactileBounceButton
            onClick={onPrev}
            aria-label="Lagu Sebelumnya"
            className="w-12 h-12 rounded-full text-white hover:bg-white/[0.10] flex items-center justify-center transition-colors"
          >
            <SkipBack className="w-7 h-7 fill-current" />
          </TactileBounceButton>

          {/* Centerpiece Play/Pause with exact iOS blooming 88px blurred white halo glow! */}
          <div className="relative flex items-center justify-center">
            <motion.div
              aria-hidden="true"
              animate={
                animateLive
                  ? { opacity: [0.2, 0.34, 0.2], scale: [0.95, 1.09, 0.95] }
                  : { opacity: isPlaying ? 0.24 : 0.08, scale: isPlaying ? 1 : 0.88 }
              }
              transition={
                animateLive
                  ? { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.35 }
              }
              className="pointer-events-none absolute w-[88px] h-[88px] rounded-full bg-white blur-[22px]"
            />
            <TactileBounceButton
              pressedScale={0.88}
              hoverScale={1.06}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
              className="relative z-10 w-[70px] h-[70px] rounded-full bg-white text-black shadow-[0_12px_36px_rgba(255,255,255,0.28)] flex items-center justify-center"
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
                    <Pause className="w-7 h-7 fill-current" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="play-icon"
                    initial={{ scale: 0.65, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.65, opacity: 0 }}
                    transition={{ duration: 0.14 }}
                  >
                    <Play className="w-7 h-7 fill-current ml-1" />
                  </motion.span>
                )}
              </AnimatePresence>
            </TactileBounceButton>
          </div>

          <TactileBounceButton
            onClick={onNext}
            aria-label="Lagu Berikutnya"
            className="w-12 h-12 rounded-full text-white hover:bg-white/[0.10] flex items-center justify-center transition-colors"
          >
            <SkipForward className="w-7 h-7 fill-current" />
          </TactileBounceButton>

          <div className="relative flex flex-col items-center">
            <TactileBounceButton
              onClick={onCycleRepeat}
              aria-label="Mode Ulang"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                repeatMode !== 'off' ? 'text-[#6bdcff]' : 'text-white/80 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </TactileBounceButton>
            <motion.span
              animate={{
                scale: repeatMode !== 'off' ? 1 : 0,
                opacity: repeatMode !== 'off' ? 1 : 0,
              }}
              transition={AURORA_SPRINGS.tactileBounce}
              className="w-1.5 h-1.5 rounded-full -mt-1 bg-[#6bdcff]"
            />
          </div>
        </div>

        {/* Exact Aurora-iOS 6-Icon Translucent Glass Utility Capsule */}
        <div className="flex items-center justify-between px-5 py-2.5 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/[0.14]">
          <TactileBounceButton
            onClick={() => setCenterMode(centerMode === 'lyrics' ? 'cover' : 'lyrics')}
            className={`p-1.5 rounded-full transition-colors ${
              centerMode === 'lyrics'
                ? 'text-[#6bdcff] bg-white/[0.12]'
                : 'text-white/[0.82] hover:text-white'
            }`}
            title="Lirik Karaoke"
            aria-label="Lirik Karaoke"
          >
            <MessageSquareQuote className="w-[19px] h-[19px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={() => {
              onClose();
              onOpenPoster();
            }}
            className="p-1.5 rounded-full text-white/[0.82] hover:text-white transition-colors"
            title="Poster & Story Studio"
            aria-label="Poster & Story Studio"
          >
            <ImageIcon className="w-[19px] h-[19px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={() => {
              onClose();
              onOpenSync();
            }}
            className="p-1.5 rounded-full text-white/[0.82] hover:text-white transition-colors"
            title="Dengar Bersama"
            aria-label="Dengar Bersama"
          >
            <Users className="w-[19px] h-[19px]" />
          </TactileBounceButton>

          <TactileBounceButton
            onClick={() => {
              onClose();
              onOpenAudioFX();
            }}
            className="p-1.5 rounded-full text-white/[0.82] hover:text-white transition-colors"
            title="Template Audio 8D / Slowed & EQ"
            aria-label="Template Audio 8D / Slowed & EQ"
          >
            <Sliders className="w-[19px] h-[19px]" />
          </TactileBounceButton>

          <TactileBounceButton
            disabled={isOffline || isDownloading}
            onClick={onDownloadOffline}
            className={`p-1.5 rounded-full transition-colors ${
              isOffline ? 'text-[#47ebad]' : 'text-white/[0.82] hover:text-white'
            }`}
            title={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
            aria-label={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
          >
            {isDownloading ? (
              <Loader2 className="w-[19px] h-[19px] animate-spin text-[#6bdcff]" />
            ) : isOffline ? (
              <Check className="w-[19px] h-[19px]" />
            ) : (
              <Download className="w-[19px] h-[19px]" />
            )}
          </TactileBounceButton>

          <TactileBounceButton
            onClick={() => {
              onClose();
              onOpenQueue();
            }}
            className="p-1.5 rounded-full text-white/[0.82] hover:text-white transition-colors"
            title="Antrean"
            aria-label="Antrean"
          >
            <ListMusic className="w-[19px] h-[19px]" />
          </TactileBounceButton>
        </div>
      </div>
    </motion.div>
    </LayoutGroup>
  );
};
