import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { TactileGlassButton } from './AuroraMotion';

interface StreakBannerCardProps {
  streakDays: number;
  listenedToday: boolean;
  onClick?: () => void;
}

/**
 * Exact 1:1 port of Aurora iOS StreakBannerCard (MusicRowComponents.swift):
 * Tactile spring squish + specular glass sheen + gently breathing warm flame halo when active.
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
      className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-[18px] bg-[#18191e] hover:bg-[#1e1f26] text-left transition-colors"
      style={{
        border: isLit
          ? '1px solid rgba(255, 112, 56, 0.26)'
          : '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
        {isLit && (
          <motion.div
            aria-hidden="true"
            animate={
              animateLit
                ? { scale: [0.92, 1.12, 0.92], opacity: [0.68, 1, 0.68] }
                : { scale: 1, opacity: 0.85 }
            }
            transition={
              animateLit
                ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.25 }
            }
            className="absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,112,56,0.48) 0%, rgba(255,112,56,0) 72%)',
            }}
          />
        )}
        <motion.div
          animate={animateLit ? { scale: [1, 1.05, 1] } : { scale: 1 }}
          transition={
            animateLit
              ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.25 }
          }
          className="relative"
        >
          <Flame
            className={`w-8 h-8 ${
              isLit
                ? 'text-[#ff7038] fill-[#ff8a3d]'
                : 'text-white/30 fill-white/25'
            }`}
          />
        </motion.div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[19px] font-bold font-mono-num text-white">
            {Math.max(0, Math.floor(streakDays))}
          </span>
          <span className="text-[14px] font-medium text-white/[0.68]">hari berturut-turut</span>
        </div>
        <div className="text-[12px] text-white/45 mt-0.5 truncate">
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
