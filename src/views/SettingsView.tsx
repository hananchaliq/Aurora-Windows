import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Trash2, CheckCircle2 } from 'lucide-react';
import { auroraEngine } from '../core/audioEngine';
import { TactileGlassButton } from '../components/AuroraMotion';

interface SettingsViewProps {
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onBack }) => {
  const [cleared, setCleared] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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
    if (!mountedRef.current) return;
    setCleared(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCleared(false);
    }, 2500);
  };

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[780px] mx-auto">
      <TactileGlassButton
        pressedScale={0.95}
        hoverLift={0}
        onClick={onBack}
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kamu</span>
      </TactileGlassButton>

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
            <TactileGlassButton
              pressedScale={0.94}
              hoverLift={0}
              onClick={() => void handleClearCache()}
              className="px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12.5px] font-semibold text-white inline-flex items-center gap-1.5"
            >
              {cleared ? <CheckCircle2 className="w-3.5 h-3.5 text-[#47ebad]" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{cleared ? 'Dibersihkan' : 'Bersihkan'}</span>
            </TactileGlassButton>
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
