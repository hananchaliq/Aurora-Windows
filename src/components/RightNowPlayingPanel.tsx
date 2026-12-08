import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Trash2,
  Copy,
  Check,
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
import { KaraokeLineText } from './KaraokeLineText';

interface RightNowPlayingPanelProps {
  activeTab: RightPanelTab;
  onSelectTab: (tab: RightPanelTab) => void;
  onClose: () => void;
  currentTrack: Track | null;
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

  const tabs: Array<{ id: RightPanelTab; label: string }> = [
    { id: 'lyrics', label: 'Lirik' },
    { id: 'chords', label: 'Chord' },
    { id: 'queue', label: 'Antrean' },
    { id: 'sync', label: 'Bareng' },
  ];

  return (
    <aside className="aurora-panel-slide w-[336px] shrink-0 h-full border-l border-white/[0.07] bg-[#09090d] flex flex-col overflow-hidden">
      {/* Clean iOS segmented switcher */}
      <div className="px-3.5 py-3 border-b border-white/[0.06] flex items-center gap-2">
        <div className="flex-1 grid grid-cols-4 gap-0.5 p-1 rounded-full bg-[#18191e]">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className={`py-1 rounded-full text-[11.5px] font-semibold transition-colors ${
                  active ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full hover:bg-white/[0.08] text-white/55 hover:text-white flex items-center justify-center"
          aria-label="Tutup panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* LIRIK */}
      {activeTab === 'lyrics' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 flex items-center justify-between border-b border-white/[0.06]">
            <span className="text-[11.5px] text-white/55">Terjemahan</span>
            <div className="flex items-center gap-1 p-0.5 rounded-full bg-[#18191e]">
              {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onTranslateChange(lang)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                    translateLang === lang ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {lang === 'off' ? 'Asli' : lang === 'id' ? 'ID' : 'EN'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
            {isLoadingLyrics ? (
              <div className="text-[13px] text-white/50 py-10 text-center">Mencari lirik sinkron...</div>
            ) : !lyrics || lyrics.lines.length === 0 ? (
              <div className="text-[13px] text-white/45 py-10 text-center">
                Lirik belum tersedia untuk lagu ini.
              </div>
            ) : (
              lyrics.lines.map((line, idx) => {
                const isActive = idx === activeLyricIdx;
                const isPast = activeLyricIdx >= 0 && idx < activeLyricIdx;
                const isDistant = activeLyricIdx >= 0 && Math.abs(idx - activeLyricIdx) >= 4;
                const translated = translatedLines?.[idx];
                const fallbackDur = currentTrack?.durationSeconds || 210;
                const startTime =
                  line.timeSeconds ??
                  (fallbackDur * 0.06 + (idx / Math.max(1, lyrics.lines.length)) * (fallbackDur * 0.87));
                const nextTime =
                  lyrics.lines[idx + 1]?.timeSeconds ?? startTime + 4.2;
                return (
                  <button
                    key={line.id}
                    ref={isActive ? activeLyricRef : undefined}
                    type="button"
                    onClick={() => onSeekTo(startTime)}
                    className={`group aurora-press w-full text-left rounded-[12px] px-3 py-2 transition-all duration-[250ms] ${
                      isActive
                        ? 'bg-[#18191e] border border-white/[0.08] scale-[1.015] origin-left'
                        : 'hover:bg-white/[0.05]'
                    } ${isDistant && !isActive ? 'blur-[0.5px] opacity-75 hover:blur-0 hover:opacity-100' : ''}`}
                  >
                    <KaraokeLineText
                      text={line.text}
                      lineStart={startTime}
                      lineEnd={nextTime}
                      currentTime={currentTime}
                      isActive={isActive}
                      isPast={isPast}
                      size="md"
                    />
                    {translateLang !== 'off' && (
                      <p className="mt-1 text-[12px] text-[#6bdcff]">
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

      {/* CHORD */}
      {activeTab === 'chords' && (
        <div className="flex-1 flex flex-col overflow-hidden">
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
                  <button
                    type="button"
                    onClick={() => {
                      const easy = recommendedEasySetting(chordSheet.detectedKey, chordSheet.isMinorKey);
                      setTranspose(easy.transpose);
                      setCapo(easy.capo);
                    }}
                    className="aurora-press px-2.5 py-1 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[11px] font-semibold text-white"
                  >
                    Kunci Mudah
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[12px] bg-[#18191e] border border-white/[0.08]">
                    <span className="text-white/60">Transpose</span>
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
                  <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[12px] bg-[#18191e] border border-white/[0.08]">
                    <span className="text-white/60">Capo</span>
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
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ANTREAN */}
      {activeTab === 'queue' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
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
                    <img
                      src={upgradeArtworkURL(t.thumbnailURL, t.id)}
                      alt={t.title}
                      className="w-10 h-10 rounded-[8px] object-cover shrink-0 bg-[#18191e]"
                    />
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
                    <button
                      type="button"
                      onClick={() => onRemoveFromQueue(idx)}
                      className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-full hover:bg-white/10 text-white/45 hover:text-[#ff578a] flex items-center justify-center"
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

      {/* DENGAR BERSAMA */}
      {activeTab === 'sync' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-4 rounded-[18px] ios-card space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-bold text-white">Dengar Bersama</div>
              {listenRoom.isActive && (
                <span className="text-[11px] font-mono-num text-[#47ebad] font-semibold">
                  {listenRoom.peersCount} pendengar
                </span>
              )}
            </div>
            <p className="text-[12px] text-white/60 leading-relaxed">{listenRoom.statusMessage}</p>

            {listenRoom.isActive ? (
              <div className="space-y-2.5 pt-1">
                <div className="p-3 rounded-[12px] bg-[#0c0d12] border border-white/[0.08] flex items-center justify-between">
                  <div>
                    <div className="text-[10.5px] text-white/45">Kode Ruang</div>
                    <div className="font-mono-num text-[15px] font-bold text-[#6bdcff]">
                      {listenRoom.roomCode}
                    </div>
                    <div className="font-mono-num text-[11px] text-white/55">{listenRoom.hostAddress}</div>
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
                    className="aurora-press px-2.5 py-1.5 rounded-lg bg-[#18191e] hover:bg-[#212229] text-[11.5px] text-white flex items-center gap-1"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-[#47ebad]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="aurora-press w-full py-2 rounded-full bg-[#212229] hover:bg-[#ff578a]/20 text-[12.5px] font-semibold text-[#ff578a]"
                >
                  Keluar dari Sesi
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onHostRoom}
                  className="aurora-press w-full py-2.5 rounded-full bg-white text-black font-semibold text-[13px]"
                >
                  Buat Ruang Host
                </button>

                <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                  <div className="text-[12px] font-medium text-white/65">Gabung Ruang Teman</div>
                  <input
                    type="text"
                    value={joinHost}
                    onChange={(e) => setJoinHost(e.target.value)}
                    placeholder="IP Host, misal 192.168.1.12:41729"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#0c0d12] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none"
                  />
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Kode Ruang, misal AUR-4821"
                    className="w-full px-3 py-2 rounded-[10px] bg-[#0c0d12] border border-white/[0.08] text-[12px] text-white placeholder:text-white/35 outline-none font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (joinHost.trim() && joinCode.trim()) {
                        onJoinRoom(joinHost.trim(), joinCode.trim());
                      }
                    }}
                    className="aurora-press w-full py-2 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white"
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
