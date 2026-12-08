import React, { useState } from 'react';
import { Keyboard, Trash2, CheckCircle2, Info } from 'lucide-react';
import { auroraEngine } from '../core/audioEngine';

export const SettingsView: React.FC = () => {
  const [cleared, setCleared] = useState(false);

  const handleClearCache = async () => {
    auroraEngine.clearLocalStreamCache();
    await window.auroraAPI?.yt.clearCache();
    setCleared(true);
    window.setTimeout(() => setCleared(false), 2500);
  };

  return (
    <div className="p-6 pb-32 max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Pengaturan Aurora</h1>
        <p className="text-xs text-white/50 mt-0.5">
          Rilis Serentak v1.0.1 • Aurora iOS • Aurora Android • Aurora Windows
        </p>
      </div>

      <section className="p-5 rounded-3xl aurora-glass-panel space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Info className="w-4 h-4 text-cyan-300" />
          <span>Tentang Rilis Terpadu</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-black/30 border border-white/[0.08]">
            <div className="text-white/45">Versi Aplikasi</div>
            <div className="font-mono-num text-sm font-bold text-cyan-200 mt-1">Aurora v1.0.1</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-black/30 border border-white/[0.08]">
            <div className="text-white/45">Skema Update</div>
            <div className="font-mono-num text-sm font-bold text-white mt-1">SemVer Serentak</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-black/30 border border-white/[0.08]">
            <div className="text-white/45">Engine Audio</div>
            <div className="font-mono-num text-sm font-bold text-emerald-200 mt-1">WebAudio 5-Band DSP</div>
          </div>
        </div>
      </section>

      <section className="p-5 rounded-3xl aurora-glass-panel space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Keyboard className="w-4 h-4 text-cyan-300" />
          <span>Pintasan Keyboard Desktop</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            ['Spasi', 'Putar / Jeda musik'],
            ['/', 'Fokus pencarian cepat'],
            ['F', 'Buka / tutup Mode Sinema'],
            ['M', 'Bisukan / bunyikan audio'],
            ['Panah Kanan / Kiri', 'Lompat ±10 detik'],
            ['Media Keys Keyboard', 'Kontrol global saat minimize'],
          ].map(([key, desc]) => (
            <div
              key={key}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07]"
            >
              <span className="text-white/75">{desc}</span>
              <kbd className="font-mono-num px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[11px] text-cyan-200">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      <section className="p-5 rounded-3xl aurora-glass-panel flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-white">Bersihkan Cache Stream YouTube Music</div>
          <div className="text-xs text-white/50 mt-0.5">
            Gunakan jika URL stream terasa lambat agar mengambil link audio segar.
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleClearCache()}
          className="tactile-btn px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white flex items-center gap-2 shrink-0"
        >
          {cleared ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : <Trash2 className="w-4 h-4" />}
          <span>{cleared ? 'Cache Dibersihkan' : 'Bersihkan Cache'}</span>
        </button>
      </section>
    </div>
  );
};
