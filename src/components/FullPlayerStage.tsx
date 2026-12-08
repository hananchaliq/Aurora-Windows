import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { Sparkles, Image as ImageIcon } from 'lucide-react';
import {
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
  DoubleTapHeartBurst,
  TactileGlassButton,
} from './AuroraMotion';

export type FullPlayerCenterMode = 'cover' | 'lyrics' | 'chords';

interface FullPlayerStageProps {
  centerMode: FullPlayerCenterMode;
  track: Track;
  art: string;
  lyrics: TrackLyrics | null;
  translateLang: LyricsTranslateLang;
  translatedLines: string[] | null;
  isTranslatingLyrics: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  currentTime: number;
  safeDur: number;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: () => void;
  onSeekAndPlay: (sec: number) => void;
  onTranslateChange: (lang: LyricsTranslateLang) => void;
  onClose: () => void;
  onOpenPoster: () => void;
}

/**
 * Center interactive stage for FullscreenCinemaView (`Cover | Lirik | Chord`):
 * - 120Hz Framer Motion 3D swipeable cover + elastic playing scale (`0.89x <-> 1.0x`) + Double-Tap Heart Burst
 * - Pure unboxed Aurora-iOS floating karaoke lyrics with optical depth blur & click-to-seek-and-play
 * - Interactive transposed Chord chart
 */
