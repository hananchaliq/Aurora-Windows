import React, { useEffect, useId, useRef, useState } from 'react';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  type Transition,
  type HTMLMotionProps,
} from 'framer-motion';
import { auroraEngine } from '../core/audioEngine';

/**
 * Buttery 60/120fps iOS-style vertical scroll interpolator (quartic ease-out).
 * Returns a cancellation function so manual user scroll interrupts immediately.
 */
export function smoothScrollContainerTo(
  container: HTMLElement,
  targetTop: number,
  durationMs = 540
): () => void {
  const clampedTarget = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, targetTop));
  const startTop = container.scrollTop;
  const delta = clampedTarget - startTop;
  if (Math.abs(delta) < 1 || durationMs <= 0) {
    container.scrollTop = clampedTarget;
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  const startTime = performance.now();

  const step = (now: number) => {
    if (cancelled) return;
    const t = Math.min(1, (now - startTime) / durationMs);
    // Silky Apple-style easeOutQuart deceleration
    const eased = 1 - Math.pow(1 - t, 4);
    container.scrollTop = startTop + delta * eased;
    if (t < 1) {
      rafId = window.requestAnimationFrame(step);
    }
  };

  rafId = window.requestAnimationFrame(step);
  return () => {
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Exact 1:1 mathematical equivalents of Aurora-iOS SwiftUI springs (`DesignTokens.swift` & `LivingInteractiveEffects.swift`)
 */
export const AURORA_SPRINGS = {
  /** AuralysTheme.navLensSpring (response: 0.28, dampingFraction: 0.78) */
  navLens: { type: 'spring', stiffness: 420, damping: 32, mass: 0.85 } as Transition,
  /** AuralysTheme.glassSpring (response: 0.34, dampingFraction: 0.82) */
  glass: { type: 'spring', stiffness: 340, damping: 30, mass: 1 } as Transition,
  /** AuralysTheme.artworkSpring (response: 0.44, dampingFraction: 0.76) */
  artwork: { type: 'spring', stiffness: 220, damping: 23, mass: 1.05 } as Transition,
  /** AuralysTheme.lyricSpring (response: 0.38, dampingFraction: 0.84) */
  lyric: { type: 'spring', stiffness: 275, damping: 28, mass: 1 } as Transition,
  /** TactileGlassPressStyle (response: 0.22, dampingFraction: 0.68) */
  tactileGlass: { type: 'spring', stiffness: 520, damping: 28, mass: 0.8 } as Transition,
  /** TactileBounceButtonStyle (response: 0.20, dampingFraction: 0.62) */
  tactileBounce: { type: 'spring', stiffness: 600, damping: 24, mass: 0.75 } as Transition,
  /** DoubleTapHeartBurst (response: 0.26, dampingFraction: 0.56) */
  heartBurst: { type: 'spring', stiffness: 460, damping: 18, mass: 0.85 } as Transition,
  /** Scrubber expand spring (response: 0.22, dampingFraction: 0.76) */
  scrubber: { type: 'spring', stiffness: 520, damping: 34, mass: 0.78 } as Transition,
};

interface TactileGlassButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  pressedScale?: number;
  hoverLift?: number;
  showSpecularSheen?: boolean;
  children?: React.ReactNode;
}

/**
 * Exact 1:1 port of Aurora-iOS `TactileGlassPressStyle`:
 * Elastic spring scale squish + subtle top-left-to-bottom-right glass specular sheen on press.
 */
export const TactileGlassButton: React.FC<TactileGlassButtonProps> = ({
  pressedScale = 0.96,
  hoverLift = -1.5,
  showSpecularSheen = true,
  className = '',
  children,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  ...rest
}) => {
  const [pressed, setPressed] = useState(false);

  return (
    <motion.button
      type="button"
      whileHover={rest.disabled ? undefined : { y: hoverLift }}
      whileTap={rest.disabled ? undefined : { scale: pressedScale }}
      transition={AURORA_SPRINGS.tactileGlass}
      onPointerDown={(e) => {
        if (!rest.disabled) setPressed(true);
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        setPressed(false);
        onPointerUp?.(e);
      }}
      onPointerLeave={(e) => {
        setPressed(false);
        onPointerLeave?.(e);
      }}
      onPointerCancel={(e) => {
        setPressed(false);
        onPointerCancel?.(e);
      }}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      {children}
      {showSpecularSheen && (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ opacity: pressed ? 1 : 0 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0) 100%)',
          }}
        />
      )}
    </motion.button>
  );
};

