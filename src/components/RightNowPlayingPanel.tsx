import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic2,
  Guitar,
  ListMusic,
  Radio,
  Sparkles,
  Languages,
  Trash2,
  Copy,
  Check,
  Wand2,
  X,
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
import { AudioVisualizer } from './AudioVisualizer';

interface RightNowPlayingPanelProps {
  activeTab: RightPanelTab;
  onSelectTab: (tab: RightPanelTab) => void;
  onClose: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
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
    <div className="flex flex-col items-center p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
      <div className="text-xs font-bold text-cyan-200 mb-1">{diagram.symbol}</div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Nut */}
        <line x1={padX} y1={padTop} x2={padX + gridW} y2={padTop} stroke="#e2e8f0" strokeWidth={2.5} />
        {/* Fret lines */}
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
        {/* Strings */}
        {Array.from({ length: strings }).map((_, s) => {
          const x = padX + (s * gridW) / (strings - 1);
          const fret = diagram.frets[s] ?? -1;
          return (
            <g key={s}>
              <line x1={x} y1={padTop} x2={x} y2={padTop + gridH} stroke="rgba(255,255,255,0.28)" strokeWidth={1} />
              {fret < 0 ? (
                <text x={x} y={padTop - 8} textAnchor="middle" fill="#94a3b8" fontSize="9">
                  ×
                </text>
              ) : fret === 0 ? (
                <circle cx={x} cy={padTop - 10} r={3.2} fill="none" stroke="#6ef3c5" strokeWidth={1.3} />
              ) : (
                <circle
                  cx={x}
                  cy={padTop + ((fret - 0.5) * gridH) / frets}
                  r={4.5}
                  fill="#5ce1e6"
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
  duration,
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
  onHostRoom,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const [transpose, setTranspose] = useState(0);
  const [capo, setCapo] = useState(0);
  const [joinHost, setJoinHost] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeLyricIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (activeTab === 'lyrics' && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, activeTab]);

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

  const tabs: Array<{ id: RightPanelTab; label: string; icon: React.ReactNode }> = [
    { id: 'lyrics', label: 'Lirik', icon: <Mic2 className="w-3.5 h-3.5" /> },
    { id: 'chords', label: 'Chord', icon: <Guitar className="w-3.5 h-3.5" /> },
    { id: 'queue', label: 'Antrean', icon: <ListMusic className="w-3.5 h-3.5" /> },
    { id: 'sync', label: 'Bareng', icon: <Radio className="w-3.5 h-3.5" /> },
  ];

  return (
    <aside className="w-[348px] shrink-0 h-full border-l border-white/[0.07] bg-[#090b12]/90 backdrop-blur-2xl flex flex-col overflow-hidden pb-28">
      {/* Header switcher */}
      <div className="px-3.5 pt-3.5 pb-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex-1 grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/[0.07]">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-white/[0.14] text-white shadow-sm'
                    : 'text-white/50 hover:text-white/85'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg hover:bg-white/10 text-white/45 hover:text-white flex items-center justify-center"
          aria-label="Tutup panel kanan"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Now Playing card with FFT visualizer */}
      {currentTrack && (
        <div className="px-4 py-3 border-b border-white/[0.06] bg-gradient-to-b from-white/[0.03] to-transparent">
          <div className="flex items-center gap-3">
            <img
              src={upgradeArtworkURL(currentTrack.thumbnailURL, currentTrack.id)}
              alt={currentTrack.title}
              className="w-11 h-11 rounded-xl object-cover border border-white/10 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">{currentTrack.title}</div>
              <div className="text-[11px] text-white/55 truncate">{currentTrack.artist}</div>
            </div>
          </div>
          <div className="mt-2.5">
            <AudioVisualizer isPlaying={isPlaying} barCount={26} height={18} />
          </div>
        </div>
      )}

      {/* TAB 1: SYNCED KARAOKE LYRICS + TRANSLATE */}
      {activeTab === 'lyrics' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 flex items-center justify-between border-b border-white/[0.05]">
            <div className="flex items-center gap-1.5 text-[11px] text-white/55">
              <Languages className="w-3.5 h-3.5 text-cyan-300" />
              <span>Terjemahan:</span>
            </div>
            <div className="flex items-center gap-1">
              {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onTranslateChange(lang)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                    translateLang === lang
                      ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/35'
                      : 'bg-white/[0.05] text-white/55 hover:text-white'
                  }`}
                >
                  {lang === 'off' ? 'Asli' : lang === 'id' ? 'ID' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
            {isLoadingLyrics ? (
              <div className="text-xs text-white/45 py-10 text-center">Mencari lirik sinkron (LRCLIB)...</div>
            ) : !lyrics || lyrics.lines.length === 0 ? (
              <div className="text-xs text-white/45 py-10 text-center">
                Lirik belum tersedia untuk lagu ini.
              </div>
            ) : (
              lyrics.lines.map((line, idx) => {
                const isActive = idx === activeLyricIdx;
                const isPast = activeLyricIdx >= 0 && idx < activeLyricIdx;
                const translated = translatedLines?.[idx];
                return (
                  <button
                    key={line.id}
                    ref={isActive ? activeLyricRef : undefined}
                    type="button"
                    onClick={() => {
                      if (line.timeSeconds !== null) onSeekTo(line.timeSeconds);
                    }}
                    className={`w-full text-left rounded-xl px-3 py-2 transition-all duration-200 ${
                      isActive
                        ? 'bg-white/[0.09] border border-cyan-300/25 shadow-sm scale-[1.01]'
                        : 'hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <p
                      className={`text-[14px] leading-snug font-semibold transition-colors ${
                        isActive ? 'text-white' : isPast ? 'text-white/45' : 'text-white/65'
                      }`}
                    >
                      {line.text}
                    </p>
                    {translateLang !== 'off' && (
                      <p className="mt-1 text-[11px] text-cyan-200/80">
                        {isTranslatingLyrics ? 'Menerjemahkan...' : translated || ''}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SYNCED GUITAR CHORDS + TRANSPOSE + CAPO + FRETBOARD */}
      {activeTab === 'chords' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {!chordSheet ? (
            <div className="text-xs text-white/45 py-12 text-center">Putar lagu untuk menampilkan chord gitar.</div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-white/[0.06] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/60">
                    Nada Dasar:{' '}
                    <strong className="text-white">
                      {transposeChord(chordSheet.detectedKey, effectiveShift)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const easy = recommendedEasySetting(chordSheet.detectedKey, chordSheet.isMinorKey);
                      setTranspose(easy.transpose);
                      setCapo(easy.capo);
                    }}
                    className="tactile-btn px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-[10px] font-semibold flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Kunci Mudah</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-white/55">Transpose</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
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
                        onClick={() => setTranspose((t) => Math.min(6, t + 1))}
                        className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-white/55">Capo</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCapo((c) => Math.max(0, c - 1))}
                        className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 text-white"
                      >
                        -
                      </button>
                      <span className="font-mono-num w-5 text-center text-white">{capo}</span>
                      <button
                        type="button"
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
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (row.timeSeconds !== null) onSeekTo(row.timeSeconds);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                        active
                          ? 'bg-cyan-400/12 border-cyan-300/35'
                          : 'bg-white/[0.02] border-white/[0.05] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {rowChords.map((c, ci) => (
                            <span
                              key={ci}
                              className="font-mono-num text-xs font-bold text-cyan-200 px-2 py-0.5 rounded bg-cyan-400/15"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                        {row.timeSeconds !== null && (
                          <span className="font-mono-num text-[10px] text-white/40">
                            {formatDuration(row.timeSeconds)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/80 leading-snug">
                        {row.segments.map((s) => s.words).join('')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: QUEUE + SMART SHUFFLE PILLS */}
      {activeTab === 'queue' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
          {queue.length === 0 ? (
            <div className="text-xs text-white/45 py-10 text-center">Antrean masih kosong.</div>
          ) : (
            queue.map((t, idx) => {
              const isCurrent = idx === currentIndex;
              const isSmart = smartInjectedIDs.has(t.id);
              return (
                <div
                  key={`${t.id}_${idx}`}
                  className={`group flex items-center gap-2.5 p-2 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-white/[0.11] border-cyan-300/30'
                      : 'bg-transparent border-transparent hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onJumpToQueue(idx)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <img
                      src={upgradeArtworkURL(t.thumbnailURL, t.id)}
                      alt={t.title}
                      className="w-9 h-9 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-semibold truncate ${isCurrent ? 'text-cyan-200' : 'text-white'}`}>
                          {t.title}
                        </span>
                        {isSmart && (
                          <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-[9px] font-bold text-emerald-200">
                            <Sparkles className="w-2.5 h-2.5" />
                            Smart
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-white/45 truncate">{t.artist}</div>
                    </div>
                  </button>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => onRemoveFromQueue(idx)}
                      className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md hover:bg-white/10 text-white/45 hover:text-rose-300 flex items-center justify-center transition-all"
                      title="Hapus dari antrean"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: DENGAR BERSAMA (LISTEN TOGETHER LAN ROOM) */}
      {activeTab === 'sync' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-400/10 via-indigo-400/8 to-transparent border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <Radio className={`w-4 h-4 ${listenRoom.isActive ? 'text-emerald-300 animate-pulse' : 'text-cyan-300'}`} />
                <span>Dengar Bersama (Wi-Fi LAN)</span>
              </div>
              {listenRoom.isActive && (
                <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                  {listenRoom.peersCount} pendengar
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/60 leading-relaxed">{listenRoom.statusMessage}</p>

            {listenRoom.isActive ? (
              <div className="space-y-2.5 pt-1">
                <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-white/45 uppercase">Kode Ruang</div>
                    <div className="font-mono-num text-sm font-bold text-cyan-200">{listenRoom.roomCode}</div>
                    <div className="font-mono-num text-[10px] text-white/50">{listenRoom.hostAddress}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(`${listenRoom.hostAddress} | ${listenRoom.roomCode}`)
                        .then(() => {
                          setCopiedCode(true);
                          if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
                          copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1800);
                        })
                        .catch(() => undefined);
                    }}
                    className="tactile-btn px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="tactile-btn w-full py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-200"
                >
                  Keluar dari Sesi
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onHostRoom}
                  className="tactile-btn w-full py-2.5 rounded-xl bg-white text-[#080a10] font-bold text-xs shadow-lg"
                >
                  Buat Ruang Host (AUR-XXXX)
                </button>

                <div className="pt-2 border-t border-white/[0.08] space-y-2">
                  <div className="text-[11px] font-semibold text-white/70">Gabung Ruang Teman</div>
                  <input
                    type="text"
                    value={joinHost}
                    onChange={(e) => setJoinHost(e.target.value)}
                    placeholder="IP Host, misal 192.168.1.12:41891"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-300/45"
                  />
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Kode Ruang, misal AUR-4821"
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-300/45 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (joinHost.trim() && joinCode.trim()) {
                        onJoinRoom(joinHost.trim(), joinCode.trim());
                      }
                    }}
                    className="tactile-btn w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white"
                  >
                    Gabung Sekarang
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
