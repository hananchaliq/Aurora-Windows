import React, { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { TactileGlassButton } from './AuroraMotion';

interface StreakBannerCardProps {
  streakDays: number;
  listenedToday: boolean;
  onClick?: () => void;
}

/**
 * Smooth TikTok-style multi-layer animated SVG/CSS flame:
 * - Flickering crimson-orange outer tongue
 * - Amber mid flame
 * - Bright golden-white core
 * - Gently rising glowing embers (honors prefers-reduced-motion cleanly)
 */
const AnimatedStreakFlame: React.FC<{ isLit: boolean; animateLit: boolean }> = ({
  isLit,
  animateLit,
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const outerGradId = `flameOuter_${rawId}`;
  const midGradId = `flameMid_${rawId}`;
  const coreGradId = `flameCore_${rawId}`;
  const dormantGradId = `flameDormant_${rawId}`;

  return (
    <svg
      viewBox="0 0 48 48"
      className="relative w-10 h-10 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={outerGradId} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="#E11D48" />
          <stop offset="38%" stopColor="#FF3B1F" />
          <stop offset="78%" stopColor="#FF7A1A" />
          <stop offset="100%" stopColor="#FFB02E" />
        </linearGradient>
        <linearGradient id={midGradId} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="#FF6B1A" />
          <stop offset="55%" stopColor="#FFB423" />
          <stop offset="100%" stopColor="#FFE169" />
        </linearGradient>
        <linearGradient id={coreGradId} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="#FFE066" />
          <stop offset="60%" stopColor="#FFF7CC" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id={dormantGradId} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.34)" />
        </linearGradient>
      </defs>

      {isLit ? (
        <>
          {/* Rising glowing embers (suppressed cleanly under prefers-reduced-motion) */}
          {animateLit && (
            <g>
              <circle
                cx="18"
                cy="17"
                r="1.6"
                fill="#FFE270"
                className="aurora-ember"
                style={
                  {
                    '--ember-dx': '-4px',
                    '--ember-dur': '1.75s',
                    '--ember-delay': '0s',
                  } as React.CSSProperties
                }
              />
              <circle
                cx="30"
                cy="19"
                r="1.4"
                fill="#FF9B38"
                className="aurora-ember"
                style={
                  {
                    '--ember-dx': '4.5px',
                    '--ember-dur': '2.05s',
                    '--ember-delay': '0.55s',
                  } as React.CSSProperties
                }
              />
              <circle
                cx="24.5"
                cy="14"
                r="1.25"
                fill="#FFF3B0"
                className="aurora-ember"
                style={
                  {
                    '--ember-dx': '-1.5px',
                    '--ember-dur': '1.55s',
                    '--ember-delay': '1.05s',
                  } as React.CSSProperties
                }
              />
            </g>
          )}

          {/* Layer 1: Outer crimson-orange flickering tongue */}
          <path
            className={animateLit ? 'aurora-flame-outer' : undefined}
            fill={`url(#${outerGradId})`}
            d="M24.2 5.5C25.2 12.6 18.8 15.8 18.6 22.1C18.5 24.4 19.7 26.2 21.1 26.8C19.6 23.6 20.6 19.8 23.6 17.5C23.5 21.4 26.9 23.4 28.4 26.5C30.1 24.7 31.1 22.2 30.8 19.2C35.2 22.8 37.8 27.6 37.3 32.8C36.6 39.2 31.1 43.5 24.2 43.5C16.8 43.5 11.2 38.4 11.2 31.5C11.2 25.1 15.3 20.2 19.3 15.9C21.8 13.1 24 10.1 24.2 5.5Z"
          />

          {/* Layer 2: Amber mid flame */}
          <path
            className={animateLit ? 'aurora-flame-mid' : undefined}
            fill={`url(#${midGradId})`}
            d="M24.3 16.4C26.4 20.7 31.4 24.4 32.6 29.8C33.6 34.4 30.4 41.2 24.2 41.2C18.3 41.2 15.2 36.8 15.6 31.7C16.0 27.1 19.7 23.6 21.6 20.6C22.6 19.1 23.6 17.8 24.3 16.4Z"
          />

          {/* Layer 3: Bright golden-white core */}
          <path
            className={animateLit ? 'aurora-flame-core' : undefined}
            fill={`url(#${coreGradId})`}
            d="M24.2 25.8C26.2 28.4 28.6 30.8 28.6 34.4C28.6 37.8 26.6 39.8 24.2 39.8C21.6 39.8 19.8 37.7 19.8 34.6C19.8 31.5 22.1 28.7 24.2 25.8Z"
          />
        </>
      ) : (
        <>
          <path
            fill={`url(#${dormantGradId})`}
            d="M24.2 7.5C25.1 14.0 19.2 16.9 19.0 22.7C18.9 24.7 20.0 26.3 21.3 26.9C19.9 24.0 20.9 20.6 23.6 18.5C23.5 22.1 26.7 23.9 28.1 26.7C29.6 25.1 30.5 22.8 30.3 20.1C34.3 23.4 36.7 27.9 36.2 32.7C35.6 38.6 30.6 42.5 24.2 42.5C17.4 42.5 12.2 37.8 12.2 31.5C12.2 25.6 16.0 21.1 19.7 17.1C22.0 14.5 24.0 11.7 24.2 7.5Z"
          />
          <path
            fill="rgba(255,255,255,0.14)"
            d="M24.2 25.6C26.0 28.0 28.1 30.2 28.1 33.4C28.1 36.5 26.3 38.4 24.2 38.4C21.9 38.4 20.3 36.4 20.3 33.6C20.3 30.8 22.4 28.2 24.2 25.6Z"
          />
        </>
      )}
    </svg>
  );
};

/**
 * Tactile streak banner with TikTok-style multi-layer animated SVG fire streak.
 */
export const StreakBannerCard: React.FC<StreakBannerCardProps> = ({
  streakDays,
  listenedToday,
  onClick,
}) => {
  const prefersReduced = useReducedMotion();
  const isLit = listenedToday && streakDays > 0;
  const animateLit = isLit && !prefersReduced;

  return (
    <TactileGlassButton
      pressedScale={0.975}
      hoverLift={-1.5}
      onClick={onClick}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-[18px] bg-[#121319] hover:bg-[#1a1c24] text-left transition-colors"
      style={{
        border: isLit
          ? '1px solid rgba(255, 112, 56, 0.28)'
          : '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
        {isLit && (
          <motion.div
            aria-hidden="true"
            animate={
              animateLit
                ? { scale: [0.9, 1.14, 0.94, 1.08, 0.9], opacity: [0.58, 0.95, 0.7, 0.88, 0.58] }
                : { scale: 1, opacity: 0.78 }
            }
            transition={
              animateLit
                ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.25 }
            }
            className="absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,92,38,0.52) 0%, rgba(255,152,48,0.18) 46%, rgba(255,112,56,0) 74%)',
            }}
          />
        )}
        <AnimatedStreakFlame isLit={isLit} animateLit={animateLit} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[19px] font-bold font-mono-num text-white">
            {Math.max(0, Math.floor(streakDays))}
          </span>
          <span className="text-[14px] font-medium text-white/[0.68]">hari berturut-turut</span>
        </div>
        <div className="text-[12.5px] text-white/[0.62] mt-0.5 truncate">
          {isLit
            ? 'Berkobar'
            : streakDays > 0
              ? 'Apimu sedang istirahat. Putar satu lagu hari ini agar menyala lagi'
              : 'Mulai streak harianmu. Putar satu lagu hari ini agar menyala'}
        </div>
      </div>
    </TactileGlassButton>
  );
};
