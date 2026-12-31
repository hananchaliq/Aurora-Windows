import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SlidersHorizontal,
  Sparkles,
  Radio,
  ShieldCheck,
  Timer,
  Keyboard,
  Sliders,
  Settings,
  X,
} from 'lucide-react';
import type { AudioEffectTemplateId, AudioQuality } from '../types/music';
import { AURORA_SPRINGS, AuroraSpringSwitch, TactileGlassButton } from './AuroraMotion';

interface ControlCenterPopoverProps {
  spatial8DEnabled: boolean;
  autoplayEnabled: boolean;
  sponsorBlockEnabled: boolean;
  sleepTimerRemainingSeconds: number | null;
  quality: AudioQuality;
  effectTemplate: AudioEffectTemplateId;
  onToggleSpatial8D: (enabled: boolean) => void;
  onToggleAutoplay: (enabled: boolean) => void;
  onToggleSponsorBlock: (enabled: boolean) => void;
  onSetSleepTimer: (minutes: number) => void;
  onChangeQuality: (q: AudioQuality) => void;
  onSelectEffectTemplate: (id: AudioEffectTemplateId) => void;
  onOpenAudioFX: () => void;
  onOpenSettings: () => void;
}

const SLEEP_OPTIONS = [
  { minutes: 0, label: 'Off' },
  { minutes: 15, label: '15m' },
  { minutes: 30, label: '30m' },
  { minutes: 60, label: '60m' },
];

const QUALITY_OPTIONS: Array<{ id: AudioQuality; label: string }> = [
  { id: 'dataSaver', label: 'Hemat' },
  { id: 'balanced', label: 'Seimbang' },
  { id: 'high', label: 'Tinggi' },
];

const FX_QUICK_PRESETS: Array<{ id: AudioEffectTemplateId; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'audio8d', label: '8D Spatial' },
  { id: 'slowedReverb', label: 'Slowed' },
  { id: 'nightcore', label: 'Nightcore' },
];

