import React, { useEffect, useRef, useState } from 'react';
import { Minus, Square, X, Search, User, Copy } from 'lucide-react';
import type { YTMusicSessionSummary } from '../types/music';
import { TactileGlassButton } from './AuroraMotion';

interface TitleBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  session: YTMusicSessionSummary;
  onOpenProfile: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  session,
  onOpenProfile,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName;
      if (
        e.key === '/' &&
        tag !== 'INPUT' &&
        tag !== 'TEXTAREA' &&
        tag !== 'SELECT' &&
        !active?.isContentEditable
      ) {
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
    <header className="titlebar-drag h-11 shrink-0 flex items-center justify-between px-4 border-b border-white/[0.06] bg-[#050508] z-40">
      {/* Clean native app wordmark — no AI version badges */}
      <div className="flex items-center gap-2 min-w-[180px]">
        <span className="text-[14px] font-bold tracking-tight text-white">Aurora</span>
      </div>

      {/* Centered iOS-style dark search capsule */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit(searchQuery);
        }}
        className="titlebar-no-drag flex-1 max-w-[440px] mx-4"
      >
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-white/45 absolute left-3.5 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari lagu, album, artis..."
            className="w-full h-8 pl-9 pr-8 rounded-full bg-[#18191e] hover:bg-[#1f2027] focus:bg-[#212229] border border-white/[0.08] text-[12.5px] text-white placeholder:text-white/45 outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 text-white/45 hover:text-white text-sm leading-none"
              aria-label="Hapus pencarian"
            >
              ×
            </button>
          )}
        </div>
      </form>

      {/* Quiet account trigger + native Windows window controls */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={onOpenProfile}
          className="h-7 px-2.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12px] font-medium text-white/85 flex items-center gap-2 transition-colors"
          title="Akun & Profil Kamu"
        >
          {session.profile?.avatarURL ? (
            <img
              src={session.profile.avatarURL}
              alt=""
              className="w-4 h-4 rounded-full object-cover"
            />
          ) : (
            <User className="w-3.5 h-3.5 text-white/70" />
          )}
          <span className="max-w-[120px] truncate">
            {session.isSignedIn ? session.profile?.displayName || 'Akun YT Music' : 'Masuk'}
          </span>
        </TactileGlassButton>

        <div className="w-px h-3.5 bg-white/[0.08] mx-1" />

        <div className="flex items-center">
          <button
            type="button"
            onClick={() => void window.auroraAPI?.window.minimize()}
            className="w-8 h-8 rounded hover:bg-white/[0.08] flex items-center justify-center text-white/60 hover:text-white transition-colors"
            aria-label="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleMax()}
            className="w-8 h-8 rounded hover:bg-white/[0.08] flex items-center justify-center text-white/60 hover:text-white transition-colors"
            aria-label="Maximize"
          >
            {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => void window.auroraAPI?.window.close()}
            className="w-8 h-8 rounded hover:bg-[#e81123] flex items-center justify-center text-white/60 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
