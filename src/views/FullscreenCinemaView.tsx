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
  onTranslateChange: (lang: LyricsTranslateLang) => void;
  onDownloadOffline: () => void;
  onOpenPoster: () => void;
  onOpenAudioFX: () => void;
  onOpenQueue: () => void;
  onOpenSync: () => void;
}

/**
 * Exact 1:1 port of Aurora iOS FullPlayerView (05_player.png) adapted cleanly to Desktop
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
  const scrubValRef = useRef(currentTime);

  useEffect(() => {
    setTranspose(0);
    setCapo(0);
  }, [track?.id]);

  const activeIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemutar Layar Penuh"
      className="fixed inset-0 z-[70] bg-[#08080a] flex flex-col overflow-hidden"
    >
      {/* Ambient album-colored dark backdrop matching 05_player.png */}
      {art && (
        <img
          src={art}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-[110px] opacity-40 pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,10,12,0.45) 0%, rgba(10,10,12,0.58) 55%, rgba(8,8,10,0.92) 100%)',
        }}
      />

      {/* Exact Aurora iOS Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-6 pb-3 max-w-[780px] w-full mx-auto">
        <button
          type="button"
          onClick={onClose}
          className="aurora-press w-11 h-11 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.12] flex items-center justify-center text-white"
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
          className="aurora-press px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] flex items-center gap-2"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#6bdcff]" />
          <span className="text-[11px] font-bold tracking-[0.08em] text-white/95 uppercase">
            {streamBadge}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPoster();
          }}
          className="aurora-press w-11 h-11 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.12] flex items-center justify-center text-white"
          title="Poster & Story Lirik"
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>

      {/* Exact Aurora iOS Segmented Pill: Cover | Lirik | Chord */}
      <div className="relative z-10 flex justify-center pb-4">
        <div className="inline-flex items-center p-1 rounded-full bg-white/[0.09] border border-white/[0.12]">
          {([
            { id: 'cover', label: 'Cover' },
            { id: 'lyrics', label: 'Lirik' },
            { id: 'chords', label: 'Chord' },
          ] as Array<{ id: CenterMode; label: string }>).map((tab) => {
            const active = centerMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCenterMode(tab.id)}
                className={`px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                  active ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-8 max-w-[680px] w-full mx-auto">
        {centerMode === 'cover' && (
          <div className="w-full max-w-[360px] aspect-square rounded-[22px] overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.65)] bg-[#18191e]">
            <img src={art} alt={track.title} className="w-full h-full object-cover" />
          </div>
        )}

        {centerMode === 'lyrics' && (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <div className="flex justify-center gap-1.5 pb-3">
              {(['off', 'id', 'en'] as LyricsTranslateLang[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onTranslateChange(lang)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-semibold ${
                    translateLang === lang
                      ? 'bg-white text-black'
                      : 'bg-white/[0.08] text-white/70 hover:text-white'
                  }`}
                >
                  {lang === 'off' ? 'Asli' : lang === 'id' ? 'Indonesia' : 'English'}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto space-y-4 px-2 py-2">
              {lyrics && lyrics.lines.length > 0 ? (
                lyrics.lines.map((line, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => {
                        if (line.timeSeconds !== null) onSeekTo(line.timeSeconds);
                      }}
                      className="block w-full text-left"
                    >
                      <div
                        className={`transition-colors leading-snug ${
                          active
                            ? 'text-[26px] font-bold text-white'
                            : 'text-[20px] font-semibold text-white/40 hover:text-white/75'
                        }`}
                      >
                        {line.text}
                      </div>
                      {translateLang !== 'off' && (
                        <div className="text-[13.5px] text-[#6bdcff] mt-1">
                          {isTranslatingLyrics ? 'Menerjemahkan...' : translatedLines?.[idx] || ''}
                        </div>
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="text-center text-[15px] text-white/50 py-16">
                  Lirik sinkron belum tersedia untuk lagu ini.
                </div>
              )}
            </div>
          </div>
        )}

        {centerMode === 'chords' && chordSheet && (
          <div className="w-full h-full flex flex-col overflow-hidden space-y-3">
            <div className="flex items-center justify-between text-[13px] px-1">
              <span className="text-white/75">
                Nada Dasar:{' '}
                <strong className="text-white">
                  {transposeChord(chordSheet.detectedKey, effectiveShift)}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTranspose((t) => Math.max(-6, t - 1))}
                  className="px-2.5 py-1 rounded-full bg-white/[0.10] text-white text-xs"
                >
                  Transpose -
                </button>
                <span className="font-mono-num text-xs text-white/80">{transpose}</span>
                <button
                  type="button"
                  onClick={() => setTranspose((t) => Math.min(6, t + 1))}
                  className="px-2.5 py-1 rounded-full bg-white/[0.10] text-white text-xs"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const easy = recommendedEasySetting(chordSheet.detectedKey, chordSheet.isMinorKey);
                    setTranspose(easy.transpose);
                    setCapo(easy.capo);
                  }}
                  className="px-3 py-1 rounded-full bg-white text-black text-xs font-semibold"
                >
                  Kunci Mudah (Capo {capo})
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {chordSheet.lines.map((line) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => {
                    if (line.timeSeconds !== null) onSeekTo(line.timeSeconds);
                  }}
                  className="w-full text-left p-3 rounded-[14px] bg-white/[0.07] hover:bg-white/[0.11]"
                >
                  <div className="flex gap-2 mb-1">
                    {line.segments
                      .filter((s) => s.chord)
                      .map((s, i) => (
                        <span key={i} className="font-mono-num text-[13px] font-bold text-[#6bdcff]">
                          {transposeChord(s.chord!, effectiveShift)}
                        </span>
                      ))}
                  </div>
                  <div className="text-[14px] text-white/90">
                    {line.segments.map((s) => s.words).join('')}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Exact Aurora iOS Bottom Metadata + Scrubber + Transport + 6-Icon Utility Capsule */}
      <div className="relative z-10 w-full max-w-[540px] mx-auto px-6 pt-4 pb-7 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[22px] font-bold text-white truncate leading-tight">{track.title}</h2>
            <p className="text-[15px] text-white/65 truncate">{track.artist}</p>
          </div>
          <button
            type="button"
            onClick={onToggleLike}
            className="aurora-press w-11 h-11 rounded-full bg-white/[0.08] border border-white/[0.10] flex items-center justify-center shrink-0"
          >
            <Heart
              className={`w-5 h-5 ${isLiked ? 'text-[#ff578a] fill-[#ff578a]' : 'text-white/80'}`}
            />
          </button>
        </div>

        {/* Exact Aurora iOS Scrubber */}
        <div className="space-y-1.5">
          <div className="relative h-2 flex items-center">
            <div className="w-full h-[5px] rounded-full bg-white/[0.18] overflow-hidden pointer-events-none">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-white to-[#6bdcff]"
              />
            </div>
            <input
              type="range"
              min={0}
              max={safeDur}
              step={0.5}
              value={currentTime}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                scrubValRef.current = v;
                onBeginSeek(v);
              }}
              onPointerUp={() => onSeekTo(scrubValRef.current)}
              onKeyUp={() => onSeekTo(scrubValRef.current)}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
              aria-label="Posisi lagu"
            />
          </div>
          <div className="flex justify-between font-mono-num text-[12px] text-white/60">
            <span>{formatDuration(currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>
        </div>

        {/* Exact Aurora iOS Transport Row */}
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={onCycleShuffle}
            className={`aurora-press relative w-10 h-10 rounded-full flex items-center justify-center ${
              shuffleMode === 'smart'
                ? 'text-[#47ebad]'
                : shuffleMode === 'standard'
                  ? 'text-[#6bdcff]'
                  : 'text-white/75 hover:text-white'
            }`}
          >
            <Shuffle className="w-5 h-5" />
            {shuffleMode === 'smart' && <Sparkles className="w-3 h-3 absolute top-1 right-1" />}
          </button>

          <button
            type="button"
            onClick={onPrev}
            className="aurora-press w-11 h-11 rounded-full text-white flex items-center justify-center"
          >
            <SkipBack className="w-7 h-7 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="aurora-press w-[64px] h-[64px] rounded-full bg-white text-black shadow-[0_0_32px_rgba(255,255,255,0.22)] flex items-center justify-center"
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
            className="aurora-press w-11 h-11 rounded-full text-white flex items-center justify-center"
          >
            <SkipForward className="w-7 h-7 fill-current" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            className={`aurora-press w-10 h-10 rounded-full flex items-center justify-center ${
              repeatMode !== 'off' ? 'text-[#6bdcff]' : 'text-white/75 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
          </button>
        </div>

        {/* Exact Aurora iOS 6-Icon Bottom Utility Capsule (matching 05_player.png!) */}
        <div className="flex items-center justify-between px-5 py-2.5 rounded-full bg-white/[0.08] border border-white/[0.11]">
          <button
            type="button"
            onClick={() => setCenterMode(centerMode === 'lyrics' ? 'cover' : 'lyrics')}
            className={`aurora-press p-1.5 ${centerMode === 'lyrics' ? 'text-[#6bdcff]' : 'text-white/80 hover:text-white'}`}
            title="Lirik"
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
            title="Poster Studio"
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
            title="Ekualiser & Tempo"
          >
            <Sliders className="w-[19px] h-[19px]" />
          </button>
          <button
            type="button"
            disabled={isOffline || isDownloading}
            onClick={onDownloadOffline}
            className={`aurora-press p-1.5 ${isOffline ? 'text-[#47ebad]' : 'text-white/80 hover:text-white'}`}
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
