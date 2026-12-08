import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Trash2, CheckCircle2 } from 'lucide-react';
import { auroraEngine } from '../core/audioEngine';

interface SettingsViewProps {
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onBack }) => {
  const [cleared, setCleared] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClearCache = async () => {
    auroraEngine.clearLocalStreamCache();
    try {
      await window.auroraAPI?.yt.clearCache();
    } catch {
      // ignore IPC errors cleanly
    }
    setCleared(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCleared(false), 2500);
  };

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[740px]">
      <button
        type="button"
        onClick={onBack}
        className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kamu</span>
      </button>

      <h1 className="text-[28px] font-bold tracking-tight text-white">Pengaturan</h1>

      {/* Aplikasi grouped rows */}
      <div className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60">Aplikasi</div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          <div className="flex items-center justify-between px-4 py-3.5 text-[14px]">
            <span className="text-white">Versi Aurora</span>
            <span className="font-mono-num text-white/55">1.1.0</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3.5 text-[14px]">
            <span className="text-white">Audio Engine</span>
            <span className="text-white/55">WebAudio 5-Band + 8D Spatial &amp; Reverb DSP</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3.5 text-[14px]">
            <div>
              <div className="text-white">Cache Stream Audio</div>
              <div className="text-[12px] text-white/50">Segarkan link audio YouTube Music</div>
            </div>
            <button
              type="button"
              onClick={() => void handleClearCache()}
              className="aurora-press px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5"
            >
              {cleared ? <CheckCircle2 className="w-3.5 h-3.5 text-[#47ebad]" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{cleared ? 'Dibersihkan' : 'Bersihkan'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* YouTube Music Desktop Keyboard Shortcuts */}
      <div className="space-y-2">
        <div className="px-1 text-[12.5px] font-semibold text-white/60">
          Pintasan Keyboard (Standar YouTube Music)
        </div>
        <div className="rounded-[18px] ios-card overflow-hidden divide-y divide-white/[0.08]">
          {[
            ['Putar / Jeda', 'Spasi / K / ;'],
            ['Lagu Berikutnya (Skip)', 'Shift + N'],
            ['Lagu Sebelumnya', 'Shift + P'],
            ['Mundur / Maju 10 detik', 'J / L atau Panah Kiri / Kanan'],
            ['Volume Naik / Turun', '+ / - atau Panah Atas / Bawah'],
            ['Bisukan / Bunyikan Audio', 'M'],
            ['Ganti Mode Acak (Urut / Acak / Pintar)', 'S'],
            ['Ganti Mode Ulang', 'R'],
            ['Buka Pemutar Penuh', 'F'],
            ['Buka / Tutup Antrean', 'Q'],
            ['Pencarian Cepat', '/'],
          ].map(([desc, key]) => (
            <div key={desc} className="flex items-center justify-between px-4 py-2.5 text-[13.5px]">
              <span className="text-white/85">{desc}</span>
              <kbd className="font-mono-num px-2.5 py-0.5 rounded-md bg-[#212229] text-[11.5px] text-white/80">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
