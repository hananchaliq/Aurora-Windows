import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  formatDuration,
  upgradeArtworkURL,
  type LyricsTranslateLang,
  type RepeatMode,
  type ShuffleMode,
  type Track,
  type TrackLyrics,
} from '../types/music';
import { findActiveLyricIndex } from '../core/lrcParser';
import {
  generateChordChart,
  recommendedEasySetting,
  transposeChord,
} from '../core/guitarChordService';
import { KaraokeLineText } from '../components/KaraokeLineText';

type CenterMode = 'cover' | 'lyrics' | 'chords';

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
 * Aurora iOS FullPlayerView (v1.1.0) on Desktop:
 * - Vivid Living Blurred Album Photo Backdrop (no flat pitch-black void!)
 * - 3D Swipeable Cover Art + Double-Click Heart Burst
 * - Living Word-by-Word Synced Karaoke Lyrics + Instant Click-to-Seek-and-Play
 * - Interactive Expanding Shimmer Scrubber with Zero-Stutter Instant Seek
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
  const [centerMode, setCenterMode] = useState<CenterMode>('cover');
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);

  // Interactive Living Scrubber state
  const scrubberRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);

  // 3D Swipeable Cover & Double-Tap Heart Burst state
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const coverDragStartX = useRef<number | null>(null);
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const activeLyricRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setTranspose(0);
    setCapo(0);
    setDragOffsetX(0);
  }, [track?.id]);

  const activeIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (centerMode === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIdx, centerMode]);

  const chordSheet = useMemo(() => {
    if (!track) return null;
    return generateChordChart(track, lyrics);
  }, [track, lyrics]);

  if (!track) return null;
  const art = upgradeArtworkURL(track.thumbnailURL, track.id);
  const safeDur = Math.max(1, duration || track.durationSeconds || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));
  const remaining = Math.max(0, safeDur - currentTime);
  const effectiveShift = transpose - capo;

  const computeSeekFromClientX = (clientX: number): { xPct: number; sec: number } => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { xPct: 0, sec: 0 };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { xPct: ratio * 100, sec: ratio * safeDur };
  };

  const handleScrubDown = (e: React.PointerEvent<HTMLDivElement>) => {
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
    const info = computeSeekFromClientX(e.clientX);
    onSeekTo(info.sec);
  };

  const handleScrubCancel = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    onSeekTo(currentTime);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemutar Layar Penuh"
      className="aurora-modal-enter isolate fixed inset-0 z-[70] bg-[#08090e] flex flex-col overflow-hidden"
    >
      {/* Living Blurred Album Photo Backdrop (vivid blurred photo, dimmed cleanly — NEVER plain black!) */}
      {art && (
        <>
          <img
            src={art}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover blur-[44px] saturate-[1.7] brightness-[0.68] pointer-events-none ${
              isPlaying ? 'aurora-ambient-living' : 'aurora-ambient-paused'
            }`}
          />
          <img
            src={art}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-[18px] opacity-[0.28] mix-blend-screen pointer-events-none"
          />
        </>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 34%, rgba(8,10,16,0.18) 0%, rgba(7,8,13,0.62) 64%, rgba(5,6,10,0.88) 100%)',
        }}
      />

      {/* Exact Aurora iOS Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-6 pb-3 max-w-[780px] w-full mx-auto">
        <button
          type="button"
          onClick={onClose}
          className="aurora-press w-11 h-11 rounded-full bg-black/30 hover:bg-white/[0.16] backdrop-blur-md border border-white/[0.14] flex items-center justify-center text-white"
          aria-label="Tutup pemutar"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAudioFX();
          }}
          className="aurora-press px-3.5 py-1.5 rounded-full bg-black/30 hover:bg-white/[0.14] backdrop-blur-md border border-white/[0.14] flex items-center gap-2"
          title="Buka Efek Audio & Equalizer"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full bg-[#6bdcff] ${
              isPlaying ? 'animate-pulse shadow-[0_0_8px_#6bdcff]' : ''
            }`}
          />
          <span className="font-mono-num text-[11px] font-bold tracking-[0.06em] text-white/90">
            {streamBadge}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPoster();
          }}
          className="aurora-press w-11 h-11 rounded-full bg-black/30 hover:bg-white/[0.16] backdrop-blur-md border border-white/[0.14] flex items-center justify-center text-white"
          title="Poster & Story Studio"
          aria-label="Poster & Story Studio"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>

      {/* Centered Segmented Switcher (Cover | Lirik | Chord) */}
      <div className="relative z-10 flex justify-center pb-2">
        <div className="inline-flex items-center p-1 rounded-full bg-black/35 backdrop-blur-md border border-white/[0.12]">
          {(
            [
              { id: 'cover', label: 'Cover' },
              { id: 'lyrics', label: 'Lirik' },
              { id: 'chords', label: 'Chord' },
            ] as Array<{ id: CenterMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCenterMode(tab.id)}
              className={`aurora-press px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-all duration-200 ${
                centerMode === tab.id
                  ? 'bg-white text-black shadow-md'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-8 py-3">
        {centerMode === 'cover' && (
          <div className="flex flex-col items-center justify-center">
            <div
              onPointerDown={(e) => {
                coverDragStartX.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (coverDragStartX.current === null) return;
                const dx = e.clientX - coverDragStartX.current;
                setDragOffsetX(Math.max(-130, Math.min(130, dx)));
              }}
              onPointerUp={() => {
                if (coverDragStartX.current === null) return;
                const dx = dragOffsetX;
                coverDragStartX.current = null;
                setDragOffsetX(0);
                if (dx < -72) onNext();
                else if (dx > 72) onPrev();
              }}
              onPointerCancel={() => {
                coverDragStartX.current = null;
                setDragOffsetX(0);
              }}
              onDoubleClick={() => {
                if (!isLiked) onToggleLike();
                setHeartBurstKey((k) => k + 1);
              }}
              title="Geser kiri/kanan untuk ganti lagu • Klik 2x untuk Sukai"
              style={{
                transform: `translateX(${dragOffsetX}px) rotate(${dragOffsetX * 0.04}deg) scale(${
                  isPlaying ? 1 : 0.91
                })`,
                transition:
                  coverDragStartX.current !== null
                    ? 'none'
                    : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 420ms ease',
              }}
              className={`relative w-[min(360px,42vh)] aspect-square rounded-[24px] overflow-hidden cursor-grab active:cursor-grabbing select-none border border-white/[0.14] ${
                isPlaying
                  ? 'shadow-[0_32px_90px_rgba(0,0,0,0.72),0_0_50px_rgba(107,220,255,0.12)]'
                  : 'shadow-[0_18px_48px_rgba(0,0,0,0.55)]'
              }`}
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

              {/* Double-click floating heart burst */}
              {heartBurstKey > 0 && (
                <div
                  key={heartBurstKey}
                  className="aurora-heart-burst absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                  <Heart className="w-24 h-24 text-[#ff578a] fill-[#ff578a] drop-shadow-[0_0_28px_rgba(255,87,138,0.8)]" />
                </div>
              )}
            </div>
          </div>
        )}

        {centerMode === 'lyrics' && (
          <div className="w-full max-w-[660px] h-full flex flex-col">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[12px] font-medium text-white/65">
                {lyrics?.source || 'Karaoke Sinkron'} • Klik lirik untuk lompat langsung
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/35 backdrop-blur-md border border-white/[0.10]">
                {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onTranslateChange(lang)}
                    className={`aurora-press px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      translateLang === lang ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {lang === 'off' ? 'Asli' : lang === 'id' ? 'ID' : 'EN'}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="flex-1 overflow-y-auto pr-2 space-y-4 py-8"
              style={{
                maskImage:
                  'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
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
                  const isDistant = activeIdx >= 0 && Math.abs(idx - activeIdx) >= 3;
                  const startTime =
                    line.timeSeconds ??
                    (safeDur * 0.06 + (idx / Math.max(1, lyrics.lines.length)) * (safeDur * 0.87));
                  const nextTime =
                    lyrics.lines[idx + 1]?.timeSeconds ?? Math.min(safeDur, startTime + 4.2);

                  return (
                    <button
                      key={line.id}
                      ref={isActive ? activeLyricRef : undefined}
                      type="button"
                      onClick={() => onSeekAndPlay(startTime)}
                      className={`group aurora-press block w-full text-left rounded-[16px] px-4 py-2.5 transition-all duration-300 ${
                        isActive
                          ? 'bg-white/[0.10] backdrop-blur-sm scale-[1.02] origin-left'
                          : 'hover:bg-white/[0.06]'
                      } ${isDistant && !isActive ? 'blur-[0.65px] opacity-70 hover:blur-0 hover:opacity-100' : ''}`}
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
                          className={`block mt-1.5 text-[14px] font-medium transition-opacity ${
                            isActive ? 'text-[#6bdcff]' : 'text-[#6bdcff]/50'
                          }`}
                        >
                          {isTranslatingLyrics ? 'Menerjemahkan...' : translatedLines?.[idx] || ''}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {centerMode === 'chords' && chordSheet && (
          <div className="w-full max-w-[660px] h-full flex flex-col">
            <div className="flex items-center justify-between pb-3 gap-2">
              <div className="flex items-center gap-3 text-[12.5px] text-white/75">
                <span>
                  Nada:{' '}
                  <strong className="text-white">
                    {transposeChord(chordSheet.detectedKey, effectiveShift)}
                  </strong>
                </span>
                <div className="inline-flex items-center gap-1 bg-black/35 backdrop-blur-md rounded-full px-2 py-0.5 border border-white/[0.10]">
                  <button
                    type="button"
                    onClick={() => setTranspose((v) => Math.max(-6, v - 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[11.5px]">Tr {transpose}</span>
                  <button
                    type="button"
                    onClick={() => setTranspose((v) => Math.min(6, v + 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    +
                  </button>
                </div>
                <div className="inline-flex items-center gap-1 bg-black/35 backdrop-blur-md rounded-full px-2 py-0.5 border border-white/[0.10]">
                  <button
                    type="button"
                    onClick={() => setCapo((v) => Math.max(0, v - 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-[11.5px]">Capo {capo}</span>
                  <button
                    type="button"
                    onClick={() => setCapo((v) => Math.min(7, v + 1))}
                    className="px-1.5 text-white hover:text-[#6bdcff]"
                  >
                    +
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const easy = recommendedEasySetting(
                    chordSheet.detectedKey,
                    chordSheet.isMinorKey
                  );
                  setTranspose(easy.transpose);
                  setCapo(easy.capo);
                }}
                className="aurora-press px-3 py-1 rounded-full bg-white text-black text-[11.5px] font-bold"
              >
                Kunci Mudah
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {chordSheet.lines.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  onClick={() => {
                    if (cl.timeSeconds !== null) onSeekAndPlay(cl.timeSeconds);
                  }}
                  className="w-full text-left p-3 rounded-[14px] bg-black/30 hover:bg-white/[0.08] backdrop-blur-sm border border-white/[0.08] transition-colors"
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
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls Container */}
      <div className="relative z-10 w-full max-w-[540px] mx-auto px-8 pb-8 space-y-4">
        {/* Title + Artist + Heart */}
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[22px] font-bold tracking-tight text-white truncate">
              {track.title}
            </h2>
            <p className="text-[14.5px] text-white/75 truncate">{track.artist}</p>
          </div>
          <button
            type="button"
            onClick={onToggleLike}
            className={`aurora-press w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center shrink-0 transition-all ${
              isLiked
                ? 'bg-[#ff578a]/20 border-[#ff578a]/40 scale-105'
                : 'bg-black/30 hover:bg-white/[0.14] border-white/[0.14]'
            }`}
            aria-label={isLiked ? 'Hapus dari Disukai' : 'Sukai lagu'}
          >
            <Heart
              className={`w-5 h-5 transition-transform duration-200 ${
                isLiked ? 'text-[#ff578a] fill-[#ff578a] scale-110' : 'text-white/85'
              }`}
            />
          </button>
        </div>

        {/* Interactive Living Scrubber (expands smoothly on hover/drag, shimmer while playing, instant zero-stutter seek!) */}
        <div className="space-y-1.5">
          <div
            ref={scrubberRef}
            tabIndex={0}
            role="slider"
            aria-label="Posisi lagu"
            aria-valuemin={0}
            aria-valuemax={Math.round(safeDur)}
            aria-valuenow={Math.round(currentTime)}
            onPointerDown={handleScrubDown}
            onPointerMove={handleScrubMove}
            onPointerUp={handleScrubUp}
            onPointerCancel={handleScrubCancel}
            onLostPointerCapture={handleScrubCancel}
            onPointerLeave={() => {
              if (!isDraggingRef.current) setHoverSeek(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                e.stopPropagation();
                onSeekTo(Math.min(safeDur, currentTime + 5));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                e.stopPropagation();
                onSeekTo(Math.max(0, currentTime - 5));
              }
            }}
            className="relative h-7 flex items-center cursor-pointer group outline-none"
          >
            {/* Floating Timestamp Bubble on hover/drag */}
            {hoverSeek && (
              <div
                style={{ left: `${hoverSeek.xPct}%` }}
                className="absolute -top-7 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-white text-black font-mono-num text-[11px] font-bold shadow-lg pointer-events-none transition-transform"
              >
                {formatDuration(hoverSeek.sec)}
              </div>
            )}

            {/* Expanding Glass Track */}
            <div
              className={`w-full rounded-full bg-white/[0.22] overflow-hidden transition-all duration-200 ${
                isDraggingBar ? 'h-[10px]' : 'h-[5px] group-hover:h-[8px]'
              }`}
            >
              <div
                style={{ width: `${progressPct}%` }}
                className={`h-full rounded-full ${
                  isPlaying
                    ? 'aurora-scrubber-fill-live shadow-[0_0_16px_rgba(107,220,255,0.65)]'
                    : 'bg-gradient-to-r from-white to-[#6bdcff]'
                }`}
              />
            </div>

            {/* Glowing Interactive Handle */}
            <div
              style={{ left: `${progressPct}%` }}
              className={`absolute -translate-x-1/2 rounded-full bg-white shadow-[0_0_18px_rgba(107,220,255,0.9)] transition-all duration-150 pointer-events-none ${
                isDraggingBar
                  ? 'w-4 h-4 scale-[1.15] opacity-100'
                  : 'w-3.5 h-3.5 opacity-85 group-hover:scale-110 group-hover:opacity-100'
              }`}
            />
          </div>
          <div className="flex justify-between font-mono-num text-[12px] text-white/65">
            <span>{formatDuration(currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>
        </div>

        {/* Exact Aurora iOS Transport Row */}
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={onCycleShuffle}
            aria-label="Mode Acak"
            className={`aurora-press relative w-10 h-10 rounded-full flex items-center justify-center ${
              shuffleMode === 'smart'
                ? 'text-[#47ebad]'
                : shuffleMode === 'standard'
                  ? 'text-[#6bdcff]'
                  : 'text-white/80 hover:text-white'
            }`}
          >
            <Shuffle className="w-5 h-5" />
            {shuffleMode === 'smart' && (
              <Sparkles className="w-3 h-3 absolute top-1 right-1 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={onPrev}
            aria-label="Lagu Sebelumnya"
            className="aurora-press w-11 h-11 rounded-full text-white hover:bg-white/10 flex items-center justify-center"
          >
            <SkipBack className="w-7 h-7 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
            className="aurora-press w-[66px] h-[66px] rounded-full bg-white hover:scale-[1.04] text-black shadow-[0_0_38px_rgba(255,255,255,0.28)] flex items-center justify-center"
          >
            {isPlaying ? (
              <Pause className="w-7 h-7 fill-current" />
            ) : (
              <Play className="w-7 h-7 fill-current ml-1" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Lagu Berikutnya"
            className="aurora-press w-11 h-11 rounded-full text-white hover:bg-white/10 flex items-center justify-center"
          >
            <SkipForward className="w-7 h-7 fill-current" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label="Mode Ulang"
            className={`aurora-press w-10 h-10 rounded-full flex items-center justify-center ${
              repeatMode !== 'off' ? 'text-[#6bdcff]' : 'text-white/80 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
          </button>
        </div>

        {/* Exact Aurora iOS 6-Icon Bottom Utility Capsule */}
        <div className="flex items-center justify-between px-5 py-2.5 rounded-full bg-black/35 backdrop-blur-md border border-white/[0.14]">
          <button
            type="button"
            onClick={() => setCenterMode(centerMode === 'lyrics' ? 'cover' : 'lyrics')}
            className={`aurora-press p-1.5 ${
              centerMode === 'lyrics' ? 'text-[#6bdcff]' : 'text-white/80 hover:text-white'
            }`}
            title="Lirik Karaoke"
          >
            <MessageSquareQuote className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPoster();
            }}
            className="aurora-press p-1.5 text-white/80 hover:text-white"
            title="Poster & Story Studio"
          >
            <ImageIcon className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSync();
            }}
            className="aurora-press p-1.5 text-white/80 hover:text-white"
            title="Dengar Bersama"
          >
            <Users className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAudioFX();
            }}
            className="aurora-press p-1.5 text-white/80 hover:text-white"
            title="Template Audio 8D / Slowed & EQ"
          >
            <Sliders className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            disabled={isOffline || isDownloading}
            onClick={onDownloadOffline}
            className={`aurora-press p-1.5 ${
              isOffline ? 'text-[#47ebad]' : 'text-white/80 hover:text-white'
            }`}
            title={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
          >
            {isDownloading ? (
              <Loader2 className="w-[19px] h-[19px] animate-spin text-[#6bdcff]" />
            ) : isOffline ? (
              <Check className="w-[19px] h-[19px]" />
            ) : (
              <Download className="w-[19px] h-[19px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenQueue();
            }}
            className="aurora-press p-1.5 text-white/80 hover:text-white"
            title="Antrean"
          >
            <ListMusic className="w-[19px] h-[19px]" />
          </button>
        </div>
      </div>
    </div>
  );
};
