import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { upgradeArtworkURL, type Track, type TrackLyrics } from '../types/music';
import { findActiveLyricIndex } from '../core/lrcParser';

interface FloatingLyricsCapsuleProps {
  visible: boolean;
  track: Track | null;
  lyrics: TrackLyrics | null;
  currentTime: number;
  isPlaying: boolean;
  onClose: () => void;
}

export const FloatingLyricsCapsule: React.FC<FloatingLyricsCapsuleProps> = ({
  visible,
  track,
  lyrics,
  currentTime,
  isPlaying,
  onClose,
}) => {
  const activeText = useMemo(() => {
    if (!lyrics || lyrics.lines.length === 0) return track?.title || 'Aurora Music';
    const idx = lyrics.isSynced ? findActiveLyricIndex(lyrics.lines, currentTime) : 0;
    return lyrics.lines[Math.max(0, idx)]?.text || track?.title || '';
  }, [lyrics, currentTime, track]);

  if (!visible || !track) return null;

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 max-w-[540px] px-4 py-2 rounded-full bg-black/85 border border-white/[0.16] backdrop-blur-2xl shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex items-center gap-3">
      <img
        src={upgradeArtworkURL(track.thumbnailURL, track.id)}
        alt={track.title}
        className={`w-6 h-6 rounded-full object-cover border border-white/20 ${isPlaying ? 'animate-spin' : ''}`}
        style={{ animationDuration: '9s' }}
      />
      <span className="text-xs font-semibold text-white truncate">{activeText}</span>
      <button
        type="button"
        onClick={onClose}
        className="w-5 h-5 rounded-full hover:bg-white/15 text-white/50 hover:text-white flex items-center justify-center shrink-0"
        aria-label="Tutup kapsul lirik"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
