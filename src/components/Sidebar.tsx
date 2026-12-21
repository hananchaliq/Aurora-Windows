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
    <aside className="w-[224px] shrink-0 h-full flex flex-col border-r border-white/[0.07] bg-[#0b0c10] px-3 py-4 gap-4 overflow-y-auto">
      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1" aria-label="Navigasi utama">
        {primaryNav.map((item) => (
          <TactileGlassButton
            key={item.id}
            pressedScale={0.965}
            hoverLift={0}
            showSpecularSheen={false}
            onClick={() => onSelectView(item.id)}
            className={`relative flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[14px] text-left transition-colors ${
              item.active
                ? 'text-white font-semibold'
                : 'text-white/[0.66] hover:text-white hover:bg-[#1a1c24]/70 font-medium'
            }`}
          >
            {item.active && (
              <motion.span
                layoutId="sidebarActivePill"
                transition={AURORA_SPRINGS.navLens}
                className="absolute inset-0 rounded-[12px] bg-[#1a1c24]"
              />
            )}
            <motion.span
              animate={{ scale: item.active ? 1.04 : 1 }}
              transition={AURORA_SPRINGS.tactileBounce}
              className={`relative z-10 ${item.active ? 'text-white' : 'text-white/[0.62]'}`}
            >
              {item.icon}
            </motion.span>
            <span className="relative z-10 truncate">{item.label}</span>
          </TactileGlassButton>
        ))}
      </nav>

      <div className="h-px bg-white/[0.07] mx-1" />

      {/* Quick Collection Shortcuts */}
      <div className="flex flex-col gap-1">
        <div className="px-3 pb-1">
          <span className="text-[12px] font-semibold text-white/[0.58]">Koleksi</span>
        </div>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onOpenLibraryTab('lagu')}
          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
            isLikedShortcutActive ? 'bg-[#1a1c24]' : 'hover:bg-[#1a1c24]/60'
          }`}
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#fa2d55]/15 flex items-center justify-center shrink-0">
            <Heart className="w-3.5 h-3.5 text-[#fa2d55] fill-[#fa2d55]" />
          </div>
          <div className="min-w-0">
            <div className={`text-[13px] truncate ${isLikedShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
              Lagu Disukai
            </div>
            <div className="text-[12px] text-white/[0.58] font-mono-num">{likedCount} lagu</div>
          </div>
        </TactileGlassButton>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onOpenLibraryTab('diunduh')}
          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
            isOfflineShortcutActive ? 'bg-[#1a1c24]' : 'hover:bg-[#1a1c24]/60'
          }`}
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#4be3ac]/15 flex items-center justify-center shrink-0">
            <Download className="w-3.5 h-3.5 text-[#4be3ac]" />
          </div>
          <div className="min-w-0">
            <div className={`text-[13px] truncate ${isOfflineShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
              Diunduh
            </div>
            <div className="text-[12px] text-white/[0.58] font-mono-num">{offlineCount} lagu</div>
          </div>
        </TactileGlassButton>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          showSpecularSheen={false}
          onClick={() => onSelectView('riwayat')}
          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
            isHistoryShortcutActive ? 'bg-[#1a1c24]' : 'hover:bg-[#1a1c24]/60'
          }`}
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#4cc9f0]/15 flex items-center justify-center shrink-0">
            <History className="w-3.5 h-3.5 text-[#4cc9f0]" />
          </div>
          <div className="min-w-0">
            <div className={`text-[13px] truncate ${isHistoryShortcutActive ? 'font-bold text-white' : 'font-semibold text-white/[0.92]'}`}>
              Riwayat
            </div>
            <div className="text-[12px] text-white/[0.58] font-mono-num">{historyCount} lagu</div>
          </div>
        </TactileGlassButton>
      </div>

      <div className="h-px bg-white/[0.07] mx-1" />

      {/* User Playlists with real artwork thumbnails */}
      <div className="flex flex-col gap-1 flex-1 min-h-0">
        <div className="flex items-center justify-between px-3 pb-1">
          <span className="text-[12px] font-semibold text-white/[0.58]">Playlist</span>
          <TactileBounceButton
            onClick={onCreatePlaylist}
            className="w-6 h-6 rounded-full hover:bg-white/[0.10] text-white/[0.64] hover:text-white flex items-center justify-center transition-colors"
            title="Buat Playlist Baru"
            aria-label="Buat Playlist Baru"
          >
            <Plus className="w-3.5 h-3.5" />
          </TactileBounceButton>
        </div>

        {localPlaylists.length === 0 ? (
          <div className="px-3 py-2 text-[12px] text-white/[0.52]">
            Belum ada playlist kustom.
          </div>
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
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-[10px] text-left transition-colors ${
                  activePl ? 'bg-[#1a1c24]' : 'hover:bg-[#1a1c24]/60'
                }`}
              >
                <MiniPlaylistThumb tracks={pl.tracks} title={pl.title} />
                <div className="min-w-0">
                  <div className={`text-[13px] truncate ${activePl ? 'font-bold text-white' : 'font-medium text-white/[0.90]'}`}>
                    {pl.title}
                  </div>
                  <div className="text-[12px] text-white/[0.58] font-mono-num">
                    {pl.tracks.length} lagu
                  </div>
                </div>
              </TactileGlassButton>
            );
          })
        )}
      </div>
    </aside>
  );
};
