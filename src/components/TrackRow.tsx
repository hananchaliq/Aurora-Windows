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
      className={`group grid grid-cols-[26px_48px_minmax(0,1.6fr)_minmax(0,1fr)_auto_52px] items-center gap-3 px-2.5 py-2 rounded-[12px] transition-colors ${
        isCurrent ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
      }`}
    >
      {/* Rank / Play */}
      <button
        type="button"
        onClick={onPlay}
        className={`w-6 h-6 flex items-center justify-center text-[13px] font-mono-num font-semibold ${
          isCurrent ? 'text-[#6bdcff]' : 'text-white/45 group-hover:text-white'
        }`}
        aria-label={`Putar ${track.title}`}
      >
        {isCurrent && isPlaying ? (
          <span className="flex items-end gap-[2px] h-3">
            <span className="w-[2.5px] h-3 bg-[#6bdcff] rounded-full animate-pulse" />
            <span className="w-[2.5px] h-2 bg-[#6bdcff] rounded-full animate-pulse" />
            <span className="w-[2.5px] h-2.5 bg-[#6bdcff] rounded-full animate-pulse" />
          </span>
        ) : (
          <>
            <span className="group-hover:hidden">{index !== undefined ? index + 1 : '♪'}</span>
            <Play className="w-3.5 h-3.5 hidden group-hover:block fill-current text-white" />
          </>
        )}
      </button>

      {/* Rounded 48x48 artwork (exact Aurora iOS) */}
      <button
        type="button"
        onClick={onPlay}
        className="w-12 h-12 rounded-[10px] overflow-hidden bg-[#18191e] shrink-0"
      >
        <img
          src={upgradeArtworkURL(track.thumbnailURL, track.id)}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      </button>

      {/* Title + Artist */}
      <button type="button" onClick={onPlay} className="min-w-0 text-left">
        <div
          className={`text-[14px] truncate ${
            isCurrent ? 'font-bold text-[#6bdcff]' : 'font-semibold text-white'
          }`}
        >
          {track.title}
        </div>
        <div className="flex items-center gap-1.5 text-[12px] text-white/65 truncate mt-0.5">
          {isOffline && <Check className="w-3 h-3 text-[#47ebad] shrink-0" />}
          <span className="truncate">{track.artist}</span>
        </div>
      </button>

      {/* Album */}
      <div className="text-[12.5px] text-white/45 truncate hidden md:block">
        {track.album || ''}
      </div>

      {/* Quiet hover actions */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={onToggleLike}
          className={`w-7 h-7 rounded-full flex items-center justify-center ${
            isLiked ? 'text-[#ff578a]' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
          }`}
          title={isLiked ? 'Disukai' : 'Sukai'}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-[#ff578a]' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onAddNext}
          className="w-7 h-7 rounded-full text-white/55 hover:text-white hover:bg-white/[0.08] flex items-center justify-center"
          title="Putar Berikutnya"
        >
          <ListPlus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenPoster}
          className="w-7 h-7 rounded-full text-white/55 hover:text-white hover:bg-white/[0.08] flex items-center justify-center"
          title="Poster & Story"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDownload}
          disabled={isOffline || isDownloading}
          className={`w-7 h-7 rounded-full flex items-center justify-center ${
            isOffline ? 'text-[#47ebad]' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
          }`}
          title={isOffline ? 'Offline' : 'Unduh Offline'}
        >
          {isDownloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6bdcff]" />
          ) : isOffline ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Duration */}
      <div className="font-mono-num text-[12px] text-white/45 text-right">
        {formatDuration(track.durationSeconds)}
      </div>
    </div>
  );
};
