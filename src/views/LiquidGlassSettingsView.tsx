import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, Home, Search, Library, User } from 'lucide-react';
import type { LiquidGlassConfig } from '../types/music';
import { generateLiquidLoupeMaps } from '../core/liquidOptics';

interface LiquidGlassSettingsViewProps {
  config: LiquidGlassConfig;
  onChange: (patch: Partial<LiquidGlassConfig>) => void;
  onReset: () => void;
}

export const LiquidGlassSettingsView: React.FC<LiquidGlassSettingsViewProps> = ({
  config,
  onChange,
  onReset,
}) => {
  const [previewIdx, setPreviewIdx] = useState(3);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const optics = useMemo(
    () => generateLiquidLoupeMaps(120, 62, Math.max(0.08, config.bezelWidth / 100), 1.5),
    [config.bezelWidth]
  );

  const items = [
    { label: config.labels[0] || 'Beranda', icon: <Home className="w-4 h-4" /> },
    { label: config.labels[1] || 'Cari', icon: <Search className="w-4 h-4" /> },
    { label: config.labels[2] || 'Pustaka', icon: <Library className="w-4 h-4" /> },
    { label: config.labels[3] || 'Kamu', icon: <User className="w-4 h-4" /> },
  ];

  const activeFraction = dragPos !== null ? dragPos : (previewIdx + 0.5) / 4;
  const lensVisible = dragPos !== null || config.alwaysShowLens;

  const updateFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.max(0.12, Math.min(0.88, (clientX - rect.left) / rect.width));
    setDragPos(ratio);
    setPreviewIdx(Math.max(0, Math.min(3, Math.floor(ratio * 4))));
  };

  return (
    <div className="p-6 space-y-6 pb-32 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Liquid Glass Settings</h1>
          <p className="text-xs text-white/50 mt-0.5">
            Optik Snell&apos;s Law iOS 26 (Default: Refraksi 13 • Chromatic 6 • Bezel 20% • Blur 7px • Tint 38% • Saturasi 220%)
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="tactile-btn px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs font-semibold text-white flex items-center gap-2"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Default</span>
        </button>
      </div>

      {/* Interactive Draggable Liquid Loupe Preview Stage */}
      <div className="relative h-64 rounded-3xl overflow-hidden border border-white/12 flex items-center justify-center p-6">
        {/* Vibrant multi-card backdrop like liquid-nav */}
        <div
          className="absolute inset-0 grid grid-cols-4 gap-3 p-4 opacity-90"
          style={{
            background: config.overLight
              ? 'linear-gradient(135deg, #eef2ff, #e0f2fe, #fce7f3)'
              : 'linear-gradient(135deg, #090d1a, #10172b, #0c0e18)',
          }}
        >
          {[
            'from-cyan-400 to-blue-600',
            'from-fuchsia-500 to-violet-700',
            'from-emerald-400 to-teal-700',
            'from-rose-500 to-amber-500',
          ].map((grad, idx) => (
            <div key={idx} className={`rounded-2xl bg-gradient-to-br ${grad} opacity-85 shadow-xl`} />
          ))}
        </div>

        {/* Live Draggable Liquid Nav Pill */}
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (dragPos !== null) updateFromClientX(e.clientX);
          }}
          onPointerUp={() => setDragPos(null)}
          onPointerCancel={() => setDragPos(null)}
          onLostPointerCapture={() => setDragPos(null)}
          style={{
            background: config.overLight
              ? `rgba(255, 255, 255, ${config.tintOpacity / 100})`
              : `rgba(14, 17, 28, ${config.tintOpacity / 100})`,
            backdropFilter: `blur(${config.barBlur}px) saturate(${config.saturation}%)`,
            boxShadow: '0 22px 48px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.28)',
          }}
          className="relative z-10 w-[380px] max-w-full h-[68px] rounded-full border border-white/25 grid grid-cols-4 items-center px-2 cursor-grab active:cursor-grabbing select-none"
        >
          {/* Floating Liquid Loupe Lens */}
          <div
            style={{
              left: `${activeFraction * 100}%`,
              transform: `translate(-50%, -50%) scale(${lensVisible ? config.loupePop : 0.92})`,
              opacity: lensVisible ? 1 : 0.55,
              transition:
                dragPos !== null
                  ? 'transform 120ms ease'
                  : `all ${Math.round(280 + config.jelly * 180)}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              backdropFilter: `blur(${Math.max(1, config.barBlur * 0.35)}px) saturate(${Math.min(300, config.saturation + 35)}%)`,
            }}
            className="absolute top-1/2 w-[92px] h-[54px] rounded-full border border-white/40 bg-white/[0.18] shadow-[inset_0_2px_8px_rgba(255,255,255,0.45),0_8px_22px_rgba(0,0,0,0.35)] pointer-events-none overflow-hidden"
          >
            {optics.specularUrl && (
              <img
                src={optics.specularUrl}
                alt=""
                className="w-full h-full object-fill opacity-75 mix-blend-screen"
              />
            )}
          </div>

          {items.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setPreviewIdx(idx)}
              className={`relative z-10 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                config.overLight
                  ? previewIdx === idx
                    ? 'text-slate-950'
                    : 'text-slate-800/70'
                  : previewIdx === idx
                    ? 'text-white'
                    : 'text-white/70'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] font-medium px-3 py-1 rounded-full bg-black/55 text-white/80 border border-white/10">
          Tahan & geser tombol di atas untuk menguji lensa kaca liquid
        </div>
      </div>

      {/* Sliders matching screenshot #2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="p-5 rounded-3xl aurora-glass-panel space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-cyan-300">
            Optik Liquid Loupe (iOS 26)
          </h2>

          {[
            {
              label: 'Refraksi Kaca (Liquid Bend)',
              val: config.refraction,
              unit: '',
              min: 0,
              max: 40,
              step: 1,
              key: 'refraction' as const,
            },
            {
              label: 'Chromatic Aberration (RGB)',
              val: config.chromatic,
              unit: '',
              min: 0,
              max: 24,
              step: 1,
              key: 'chromatic' as const,
            },
            {
              label: 'Lebar Bezel Kaca',
              val: config.bezelWidth,
              unit: '%',
              min: 8,
              max: 48,
              step: 1,
              key: 'bezelWidth' as const,
            },
            {
              label: 'Blur Navbar',
              val: config.barBlur,
              unit: 'px',
              min: 0,
              max: 30,
              step: 1,
              key: 'barBlur' as const,
            },
          ].map((s) => (
            <div key={s.key} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-white/75">{s.label}</span>
                <span className="font-mono-num font-bold text-white">
                  {s.val}
                  {s.unit}
                </span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.val}
                onChange={(e) => onChange({ [s.key]: parseFloat(e.target.value) })}
                className="aurora-slider w-full"
              />
            </div>
          ))}
        </section>

        <section className="p-5 rounded-3xl aurora-glass-panel space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-cyan-300">
            Dinamika, Warna & Label
          </h2>

          {[
            {
              label: 'Tint Opacity Navbar',
              val: config.tintOpacity,
              unit: '%',
              min: 5,
              max: 85,
              step: 1,
              key: 'tintOpacity' as const,
            },
            {
              label: 'Saturation',
              val: config.saturation,
              unit: '%',
              min: 100,
              max: 260,
              step: 5,
              key: 'saturation' as const,
            },
            {
              label: 'Ukuran Keluar Lensa (Pop)',
              val: config.loupePop,
              unit: 'x',
              min: 1.0,
              max: 1.35,
              step: 0.01,
              key: 'loupePop' as const,
            },
            {
              label: 'Elastisitas Jelly Motion',
              val: config.jelly,
              unit: '',
              min: 0.1,
              max: 1.2,
              step: 0.05,
              key: 'jelly' as const,
            },
          ].map((s) => (
            <div key={s.key} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-white/75">{s.label}</span>
                <span className="font-mono-num font-bold text-white">
                  {typeof s.val === 'number' && s.step < 1 ? s.val.toFixed(2) : s.val}
                  {s.unit}
                </span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.val}
                onChange={(e) => onChange({ [s.key]: parseFloat(e.target.value) })}
                className="aurora-slider w-full"
              />
            </div>
          ))}

          <div className="pt-2 space-y-2 border-t border-white/[0.08]">
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-white/80">Tampilkan Lensa Terus (Preview)</span>
              <input
                type="checkbox"
                checked={config.alwaysShowLens}
                onChange={(e) => onChange({ alwaysShowLens: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-white/80">Mode Terang (Light Glass)</span>
              <input
                type="checkbox"
                checked={config.overLight}
                onChange={(e) => onChange({ overLight: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
