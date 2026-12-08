import React, { useMemo, useState } from 'react';
import {
  Minimize2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Sparkles,
  Shuffle,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type ShuffleMode,
  type Track,
  type TrackLyrics,
} from '../types/music';
import { findActiveLyricIndex } from '../core/lrcParser';
import { AudioVisualizer } from '../components/AudioVisualizer';

interface FullscreenCinemaViewProps {
  track: Track | null;
  lyrics: TrackLyrics | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  shuffleMode: ShuffleMode;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleLike: () => void;
  onCycleShuffle: () => void;
  onSeekTo: (sec: number) => void;
}

export const FullscreenCinemaView: React.FC<FullscreenCinemaViewProps> = ({
  track,
  lyrics,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  shuffleMode,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleLike,
  onCycleShuffle,
  onSeekTo,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const activeIdx = useMemo(() => {
    if (!lyrics || !lyrics.isSynced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  if (!track) return null;
  const art = upgradeArtworkURL(track.thumbnailURL, track.id);

  return (
    <div className="fixed inset-0 z-[70] bg-[#05060a] flex flex-col overflow-hidden">
      {/* Ambient blurred artwork backdrop */}
      {art && (
        <img
          src={art}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-125 blur-[90px] opacity-35 pointer-events-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/85 pointer-events-none" />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-8 py-5">
        <div className="text-xs font-mono-num uppercase tracking-[0.18em] text-white/60">
          Aurora Cinema • Ad-Free Hi-Res
        </div>
        <button
          type="button"
          onClick={onClose}
          className="tactile-btn px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white flex items-center gap-2"
        >
          <Minimize2 className="w-4 h-4" />
          <span>Keluar Layar Penuh</span>
        </button>
      </div>

      {/* Center 2-column Cinema Stage */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-2 items-center gap-12 px-10 pb-10 max-w-6xl w-full mx-auto overflow-hidden">
        {/* Left: 3D Interactive Artwork + Transport */}
        <div className="flex flex-col items-center gap-6">
          <div
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const nx = (e.clientX - r.left) / r.width - 0.5;
              const ny = (e.clientY - r.top) / r.height - 0.5;
              setTilt({ rx: -ny * 14, ry: nx * 14 });
            }}
            onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
            style={{
              transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: 'transform 180ms ease-out',
            }}
            className="w-72 h-72 sm:w-80 sm:h-80 rounded-[32px] overflow-hidden shadow-[0_36px_90px_rgba(0,0,0,0.75)] border border-white/20"
          >
            <img src={art} alt={track.title} className="w-full h-full object-cover" />
          </div>

          <div className="text-center space-y-1 max-w-md">
            <h2 className="text-2xl font-extrabold text-white tracking-tight">{track.title}</h2>
            <p className="text-sm text-white/65">{track.artist}</p>
          </div>

          <div className="w-full max-w-md space-y-3">
            <AudioVisualizer isPlaying={isPlaying} barCount={32} height={28} />
            <div className="flex items-center gap-3">
              <span className="font-mono-num text-xs text-white/55">{formatDuration(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                value={currentTime}
                onChange={(e) => onSeekTo(parseFloat(e.target.value))}
                className="aurora-slider flex-1"
              />
              <span className="font-mono-num text-xs text-white/55">{formatDuration(duration)}</span>
            </div>
            <div className="flex items-center justify-center gap-5 pt-1">
              <button
                type="button"
                onClick={onCycleShuffle}
                className={`tactile-btn p-2 rounded-full ${
                  shuffleMode === 'smart'
                    ? 'text-emerald-300 bg-emerald-400/15'
                    : shuffleMode === 'standard'
                      ? 'text-cyan-300'
                      : 'text-white/55 hover:text-white'
                }`}
              >
                {shuffleMode === 'smart' ? <Sparkles className="w-5 h-5" /> : <Shuffle className="w-5 h-5" />}
              </button>
              <button type="button" onClick={onPrev} className="tactile-btn text-white/80 hover:text-white p-2">
                <SkipBack className="w-6 h-6 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className="tactile-btn w-14 h-14 rounded-full bg-white text-[#080a10] flex items-center justify-center shadow-2xl"
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>
              <button type="button" onClick={onNext} className="tactile-btn text-white/80 hover:text-white p-2">
                <SkipForward className="w-6 h-6 fill-current" />
              </button>
              <button
                type="button"
                onClick={onToggleLike}
                className={`tactile-btn p-2 rounded-full ${isLiked ? 'text-rose-400' : 'text-white/55 hover:text-white'}`}
              >
                <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-400' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Large Karaoke Lyrics Stage */}
        <div className="hidden lg:flex flex-col h-[520px] overflow-y-auto pr-4 space-y-4">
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
                  className={`text-left transition-all duration-300 ${
                    active
                      ? 'text-3xl font-extrabold text-white scale-[1.01]'
                      : 'text-xl font-bold text-white/35 hover:text-white/70'
                  }`}
                >
                  {line.text}
                </button>
              );
            })
          ) : (
            <div className="my-auto text-lg font-semibold text-white/40">
              Lirik sinkron tidak tersedia untuk lagu ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
