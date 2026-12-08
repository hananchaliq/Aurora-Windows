import React, { useEffect, useRef, useState } from 'react';
import {
  Minus,
  Square,
  X,
  Search,
  Disc3,
  DownloadCloud,
  CheckCircle2,
  LogIn,
  Copy,
} from 'lucide-react';
import type { YTMusicSessionSummary } from '../types/music';

interface TitleBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  onOpenSpotifyImport: () => void;
  session: YTMusicSessionSummary;
  onSignInClick: () => void;
  onOpenProfile: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenSpotifyImport,
  session,
  onSignInClick,
  onOpenProfile,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleMax = async () => {
    await window.auroraAPI?.window.maximize();
    const max = await window.auroraAPI?.window.isMaximized();
    if (typeof max === 'boolean') setIsMaximized(max);
  };

  return (
    <header className="titlebar-drag h-12 shrink-0 flex items-center justify-between px-4 border-b border-white/[0.07] bg-[#06070b]/90 backdrop-blur-xl z-40">
      {/* Brand mark */}
      <div className="flex items-center gap-2.5 min-w-[200px]">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400/25 via-emerald-300/20 to-indigo-400/30 border border-white/15 flex items-center justify-center shadow-inner">
          <Disc3 className="w-4 h-4 text-cyan-200" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold tracking-tight text-white">Aurora</span>
          <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-white/[0.06] text-white/55 border border-white/[0.08]">
            v1.0.1
          </span>
        </div>
      </div>

      {/* Centered Spotify-class desktop command search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit(searchQuery);
        }}
        className="titlebar-no-drag flex-1 max-w-[520px] mx-4"
      >
        <div className="relative flex items-center group">
          <Search className="w-4 h-4 text-white/40 absolute left-3.5 pointer-events-none group-focus-within:text-cyan-300 transition-colors" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari lagu, artis, playlist, atau tekan '/' ..."
            className="w-full h-8 pl-10 pr-10 rounded-full bg-white/[0.06] hover:bg-white/[0.09] focus:bg-white/[0.11] border border-white/[0.09] focus:border-cyan-300/45 text-xs text-white placeholder:text-white/40 outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 text-white/45 hover:text-white text-xs"
              aria-label="Hapus pencarian"
            >
              ×
            </button>
          )}
        </div>
      </form>

      {/* Account, Spotify import & native window controls */}
      <div className="titlebar-no-drag flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSpotifyImport}
          className="tactile-btn h-7 px-2.5 rounded-full bg-emerald-400/12 hover:bg-emerald-400/20 border border-emerald-300/25 text-emerald-200 text-[11px] font-semibold flex items-center gap-1.5"
          title="Impor Playlist & Album Spotify gratis"
        >
          <DownloadCloud className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Impor Spotify</span>
        </button>

        {session.isSignedIn ? (
          <button
            type="button"
            onClick={onOpenProfile}
            className="tactile-btn h-7 pl-1.5 pr-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-white/90 flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
            <span className="max-w-[110px] truncate">{session.profile?.displayName || 'YT Music'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            className="tactile-btn h-7 px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-[11px] font-semibold text-white flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5 text-cyan-300" />
            <span>Masuk YT Music</span>
          </button>
        )}

        <div className="w-px h-4 bg-white/10 mx-1" />

        <div className="flex items-center">
          <button
            type="button"
            onClick={() => void window.auroraAPI?.window.minimize()}
            className="w-8 h-8 rounded-md hover:bg-white/10 flex items-center justify-center text-white/65 hover:text-white transition-colors"
            aria-label="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleMax()}
            className="w-8 h-8 rounded-md hover:bg-white/10 flex items-center justify-center text-white/65 hover:text-white transition-colors"
            aria-label="Maximize"
          >
            {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => void window.auroraAPI?.window.close()}
            className="w-8 h-8 rounded-md hover:bg-rose-500/80 flex items-center justify-center text-white/65 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
