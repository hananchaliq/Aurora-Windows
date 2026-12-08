import React from 'react';
import {
  Sliders,
  Gauge,
  Moon,
  ShieldCheck,
  Captions,
  Waves,
} from 'lucide-react';
import {
  EQ_PRESETS,
  MOOD_PRESETS,
  formatDuration,
  type AudioEQPresetId,
  type AudioQuality,
  type PlaybackMoodPresetId,
} from '../types/music';

const BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];

interface AudioFXViewProps {
  eqPreset: AudioEQPresetId;
  eqBands: [number, number, number, number, number];
  moodPreset: PlaybackMoodPresetId;
  playbackRate: number;
  pitchShiftWithSpeed: boolean;
  crossfadeSeconds: number;
  sleepTimerRemainingSeconds: number | null;
  sponsorBlockEnabled: boolean;
  floatingLyricsEnabled: boolean;
  quality: AudioQuality;
  onSelectEQPreset: (p: AudioEQPresetId) => void;
  onChangeEQBand: (idx: number, db: number) => void;
  onSelectMood: (m: PlaybackMoodPresetId) => void;
  onChangeRate: (rate: number) => void;
  onChangePitchShift: (enabled: boolean) => void;
  onChangeCrossfade: (sec: number) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onToggleSponsorBlock: (enabled: boolean) => void;
  onToggleFloatingLyrics: (enabled: boolean) => void;
  onChangeQuality: (q: AudioQuality) => void;
}

export const AudioFXView: React.FC<AudioFXViewProps> = ({
  eqPreset,
  eqBands,
  moodPreset,
  playbackRate,
  pitchShiftWithSpeed,
  crossfadeSeconds,
  sleepTimerRemainingSeconds,
  sponsorBlockEnabled,
  floatingLyricsEnabled,
  quality,
  onSelectEQPreset,
  onChangeEQBand,
  onSelectMood,
  onChangeRate,
  onChangePitchShift,
  onChangeCrossfade,
  onSetSleepTimer,
  onToggleSponsorBlock,
  onToggleFloatingLyrics,
  onChangeQuality,
}) => {
  return (
    <div className="p-6 space-y-6 pb-32 max-w-5xl">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Audio FX & Equalizer DSP</h1>
        <p className="text-xs text-white/50 mt-0.5">
          Equalizer Parametrik 5-Band Web Audio API real-time, Mood Slowed/Nightcore, Crossfade, & Sleep Timer
        </p>
      </div>

      {/* 5-Band Parametric Equalizer */}
      <section className="p-5 rounded-3xl aurora-glass-panel space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sliders className="w-4 h-4 text-cyan-300" />
            <span>5-Band Parametric Equalizer</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as AudioEQPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectEQPreset(id)}
                className={`tactile-btn px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  eqPreset === id
                    ? 'bg-cyan-400/20 text-cyan-200 border-cyan-300/40'
                    : 'bg-white/[0.05] text-white/65 border-white/[0.08] hover:text-white'
                }`}
              >
                {EQ_PRESETS[id].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-4 pt-2">
          {eqBands.map((db, idx) => (
            <div
              key={BAND_LABELS[idx]}
              className="flex flex-col items-center gap-3 p-3.5 rounded-2xl bg-black/30 border border-white/[0.07]"
            >
              <span className="font-mono-num text-xs font-bold text-cyan-200">
                {db > 0 ? `+${db.toFixed(1)}` : db.toFixed(1)} dB
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={db}
                onChange={(e) => onChangeEQBand(idx, parseFloat(e.target.value))}
                className="aurora-slider w-full"
                aria-label={`EQ ${BAND_LABELS[idx]}`}
              />
              <span className="font-mono-num text-[11px] text-white/55">{BAND_LABELS[idx]}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Speed, Pitch & Mood Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="p-5 rounded-3xl aurora-glass-panel space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Gauge className="w-4 h-4 text-emerald-300" />
            <span>Mood Tempo & Pitch (Slowed / Nightcore)</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {(Object.keys(MOOD_PRESETS) as PlaybackMoodPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectMood(id)}
                className={`tactile-btn px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  moodPreset === id
                    ? 'bg-emerald-400/20 text-emerald-200 border-emerald-300/35'
                    : 'bg-white/[0.05] text-white/65 border-white/[0.08] hover:text-white'
                }`}
              >
                {MOOD_PRESETS[id].label}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/65">Kecepatan Pemutaran</span>
              <span className="font-mono-num font-bold text-white">{playbackRate.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.01}
              value={playbackRate}
              onChange={(e) => onChangeRate(parseFloat(e.target.value))}
              className="aurora-slider w-full"
            />
          </div>

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-white">Ubah Nada (Pitch) Mengikuti Tempo</div>
              <div className="text-[11px] text-white/45">Wajib aktif untuk efek Slowed + Reverb & Nightcore autentik</div>
            </div>
            <input
              type="checkbox"
              checked={pitchShiftWithSpeed}
              onChange={(e) => onChangePitchShift(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>
        </section>

        {/* Crossfade, Sleep Timer, Quality & Utilities */}
        <section className="p-5 rounded-3xl aurora-glass-panel space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Waves className="w-4 h-4 text-indigo-300" />
            <span>Transisi, Kualitas & Utilitas</span>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-white/65">Crossfade Antar Lagu</span>
              <span className="font-mono-num font-bold text-white">{crossfadeSeconds} detik</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={1}
              value={crossfadeSeconds}
              onChange={(e) => onChangeCrossfade(parseInt(e.target.value, 10))}
              className="aurora-slider w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/65 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-amber-300" />
                <span>Sleep Timer</span>
              </span>
              {sleepTimerRemainingSeconds !== null && (
                <span className="font-mono-num text-amber-300 font-bold">
                  {formatDuration(sleepTimerRemainingSeconds)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[null, 15, 30, 45, 60].map((min) => (
                <button
                  key={String(min)}
                  type="button"
                  onClick={() => onSetSleepTimer(min)}
                  className="tactile-btn px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-white/80"
                >
                  {min === null ? 'Mati' : `${min} mnt`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-white/65">Kualitas Streaming Audio</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'high', label: 'Tinggi (AAC/Opus)' },
                { id: 'balanced', label: 'Seimbang' },
                { id: 'dataSaver', label: 'Hemat Kuota' },
              ] as Array<{ id: AudioQuality; label: string }>).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onChangeQuality(q.id)}
                  className={`tactile-btn py-1.5 px-2 rounded-xl text-[11px] font-semibold border ${
                    quality === q.id
                      ? 'bg-cyan-400/20 text-cyan-200 border-cyan-300/35'
                      : 'bg-white/[0.04] text-white/65 border-white/[0.08]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1 space-y-2.5 border-t border-white/[0.07]">
            <label className="flex items-center justify-between cursor-pointer text-xs">
              <span className="flex items-center gap-2 text-white/85">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <span>SponsorBlock (Lewati intro/iklan non-musik)</span>
              </span>
              <input
                type="checkbox"
                checked={sponsorBlockEnabled}
                onChange={(e) => onToggleSponsorBlock(e.target.checked)}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer text-xs">
              <span className="flex items-center gap-2 text-white/85">
                <Captions className="w-4 h-4 text-cyan-300" />
                <span>Dynamic Island Kapsul Lirik Melayang</span>
              </span>
              <input
                type="checkbox"
                checked={floatingLyricsEnabled}
                onChange={(e) => onToggleFloatingLyrics(e.target.checked)}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
