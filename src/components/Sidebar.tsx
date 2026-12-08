import React from 'react';
import {
  Home,
  Search,
  Library,
  User,
  Sparkles,
  Sliders,
  Droplets,
  Settings,
  Flame,
  Heart,
  ListMusic,
  Plus,
} from 'lucide-react';
import type { AppView, LiquidGlassConfig, LocalPlaylist } from '../types/music';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  liquidGlass: LiquidGlassConfig;
  streakDays: number;
  likedCount: number;
  localPlaylists: LocalPlaylist[];
  onCreatePlaylist: () => void;
  onSelectLocalPlaylist: (playlistId: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  liquidGlass,
  streakDays,
  likedCount,
  localPlaylists,
  onCreatePlaylist,
  onSelectLocalPlaylist,
}) => {
  const primaryNav: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'beranda', label: liquidGlass.labels[0] || 'Beranda', icon: <Home className="w-4 h-4" /> },
    { id: 'cari', label: liquidGlass.labels[1] || 'Cari', icon: <Search className="w-4 h-4" /> },
    { id: 'pustaka', label: liquidGlass.labels[2] || 'Pustaka', icon: <Library className="w-4 h-4" /> },
    { id: 'kamu', label: liquidGlass.labels[3] || 'Kamu', icon: <User className="w-4 h-4" /> },
  ];

  const studioNav: Array<{ id: AppView; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'poster', label: 'Poster Studio', icon: <Sparkles className="w-4 h-4" />, badge: '8' },
    { id: 'audiofx', label: 'Audio FX & EQ', icon: <Sliders className="w-4 h-4" /> },
    { id: 'liquidglass', label: 'Liquid Glass', icon: <Droplets className="w-4 h-4" /> },
    { id: 'settings', label: 'Pengaturan', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <aside className="w-[236px] shrink-0 h-full flex flex-col border-r border-white/[0.06] bg-[#08090f]/85 backdrop-blur-xl px-3 py-4 gap-5 overflow-y-auto pb-28">
      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1">
        <span className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
          Navigasi
        </span>
        {primaryNav.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`tactile-btn flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-semibold text-left ${
                active
                  ? 'bg-white/[0.11] text-white border border-white/[0.12] shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <span className={active ? 'text-cyan-300' : 'text-white/50'}>{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Studio & Pro Tools */}
      <nav className="flex flex-col gap-1">
        <span className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
          Studio & Optik
        </span>
        {studioNav.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`tactile-btn flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-left ${
                active
                  ? 'bg-white/[0.11] text-white border border-white/[0.12]'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={active ? 'text-cyan-300' : 'text-white/50'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded-full bg-cyan-400/15 text-cyan-200 border border-cyan-300/20">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quick Library & Playlists */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
            Playlist Kamu
          </span>
          <button
            type="button"
            onClick={onCreatePlaylist}
            className="w-5 h-5 rounded-md hover:bg-white/10 text-white/50 hover:text-white flex items-center justify-center transition-colors"
            title="Buat Playlist Baru"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectView('pustaka')}
          className="tactile-btn flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.05] text-left"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500/35 to-indigo-500/35 border border-white/10 flex items-center justify-center shrink-0">
            <Heart className="w-3.5 h-3.5 text-rose-200 fill-rose-200" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white/90 truncate">Lagu Disukai</div>
            <div className="text-[11px] text-white/45 font-mono-num">{likedCount} lagu</div>
          </div>
        </button>

        {localPlaylists.slice(0, 6).map((pl) => (
          <button
            key={pl.id}
            type="button"
            onClick={() => onSelectLocalPlaylist(pl.id)}
            className="tactile-btn flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/[0.05] text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
              <ListMusic className="w-3.5 h-3.5 text-white/60" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white/80 truncate">{pl.title}</div>
              <div className="text-[10px] text-white/40 font-mono-num">{pl.tracks.length} lagu</div>
            </div>
          </button>
        ))}
      </div>

      {/* Listening Streak compact card */}
      <div className="mt-auto p-3 rounded-2xl bg-gradient-to-br from-amber-500/12 via-orange-500/8 to-transparent border border-amber-300/15">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-300/25 flex items-center justify-center">
            <Flame className="w-4 h-4 text-amber-300" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">
              <span className="font-mono-num">{streakDays}</span> hari berturut-turut
            </div>
            <div className="text-[11px] text-amber-200/70">Berkobar • Aurora Streak</div>
          </div>
        </div>
      </div>
    </aside>
  );
};
