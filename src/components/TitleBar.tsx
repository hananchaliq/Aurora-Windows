import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, User } from 'lucide-react';
import type { AppView, YTMusicSessionSummary } from '../types/music';
import { AURORA_SPRINGS, TactileGlassButton } from './AuroraMotion';

interface TitleBarProps {
  activeView: AppView;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  session: YTMusicSessionSummary;
  onOpenProfile: () => void;
  rightAccessory?: React.ReactNode;
}

/**
 * Authentic macOS Window Controls on Top-Left (Windows Desktop Exclusive):
 * - Exact macOS palette: Close #FF5F57 (#E0443E), Minimize #FEBC2E (#DEA123), Maximize #28C840 (#1AAB29)
 * - 12px circles spaced 8px apart
 * - Hovering ANY dot reveals ALL 3 dark macOS glyphs simultaneously with spring scale+opacity
 * - Pressing squishes (0.90) & darkens; unfocused window smoothly desaturates all 3 dots to #3A3B40
 */
export const TitleBar: React.FC<TitleBarProps> = ({
  activeView,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  session,
  onOpenProfile,
  rightAccessory,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [lightsHovered, setLightsHovered] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const api = window.auroraAPI;
    let unsubFocus: (() => void) | undefined;
    let unsubMax: (() => void) | undefined;

    if (api?.window) {
      void api.window.isFocused().then((f) => setIsFocused(Boolean(f))).catch(() => undefined);
      void api.window.isMaximized().then((m) => setIsMaximized(Boolean(m))).catch(() => undefined);
      unsubFocus = api.window.onFocusChanged(setIsFocused);
      unsubMax = api.window.onMaximizeChanged(setIsMaximized);
    }

    const onBlur = () => setIsFocused(false);
    const onFocus = () => setIsFocused(true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      unsubFocus?.();
      unsubMax?.();
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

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

  const activeColors = isFocused || lightsHovered;

  return (
    <header
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('.titlebar-no-drag')) return;
        void handleToggleMax();
      }}
      className="titlebar-drag h-11 shrink-0 flex items-center justify-between px-3 sm:px-4 border-b border-white/[0.08] ios27-glass z-40"
    >
      {/* Top-Left: Exact macOS Traffic Lights + clean hairline + Aurora display wordmark */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-[96px] sm:min-w-[170px] shrink-0">
        <div
          onMouseEnter={() => setLightsHovered(true)}
          onMouseLeave={() => setLightsHovered(false)}
          className="titlebar-no-drag flex items-center gap-[8px] py-1.5 px-0.5"
          role="group"
          aria-label="Kontrol Jendela"
        >
          {/* Close (#FF5F57) */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.9, filter: 'brightness(0.84)' }}
            transition={AURORA_SPRINGS.tactileBounce}
            onClick={() => void window.auroraAPI?.window.close()}
            aria-label="Tutup Jendela"
            title="Tutup"
            className="w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
            style={{
              backgroundColor: activeColors ? '#FF5F57' : '#3A3B40',
              boxShadow: activeColors
                ? 'inset 0 0 0 0.5px #E0443E'
                : 'inset 0 0 0 0.5px rgba(255,255,255,0.10)',
            }}
          >
            <motion.svg
              viewBox="0 0 8 8"
              className="w-[7px] h-[7px]"
              initial={false}
              animate={{ opacity: lightsHovered ? 1 : 0, scale: lightsHovered ? 1 : 0.65 }}
              transition={AURORA_SPRINGS.tactileBounce}
            >
              <path
                d="M1.7 1.7L6.3 6.3M6.3 1.7L1.7 6.3"
                stroke="#4D0000"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </motion.svg>
          </motion.button>

          {/* Minimize (#FEBC2E) */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.9, filter: 'brightness(0.84)' }}
            transition={AURORA_SPRINGS.tactileBounce}
            onClick={() => void window.auroraAPI?.window.minimize()}
            aria-label="Kecilkan Jendela"
            title="Perkecil"
            className="w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
            style={{
              backgroundColor: activeColors ? '#FEBC2E' : '#3A3B40',
              boxShadow: activeColors
                ? 'inset 0 0 0 0.5px #DEA123'
                : 'inset 0 0 0 0.5px rgba(255,255,255,0.10)',
            }}
          >
            <motion.svg
              viewBox="0 0 8 8"
              className="w-[7px] h-[7px]"
              initial={false}
              animate={{ opacity: lightsHovered ? 1 : 0, scale: lightsHovered ? 1 : 0.65 }}
              transition={AURORA_SPRINGS.tactileBounce}
            >
              <path
                d="M1.4 4H6.6"
                stroke="#6F4900"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </motion.svg>
          </motion.button>

          {/* Maximize / Fullscreen (#28C840) */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.9, filter: 'brightness(0.84)' }}
            transition={AURORA_SPRINGS.tactileBounce}
            onClick={() => void handleToggleMax()}
            aria-label={isMaximized ? 'Pulihkan Ukuran Jendela' : 'Maksimalkan Jendela'}
            title={isMaximized ? 'Pulihkan' : 'Maksimalkan'}
            className="w-[12px] h-[12px] rounded-full flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
            style={{
              backgroundColor: activeColors ? '#28C840' : '#3A3B40',
              boxShadow: activeColors
                ? 'inset 0 0 0 0.5px #1AAB29'
                : 'inset 0 0 0 0.5px rgba(255,255,255,0.10)',
            }}
          >
            <motion.svg
              viewBox="0 0 8 8"
              className="w-[7px] h-[7px]"
              initial={false}
              animate={{ opacity: lightsHovered ? 1 : 0, scale: lightsHovered ? 1 : 0.65 }}
              transition={AURORA_SPRINGS.tactileBounce}
            >
              {isMaximized ? (
                <path
                  d="M1.8 4.4H3.6V6.2M6.2 3.6H4.4V1.8"
                  stroke="#004D0D"
                  strokeWidth="1.15"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : (
                <>
                  <polygon points="1.6,1.6 4.7,1.6 1.6,4.7" fill="#004D0D" />
                  <polygon points="6.4,6.4 3.3,6.4 6.4,3.3" fill="#004D0D" />
                </>
              )}
            </motion.svg>
          </motion.button>
        </div>

        <div className="hidden sm:block w-px h-3.5 bg-white/[0.08]" />
        <span className="hidden sm:inline font-display text-[14px] font-bold tracking-[-0.02em] text-white/95">
          Aurora
        </span>
      </div>

      {/* Centered iOS 27 Liquid Glass search capsule (hidden on Cari view to avoid duplicate input!) */}
      {activeView !== 'cari' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(searchQuery);
          }}
          className="titlebar-no-drag flex-1 max-w-[440px] min-w-[140px] mx-2 sm:mx-4"
        >
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-white/[0.58] absolute left-3.5 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari lagu, album, artis..."
              className="w-full h-8 pl-9 pr-8 rounded-full bg-white/[0.06] hover:bg-white/[0.09] focus:bg-white/[0.11] border border-white/[0.10] focus:border-white/[0.22] text-[13px] text-white placeholder:text-white/[0.52] outline-none transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 text-white/[0.58] hover:text-white text-sm leading-none"
                aria-label="Hapus pencarian"
              >
                ×
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right: iOS 27 Control Center + quiet account trigger */}
      <div className="titlebar-no-drag flex items-center justify-end gap-2 min-w-[48px] sm:min-w-[170px] shrink-0">
        {rightAccessory}
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={onOpenProfile}
          className="h-7 px-2.5 sm:px-3 rounded-full ios27-glass-pill text-[12.5px] font-medium text-white/[0.90] flex items-center gap-2 transition-colors"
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
          <span className="hidden sm:inline max-w-[132px] truncate">
            {session.isSignedIn ? session.profile?.displayName || 'Akun YT Music' : 'Masuk'}
          </span>
        </TactileGlassButton>
      </div>
    </header>
  );
};
