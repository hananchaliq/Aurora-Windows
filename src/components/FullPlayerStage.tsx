import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { ChevronUp, ChevronDown, Trash2 } from 'lucide-react';
import {
  upgradeArtworkURL,
  type LyricsTranslateLang,
  type Track,
  type TrackLyrics,
} from '../types/music';
import { findActiveLyricIndex } from '../core/lrcParser';
import {
  generateChordChart,
  recommendedEasySetting,
  transposeChord,
} from '../core/guitarChordService';
import { KaraokeLineText } from './KaraokeLineText';
import {
  AURORA_SPRINGS,
  BeatReactiveGlow,
  DoubleTapHeartBurst,
  LiveAudioVisualizerBars,
  TactileBounceButton,
  TactileGlassButton,
  smoothScrollContainerTo,
} from './AuroraMotion';

export type FullPlayerCenterMode = 'cover' | 'lyrics' | 'chords' | 'queue';

interface CoverStageProps {
  track: Track;
  art: string;
  isPlaying: boolean;
  isLiked: boolean;
  compact?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: () => void;
}

export const FullPlayerCoverArtwork: React.FC<CoverStageProps> = ({
  track,
  art,
  isPlaying,
  isLiked,
  compact = false,
  onPrev,
  onNext,
  onToggleLike,
}) => {
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const lastTapAtRef = useRef(0);
  const lastBurstAtRef = useRef(0);
  const wasDraggedRef = useRef(false);
  const dragResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current);
    };
  }, []);

  const triggerHeartBurst = () => {
    if (wasDraggedRef.current) return;
    const now = Date.now();
    if (now - lastBurstAtRef.current < 320) return;
    lastBurstAtRef.current = now;
    if (!isLiked) onToggleLike();
    setHeartBurstKey((k) => k + 1);
  };

  const dragX = useMotionValue(0);
  const coverRotateY = useTransform(dragX, [-170, 0, 170], [-14, 0, 14]);
  const coverRotateZ = useTransform(dragX, [-170, 0, 170], [-4.5, 0, 4.5]);
  const coverOpacity = useTransform(dragX, [-200, 0, 200], [0.74, 1, 0.74]);

  const handleCoverDragStart = () => {
    wasDraggedRef.current = true;
    lastTapAtRef.current = 0;
  };

  const handleCoverDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -75 || info.velocity.x < -480) {
      onNext();
    } else if (info.offset.x > 75 || info.velocity.x > 480) {
      onPrev();
    }
    if (dragResetTimerRef.current !== null) window.clearTimeout(dragResetTimerRef.current);
    dragResetTimerRef.current = window.setTimeout(() => {
      wasDraggedRef.current = false;
    }, 140);
  };

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ perspective: 1100 }}>
      <BeatReactiveGlow
        isPlaying={isPlaying}
        color="rgba(76, 201, 240, 0.20)"
        intensity={0.55}
        className="absolute -inset-6 rounded-[36px] blur-3xl"
      />
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.44}
        onDragStart={handleCoverDragStart}
        onDragEnd={handleCoverDragEnd}
        style={{
          x: dragX,
          rotateY: coverRotateY,
          rotate: coverRotateZ,
          opacity: coverOpacity,
        }}
        animate={{
          scale: isPlaying ? 1.0 : 0.92,
        }}
        whileTap={{ scale: isPlaying ? 0.97 : 0.89 }}
        transition={AURORA_SPRINGS.artwork}
        onPointerUp={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (wasDraggedRef.current || Math.abs(dragX.get()) > 10) return;
          const now = Date.now();
          if (now - lastTapAtRef.current < 360) {
            lastTapAtRef.current = 0;
            triggerHeartBurst();
          } else {
            lastTapAtRef.current = now;
          }
        }}
        onDoubleClick={(e) => {
          if (e.button !== 0 || wasDraggedRef.current || Math.abs(dragX.get()) > 10) return;
          triggerHeartBurst();
        }}
        title="Geser kiri/kanan untuk ganti lagu • Klik 2x untuk Sukai"
        className={`relative ${
          compact ? 'w-[min(360px,43vh)]' : 'w-[min(390px,46vh)]'
        } aspect-square rounded-[22px] overflow-hidden cursor-grab active:cursor-grabbing select-none aurora-artwork-ring ${
          isPlaying
            ? 'shadow-[0_28px_72px_rgba(0,0,0,0.68)]'
            : 'shadow-[0_16px_42px_rgba(0,0,0,0.52)]'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={track.id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.03 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full h-full"
          >
            {art ? (
              <img
                src={art}
                alt={track.title}
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <div className="w-full h-full bg-[#121319] flex items-center justify-center text-white/30 text-5xl">
                ♪
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <DoubleTapHeartBurst triggerKey={heartBurstKey} />
      </motion.div>
    </div>
  );
};

interface FullPlayerStageProps {
  centerMode: FullPlayerCenterMode;
  track: Track;
  art: string;
  lyrics: TrackLyrics | null;
  isLoadingLyrics?: boolean;
  lyricsTimingOffsetSeconds: number;
  playbackRate: number;
  translateLang: LyricsTranslateLang;
  translatedLines: string[] | null;
  isTranslatingLyrics: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  currentTime: number;
  safeDur: number;
  queue: Track[];
  currentIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: () => void;
  onSeekAndPlay: (sec: number) => void;
  onTranslateChange: (lang: LyricsTranslateLang) => void;
  onNudgeLyricsOffset: (deltaSec: number) => void;
  onResetLyricsOffset: () => void;
  onJumpToQueue: (idx: number) => void;
  onRemoveFromQueue: (idx: number) => void;
  onReorderQueue: (fromIdx: number, toIdx: number) => void;
  onClearUpNext: () => void;
}

export const FullPlayerStage: React.FC<FullPlayerStageProps> = ({
  centerMode,
  track,
  art,
  lyrics,
  isLoadingLyrics = false,
  lyricsTimingOffsetSeconds,
  playbackRate,
  translateLang,
  translatedLines,
  isTranslatingLyrics,
  isPlaying,
  isLiked,
  currentTime,
  safeDur,
  queue,
  currentIndex,
  onPrev,
  onNext,
  onToggleLike,
  onSeekAndPlay,
  onTranslateChange,
  onNudgeLyricsOffset,
  onResetLyricsOffset,
  onJumpToQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onClearUpNext,
}) => {
  const prefersReduced = useReducedMotion();
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [userScrollPaused, setUserScrollPaused] = useState(false);
  const [dragQueueIdx, setDragQueueIdx] = useState<number | null>(null);
  const [dragOverQueueIdx, setDragOverQueueIdx] = useState<number | null>(null);

  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const activeLyricRef = useRef<HTMLButtonElement>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const cancelScrollRef = useRef<(() => void) | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);
  const snappedKeyRef = useRef<string>('');

  useEffect(() => {
    setTranspose(0);
    setCapo(0);
    setUserScrollPaused(false);
    snappedKeyRef.current = '';
  }, [track.id]);

  useEffect(() => {
    if (centerMode !== 'lyrics') {
      snappedKeyRef.current = '';
    }
  }, [centerMode]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      cancelScrollRef.current?.();
    };
  }, []);

  const activeIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime, playbackRate, lyricsTimingOffsetSeconds);
  }, [lyrics, currentTime, playbackRate, lyricsTimingOffsetSeconds]);

  const scrollToActiveLyric = useCallback(
    (instant = false) => {
      const container = lyricsContainerRef.current;
      const el = activeLyricRef.current;
      if (!container || !el) return;
      cancelScrollRef.current?.();
      const targetTop = Math.max(0, el.offsetTop + el.clientHeight / 2 - container.clientHeight * 0.36);
      if (instant || prefersReduced) {
        programmaticScrollUntilRef.current = Date.now() + 120;
        container.scrollTop = targetTop;
        cancelScrollRef.current = null;
      } else {
        programmaticScrollUntilRef.current = Date.now() + 620;
        cancelScrollRef.current = smoothScrollContainerTo(container, targetTop, 520);
      }
    },
    [prefersReduced]
  );

  useEffect(() => {
    if (centerMode !== 'lyrics' || activeIdx < 0 || userScrollPaused) return;
    const snapKey = `${track.id}_${lyrics?.lines.length ?? 0}`;
    const shouldInstantSnap = snappedKeyRef.current !== snapKey;
    snappedKeyRef.current = snapKey;
    const raf = window.requestAnimationFrame(() => scrollToActiveLyric(shouldInstantSnap));
    return () => {
      window.cancelAnimationFrame(raf);
      cancelScrollRef.current?.();
    };
  }, [activeIdx, centerMode, track.id, lyrics?.lines.length, userScrollPaused, scrollToActiveLyric]);

  const handleManualLyricsScroll = useCallback(() => {
    cancelScrollRef.current?.();
    setUserScrollPaused(true);
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setUserScrollPaused(false), 3500);
  }, []);

  const handleScrollEvent = useCallback(() => {
    // Detect scrollbar drag / keyboard scroll cleanly without falsely triggering on programmatic auto-scroll
    if (Date.now() < programmaticScrollUntilRef.current) return;
    handleManualLyricsScroll();
  }, [handleManualLyricsScroll]);

  const chordSheet = useMemo(() => generateChordChart(track, lyrics), [track, lyrics]);
  const effectiveShift = transpose - capo;

  const currentQueueTrack = currentIndex >= 0 ? queue[currentIndex] : null;
  const upcomingEntries = useMemo(
    () =>
      queue
        .map((item, idx) => ({ item, idx }))
        .filter(({ idx }) => idx > currentIndex),
    [queue, currentIndex]
  );

  const formattedOffset =
    lyricsTimingOffsetSeconds === 0
      ? '0.0s'
      : `${lyricsTimingOffsetSeconds > 0 ? '+' : ''}${lyricsTimingOffsetSeconds.toFixed(1)}s`;

  return (
    <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center w-full h-full">
      <AnimatePresence mode="wait">
        {centerMode === 'cover' && (
          <motion.div
            key="stage-cover"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -8 }}
            transition={AURORA_SPRINGS.glass}
          >
            <FullPlayerCoverArtwork
              track={track}
              art={art}
              isPlaying={isPlaying}
              isLiked={isLiked}
              onPrev={onPrev}
              onNext={onNext}
              onToggleLike={onToggleLike}
            />
          </motion.div>
        )}

        {centerMode === 'lyrics' && (
          <motion.div
            key="stage-lyrics"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full h-full flex flex-col"
          >
            {/* Single compact lyrics utility bar: Timing calibration + Translation */}
            <div className="flex items-center justify-between gap-2 pb-2.5">
              {lyrics?.isSynced ? (
                <div
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white/[0.07]"
                  title="Kalibrasi sinkronisasi lirik"
                >
                  <button
                    type="button"
                    onClick={() => onNudgeLyricsOffset(-0.2)}
                    className="px-2 py-0.5 rounded-full text-[12px] font-mono-num font-semibold text-white/[0.72] hover:text-white hover:bg-white/[0.10] transition-colors"
                    aria-label="Mundurkan lirik 0.2 detik"
                  >
                    −0.2s
                  </button>
                  <button
                    type="button"
                    onClick={onResetLyricsOffset}
                    className={`px-2 py-0.5 rounded-full text-[12px] font-mono-num font-semibold transition-colors ${
                      lyricsTimingOffsetSeconds !== 0
                        ? 'text-[#4cc9f0] bg-white/[0.10]'
                        : 'text-white/[0.70] hover:text-white'
                    }`}
                    title="Reset offset lirik ke 0.0s"
                  >
                    {formattedOffset}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeLyricsOffset(0.2)}
                    className="px-2 py-0.5 rounded-full text-[12px] font-mono-num font-semibold text-white/[0.72] hover:text-white hover:bg-white/[0.10] transition-colors"
                    aria-label="Majukan lirik 0.2 detik"
                  >
                    +0.2s
                  </button>
                </div>
              ) : (
                <span className="text-[12.5px] font-medium text-white/[0.62]">
                  {lyrics?.source || 'Lirik'}
                </span>
              )}

              <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-white/[0.07]">
                {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => {
                  const active = translateLang === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => onTranslateChange(lang)}
                      className={`relative px-2.5 py-0.5 rounded-full text-[12px] font-semibold transition-colors ${
                        active ? 'text-black' : 'text-white/[0.72] hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="fullLyricsLangPill"
                          transition={AURORA_SPRINGS.navLens}
                          className="absolute inset-0 rounded-full bg-white"
                        />
                      )}
                      <span className="relative z-10">
                        {lang === 'off' ? 'Asli' : lang === 'id' ? 'ID' : 'EN'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={lyricsContainerRef}
                tabIndex={0}
                onWheel={handleManualLyricsScroll}
                onTouchStart={handleManualLyricsScroll}
                onScroll={handleScrollEvent}
                onKeyDown={(e) => {
                  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
                    handleManualLyricsScroll();
                  }
                }}
                className="aurora-no-scrollbar relative flex-1 overflow-y-auto px-2 space-y-5 py-14 outline-none"
                style={{
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
                }}
              >
                {isLoadingLyrics ? (
                  <div className="text-[14px] text-white/[0.64] text-center py-20">
                    Mencari lirik lagu...
                  </div>
                ) : !lyrics || lyrics.lines.length === 0 ? (
                  <div className="text-center py-20 space-y-2 max-w-[360px] mx-auto">
                    <div className="font-display text-[17px] font-bold text-white/[0.90]">
                      Lirik tidak tersedia
                    </div>
                    <p className="text-[13px] text-white/[0.62] leading-relaxed">
                      Lirik untuk lagu atau trek instrumental ini belum tersedia saat ini.
                    </p>
                  </div>
                ) : !lyrics.isSynced ? (
                  <div className="space-y-4">
                    {lyrics.lines.map((line, idx) => (
                      <div key={line.id} className="px-1 py-0.5 text-left">
                        <KaraokeLineText
                          text={line.text}
                          lineStart={0}
                          lineEnd={1}
                          currentTime={0}
                          isActive={false}
                          isPast={false}
                          isSynced={false}
                          size="lg"
                        />
                        {translateLang !== 'off' && (
                          <span className="block mt-1.5 text-[14.5px] font-medium text-[#4cc9f0]/85">
                            {isTranslatingLyrics ? 'Menerjemahkan...' : translatedLines?.[idx] || ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  lyrics.lines.map((line, idx) => {
                    const isActive = idx === activeIdx;
                    const isPast = activeIdx >= 0 && idx < activeIdx;
                    const startTime = line.timeSeconds ?? 0;
                    const nextTime =
                      lyrics.lines[idx + 1]?.timeSeconds ?? Math.min(safeDur, startTime + 4.2);

                    return (
                      <motion.button
                        key={line.id}
                        ref={isActive ? activeLyricRef : undefined}
                        type="button"
                        onClick={() => {
                          setUserScrollPaused(false);
                          onSeekAndPlay(Math.max(0, startTime - lyricsTimingOffsetSeconds));
                          window.requestAnimationFrame(() => scrollToActiveLyric(false));
                        }}
                        animate={{
                          scale: isActive ? 1.0 : 0.94,
                          opacity: isActive ? 1 : isPast ? 0.36 : 0.56,
                        }}
                        whileHover={{ opacity: 1, scale: isActive ? 1.0 : 0.97 }}
                        whileTap={{ scale: 0.955 }}
                        transition={AURORA_SPRINGS.lyric}
                        style={{ transformOrigin: 'left center' }}
                        className="group block w-full text-left px-1 py-1 rounded-[12px] will-change-transform"
                      >
                        <KaraokeLineText
                          text={line.text}
                          words={line.words}
                          lineStart={startTime}
                          lineEnd={nextTime}
                          currentTime={currentTime}
                          playbackRate={playbackRate}
                          timingOffsetSeconds={lyricsTimingOffsetSeconds}
                          isActive={isActive}
                          isPast={isPast}
                          isSynced
                          size="lg"
                        />
                        {translateLang !== 'off' && (
                          <span
                            className={`block mt-1.5 text-[14.5px] font-medium transition-opacity ${
                              isActive ? 'text-[#4cc9f0]' : 'text-[#4cc9f0]/60'
                            }`}
                          >
                            {isTranslatingLyrics ? 'Menerjemahkan...' : translatedLines?.[idx] || ''}
                          </span>
                        )}
                      </motion.button>
                    );
                  })
                )}
              </div>

              <AnimatePresence>
                {userScrollPaused && lyrics?.isSynced && activeIdx >= 0 && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 12, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.92 }}
                    transition={AURORA_SPRINGS.tactileGlass}
                    onClick={() => {
                      setUserScrollPaused(false);
                      scrollToActiveLyric(false);
                    }}
                    className="absolute bottom-4 right-3 px-4 py-1.5 rounded-full bg-white text-black text-[12.5px] font-bold shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                  >
                    Ikuti lirik
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}

        {centerMode === 'queue' && (
          <motion.div
            key="stage-queue"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full h-full flex flex-col"
          >
            <div className="aurora-no-scrollbar flex-1 overflow-y-auto space-y-5 pr-1 pb-6">
              {queue.length === 0 ? (
                <div className="text-[13.5px] text-white/[0.62] py-16 text-center">
                  Antrean masih kosong.
                </div>
              ) : (
                <>
                  {currentQueueTrack && (
                    <div className="space-y-2">
                      <div className="text-[12px] font-semibold uppercase tracking-wider text-white/[0.58] px-1">
                        Sedang Diputar
                      </div>
                      <div className="flex items-center gap-3 p-2.5 rounded-[14px] bg-white/[0.10]">
                        <div className="relative w-11 h-11 rounded-[10px] overflow-hidden shrink-0 bg-[#121319] aurora-artwork-ring">
                          <img
                            src={upgradeArtworkURL(currentQueueTrack.thumbnailURL, currentQueueTrack.id)}
                            alt={currentQueueTrack.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14.5px] font-bold text-[#4cc9f0] truncate">
                            {currentQueueTrack.title}
                          </div>
                          <div className="text-[13px] text-white/[0.64] truncate">
                            {currentQueueTrack.artist}
                          </div>
                        </div>
                        <LiveAudioVisualizerBars
                          isPlaying={isPlaying}
                          tint="#4cc9f0"
                          barWidth={2.4}
                          maxHeight={14}
                          className="mr-1 shrink-0"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[12px] font-semibold uppercase tracking-wider text-white/[0.58]">
                        Berikutnya ({upcomingEntries.length})
                      </span>
                      {upcomingEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearUpNext}
                          className="text-[12px] font-semibold text-white/[0.64] hover:text-white transition-colors"
                        >
                          Bersihkan
                        </button>
                      )}
                    </div>

                    {upcomingEntries.length === 0 ? (
                      <div className="text-[13px] text-white/[0.54] px-1 py-6">
                        Tidak ada lagu berikutnya di antrean.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {upcomingEntries.map(({ item, idx }, pos) => (
                          <div
                            key={`${item.id}_${idx}`}
                            draggable
                            onDragStart={() => setDragQueueIdx(idx)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverQueueIdx !== idx) setDragOverQueueIdx(idx);
                            }}
                            onDragEnd={() => {
                              setDragQueueIdx(null);
                              setDragOverQueueIdx(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (dragQueueIdx !== null && dragQueueIdx !== idx) {
                                onReorderQueue(dragQueueIdx, idx);
                              }
                              setDragQueueIdx(null);
                              setDragOverQueueIdx(null);
                            }}
                            className={`group flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.07] transition-colors ${
                              dragOverQueueIdx === idx && dragQueueIdx !== null && dragQueueIdx !== idx
                                ? 'ring-1 ring-[#4cc9f0]/60'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onJumpToQueue(idx)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left"
                            >
                              <img
                                src={upgradeArtworkURL(item.thumbnailURL, item.id)}
                                alt={item.title}
                                className="w-10 h-10 rounded-[9px] object-cover shrink-0 bg-[#121319] aurora-artwork-ring"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-[14px] font-semibold text-white/[0.94] truncate">
                                  {item.title}
                                </div>
                                <div className="text-[12.5px] text-white/[0.64] truncate">
                                  {item.artist}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                              <TactileBounceButton
                                disabled={pos === 0}
                                onClick={() => onReorderQueue(idx, idx - 1)}
                                className="w-7 h-7 rounded-full hover:bg-white/10 text-white/[0.60] hover:text-white disabled:opacity-25 flex items-center justify-center"
                                title="Naikkan"
                                aria-label="Naikkan di antrean"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </TactileBounceButton>
                              <TactileBounceButton
                                disabled={pos === upcomingEntries.length - 1}
                                onClick={() => onReorderQueue(idx, idx + 1)}
                                className="w-7 h-7 rounded-full hover:bg-white/10 text-white/[0.60] hover:text-white disabled:opacity-25 flex items-center justify-center"
                                title="Turunkan"
                                aria-label="Turunkan di antrean"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </TactileBounceButton>
                              <TactileBounceButton
                                onClick={() => onRemoveFromQueue(idx)}
                                className="w-7 h-7 rounded-full hover:bg-white/10 text-white/[0.60] hover:text-[#fa2d55] flex items-center justify-center"
                                title="Hapus dari antrean"
                                aria-label="Hapus dari antrean"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </TactileBounceButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}

        {centerMode === 'chords' && chordSheet && (
          <motion.div
            key="stage-chords"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full h-full flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 gap-2">
              <div className="flex items-center gap-2.5 text-[12.5px] text-white/[0.76]">
                <span>
                  Nada:{' '}
                  <strong className="text-white">
                    {transposeChord(chordSheet.detectedKey, effectiveShift)}
                  </strong>
                </span>
                <div className="inline-flex items-center gap-1 bg-white/[0.08] rounded-full px-2 py-0.5">
                  <button
                    type="button"
                    aria-label="Turunkan nada"
                    onClick={() => setTranspose((v) => Math.max(-6, v - 1))}
                    className="px-1.5 text-white hover:text-[#4cc9f0]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[12px]">
                    Geser {transpose > 0 ? `+${transpose}` : transpose}
                  </span>
                  <button
                    type="button"
                    aria-label="Naikkan nada"
                    onClick={() => setTranspose((v) => Math.min(6, v + 1))}
                    className="px-1.5 text-white hover:text-[#4cc9f0]"
                  >
                    +
                  </button>
                </div>
                <div className="inline-flex items-center gap-1 bg-white/[0.08] rounded-full px-2 py-0.5">
                  <button
                    type="button"
                    aria-label="Turunkan capo"
                    onClick={() => setCapo((v) => Math.max(0, v - 1))}
                    className="px-1.5 text-white hover:text-[#4cc9f0]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[12px]">Capo {capo}</span>
                  <button
                    type="button"
                    aria-label="Naikkan capo"
                    onClick={() => setCapo((v) => Math.min(7, v + 1))}
                    className="px-1.5 text-white hover:text-[#4cc9f0]"
                  >
                    +
                  </button>
                </div>
              </div>
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={-1}
                onClick={() => {
                  const easy = recommendedEasySetting(
                    chordSheet.detectedKey,
                    chordSheet.isMinorKey
                  );
                  setTranspose(easy.transpose);
                  setCapo(easy.capo);
                }}
                className="px-3.5 py-1 rounded-full bg-white text-black text-[12px] font-bold"
              >
                Kunci Mudah
              </TactileGlassButton>
            </div>
            <div className="aurora-no-scrollbar flex-1 overflow-y-auto space-y-2.5 pr-1">
              {chordSheet.lines.map((cl) => (
                <TactileGlassButton
                  key={cl.id}
                  pressedScale={0.985}
                  hoverLift={0}
                  onClick={() => {
                    if (cl.timeSeconds !== null) onSeekAndPlay(cl.timeSeconds);
                  }}
                  className="w-full text-left p-3 rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] transition-colors"
                >
                  <div className="flex flex-wrap items-end gap-x-2.5 gap-y-2">
                    {cl.segments.map((seg) => (
                      <div key={seg.id} className="inline-flex flex-col">
                        {seg.chord && (
                          <span className="self-start mb-1 px-1.5 py-0.5 rounded bg-[#4cc9f0]/15 text-[#4cc9f0] text-[12px] font-bold font-mono-num">
                            {transposeChord(seg.chord, effectiveShift)}
                          </span>
                        )}
                        <span className="text-[13.5px] text-white/[0.88]">{seg.words}</span>
                      </div>
                    ))}
                  </div>
                </TactileGlassButton>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
