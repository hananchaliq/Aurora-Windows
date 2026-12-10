import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  Trash2,
  Copy,
  Check,
  X,
  Globe,
  Wifi,
  Link2,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type ListenRoomState,
  type LyricsTranslateLang,
  type RightPanelTab,
  type Track,
  type TrackLyrics,
} from '../types/music';
import {
  generateChordChart,
  getChordDiagram,
  recommendedEasySetting,
  transposeChord,
} from '../core/guitarChordService';
import { findActiveLyricIndex } from '../core/lrcParser';
import { KaraokeLineText } from './KaraokeLineText';
import {
  AURORA_SPRINGS,
  LiveAudioVisualizerBars,
  TactileBounceButton,
  TactileGlassButton,
  smoothScrollContainerTo,
} from './AuroraMotion';

interface RightNowPlayingPanelProps {
  activeTab: RightPanelTab;
  onSelectTab: (tab: RightPanelTab) => void;
  onClose: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  lyrics: TrackLyrics | null;
  isLoadingLyrics: boolean;
  translateLang: LyricsTranslateLang;
  translatedLines: string[] | null;
  isTranslatingLyrics: boolean;
  onTranslateChange: (lang: LyricsTranslateLang) => void;
  onSeekTo: (seconds: number) => void;
  queue: Track[];
  currentIndex: number;
  smartInjectedIDs: Set<string>;
  onJumpToQueue: (idx: number) => void;
  onRemoveFromQueue: (idx: number) => void;
  listenRoom: ListenRoomState;
  onHostInternetRoom: () => void;
  onJoinInternetRoom: (roomCodeOrUrl: string) => void;
  onHostRoom: () => void;
  onJoinRoom: (hostAddress: string, roomCode: string) => void;
  onLeaveRoom: () => void;
}

