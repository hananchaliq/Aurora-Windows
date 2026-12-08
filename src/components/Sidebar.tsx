import React from 'react';
import { motion } from 'framer-motion';
import { Home, Search, Music2, User, Heart, ListMusic, Plus } from 'lucide-react';
import type { AppView, LocalPlaylist } from '../types/music';
import { AURORA_SPRINGS, TactileBounceButton, TactileGlassButton } from './AuroraMotion';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  likedCount: number;
  localPlaylists: LocalPlaylist[];
  onCreatePlaylist: () => void;
  onSelectLocalPlaylist: (playlistId: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  likedCount,
  localPlaylists,
  onCreatePlaylist,
  onSelectLocalPlaylist,
}) => {
  const isKamuSubView =
    activeView === 'kamu' ||
    activeView === 'riwayat' ||
    activeView === 'statistik' ||
    activeView === 'audiofx' ||
    activeView === 'poster' ||
    activeView === 'settings';

  const primaryNav: Array<{ id: AppView; label: string; icon: React.ReactNode; active: boolean }> = [
    { id: 'beranda', label: 'Beranda', icon: <Home className="w-[18px] h-[18px]" />, active: activeView === 'beranda' },
    { id: 'cari', label: 'Cari', icon: <Search className="w-[18px] h-[18px]" />, active: activeView === 'cari' },
    { id: 'pustaka', label: 'Pustaka', icon: <Music2 className="w-[18px] h-[18px]" />, active: activeView === 'pustaka' },
    { id: 'kamu', label: 'Kamu', icon: <User className="w-[18px] h-[18px]" />, active: isKamuSubView },
  ];

  return (
    <aside className="w-[216px] shrink-0 h-full flex flex-col border-r border-white/[0.06] bg-[#09090d] px-3 py-4 gap-5 overflow-y-auto">
      {/* Exact 4 Aurora iOS tabs with spring-gliding shared-element active pill */}
      <nav className="flex flex-col gap-1">
        {primaryNav.map((item) => (
          <TactileGlassButton
            key={item.id}
            pressedScale={0.965}
            hoverLift={0}
            showSpecularSheen={false}
            onClick={() => onSelectView(item.id)}
            className={`relative flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[13.5px] text-left transition-colors ${
              item.active
                ? 'text-white font-semibold'
                : 'text-white/65 hover:text-white hover:bg-white/[0.04] font-medium'
            }`}
          >
            {item.active && (
              <motion.span
                layoutId="sidebarActivePill"
                transition={AURORA_SPRINGS.navLens}
                className="absolute inset-0 rounded-[12px] bg-[#18191e] border border-white/[0.08]"
              />
            )}
            <motion.span
              animate={{ scale: item.active ? 1.05 : 1 }}
              transition={AURORA_SPRINGS.tactileBounce}
              className={`relative z-10 ${item.active ? 'text-white' : 'text-white/55'}`}
            >
              {item.icon}
            </motion.span>
            <span className="relative z-10 truncate">{item.label}</span>
          </TactileGlassButton>
        ))}
      </nav>

      <div className="h-px bg-white/[0.07] mx-1" />

      {/* User Collection / Playlists */}
      <div className="flex flex-col gap-1 flex-1 min-h-0">
        <div className="flex items-center justify-between px-3 pb-1.5">
          <span className="text-[11px] font-semibold text-white/45">Playlist</span>
          <TactileBounceButton
            onClick={onCreatePlaylist}
            className="w-6 h-6 rounded-full hover:bg-white/[0.08] text-white/55 hover:text-white flex items-center justify-center transition-colors"
            title="Buat Playlist Baru"
            aria-label="Buat Playlist Baru"
          >
            <Plus className="w-3.5 h-3.5" />
          </TactileBounceButton>
        </div>

        <TactileGlassButton
          pressedScale={0.97}
          hoverLift={0}
          onClick={() => onSelectView('pustaka')}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] hover:bg-white/[0.05] text-left transition-colors"
        >
          <div className="w-8 h-8 rounded-[8px] bg-[#18191e] border border-white/[0.08] flex items-center justify-center shrink-0">
            <Heart className="w-3.5 h-3.5 text-[#ff578a] fill-[#ff578a]" />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold text-white/90 truncate">Lagu Disukai</div>
            <div className="text-[11px] text-white/45 font-mono-num">{likedCount} lagu</div>
          </div>
        </TactileGlassButton>

        {localPlaylists.map((pl) => (
          <TactileGlassButton
            key={pl.id}
            pressedScale={0.97}
            hoverLift={0}
            onClick={() => onSelectLocalPlaylist(pl.id)}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[10px] hover:bg-white/[0.05] text-left transition-colors"
          >
            <div className="w-8 h-8 rounded-[8px] bg-[#18191e] border border-white/[0.06] flex items-center justify-center shrink-0">
              <ListMusic className="w-3.5 h-3.5 text-white/55" />
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-white/85 truncate">{pl.title}</div>
              <div className="text-[11px] text-white/45 font-mono-num">{pl.tracks.length} lagu</div>
            </div>
          </TactileGlassButton>
        ))}
      </div>
    </aside>
  );
};