export const FullPlayerStage: React.FC<FullPlayerStageProps> = ({
  centerMode,
  track,
  art,
  lyrics,
  translateLang,
  translatedLines,
  isTranslatingLyrics,
  isPlaying,
  isLiked,
  currentTime,
  safeDur,
  onPrev,
  onNext,
  onToggleLike,
  onSeekAndPlay,
  onTranslateChange,
  onClose,
  onOpenPoster,
}) => {
  const prefersReduced = useReducedMotion();
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const activeLyricRef = useRef<HTMLButtonElement>(null);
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
  const coverRotateY = useTransform(dragX, [-170, 0, 170], [-15, 0, 15]);
  const coverRotateZ = useTransform(dragX, [-170, 0, 170], [-5.5, 0, 5.5]);
  const coverOpacity = useTransform(dragX, [-200, 0, 200], [0.72, 1, 0.72]);

  useEffect(() => {
    setTranspose(0);
    setCapo(0);
  }, [track.id]);

  const activeIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (centerMode === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  }, [activeIdx, centerMode, prefersReduced]);

  const chordSheet = useMemo(() => generateChordChart(track, lyrics), [track, lyrics]);
  const effectiveShift = transpose - capo;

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
    <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-8 py-3">
      <AnimatePresence mode="wait">
        {centerMode === 'cover' && (
          <motion.div
            key="stage-cover"
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -8 }}
            transition={AURORA_SPRINGS.glass}
            className="flex flex-col items-center justify-center"
            style={{ perspective: 1100 }}
          >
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
                scale: isPlaying ? 1.0 : 0.89,
              }}
              whileTap={{ scale: isPlaying ? 0.97 : 0.87 }}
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
              className={`relative w-[min(365px,42vh)] aspect-square rounded-[24px] overflow-hidden cursor-grab active:cursor-grabbing select-none border border-white/[0.16] ${
                isPlaying
                  ? 'shadow-[0_32px_90px_rgba(0,0,0,0.72),0_0_54px_rgba(107,220,255,0.14)]'
                  : 'shadow-[0_18px_46px_rgba(0,0,0,0.55)]'
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={track.id}
                  initial={{ opacity: 0, scale: 0.95 }}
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
                    <div className="w-full h-full bg-[#18191e] flex items-center justify-center text-white/30 text-5xl">
                      ♪
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              <DoubleTapHeartBurst triggerKey={heartBurstKey} />
            </motion.div>
          </motion.div>
        )}

        {centerMode === 'lyrics' && (
          <motion.div
            key="stage-lyrics"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full max-w-[660px] h-full flex flex-col"
          >
            {/* Exact Aurora-iOS SyncedLyricsView translucent glass toolbar */}
            <div className="flex items-center justify-between gap-3 pb-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/[0.12] text-[11.5px] font-semibold text-white/85">
                <Sparkles className="w-3.5 h-3.5 text-[#6bdcff]" />
                <span>{lyrics?.isSynced ? 'Karaoke Per-Kata' : lyrics?.source || 'Lirik Lagu'}</span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/[0.12]">
                  {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => {
                    const active = translateLang === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onTranslateChange(lang)}
                        className={`relative px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                          active ? 'text-black' : 'text-white/70 hover:text-white'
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

                <TactileGlassButton
                  pressedScale={0.94}
                  hoverLift={0}
                  onClick={() => {
                    onClose();
                    onOpenPoster();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] backdrop-blur-xl border border-white/[0.12] text-[11.5px] font-semibold text-white/85 transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#6bdcff]" />
                  <span>Poster</span>
                </TactileGlassButton>
              </div>
            </div>

            {/* Exact Aurora-iOS Unboxed Floating Karaoke Lyrics with Optical Depth Blur */}
            <div
              className="aurora-no-scrollbar flex-1 overflow-y-auto px-2 space-y-5 py-10"
              style={{
                maskImage:
                  'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)',
              }}
            >
              {!lyrics || lyrics.lines.length === 0 ? (
                <div className="text-[14px] text-white/55 text-center py-16">
                  Lirik belum tersedia untuk lagu ini.
                </div>
              ) : (
                lyrics.lines.map((line, idx) => {
                  const isActive = idx === activeIdx;
                  const isPast = activeIdx >= 0 && idx < activeIdx;
                  const isDistant = activeIdx >= 0 && Math.abs(idx - activeIdx) >= 2;
                  const startTime =
                    line.timeSeconds ??
                    safeDur * 0.06 + (idx / Math.max(1, lyrics.lines.length)) * (safeDur * 0.87);
                  const nextTime =
                    lyrics.lines[idx + 1]?.timeSeconds ?? Math.min(safeDur, startTime + 4.2);

                  return (
                    <motion.button
                      key={line.id}
                      ref={isActive ? activeLyricRef : undefined}
                      type="button"
                      onClick={() => onSeekAndPlay(startTime)}
                      animate={{
                        scale: isActive ? 1.0 : 0.96,
                        opacity: isActive ? 1 : isPast ? 0.36 : isDistant ? 0.48 : 0.62,
                      }}
                      whileHover={{ opacity: 1, scale: isActive ? 1.0 : 0.985 }}
                      whileTap={{ scale: 0.965 }}
                      transition={AURORA_SPRINGS.lyric}
                      style={{ transformOrigin: 'left center' }}
                      className={`group block w-full text-left px-1 py-1 rounded-[12px] transition-[filter] duration-300 ${
                        !isActive && isDistant ? 'blur-[0.65px] hover:blur-0' : ''
                      }`}
                    >
                      <KaraokeLineText
                        text={line.text}
                        lineStart={startTime}
                        lineEnd={nextTime}
                        currentTime={currentTime}
                        isActive={isActive}
                        isPast={isPast}
                        size="lg"
                      />
                      {translateLang !== 'off' && (
                        <span
                          className={`block mt-1.5 text-[14.5px] font-medium transition-opacity ${
                            isActive ? 'text-[#6bdcff]' : 'text-[#6bdcff]/55'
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
          </motion.div>
        )}

        {centerMode === 'chords' && chordSheet && (
          <motion.div
            key="stage-chords"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={AURORA_SPRINGS.glass}
            className="w-full max-w-[660px] h-full flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 gap-2">
              <div className="flex items-center gap-3 text-[12.5px] text-white/75">
                <span>
                  Nada:{' '}
                  <strong className="text-white">
                    {transposeChord(chordSheet.detectedKey, effectiveShift)}
                  </strong>
                </span>
                <div className="inline-flex items-center gap-1 bg-white/[0.08] backdrop-blur-xl rounded-full px-2 py-0.5 border border-white/[0.12]">
                  <button
                    type="button"
                    aria-label="Turunkan transpose"
                    onClick={() => setTranspose((v) => Math.max(-6, v - 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[11.5px]">Tr {transpose}</span>
                  <button
                    type="button"
                    aria-label="Naikkan transpose"
                    onClick={() => setTranspose((v) => Math.min(6, v + 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    +
                  </button>
                </div>
                <div className="inline-flex items-center gap-1 bg-white/[0.08] backdrop-blur-xl rounded-full px-2 py-0.5 border border-white/[0.12]">
                  <button
                    type="button"
                    aria-label="Turunkan capo"
                    onClick={() => setCapo((v) => Math.max(0, v - 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[11.5px]">Capo {capo}</span>
                  <button
                    type="button"
                    aria-label="Naikkan capo"
                    onClick={() => setCapo((v) => Math.min(7, v + 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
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
                className="px-3.5 py-1 rounded-full bg-white text-black text-[11.5px] font-bold"
              >
                Kunci Mudah
              </TactileGlassButton>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {chordSheet.lines.map((cl) => (
                <TactileGlassButton
                  key={cl.id}
                  pressedScale={0.985}
                  hoverLift={0}
                  onClick={() => {
                    if (cl.timeSeconds !== null) onSeekAndPlay(cl.timeSeconds);
                  }}
                  className="w-full text-left p-3 rounded-[14px] bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-md border border-white/[0.10] transition-colors"
                >
                  <div className="flex flex-wrap items-end gap-x-2.5 gap-y-2">
                    {cl.segments.map((seg) => (
                      <div key={seg.id} className="inline-flex flex-col">
                        {seg.chord && (
                          <span className="self-start mb-1 px-1.5 py-0.5 rounded bg-[#6bdcff]/15 text-[#6bdcff] text-[11.5px] font-bold font-mono-num">
                            {transposeChord(seg.chord, effectiveShift)}
                          </span>
                        )}
                        <span className="text-[13.5px] text-white/85">{seg.words}</span>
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