const ChordFretboardSVG: React.FC<{ chordName: string }> = ({ chordName }) => {
  const diagram = getChordDiagram(chordName);
  const strings = 6;
  const frets = 5;
  const width = 128;
  const height = 104;
  const padX = 18;
  const padTop = 24;
  const gridW = width - padX * 2;
  const gridH = height - padTop - 10;

  return (
    <div className="flex flex-col items-center p-2.5 rounded-[14px] bg-[#18191e] border border-white/[0.08]">
      <div className="text-[13px] font-bold text-[#6bdcff] mb-1">{diagram.symbol}</div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <line x1={padX} y1={padTop} x2={padX + gridW} y2={padTop} stroke="#ffffff" strokeWidth={2.5} />
        {Array.from({ length: frets }).map((_, f) => {
          const y = padTop + ((f + 1) * gridH) / frets;
          return (
            <line
              key={f}
              x1={padX}
              y1={y}
              x2={padX + gridW}
              y2={y}
              stroke="rgba(255,255,255,0.18)"
              strokeWidth={1}
            />
          );
        })}
        {Array.from({ length: strings }).map((_, s) => {
          const x = padX + (s * gridW) / (strings - 1);
          const fret = diagram.frets[s] ?? -1;
          return (
            <g key={s}>
              <line x1={x} y1={padTop} x2={x} y2={padTop + gridH} stroke="rgba(255,255,255,0.28)" strokeWidth={1} />
              {fret < 0 ? (
                <text x={x} y={padTop - 8} textAnchor="middle" fill="#9ca3af" fontSize="9">
                  ×
                </text>
              ) : fret === 0 ? (
                <circle cx={x} cy={padTop - 10} r={3.2} fill="none" stroke="#47ebad" strokeWidth={1.3} />
              ) : (
                <circle
                  cx={x}
                  cy={padTop + ((fret - 0.5) * gridH) / frets}
                  r={4.5}
                  fill="#6bdcff"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const RightNowPlayingPanel: React.FC<RightNowPlayingPanelProps> = ({
  activeTab,
  onSelectTab,
  onClose,
  currentTrack,
  isPlaying,
  currentTime,
  lyrics,
  isLoadingLyrics,
  translateLang,
  translatedLines,
  isTranslatingLyrics,
  onTranslateChange,
  onSeekTo,
  queue,
  currentIndex,
  smartInjectedIDs,
  onJumpToQueue,
  onRemoveFromQueue,
  listenRoom,
  onHostInternetRoom,
  onJoinInternetRoom,
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const layoutGroupId = useId();
  const prefersReduced = useReducedMotion();
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [syncModeTab, setSyncModeTab] = useState<'internet' | 'lan'>('internet');
  const [joinInternetInput, setJoinInternetInput] = useState('');
  const [joinHost, setJoinHost] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const lastAutoCopiedRoomRef = useRef<string>('');

  useEffect(() => {
    if (
      listenRoom.isActive &&
      listenRoom.isHost &&
      listenRoom.mode === 'internet' &&
      listenRoom.shareUrl &&
      lastAutoCopiedRoomRef.current !== listenRoom.roomCode
    ) {
      lastAutoCopiedRoomRef.current = listenRoom.roomCode;
      void navigator.clipboard
        ?.writeText(listenRoom.shareUrl)
        .then(() => {
          setCopiedLink(true);
          if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 2400);
        })
        .catch(() => undefined);
    }
  }, [listenRoom.isActive, listenRoom.isHost, listenRoom.mode, listenRoom.roomCode, listenRoom.shareUrl]);
  const [userScrollPaused, setUserScrollPaused] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const scrollResumeTimerRef = useRef<number | null>(null);
  const cancelScrollRef = useRef<(() => void) | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const activeLyricRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setTranspose(0);
    setCapo(0);
    setUserScrollPaused(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (scrollResumeTimerRef.current !== null) window.clearTimeout(scrollResumeTimerRef.current);
      cancelScrollRef.current?.();
    };
  }, []);

  const activeLyricIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  const scrollToActiveLyric = (instant = false) => {
    const container = lyricsContainerRef.current;
    const el = activeLyricRef.current;
    if (!container || !el) return;
    cancelScrollRef.current?.();
    const targetTop = Math.max(0, el.offsetTop - container.clientHeight * 0.36);
    if (instant || prefersReduced) {
      container.scrollTop = targetTop;
      cancelScrollRef.current = null;
    } else {
      cancelScrollRef.current = smoothScrollContainerTo(container, targetTop, 540);
    }
  };

  useEffect(() => {
    if (activeTab !== 'lyrics' || activeLyricIdx < 0 || userScrollPaused) return;
    const raf = window.requestAnimationFrame(() => scrollToActiveLyric(false));
    return () => {
      window.cancelAnimationFrame(raf);
      cancelScrollRef.current?.();
    };
  }, [activeLyricIdx, activeTab, currentTrack?.id, userScrollPaused, prefersReduced]);

  const handleUserManualScroll = () => {
    cancelScrollRef.current?.();
    setUserScrollPaused(true);
    if (scrollResumeTimerRef.current !== null) window.clearTimeout(scrollResumeTimerRef.current);
    scrollResumeTimerRef.current = window.setTimeout(() => setUserScrollPaused(false), 3500);
  };

  const chordSheet = useMemo(() => {
    if (!currentTrack) return null;
    return generateChordChart(currentTrack, lyrics);
  }, [currentTrack, lyrics]);

  const effectiveShift = transpose - capo;
  const activeChordRowIdx = useMemo(() => {
    if (!chordSheet) return 0;
    let best = 0;
    chordSheet.lines.forEach((line, idx) => {
      if (line.timeSeconds !== null && line.timeSeconds <= currentTime + 0.35) best = idx;
    });
    return best;
  }, [chordSheet, currentTime]);

  const currentChordName = useMemo(() => {
    if (!chordSheet) return 'C';
    const row = chordSheet.lines[activeChordRowIdx] || chordSheet.lines[0];
    const firstChord = row?.segments.find((s) => s.chord)?.chord || chordSheet.detectedKey;
    return transposeChord(firstChord, effectiveShift);
  }, [chordSheet, activeChordRowIdx, effectiveShift]);

  const tabs: Array<{ id: RightPanelTab; label: string }> = [
    { id: 'lyrics', label: 'Lirik' },
    { id: 'chords', label: 'Chord' },
    { id: 'queue', label: 'Antrean' },
    { id: 'sync', label: 'Bareng' },
  ];

  return (
    <LayoutGroup id={layoutGroupId}>
    <motion.aside
      initial={{ opacity: 0, x: 32 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 32 }}
      transition={AURORA_SPRINGS.glass}
      className="w-[336px] shrink-0 h-full border-l border-white/[0.07] bg-[#09090d] flex flex-col overflow-hidden will-change-transform"
    >
      <div className="w-[336px] h-full flex flex-col overflow-hidden">
        {/* Clean iOS segmented switcher with Framer Motion layoutId gliding white pill */}
        <div className="px-3.5 py-3 border-b border-white/[0.06] flex items-center gap-2">
          <div className="flex-1 grid grid-cols-4 gap-0.5 p-1 rounded-full bg-[#18191e]">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTab(t.id)}
                  className={`relative py-1 rounded-full text-[11.5px] font-semibold transition-colors ${
                    active ? 'text-black' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="rightPanelTabPill"
                      transition={AURORA_SPRINGS.navLens}
                      className="absolute inset-0 rounded-full bg-white shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
          <TactileBounceButton
            onClick={onClose}
            className="w-7 h-7 rounded-full hover:bg-white/[0.08] text-white/55 hover:text-white flex items-center justify-center transition-colors"
            aria-label="Tutup panel"
          >
            <X className="w-4 h-4" />
          </TactileBounceButton>
        </div>

        <AnimatePresence mode="wait">
          {/* LIRIK — Pure unboxed Aurora-iOS floating karaoke with depth blur */}
          {activeTab === 'lyrics' && (
            <motion.div
              key="panel-lyrics"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={AURORA_SPRINGS.glass}
              className="flex-1 flex flex-col overflow-hidden"
            >
              <div className="px-4 py-2.5 flex items-center justify-between border-b border-white/[0.06]">
                <span className="text-[11.5px] text-white/60 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#6bdcff]" />
                  <span>
                    {lyrics && !lyrics.isSynced ? lyrics.source || 'Lirik YT Music' : 'Terjemahan'}
                  </span>
                </span>
                <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-[#18191e]">
                  {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => {
                    const active = translateLang === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onTranslateChange(lang)}
                        className={`relative px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                          active ? 'text-black' : 'text-white/60 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="panelLyricsLangPill"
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
                  onWheel={handleUserManualScroll}
                  onTouchStart={handleUserManualScroll}
                  className="aurora-no-scrollbar relative flex-1 overflow-y-auto px-4 py-10 space-y-3.5"
                  style={{
                    maskImage:
                      'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                  }}
                >
                  {isLoadingLyrics ? (
                    <div className="text-[13px] text-white/50 py-10 text-center">Mencari lirik lagu...</div>
                  ) : !lyrics || lyrics.lines.length === 0 ? (
                    <div className="text-[13px] text-white/45 py-10 text-center leading-relaxed px-3">
                      Lirik belum tersedia untuk lagu ini.
                    </div>
                  ) : !lyrics.isSynced ? (
                    <div className="space-y-3">
                      {lyrics.lines.map((line, idx) => {
                        const translated = translatedLines?.[idx];
                        return (
                          <div key={line.id} className="px-1 py-0.5 text-left">
                            <KaraokeLineText
                              text={line.text}
                              lineStart={0}
                              lineEnd={1}
                              currentTime={0}
                              isActive={false}
                              isPast={false}
                              isSynced={false}
                              size="md"
                            />
                            {translateLang !== 'off' && (
                              <p className="mt-1 text-[12px] text-[#4CC9F0]">
                                {isTranslatingLyrics ? 'Menerjemahkan...' : translated || ''}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    lyrics.lines.map((line, idx) => {
                      const isActive = idx === activeLyricIdx;
                      const isPast = activeLyricIdx >= 0 && idx < activeLyricIdx;
                      const isDistant = activeLyricIdx >= 0 && Math.abs(idx - activeLyricIdx) >= 3;
                      const translated = translatedLines?.[idx];
                      const startTime = line.timeSeconds ?? 0;
                      const nextTime = lyrics.lines[idx + 1]?.timeSeconds ?? startTime + 4.2;
                      return (
                        <motion.button
                          key={line.id}
                          ref={isActive ? activeLyricRef : undefined}
                          type="button"
                          onClick={() => {
                            setUserScrollPaused(false);
                            onSeekTo(startTime);
                          }}
                          animate={{
                            scale: isActive ? 1.0 : 0.96,
                            opacity: isActive ? 1 : isPast ? 0.34 : isDistant ? 0.45 : 0.62,
                          }}
                          whileHover={{ opacity: 1, scale: isActive ? 1.0 : 0.985 }}
                          whileTap={{ scale: 0.965 }}
                          transition={AURORA_SPRINGS.lyric}
                          style={{ transformOrigin: 'left center' }}
                          className={`group block w-full text-left px-1 py-1 rounded-[10px] transition-[filter] duration-300 ${
                            !isActive && isDistant ? 'blur-[0.55px] hover:blur-0' : ''
                          }`}
                        >
                          <KaraokeLineText
                            text={line.text}
                            lineStart={startTime}
                            lineEnd={nextTime}
                            currentTime={currentTime}
                            isActive={isActive}
                            isPast={isPast}
                            isSynced
                            size="md"
                          />
                          {translateLang !== 'off' && (
                            <p className="mt-1 text-[12px] text-[#4CC9F0]">
                              {isTranslatingLyrics ? 'Menerjemahkan...' : translated || ''}
                            </p>
                          )}
                        </motion.button>
                      );
                    })
                  )}
                </div>

                <AnimatePresence>
                  {userScrollPaused && lyrics && activeLyricIdx >= 0 && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, y: 10, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.92 }}
                      transition={AURORA_SPRINGS.tactileGlass}
                      onClick={() => {
                        setUserScrollPaused(false);
                        scrollToActiveLyric(false);
                      }}
                      className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-white text-black text-[11.5px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                    >
                      Ikuti lirik
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {/* CHORD */}
          {activeTab === 'chords' && (
            <motion.div
              key="panel-chords"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={AURORA_SPRINGS.glass}
              className="flex-1 flex flex-col overflow-hidden"
            >
              {!chordSheet ? (
                <div className="text-[13px] text-white/45 py-12 text-center">
                  Putar lagu untuk menampilkan chord gitar.
                </div>
              ) : (
                <>
                  <div className="px-4 py-3 border-b border-white/[0.06] space-y-2.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-white/60">
                        Nada Dasar:{' '}
                        <strong className="text-white">
                          {transposeChord(chordSheet.detectedKey, effectiveShift)}
                        </strong>
                      </span>
                      <TactileGlassButton
                        pressedScale={0.95}
                        hoverLift={0}
                        onClick={() => {
                          const easy = recommendedEasySetting(chordSheet.detectedKey, chordSheet.isMinorKey);
                          setTranspose(easy.transpose);
                          setCapo(easy.capo);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[11px] font-semibold text-white"
                      >
                        Kunci Mudah
                      </TactileGlassButton>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[12px] bg-[#18191e] border border-white/[0.08]">
                        <span className="text-white/60">Geser Nada</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Turunkan transpose"
                            onClick={() => setTranspose((t) => Math.max(-6, t - 1))}
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            -
                          </button>
                          <span className="font-mono-num w-6 text-center text-white">
                            {transpose > 0 ? `+${transpose}` : transpose}
                          </span>
                          <button
                            type="button"
                            aria-label="Naikkan transpose"
                            onClick={() => setTranspose((t) => Math.min(6, t + 1))}
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[12px] bg-[#18191e] border border-white/[0.08]">
                        <span className="text-white/60">Capo</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Turunkan capo"
                            onClick={() => setCapo((c) => Math.max(0, c - 1))}
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            -
                          </button>
                          <span className="font-mono-num w-5 text-center text-white">{capo}</span>
                          <button
                            type="button"
                            aria-label="Naikkan capo"
                            onClick={() => setCapo((c) => Math.min(7, c + 1))}
                            className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <ChordFretboardSVG chordName={currentChordName} />
                  </div>

                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                    {chordSheet.lines.map((row, idx) => {
                      const active = idx === activeChordRowIdx;
                      const rowChords = row.segments
                        .map((s) => (s.chord ? transposeChord(s.chord, effectiveShift) : null))
                        .filter((c): c is string => Boolean(c));
                      return (
                        <TactileGlassButton
                          key={row.id}
                          pressedScale={0.98}
                          hoverLift={0}
                          onClick={() => {
                            if (row.timeSeconds !== null) onSeekTo(row.timeSeconds);
                          }}
                          className={`w-full text-left p-2.5 rounded-[12px] border transition-colors ${
                            active
                              ? 'bg-[#18191e] border-[#6bdcff]/40'
                              : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {rowChords.map((c, ci) => (
                                <span
                                  key={ci}
                                  className="font-mono-num text-[12px] font-bold text-[#6bdcff]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                            {row.timeSeconds !== null && (
                              <span className="font-mono-num text-[10.5px] text-white/40">
                                {formatDuration(row.timeSeconds)}
                              </span>
                            )}
                          </div>
                          <p className="text-[12.5px] text-white/85 leading-snug">
                            {row.segments.map((s) => s.words).join('')}
                          </p>
                        </TactileGlassButton>
                      );
                    })}
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* ANTREAN */}
          {activeTab === 'queue' && (
            <motion.div
              key="panel-queue"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={AURORA_SPRINGS.glass}
              className="flex-1 overflow-y-auto px-3 py-3 space-y-1"
            >
              {queue.length === 0 ? (
                <div className="text-[13px] text-white/45 py-10 text-center">Antrean masih kosong.</div>
              ) : (
                queue.map((t, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isSmart = smartInjectedIDs.has(t.id);
                  return (
                    <div
                      key={`${t.id}_${idx}`}
                      className={`group flex items-center gap-2.5 p-2 rounded-[12px] transition-colors ${
                        isCurrent ? 'bg-[#18191e]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToQueue(idx)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <div className="relative w-10 h-10 rounded-[8px] overflow-hidden shrink-0 bg-[#18191e]">
                          <img
                            src={upgradeArtworkURL(t.thumbnailURL, t.id)}
                            alt={t.title}
                            className="w-full h-full object-cover"
                          />
                          {isCurrent && (
                            <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                              <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.2} maxHeight={12} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[13px] font-semibold truncate ${
                                isCurrent ? 'text-[#6bdcff]' : 'text-white'
                              }`}
                            >
                              {t.title}
                            </span>
                            {isSmart && (
                              <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#47ebad]">
                                <Sparkles className="w-2.5 h-2.5" />
                                Smart
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] text-white/55 truncate">{t.artist}</div>
                        </div>
                      </button>
                      {!isCurrent && (
                        <TactileBounceButton
                          onClick={() => onRemoveFromQueue(idx)}
                          className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 w-7 h-7 rounded-full hover:bg-white/10 text-white/45 hover:text-[#ff578a] flex items-center justify-center transition-opacity"
                          title="Hapus dari antrean"
                          aria-label="Hapus dari antrean"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </TactileBounceButton>
                      )}
                    </div>
                  );
                })
              )}
            </motion.div>
          )}

          {/* DENGAR BERSAMA — Cross-OS Internet (Default) & Unified LAN WebSocket */}
          {activeTab === 'sync' && (
            <motion.div
              key="panel-sync"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={AURORA_SPRINGS.glass}
              className="flex-1 overflow-y-auto p-4 space-y-4"
            >
              <div className="p-4 rounded-[18px] ios-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[14px] font-bold text-white">Dengar Bersama</div>
                  {listenRoom.isActive && (
                    <span className="text-[11px] font-mono-num text-[#47ebad] font-semibold">
                      {listenRoom.peersCount} pendengar
                    </span>
                  )}
                </div>

                {!listenRoom.isActive && (
                  <div className="grid grid-cols-2 p-1 rounded-full bg-[#0e0f14] border border-white/[0.06]">
                    {(['internet', 'lan'] as const).map((m) => {
                      const active = syncModeTab === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSyncModeTab(m)}
                          className={`relative py-1.5 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            active ? 'text-black' : 'text-white/60 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="syncModePill"
                              transition={AURORA_SPRINGS.navLens}
                              className="absolute inset-0 rounded-full bg-white"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1">
                            {m === 'internet' ? (
                              <>
                                <Globe className="w-3 h-3" />
                                <span>Internet</span>
                              </>
                            ) : (
                              <>
                                <Wifi className="w-3 h-3" />
                                <span>Wi-Fi LAN</span>
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="text-[12px] text-white/60 leading-relaxed">{listenRoom.statusMessage}</p>

                {listenRoom.isActive ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="p-3 rounded-[12px] bg-[#0c0d12] border border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[10.5px] text-white/45 flex items-center gap-1.5">
                            <span>Kode Ruang</span>
                            <span className="px-1.5 py-[1px] rounded-full bg-white/[0.08] text-[9.5px] text-white/75 uppercase">
                              {listenRoom.mode === 'internet' ? 'Lintas OS' : 'LAN'}
                            </span>
                          </div>
                          <div className="font-mono-num text-[17px] font-bold text-[#6bdcff]">
                            {listenRoom.roomCode}
                          </div>
                        </div>
                        <TactileGlassButton
                          pressedScale={0.94}
                          hoverLift={0}
                          onClick={() => {
                            const text =
                              listenRoom.mode === 'internet'
                                ? listenRoom.roomCode
                                : `${listenRoom.hostAddress} | ${listenRoom.roomCode}`;
                            void navigator.clipboard
                              .writeText(text)
                              .then(() => {
                                setCopiedCode(true);
                                if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
                                copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1800);
                              })
                              .catch(() => undefined);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#18191e] hover:bg-[#212229] text-[11.5px] text-white flex items-center gap-1 shrink-0"
                        >
                          {copiedCode ? (
                            <Check className="w-3.5 h-3.5 text-[#47ebad]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                        </TactileGlassButton>
                      </div>

                      {listenRoom.mode === 'internet' && listenRoom.shareUrl ? (
                        <div className="pt-2 border-t border-white/[0.06] space-y-2">
                          <div className="font-mono-num text-[11px] text-white/55 truncate">
                            {listenRoom.shareUrl}
                          </div>
                          <TactileGlassButton
                            pressedScale={0.95}
                            hoverLift={0}
                            onClick={() => {
                              void navigator.clipboard
                                .writeText(listenRoom.shareUrl || '')
                                .then(() => {
                                  setCopiedLink(true);
                                  if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
                                  copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 1800);
                                })
                                .catch(() => undefined);
                            }}
                            className="w-full py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[11.5px] font-semibold text-white inline-flex items-center justify-center gap-1.5"
                          >
                            {copiedLink ? (
                              <Check className="w-3.5 h-3.5 text-[#47ebad]" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5 text-[#6bdcff]" />
                            )}
                            <span>{copiedLink ? 'Tautan Undangan Disalin!' : 'Salin Tautan Undangan'}</span>
                          </TactileGlassButton>
                        </div>
                      ) : (
                        <div className="font-mono-num text-[11px] text-white/55">
                          {listenRoom.hostAddress}
                        </div>
                      )}

                      {!listenRoom.isHost && typeof listenRoom.driftMs === 'number' && (
                        <div className="text-[10.5px] font-mono-num text-white/45 pt-0.5">
                          Zero-Gap Sync • Drift {Math.abs(listenRoom.driftMs)} ms
                        </div>
                      )}
                    </div>

                    <TactileGlassButton
                      pressedScale={0.96}
                      hoverLift={0}
                      onClick={onLeaveRoom}
                      className="w-full py-2 rounded-full bg-[#212229] hover:bg-[#ff578a]/20 text-[12.5px] font-semibold text-[#ff578a]"
                    >
                      Keluar dari Sesi
                    </TactileGlassButton>
                  </div>
                ) : syncModeTab === 'internet' ? (
                  <div className="space-y-3">
                    <TactileGlassButton
                      pressedScale={0.96}
                      hoverLift={-1}
                      onClick={onHostInternetRoom}
                      className="w-full py-2.5 rounded-full bg-white text-black font-semibold text-[13px]"
                    >
                      Buat Ruang (Android • iOS • Win)
                    </TactileGlassButton>

                    <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                      <div className="text-[12px] font-medium text-white/65">Gabung Ruang Teman</div>
                      <input
                        type="text"
                        aria-label="Kode Ruang atau Tautan"
                        value={joinInternetInput}
                        onChange={(e) => setJoinInternetInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && joinInternetInput.trim()) {
                            onJoinInternetRoom(joinInternetInput.trim());
                          }
                        }}
                        placeholder="AUR-XXXX atau tempel link undangan"
                        className="w-full px-3 py-2 rounded-[10px] bg-[#0c0d12] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none font-mono-num"
                      />
                      <TactileGlassButton
                        pressedScale={0.96}
                        hoverLift={0}
                        onClick={() => {
                          if (joinInternetInput.trim()) {
                            onJoinInternetRoom(joinInternetInput.trim());
                          }
                        }}
                        className="w-full py-2 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white"
                      >
                        Gabung Sekarang
                      </TactileGlassButton>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <TactileGlassButton
                      pressedScale={0.96}
                      hoverLift={-1}
                      onClick={onHostRoom}
                      className="w-full py-2.5 rounded-full bg-white text-black font-semibold text-[13px]"
                    >
                      Buat Ruang Host LAN
                    </TactileGlassButton>

                    <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                      <div className="text-[12px] font-medium text-white/65">Gabung Host Wi-Fi Lokal</div>
                      <input
                        type="text"
                        aria-label="Alamat IP Host"
                        value={joinHost}
                        onChange={(e) => setJoinHost(e.target.value)}
                        placeholder="IP Host, misal 192.168.1.12:41729"
                        className="w-full px-3 py-2 rounded-[10px] bg-[#0c0d12] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none"
                      />
                      <input
                        type="text"
                        aria-label="Kode Ruang"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="Kode Ruang, misal AUR-4821"
                        className="w-full px-3 py-2 rounded-[10px] bg-[#0c0d12] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none font-mono-num"
                      />
                      <TactileGlassButton
                        pressedScale={0.96}
                        hoverLift={0}
                        onClick={() => {
                          if (joinHost.trim() && joinCode.trim()) {
                            onJoinRoom(joinHost.trim(), joinCode.trim());
                          }
                        }}
                        className="w-full py-2 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white"
                      >
                        Gabung LAN
                      </TactileGlassButton>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
    </LayoutGroup>
  );
};