interface TactileBounceButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  pressedScale?: number;
  hoverScale?: number;
  children?: React.ReactNode;
}

/**
 * Exact 1:1 port of Aurora-iOS `TactileBounceButtonStyle`:
 * Snappy elastic bounce for circular/icon transport controls.
 */
export const TactileBounceButton: React.FC<TactileBounceButtonProps> = ({
  pressedScale = 0.87,
  hoverScale = 1.07,
  className = '',
  children,
  ...rest
}) => (
  <motion.button
    type="button"
    whileHover={rest.disabled ? undefined : { scale: hoverScale }}
    whileTap={rest.disabled ? undefined : { scale: pressedScale, opacity: 0.86 }}
    transition={AURORA_SPRINGS.tactileBounce}
    className={className}
    {...rest}
  >
    {children}
  </motion.button>
);

/**
 * Real beat-reactive WebAudio spectrum mini waveform (zero overhead when paused!).
 * Drives DOM transforms directly via refs at 60fps from `auroraEngine.subscribeAudioEnergy`
 * so playback spectrum animation triggers ZERO React re-renders per frame.
 */
export const LiveAudioVisualizerBars: React.FC<{
  isPlaying: boolean;
  tint?: string;
  barWidth?: number;
  maxHeight?: number;
  barCount?: 3 | 4;
  className?: string;
}> = ({
  isPlaying,
  tint = '#4CC9F0',
  barWidth = 2.6,
  maxHeight = 14,
  barCount = 3,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [hasLiveAudio, setHasLiveAudio] = useState(false);

  const staticScales =
    barCount === 4
      ? isPlaying
        ? [0.52, 0.94, 0.68, 0.42]
        : [0.24, 0.38, 0.3, 0.2]
      : isPlaying
        ? [0.62, 1.0, 0.48]
        : [0.28, 0.42, 0.24];

  useEffect(() => {
    if (!isPlaying || prefersReduced) {
      setHasLiveAudio(false);
      barRefs.current.forEach((el, idx) => {
        if (el) el.style.transform = `scaleY(${staticScales[idx] ?? 0.28})`;
      });
      return;
    }

    let seenLive = false;
    const unsub = auroraEngine.subscribeAudioEnergy((frame) => {
      if (frame.isLiveSignal) {
        if (!seenLive) {
          seenLive = true;
          setHasLiveAudio(true);
        }
        const vals =
          barCount === 4
            ? [
                Math.max(0.18, frame.bars[0]),
                Math.max(0.2, Math.min(1, frame.bars[1] * 1.08 + frame.bass * 0.16)),
                Math.max(0.18, frame.bars[2]),
                Math.max(0.16, frame.bars[3]),
              ]
            : [
                Math.max(0.18, frame.bars[0]),
                Math.max(0.22, Math.min(1, (frame.bars[1] + frame.bass) * 0.65)),
                Math.max(0.18, frame.bars[2]),
              ];
        for (let i = 0; i < barCount; i++) {
          const el = barRefs.current[i];
          if (el) el.style.transform = `scaleY(${vals[i].toFixed(3)})`;
        }
      } else if (seenLive) {
        // Brief quiet passage during playback: rest gently low
        for (let i = 0; i < barCount; i++) {
          const el = barRefs.current[i];
          if (el) el.style.transform = `scaleY(0.18)`;
        }
      }
    });

    return unsub;
  }, [isPlaying, prefersReduced, barCount]);

  const fallbackKeyframes = [
    [0.26, 0.94, 0.45, 0.82, 0.26],
    [0.88, 0.3, 1.0, 0.42, 0.88],
    [0.42, 0.78, 0.24, 0.92, 0.42],
    [0.3, 0.68, 0.84, 0.34, 0.3],
  ];
  const fallbackDurations = [0.78, 0.64, 0.86, 0.72];
  const animateFallback = isPlaying && !prefersReduced && !hasLiveAudio;

  return (
    <span
      className={`inline-flex items-end gap-[2px] ${className}`}
      style={{ height: maxHeight }}
      aria-hidden="true"
    >
      {Array.from({ length: barCount }).map((_, idx) =>
        hasLiveAudio && isPlaying && !prefersReduced ? (
          <span
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            className="rounded-full block will-change-transform transition-transform duration-75 ease-out"
            style={{
              width: barWidth,
              height: maxHeight,
              backgroundColor: tint,
              transformOrigin: 'bottom center',
              transform: `scaleY(${staticScales[idx] ?? 0.28})`,
            }}
          />
        ) : (
          <motion.span
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            className="rounded-full block will-change-transform"
            style={{
              width: barWidth,
              height: maxHeight,
              backgroundColor: tint,
              transformOrigin: 'bottom center',
            }}
            animate={{
              scaleY: animateFallback ? fallbackKeyframes[idx] : staticScales[idx],
            }}
            transition={
              animateFallback
                ? {
                    duration: fallbackDurations[idx],
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }
                : { duration: 0.24, ease: 'easeOut' }
            }
          />
        )
      )}
    </span>
  );
};

/**
 * Subtle beat-reactive ambient glow layer driven directly by WebAudio bass + RMS energy
 * via DOM ref (zero React re-renders & zero CPU/GPU overhead when paused).
 */
export const BeatReactiveGlow: React.FC<{
  isPlaying: boolean;
  color?: string;
  intensity?: number;
  className?: string;
}> = ({ isPlaying, color = 'rgba(76, 201, 240, 0.28)', intensity = 1, className = '' }) => {
  const prefersReduced = useReducedMotion();
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = glowRef.current;
    if (!el) return;
    if (!isPlaying || prefersReduced) {
      el.style.opacity = '0';
      el.style.transform = 'scale(0.96)';
      return;
    }

    return auroraEngine.subscribeAudioEnergy((frame) => {
      const target = glowRef.current;
      if (!target) return;
      const energy = frame.isLiveSignal ? frame.beat : 0.18;
      const opacity = Math.min(0.85, (0.14 + energy * 0.62) * intensity);
      const scale = 0.98 + energy * 0.14;
      target.style.opacity = opacity.toFixed(3);
      target.style.transform = `scale(${scale.toFixed(3)})`;
    });
  }, [isPlaying, prefersReduced, intensity]);

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      className={`pointer-events-none transition-[opacity,transform] duration-100 ease-out will-change-transform ${className}`}
      style={{
        opacity: 0,
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
      }}
    />
  );
};

