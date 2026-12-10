import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Heart,
  Download,
  Check,
  ListPlus,
  ListEnd,
  ListMusic,
  Image as ImageIcon,
  Loader2,
  MoreHorizontal,
  Plus,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type LocalPlaylist,
  type Track,
} from '../types/music';
import {
  AURORA_SPRINGS,
  LiveAudioVisualizerBars,
  TactileBounceButton,
} from './AuroraMotion';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  isResolving?: boolean;
  sourceBadge?: 'spotify' | 'youtube';
  localPlaylists?: LocalPlaylist[];
  onPlay: () => void;
  onToggleLike: () => void;
  onDownload: () => void;
  onAddNext: () => void;
  onAddToQueue?: () => void;
  onAddToPlaylist?: (playlistId: string) => void;
  onCreatePlaylistWithTrack?: () => void;
  onRemoveFromPlaylist?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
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
  isResolving = false,
  sourceBadge,
  localPlaylists = [],
  onPlay,
  onToggleLike,
  onDownload,
  onAddNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveFromPlaylist,
  onMoveUp,
  onMoveDown,
  canMoveUp = false,
  canMoveDown = false,
  onOpenPoster,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [showPlaylistSubmenu, setShowPlaylistSubmenu] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setShowPlaylistSubmenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setShowPlaylistSubmenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const toggleMenu = () => {
    if (!menuOpen && triggerBtnRef.current) {
      const rect = triggerBtnRef.current.getBoundingClientRect();
      setOpenUpward(window.innerHeight - rect.bottom < 260);
    }
    setMenuOpen((prev) => {
      if (prev) setShowPlaylistSubmenu(false);
      return !prev;
    });
  };

  const hasOverflowActions = Boolean(
    onAddToQueue || onAddToPlaylist || onCreatePlaylistWithTrack || onRemoveFromPlaylist
  );

  return (
    <motion.div
      whileTap={menuOpen ? undefined : { scale: 0.992 }}
      transition={AURORA_SPRINGS.tactileGlass}
      className={`group relative grid grid-cols-[26px_48px_minmax(0,1.6fr)_minmax(0,1fr)_auto_52px] items-center gap-3 px-2.5 py-2 rounded-[12px] transition-colors ${
        menuOpen ? 'z-30 bg-white/[0.06]' : isCurrent ? 'bg-white/[0.065]' : 'hover:bg-white/[0.04]'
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
        {isResolving ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1DB954]" />
        ) : isCurrent ? (
          <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.4} maxHeight={13} />
        ) : (
          <>
            <span className="group-hover:hidden">{index !== undefined ? index + 1 : '♪'}</span>
            <Play className="w-3.5 h-3.5 hidden group-hover:block fill-current text-white" />
          </>
        )}
      </button>

      {/* Rounded 48x48 artwork with exact Aurora-iOS live EQ scrim overlay on active track */}
      <button
        type="button"
        onClick={onPlay}
        className="relative w-12 h-12 rounded-[10px] overflow-hidden bg-[#18191e] shrink-0"
      >
        <img
          src={upgradeArtworkURL(track.thumbnailURL, track.id)}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
        />
        {isCurrent && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.4} maxHeight={14} />
          </div>
        )}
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
          {sourceBadge === 'spotify' && (
            <span className="shrink-0 px-1.5 py-[1px] rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[9.5px] font-semibold text-[#1ed760] tracking-tight">
              Spotify
            </span>
          )}
          <span className="truncate">{track.artist}</span>
        </div>
      </button>

      {/* Album */}
      <div className="text-[12.5px] text-white/45 truncate hidden md:block">
        {track.album || ''}
      </div>

      {/* Quiet hover actions with tactile bounce + compact obsidian overflow menu */}
      <div
        className={`flex items-center gap-0.5 transition-opacity ${
          menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        <TactileBounceButton
          onClick={onToggleLike}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
            isLiked ? 'text-[#ff578a]' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
          }`}
          title={isLiked ? 'Disukai' : 'Sukai'}
          aria-label={isLiked ? 'Disukai' : 'Sukai'}
        >
          <motion.span
            key={isLiked ? 'liked' : 'unliked'}
            initial={false}
            animate={isLiked ? { scale: [1, 1.32, 0.92, 1] } : { scale: 1 }}
            transition={AURORA_SPRINGS.heartBurst}
          >
            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-[#ff578a]' : ''}`} />
          </motion.span>
        </TactileBounceButton>
        <TactileBounceButton
          onClick={onAddNext}
          className="w-7 h-7 rounded-full text-white/55 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors"
          title="Putar Berikutnya"
          aria-label="Putar Berikutnya"
        >
          <ListPlus className="w-3.5 h-3.5" />
        </TactileBounceButton>
        <TactileBounceButton
          onClick={onOpenPoster}
          className="w-7 h-7 rounded-full text-white/55 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors"
          title="Poster & Story"
          aria-label="Poster & Story"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </TactileBounceButton>
        <TactileBounceButton
          onClick={onDownload}
          disabled={isOffline || isDownloading}
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
            isOffline ? 'text-[#47ebad]' : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
          }`}
          title={isOffline ? 'Offline' : 'Unduh Offline'}
          aria-label={isOffline ? 'Offline' : 'Unduh Offline'}
        >
          {isDownloading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6bdcff]" />
          ) : isOffline ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
        </TactileBounceButton>

        {(onMoveUp || onMoveDown) && (
          <div className="flex items-center gap-0.5 mr-0.5">
            {onMoveUp && (
              <TactileBounceButton
                onClick={onMoveUp}
                disabled={!canMoveUp}
                className="w-6 h-6 rounded-full text-white/50 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 flex items-center justify-center transition-colors"
                title="Pindah ke Atas"
                aria-label="Pindah ke Atas"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </TactileBounceButton>
            )}
            {onMoveDown && (
              <TactileBounceButton
                onClick={onMoveDown}
                disabled={!canMoveDown}
                className="w-6 h-6 rounded-full text-white/50 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 flex items-center justify-center transition-colors"
                title="Pindah ke Bawah"
                aria-label="Pindah ke Bawah"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </TactileBounceButton>
            )}
          </div>
        )}

        {onRemoveFromPlaylist && (
          <TactileBounceButton
            onClick={onRemoveFromPlaylist}
            className="w-7 h-7 rounded-full text-white/45 hover:text-[#ff578a] hover:bg-[#ff578a]/15 flex items-center justify-center transition-colors"
            title="Hapus dari Playlist"
            aria-label="Hapus dari Playlist"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </TactileBounceButton>
        )}

        {hasOverflowActions && (
          <div ref={menuContainerRef} className="relative">
            <button
              ref={triggerBtnRef}
              type="button"
              onClick={toggleMenu}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Opsi lainnya"
              title="Opsi lainnya"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                menuOpen
                  ? 'bg-white/[0.12] text-white'
                  : 'text-white/55 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, scale: 0.96, y: openUpward ? 6 : -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: openUpward ? 4 : -4 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className={`absolute right-0 ${
                    openUpward ? 'bottom-full mb-1.5 origin-bottom-right' : 'top-full mt-1.5 origin-top-right'
                  } w-[224px] rounded-[14px] bg-[#16171d] border border-white/[0.1] shadow-[0_18px_40px_rgba(0,0,0,0.68)] p-1.5 z-50`}
                >
                  {onAddToQueue && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAddToQueue();
                        setMenuOpen(false);
                        setShowPlaylistSubmenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-medium text-white/90 hover:bg-white/[0.08] text-left transition-colors"
                    >
                      <ListEnd className="w-3.5 h-3.5 text-white/65 shrink-0" />
                      <span className="truncate">Tambah ke Antrean</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAddNext();
                      setMenuOpen(false);
                      setShowPlaylistSubmenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-medium text-white/90 hover:bg-white/[0.08] text-left transition-colors"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-white/65 shrink-0" />
                    <span className="truncate">Putar Berikutnya</span>
                  </button>

                  {(onAddToPlaylist || onCreatePlaylistWithTrack) && (
                    <div className="mt-0.5 pt-0.5 border-t border-white/[0.06]">
                      <button
                        type="button"
                        role="menuitem"
                        aria-expanded={showPlaylistSubmenu}
                        onClick={() => setShowPlaylistSubmenu((v) => !v)}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-medium text-white/90 hover:bg-white/[0.08] text-left transition-colors"
                      >
                        <ListMusic className="w-3.5 h-3.5 text-white/65 shrink-0" />
                        <span className="flex-1 truncate">Tambah ke Playlist</span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 text-white/45 shrink-0 transition-transform ${
                            showPlaylistSubmenu ? 'rotate-90' : ''
                          }`}
                        />
                      </button>

                      {showPlaylistSubmenu && (
                        <div className="mt-1 pl-1.5 space-y-0.5 max-h-[168px] overflow-y-auto">
                          {localPlaylists.map((pl) => {
                            const alreadyIn = pl.tracks.some((t) => t.id === track.id);
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onAddToPlaylist?.(pl.id);
                                  setMenuOpen(false);
                                  setShowPlaylistSubmenu(false);
                                }}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] text-[12px] text-white/80 hover:text-white hover:bg-white/[0.08] text-left transition-colors"
                              >
                                <span className="truncate">{pl.title}</span>
                                {alreadyIn ? (
                                  <Check className="w-3.5 h-3.5 text-[#4be3ac] shrink-0" />
                                ) : (
                                  <Plus className="w-3 h-3 text-white/40 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                          {onCreatePlaylistWithTrack && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                onCreatePlaylistWithTrack();
                                setMenuOpen(false);
                                setShowPlaylistSubmenu(false);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[12px] font-semibold text-[#6bdcff] hover:bg-white/[0.08] text-left transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Buat Playlist Baru</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {(onMoveUp || onMoveDown) && (
          <div className="flex items-center gap-0.5 mr-0.5">
            {onMoveUp && (
              <TactileBounceButton
                onClick={onMoveUp}
                disabled={!canMoveUp}
                className="w-6 h-6 rounded-full text-white/50 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 flex items-center justify-center transition-colors"
                title="Pindah ke Atas"
                aria-label="Pindah ke Atas"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </TactileBounceButton>
            )}
            {onMoveDown && (
              <TactileBounceButton
                onClick={onMoveDown}
                disabled={!canMoveDown}
                className="w-6 h-6 rounded-full text-white/50 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 flex items-center justify-center transition-colors"
                title="Pindah ke Bawah"
                aria-label="Pindah ke Bawah"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </TactileBounceButton>
            )}
          </div>
        )}

        {onRemoveFromPlaylist && (
                    <div className="mt-0.5 pt-0.5 border-t border-white/[0.06]">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onRemoveFromPlaylist();
                          setMenuOpen(false);
                          setShowPlaylistSubmenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[12.5px] font-medium text-[#ff578a] hover:bg-[#ff578a]/15 text-left transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Hapus dari Playlist</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Duration */}
      <div className="font-mono-num text-[12px] text-white/45 text-right">
        {formatDuration(track.durationSeconds)}
      </div>
    </motion.div>
  );
};
