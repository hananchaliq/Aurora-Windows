import React from 'react';
import {
  Play,
  Heart,
  Download,
  Check,
  ListPlus,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { formatDuration, upgradeArtworkURL, type Track } from '../types/music';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  onDownload: () => void;
  onAddNext: () => void;
  onOpenPoster: () => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  isOffline,
  isDownloading,
  onPlay,
  onToggleLike,
  onDownload,
  onAddNext,
  onOpenPoster,
}) => {
  return (
    <div
      className={`group grid grid-cols-[28px_44px_minmax(0,1.6fr)_minmax(0,1fr)_auto_56px] items-center gap-3 px-3 py-2 rounded-xl border transition-colors ${
        isCurrent
          ? 'bg-white/[0.09] border-cyan-300/25'
          : 'bg-transparent border-transparent hover:bg-white/[0.05]'
      }`}
    >
      {/* Index / Play trigger */}
      <button
        type="button"
        onClick={onPlay}
        className="w-7 h-7 flex items-center justify-center text-xs font-mono-num text-white/45 group-hover:text-white"
        aria-label={`Putar ${track.title}`}
      >
        {isCurrent && isPlaying ? (
          <span className="flex items-end gap-[2px] h-3">
            <span className="w-[2.5px] h-3 bg-cyan-300 rounded-full animate-pulse" />
            <span className="w-[2.5px] h-2 bg-emerald-300 rounded-full animate-pulse" />
            <span className="w-[2.5px] h-2.5 bg-cyan-300 rounded-full animate-pulse" />
          </span>
        ) : (
          <>
            <span className="group-hover:hidden">{index !== undefined ? index + 1 : '♪'}</span>
            <Play className="w-3.5 h-3.5 hidden group-hover:block fill-current" />
          </>
        )}
      </button>

      {/* Artwork */}
      <button type="button" onClick={onPlay} className="w-10 h-10 rounded-lg overflow-hidden bg-white/[0.06] shrink-0">
        <img
          src={upgradeArtworkURL(track.thumbnailURL, track.id)}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </button>

      {/* Title & Artist */}
      <button type="button" onClick={onPlay} className="min-w-0 text-left">
        <div className={`text-[13px] font-semibold truncate ${isCurrent ? 'text-cyan-200' : 'text-white'}`}>
          {track.title}
        </div>
        <div className="text-[11px] text-white/50 truncate">{track.artist}</div>
      </button>

      {/* Album */}
      <div className="text-xs text-white/40 truncate hidden md:block">
        {track.album || 'YouTube Music'}
      </div>

      {/* Hover action cluster */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={onToggleLike}
          className={`w-7 h-7 rounded-full flex items-center justify-center ${
            isLiked ? 'text-rose-400' : 'text-white/55 hover:text-white hover:bg-white/10'
          }`}
          title={isLiked ? 'Disukai' : 'Sukai'}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-400' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onAddNext}
          className="w-7 h-7 rounded-full text-white/55 hover:text-white hover:bg-white/10 flex items-center justify-center"
          title="Putar Berikutnya"
        >
          <ListPlus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenPoster}
          className="w-7 h-7 rounded-full text-white/55 hover:text-cyan-200 hover:bg-white/10 flex items-center justify-center"
          title="Poster Studio"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDownload}
          disabled={isOffline || isDownloading}
          className={`w-7 h-7 rounded-full flex items-center justify-center ${
            isOffline ? 'text-emerald-300' : 'text-white/55 hover:text-white hover:bg-white/10'
          }`}
          title={isOffline ? 'Offline' : 'Unduh .m4a'}
        >
          {isDownloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
          ) : isOffline ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Duration */}
      <div className="font-mono-num text-xs text-white/45 text-right">
        {formatDuration(track.durationSeconds)}
      </div>
    </div>
  );
};