/**
 * Buttery 60/120fps GPU-composited iOS Apple Music MarqueeText with soft horizontal gradient edge fades.
 */
export const MarqueeText: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [shiftPx, setShiftPx] = useState(0);

  useEffect(() => {
    const check = () => {
      const cw = containerRef.current?.clientWidth || 0;
      const tw = measureRef.current?.scrollWidth || 0;
      setShiftPx(tw > cw + 6 && cw > 0 ? Math.ceil(tw + 48) : 0);
    };
    check();
    const ro = new ResizeObserver(check);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [text]);

  const shouldScroll = shiftPx > 0 && !prefersReduced;
  const durationSec = shouldScroll ? Math.max(7.2, shiftPx / 32 + 2.2) : 0;

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden whitespace-nowrap w-full"
      style={
        shouldScroll
          ? {
              maskImage:
                'linear-gradient(to right, transparent 0%, black 16px, black calc(100% - 22px), transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 16px, black calc(100% - 22px), transparent 100%)',
            }
          : undefined
      }
    >
      {/* Hidden measurer */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className={`invisible absolute pointer-events-none whitespace-nowrap ${className}`}
      >
        {text}
      </span>

      {shouldScroll ? (
        <div
          key={`${text}_${shiftPx}`}
          className="aurora-marquee-track inline-flex items-center gap-12 pl-1"
          style={
            {
              '--marquee-shift': shiftPx,
              '--marquee-duration': `${durationSec.toFixed(2)}s`,
            } as React.CSSProperties
          }
        >
          <span className={className}>{text}</span>
          <span className={className} aria-hidden="true">
            {text}
          </span>
        </div>
      ) : (
        <span className={`block truncate ${className}`}>{text}</span>
      )}
    </div>
  );
};

