import React from 'react';
import { motion } from 'framer-motion';
import { Home, Search, Music2, User, Heart, ListMusic, Plus, Download, History } from 'lucide-react';
import {
  upgradeArtworkURL,
  type AppView,
  type LibrarySegment,
  type LocalPlaylist,
  type Track,
} from '../types/music';
import { AURORA_SPRINGS, TactileBounceButton, TactileGlassButton } from './AuroraMotion';

interface SidebarProps {
  activeView: AppView;
  librarySegment: LibrarySegment;
  selectedLocalPlaylistId: string | null;
  compact?: boolean;
  onSelectView: (view: AppView) => void;
  onOpenLibraryTab: (segment: LibrarySegment) => void;
  likedCount: number;
  offlineCount: number;
  historyCount: number;
  localPlaylists: LocalPlaylist[];
  onCreatePlaylist: () => void;
  onSelectLocalPlaylist: (playlistId: string) => void;
}

const MiniPlaylistThumb: React.FC<{ tracks: Track[]; title: string }> = ({ tracks, title }) => {
  const uniqueArt: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const url = upgradeArtworkURL(t.thumbnailURL, t.id);
    if (url && !seen.has(url)) {
      seen.add(url);
      uniqueArt.push(url);
    }
    if (uniqueArt.length >= 4) break;
  }

  if (uniqueArt.length >= 4) {
    return (
      <div className="w-8 h-8 rounded-[8px] overflow-hidden grid grid-cols-2 grid-rows-2 bg-[#121319] aurora-artwork-ring shrink-0">
        {uniqueArt.map((u, i) => (
          <img key={i} src={u} alt="" loading="lazy" className="w-full h-full object-cover" />
        ))}
      </div>
    );
  }
  if (uniqueArt[0]) {
    return (
      <img
        src={uniqueArt[0]}
        alt={title}
        loading="lazy"
        className="w-8 h-8 rounded-[8px] object-cover bg-[#121319] aurora-artwork-ring shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-[8px] bg-[#121319] aurora-artwork-ring flex items-center justify-center shrink-0">
      <ListMusic className="w-3.5 h-3.5 text-white/[0.60]" />
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  librarySegment,
  selectedLocalPlaylistId,
  compact = false,
  onSelectView,
  onOpenLibraryTab,
  likedCount,
  offlineCount,
  historyCount,
  localPlaylists,
  onCreatePlaylist,
  onSelectLocalPlaylist,
}) => {
  const isKamuSubView =
    activeView === 'kamu' ||
    activeView === 'statistik' ||
    activeView === 'audiofx' ||
    activeView === 'poster' ||
    activeView === 'settings';

  const isLikedShortcutActive =
    activeView === 'pustaka' && librarySegment === 'lagu' && !selectedLocalPlaylistId;
  const isOfflineShortcutActive =
    activeView === 'pustaka' && librarySegment === 'diunduh' && !selectedLocalPlaylistId;
  const isHistoryShortcutActive = activeView === 'riwayat';
  const isPustakaMainActive =
    activeView === 'pustaka' &&
    !isLikedShortcutActive &&
    !isOfflineShortcutActive &&
    !selectedLocalPlaylistId;

  const primaryNav: Array<{ id: AppView; label: string; icon: React.ReactNode; active: boolean }> = [
    { id: 'beranda', label: 'Beranda', icon: <Home className="w-[18px] h-[18px]" />, active: activeView === 'beranda' },
    { id: 'cari', label: 'Cari', icon: <Search className="w-[18px] h-[18px]" />, active: activeView === 'cari' },
    { id: 'pustaka', label: 'Pustaka', icon: <Music2 className="w-[18px] h-[18px]" />, active: isPustakaMainActive },
    { id: 'kamu', label: 'Kamu', icon: <User className="w-[18px] h-[18px]" />, active: isKamuSubView },
  ];

  return (
    <motion.aside
      initial={false}
      animate={{ width: compact ? 74 : 224 }}
      transition={AURORA_SPRINGS.glass}
      className="shrink-0 h-[calc(100%-16px)] my-2 ml-2.5 rounded-[22px] flex flex-col ios27-glass px-2.5 py-3.5 gap-3.5 overflow-y-auto overflow-x-hidden aurora-no-scrollbar"
    >
      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1" aria-label="Navigasi utama">
        {primaryNav.map((item) => (
          <TactileGlassButton
            key={item.id}
            pressedScale={0.965}
            hoverLift={0}
            showSpecularSheen={false}
            onClick={() => onSelectView(item.id)}
            title={compact ? item.label : undefined}
            className={`relative flex items-center ${compact ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2.5'} rounded-[13px] text-[14px] text-left transition-colors ${
              item.active
                ? 'text-white font-semibold'
                : 'text-white/[0.66] hover:text-white hover:bg-white/[0.06] font-medium'
            }`}
          >
            {item.active && (
              <motion.span
                layoutId="sidebarActivePill"
                transition={AURORA_SPRINGS.navLens}
                className="absolute inset-0 rounded-[13px] ios27-glass-pill"
              />
            )}
            <motion.span
              animate={{ scale: item.active ? 1.06 : 1 }}
              transition={AURORA_SPRINGS.tactileBounce}
              className={`relative z-10 shrink-0 ${item.active ? 'text-white' : 'text-white/[0.62]'}`}
            >
              {item.icon}
            </motion.span>
            {!compact && <span className="relative z-10 truncate">{item.label}</span>}
          </TactileGlassButton>
        ))}
      </nav>

      <div className="h-px bg-white/[0.08] mx-1" />

      {/* Quick Collection Shortcuts */}
      <div className="flex flex-col gap-1">
        {!compact && (
          <div className="px-3 pb-1">
            <span className="text-[12px] font-semibold text-white/[0.58]">Koleksi</span>
          </div>
        )}

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onOpenLibraryTab('lagu')}
          title={compact ? `Lagu Disukai (${likedCount})` : undefined}
          className={`flex items-center ${compact ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'} rounded-[12px] text-left transition-colors ${
            isLikedShortcutActive ? 'bg-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]' : 'hover:bg-white/[0.06]'
          }`}
        >
          <div className="w-8 h-8 rounded-[9px] bg-[#fa2d55]/18 border border-[#fa2d55]/20 flex items-center justify-center shrink-0">
            <Heart className="w-3.5 h-3.5 text-[#fa2d55] fill-[#fa2d55]" />
          </div>
          {!compact && (
            <div className="min-w-0">
              <div className={`text-[13px] truncate ${isLikedShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
                Lagu Disukai
              </div>
              <div className="text-[12px] text-white/[0.58] font-mono-num">{likedCount} lagu</div>
            </div>
          )}
        </TactileGlassButton>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onOpenLibraryTab('diunduh')}
          title={compact ? `Diunduh (${offlineCount})` : undefined}
          className={`flex items-center ${compact ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'} rounded-[12px] text-left transition-colors ${
            isOfflineShortcutActive ? 'bg-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]' : 'hover:bg-white/[0.06]'
          }`}
        >
          <div className="w-8 h-8 rounded-[9px] bg-[#4be3ac]/18 border border-[#4be3ac]/20 flex items-center justify-center shrink-0">
            <Download className="w-3.5 h-3.5 text-[#4be3ac]" />
          </div>
          {!compact && (
            <div className="min-w-0">
              <div className={`text-[13px] truncate ${isOfflineShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
                Diunduh
              </div>
              <div className="text-[12px] text-white/[0.58] font-mono-num">{offlineCount} lagu</div>
            </div>
          )}
        </TactileGlassButton>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onSelectView('riwayat')}
          title={compact ? `Riwayat (${historyCount})` : undefined}
          className={`flex items-center ${compact ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'} rounded-[12px] text-left transition-colors ${
            isHistoryShortcutActive ? 'bg-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]' : 'hover:bg-white/[0.06]'
          }`}
        >
          <div className="w-8 h-8 rounded-[9px] bg-[#4cc9f0]/18 border border-[#4cc9f0]/20 flex items-center justify-center shrink-0">
            <History className="w-3.5 h-3.5 text-[#4cc9f0]" />
          </div>
          {!compact && (
            <div className="min-w-0">
              <div className={`text-[13px] truncate ${isHistoryShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
                Riwayat
              </div>
              <div className="text-[12px] text-white/[0.58] font-mono-num">{historyCount} lagu</div>
            </div>
          )}
        </TactileGlassButton>
      </div>

      <div className="h-px bg-white/[0.08] mx-1" />

      {/* User Playlists with real artwork thumbnails */}
      <div className="flex flex-col gap-1 flex-1 min-h-0">
        <div className={`flex items-center ${compact ? 'justify-center px-0' : 'justify-between px-3'} pb-1`}>
          {!compact && <span className="text-[12px] font-semibold text-white/[0.58]">Playlist</span>}
          <TactileBounceButton
            onClick={onCreatePlaylist}
            className="w-6 h-6 rounded-full hover:bg-white/[0.12] text-white/[0.64] hover:text-white flex items-center justify-center transition-colors"
            title="Buat Playlist Baru"
            aria-label="Buat Playlist Baru"
          >
            <Plus className="w-3.5 h-3.5" />
          </TactileBounceButton>
        </div>

        {localPlaylists.length === 0 ? (
          !compact && (
            <div className="px-3 py-2 text-[12px] text-white/[0.52]">
              Belum ada playlist kustom.
            </div>
          )
        ) : (
          localPlaylists.map((pl) => {
            const activePl = activeView === 'pustaka' && selectedLocalPlaylistId === pl.id;
            return (
              <TactileGlassButton
                key={pl.id}
                pressedScale={0.97}
                hoverLift={0}
                showSpecularSheen={false}
                onClick={() => onSelectLocalPlaylist(pl.id)}
                title={compact ? `${pl.title} (${pl.tracks.length} lagu)` : undefined}
                className={`flex items-center ${compact ? 'justify-center px-0 py-1.5' : 'gap-2.5 px-2.5 py-1.5'} rounded-[12px] text-left transition-colors ${
                  activePl ? 'bg-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]' : 'hover:bg-white/[0.06]'
                }`}
              >
                <MiniPlaylistThumb tracks={pl.tracks} title={pl.title} />
                {!compact && (
                  <div className="min-w-0">
                    <div className={`text-[13px] truncate ${activePl ? 'font-bold text-white' : 'font-medium text-white/[0.90]'}`}>
                      {pl.title}
                    </div>
                    <div className="text-[12px] text-white/[0.58] font-mono-num">
                      {pl.tracks.length} lagu
                    </div>
                  </div>
                )}
              </TactileGlassButton>
            );
          })
        )}
      </div>
    </motion.aside>
  );
};