const SHORTCUTS = [
  ['Putar / Jeda', 'Spasi / K'],
  ['Lagu Berikutnya', 'Shift + N'],
  ['Lagu Sebelumnya', 'Shift + P'],
  ['Maju / Mundur 10d', 'L / J'],
  ['Layar Penuh', 'F'],
  ['Cari Cepat', '/'],
  ['Bisukan Audio', 'M'],
];

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ControlCenterPopover: React.FC<ControlCenterPopoverProps> = ({
  spatial8DEnabled,
  autoplayEnabled,
  sponsorBlockEnabled,
  sleepTimerRemainingSeconds,
  quality,
  effectTemplate,
  onToggleSpatial8D,
  onToggleAutoplay,
  onToggleSponsorBlock,
  onSetSleepTimer,
  onChangeQuality,
  onSelectEffectTemplate,
  onOpenAudioFX,
  onOpenSettings,
}) => {
  const [open, setOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setOpen(true);
        setShowShortcuts(true);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const hasActiveFeature = spatial8DEnabled || (sleepTimerRemainingSeconds ?? 0) > 0;

  return (
    <div ref={containerRef} className="relative titlebar-no-drag">
      <TactileGlassButton
        pressedScale={0.94}
        hoverLift={0}
        onClick={() => setOpen((v) => !v)}
        aria-label="Pusat Kontrol iOS 27"
        aria-expanded={open}
        title="Pusat Kontrol Cepat (Tekan ? untuk pintasan)"
        className={`h-7 px-2.5 rounded-full ios27-glass-pill text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
          open ? 'text-white bg-white/[0.16]' : 'text-white/[0.86]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#6bdcff]" />
        <span className="hidden md:inline">Kontrol</span>
        {hasActiveFeature && (
          <span className="w-1.5 h-1.5 rounded-full bg-[#4be3ac]" aria-hidden="true" />
        )}
      </TactileGlassButton>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={AURORA_SPRINGS.glass}
            className="absolute right-0 top-9 w-[min(340px,calc(100vw-24px))] rounded-[24px] ios27-glass-elevated p-4 z-50 space-y-3.5 origin-top-right"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-bold text-white tracking-tight">
                  Pusat Kontrol
                </span>
                {sleepTimerRemainingSeconds !== null && sleepTimerRemainingSeconds > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#4cc9f0]/18 text-[#6bdcff] text-[11px] font-mono-num font-semibold">
                    {formatCountdown(sleepTimerRemainingSeconds)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowShortcuts((s) => !s)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                    showShortcuts
                      ? 'bg-white/20 text-white'
                      : 'hover:bg-white/10 text-white/60 hover:text-white'
                  }`}
                  title="Pintasan Keyboard (?)"
                  aria-label="Pintasan Keyboard"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-7 h-7 rounded-full hover:bg-white/10 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                  aria-label="Tutup Pusat Kontrol"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {showShortcuts ? (
              <div className="space-y-1.5 rounded-[16px] bg-white/[0.04] border border-white/[0.08] p-3">
                <div className="text-[11.5px] font-semibold text-white/60 mb-1.5">
                  Pintasan Keyboard Desktop
                </div>
                {SHORTCUTS.map(([label, key]) => (
                  <div key={label} className="flex items-center justify-between text-[12px] py-0.5">
                    <span className="text-white/80">{label}</span>
                    <kbd className="px-2 py-0.5 rounded-md bg-white/[0.09] border border-white/[0.12] font-mono-num text-[11px] text-[#6bdcff]">
                      {key}
                    </kbd>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Liquid Glass Toggles */}
                <div className="rounded-[18px] bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className="w-4 h-4 text-[#6bdcff] shrink-0" />
                      <span className="text-[13px] font-medium text-white truncate">Spatial 8D</span>
                    </div>
                    <AuroraSpringSwitch
                      checked={spatial8DEnabled}
                      onChange={onToggleSpatial8D}
                      ariaLabel="Aktifkan Spatial 8D"
                    />
                  </div>

                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Radio className="w-4 h-4 text-[#4be3ac] shrink-0" />
                      <span className="text-[13px] font-medium text-white truncate">
                        Autoplay Radio
                      </span>
                    </div>
                    <AuroraSpringSwitch
                      checked={autoplayEnabled}
                      onChange={onToggleAutoplay}
                      ariaLabel="Aktifkan Autoplay Radio"
                    />
                  </div>

                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-[#a78bfa] shrink-0" />
                      <span className="text-[13px] font-medium text-white truncate">
                        SponsorBlock
                      </span>
                    </div>
                    <AuroraSpringSwitch
                      checked={sponsorBlockEnabled}
                      onChange={onToggleSponsorBlock}
                      ariaLabel="Aktifkan SponsorBlock"
                    />
                  </div>
                </div>

                {/* Sleep Timer */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white/60 px-0.5">
                    <Timer className="w-3.5 h-3.5" />
                    <span>Timer Tidur</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SLEEP_OPTIONS.map((opt) => {
                      const active =
                        opt.minutes === 0
                          ? !sleepTimerRemainingSeconds
                          : Boolean(sleepTimerRemainingSeconds && Math.ceil(sleepTimerRemainingSeconds / 60) <= opt.minutes && Math.ceil(sleepTimerRemainingSeconds / 60) > opt.minutes - 15);
                      return (
                        <button
                          key={opt.minutes}
                          type="button"
                          onClick={() => onSetSleepTimer(opt.minutes)}
                          className={`py-1.5 rounded-[11px] text-[12px] font-semibold transition-colors ${
                            active
                              ? 'bg-white text-black shadow-sm'
                              : 'bg-white/[0.06] hover:bg-white/[0.11] text-white/80'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Audio Quality */}
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-semibold text-white/60 px-0.5">
                    Kualitas Audio
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-[13px] bg-white/[0.05] border border-white/[0.08]">
                    {QUALITY_OPTIONS.map((opt) => {
                      const active = quality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeQuality(opt.id)}
                          className={`py-1.5 rounded-[10px] text-[12px] font-semibold transition-colors ${
                            active
                              ? 'bg-white text-black shadow-sm'
                              : 'text-white/70 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Audio FX */}
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-semibold text-white/60 px-0.5">
                    Efek Suara Instan
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FX_QUICK_PRESETS.map((fx) => {
                      const active = effectTemplate === fx.id;
                      return (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => onSelectEffectTemplate(fx.id)}
                          className={`px-2.5 py-1.5 rounded-[11px] text-[12px] font-medium text-left truncate transition-colors ${
                            active
                              ? 'bg-[#4cc9f0]/22 border border-[#4cc9f0]/45 text-white font-semibold'
                              : 'bg-white/[0.05] hover:bg-white/[0.10] border border-transparent text-white/75'
                          }`}
                        >
                          {fx.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* Quick Navigation */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <TactileGlassButton
                pressedScale={0.96}
                hoverLift={0}
                onClick={() => {
                  setOpen(false);
                  onOpenAudioFX();
                }}
                className="py-2 px-3 rounded-[12px] bg-white/[0.07] hover:bg-white/[0.12] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Sliders className="w-3.5 h-3.5 text-[#6bdcff]" />
                <span>Audio FX</span>
              </TactileGlassButton>
              <TactileGlassButton
                pressedScale={0.96}
                hoverLift={0}
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="py-2 px-3 rounded-[12px] bg-white/[0.07] hover:bg-white/[0.12] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Settings className="w-3.5 h-3.5 text-white/80" />
                <span>Pengaturan</span>
              </TactileGlassButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