/**
 * Exact 1:1 port of Aurora-iOS `DoubleTapHeartBurst`:
 * Rose radial halo + gradient white->rose heart with spring overshoot & gentle upward float fade.
 */
export const DoubleTapHeartBurst: React.FC<{ triggerKey: number }> = ({ triggerKey }) => {
  const rawId = useId();
  const gradId = `auroraHeart_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <AnimatePresence>
      {triggerKey > 0 && (
        <motion.div
          key={triggerKey}
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.35, y: 14 }}
          animate={{
            opacity: [0, 1, 1, 0],
            scale: [0.35, 1.22, 1.06, 1.42],
            y: [14, -6, -10, -32],
          }}
          exit={{ opacity: 0 }}
          transition={{
            duration: 0.9,
            times: [0, 0.26, 0.65, 1],
            ease: [0.22, 1, 0.36, 1],
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
        >
          <div
            className="absolute w-32 h-32 rounded-full blur-2xl"
            style={{ backgroundColor: 'rgba(255, 87, 138, 0.45)' }}
          />
          <svg
            viewBox="0 0 24 24"
            className="relative w-24 h-24 drop-shadow-[0_10px_28px_rgba(255,87,138,0.85)]"
          >
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#ff578a" />
              </linearGradient>
            </defs>
            <path
              fill={`url(#${gradId})`}
              d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Exact 1:1 Aurora-iOS spring Toggle Switch with Apple-sky active track & layout spring thumb.
 */
/**
 * True iOS 26/27 Liquid Glass Toggle:
 * - On press/hold: knob inflates into a refractive translucent liquid droplet with specular rim
 * - On toggle: jelly squash-and-stretch spring glide across the luminous glass track
 * - 100% GPU-composited (transform + opacity only) so it stays 120fps-lightweight
 */
export const AuroraSpringSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => {
  const [isPressed, setIsPressed] = useState(false);

  return (
    <motion.button
      type="button"
      role="switch"
      aria-label={ariaLabel}
      aria-checked={checked}
      whileTap={{ scale: 0.96 }}
      transition={AURORA_SPRINGS.tactileGlass}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onClick={() => onChange(!checked)}
      className="relative w-[52px] h-[30px] rounded-full p-[3px] flex items-center shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#6bdcff]/70"
      style={{
        background: checked
          ? 'linear-gradient(135deg, #34d399 0%, #4cc9f0 100%)'
          : 'rgba(255, 255, 255, 0.14)',
        boxShadow: checked
          ? 'inset 0 1px 0 rgba(255,255,255,0.42), inset 0 -1px 0 rgba(0,0,0,0.12), 0 4px 14px rgba(76,201,240,0.28)'
          : 'inset 0 1px 0 rgba(255,255,255,0.16), inset 0 2px 6px rgba(0,0,0,0.35)',
        transition: 'background 220ms ease, box-shadow 220ms ease',
      }}
    >
      {/* Liquid Glass Droplet Knob */}
      <motion.span
        initial={false}
        animate={{
          x: checked ? 22 : 0,
          scaleX: isPressed ? 1.34 : 1,
          scaleY: isPressed ? 1.12 : 1,
        }}
        transition={{
          x: { type: 'spring', stiffness: 460, damping: 27, mass: 0.82 },
          scaleX: { type: 'spring', stiffness: 560, damping: 24, mass: 0.72 },
          scaleY: { type: 'spring', stiffness: 560, damping: 24, mass: 0.72 },
        }}
        style={{
          transformOrigin: checked ? 'right center' : 'left center',
          background: isPressed
            ? 'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.34) 100%)'
            : 'linear-gradient(180deg, #ffffff 0%, #eef2f7 100%)',
          boxShadow: isPressed
            ? 'inset 0 1.5px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(255,255,255,0.35), 0 4px 14px rgba(0,0,0,0.36)'
            : 'inset 0 1px 0 rgba(255,255,255,1), 0 2px 6px rgba(0,0,0,0.34)',
        }}
        className="w-6 h-6 rounded-full block will-change-transform relative overflow-hidden"
      >
        {/* Crisp top specular lens highlight */}
        <span
          aria-hidden="true"
          className="absolute inset-x-1 top-[2px] h-[6px] rounded-full bg-white/75 pointer-events-none"
        />
      </motion.span>
    </motion.button>
  );
};

interface ExtractedPalette {
  primary: string;
  secondary: string;
  tertiary: string;
}

const DEFAULT_PALETTE: ExtractedPalette = {
  primary: 'rgba(107, 220, 255, 0.42)',
  secondary: 'rgba(143, 117, 255, 0.36)',
  tertiary: 'rgba(71, 235, 173, 0.28)',
};

function useArtworkPalette(artworkUrl: string): ExtractedPalette {
  const [palette, setPalette] = useState<ExtractedPalette>(DEFAULT_PALETTE);

  useEffect(() => {
    if (!artworkUrl) {
      setPalette(DEFAULT_PALETTE);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const { data } = ctx.getImageData(0, 0, 16, 16);

        const sampleRegion = (x0: number, y0: number, x1: number, y1: number) => {
          let r = 0;
          let g = 0;
          let b = 0;
          let count = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * 16 + x) * 4;
              r += data[idx];
              g += data[idx + 1];
              b += data[idx + 2];
              count++;
            }
          }
          if (count === 0) return [90, 120, 180];
          // Boost vibrancy gently so even dark moody covers radiate warm aurora tint
          const avgR = Math.round(r / count);
          const avgG = Math.round(g / count);
          const avgB = Math.round(b / count);
          const lum = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
          const lift = lum < 55 ? 1.85 : lum < 95 ? 1.35 : 1.08;
          return [
            Math.min(255, Math.round(avgR * lift + 18)),
            Math.min(255, Math.round(avgG * lift + 16)),
            Math.min(255, Math.round(avgB * lift + 22)),
          ];
        };

        const [r1, g1, b1] = sampleRegion(0, 0, 10, 10);
        const [r2, g2, b2] = sampleRegion(6, 4, 16, 14);
        const [r3, g3, b3] = sampleRegion(2, 8, 14, 16);

        setPalette({
          primary: `rgba(${r1}, ${g1}, ${b1}, 0.58)`,
          secondary: `rgba(${r2}, ${g2}, ${b2}, 0.48)`,
          tertiary: `rgba(${r3}, ${g3}, ${b3}, 0.42)`,
        });
      } catch {
        setPalette(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => {
      if (!cancelled) setPalette(DEFAULT_PALETTE);
    };
    img.src = artworkUrl;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [artworkUrl]);

  return palette;
}

/**
 * Exact 1:1 port of Aurora-iOS `AmbientMeshBackground.swift`:
 * Combines vivid blurred album artwork photo + extracted 3-color living organic MeshGradient orbs
 * that smoothly orbit/breathe while playing so even dark covers radiate lush Aurora depth.
 */
export const AmbientMeshBackdrop: React.FC<{
  artworkUrl: string;
  isPlaying: boolean;
}> = ({ artworkUrl, isPlaying }) => {
  const palette = useArtworkPalette(artworkUrl);
  const prefersReduced = useReducedMotion();
  const animateLive = isPlaying && !prefersReduced;

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none bg-[#050508]">
      {/* Layer 1: Vivid blurred album artwork photo (gently breathing when playing) */}
      <AnimatePresence mode="sync">
        {artworkUrl && (
          <motion.img
            key={artworkUrl}
            src={artworkUrl}
            alt=""
            initial={{ opacity: 0, scale: 1.14 }}
            animate={
              animateLive
                ? {
                    opacity: 0.62,
                    scale: [1.18, 1.27, 1.21, 1.18],
                    x: ['0%', '2.2%', '-1.8%', '0%'],
                    y: ['0%', '-1.8%', '2.0%', '0%'],
                  }
                : { opacity: 0.56, scale: 1.15, x: '0%', y: '0%' }
            }
            exit={{ opacity: 0 }}
            transition={
              animateLive
                ? {
                    opacity: { duration: 0.7 },
                    scale: { duration: 16, repeat: Infinity, ease: 'easeInOut' },
                    x: { duration: 19, repeat: Infinity, ease: 'easeInOut' },
                    y: { duration: 17, repeat: Infinity, ease: 'easeInOut' },
                  }
                : { duration: 0.65, ease: 'easeOut' }
            }
            className="absolute inset-0 w-full h-full object-cover blur-[48px] saturate-[1.58] brightness-[0.72]"
          />
        )}
      </AnimatePresence>

      {/* Layer 2: Extracted 3-Color Animated MeshGradient Orbs (1:1 iOS 18 MeshGradient feel!) */}
      <motion.div
        animate={
          animateLive
            ? {
                x: ['-6%', '10%', '-4%', '-6%'],
                y: ['-4%', '7%', '-2%', '-4%'],
                scale: [1.0, 1.16, 0.96, 1.0],
              }
            : { x: '0%', y: '0%', scale: 1 }
        }
        transition={
          animateLive
            ? { duration: 13, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.65, ease: 'easeOut' }
        }
        className="absolute -top-1/4 -left-[20%] w-[75vw] h-[75vh] rounded-full blur-[95px]"
        style={{
          background: `radial-gradient(circle, ${palette.primary} 0%, transparent 68%)`,
          transition: 'background 0.85s ease',
        }}
      />

      <motion.div
        animate={
          animateLive
            ? {
                x: ['6%', '-12%', '4%', '6%'],
                y: ['4%', '-8%', '6%', '4%'],
                scale: [1.04, 0.92, 1.14, 1.04],
              }
            : { x: '0%', y: '0%', scale: 1 }
        }
        transition={
          animateLive
            ? { duration: 15.5, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.65, ease: 'easeOut' }
        }
        className="absolute top-[15%] -right-[20%] w-[70vw] h-[70vh] rounded-full blur-[100px]"
        style={{
          background: `radial-gradient(circle, ${palette.secondary} 0%, transparent 68%)`,
          transition: 'background 0.85s ease',
        }}
      />

      <motion.div
        animate={
          animateLive
            ? {
                x: ['-4%', '8%', '-6%', '-4%'],
                y: ['5%', '-5%', '3%', '5%'],
                scale: [0.96, 1.12, 1.0, 0.96],
              }
            : { x: '0%', y: '0%', scale: 1 }
        }
        transition={
          animateLive
            ? { duration: 18, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.65, ease: 'easeOut' }
        }
        className="absolute -bottom-1/4 left-[18%] w-[68vw] h-[64vh] rounded-full blur-[110px]"
        style={{
          background: `radial-gradient(circle, ${palette.tertiary} 0%, transparent 70%)`,
          transition: 'background 0.85s ease',
        }}
      />

      {/* Layer 2B: Subtle real beat-reactive ambient pulse driven by WebAudio bass + RMS */}
      <BeatReactiveGlow
        isPlaying={isPlaying}
        color={palette.primary}
        intensity={0.55}
        className="absolute inset-[10%] rounded-full blur-[110px]"
      />

      {/* Layer 3: Exact iOS Contrast Scrim for crisp white typography */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,5,8,0.22) 0%, rgba(5,5,8,0.34) 48%, rgba(5,5,8,0.88) 100%)',
        }}
      />
    </div>
  );
};
