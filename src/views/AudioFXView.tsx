import React from 'react';
import { ArrowLeft } from 'lucide-react';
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
  quality: AudioQuality;
  onBack: () => void;
  onSelectEQPreset: (p: AudioEQPresetId) => void;
  onChangeEQBand: (idx: number, db: number) => void;
  onSelectMood: (m: PlaybackMoodPresetId) => void;
  onChangeRate: (rate: number) => void;
  onChangePitchShift: (enabled: boolean) => void;
  onChangeCrossfade: (sec: number) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onToggleSponsorBlock: (enabled: boolean) => void;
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
  quality,
  onBack,
  onSelectEQPreset,
  onChangeEQBand,
  onSelectMood,
  onChangeRate,
  onChangePitchShift,
  onChangeCrossfade,
  onSetSleepTimer,
  onToggleSponsorBlock,
  onChangeQuality,
}) => {
  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[820px]">
      <button
        type="button"
        onClick={onBack}
        className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kamu</span>
      </button>

      <h1 className="text-[28px] font-bold tracking-tight text-white">Ekualiser & Tempo / Pitch</h1>

      {/* 5-Band Equalizer Card */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[15px] font-bold text-white">Ekualiser 5-Band</div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as AudioEQPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectEQPreset(id)}
                className={`aurora-press px-3 py-1 rounded-full text-[12px] font-semibold ${
                  eqPreset === id
                    ? 'bg-white text-black'
                    : 'bg-[#212229] text-white/75 hover:text-white'
                }`}
              >
                {EQ_PRESETS[id].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-3 pt-1">
          {eqBands.map((db, idx) => (
            <div
              key={BAND_LABELS[idx]}
              className="flex flex-col items-center gap-2.5 p-3 rounded-[14px] bg-[#0c0d12] border border-white/[0.06]"
            >
              <span className="font-mono-num text-[12px] font-semibold text-[#6bdcff]">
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

      {/* Mood Tempo & Pitch */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="text-[15px] font-bold text-white">Tempo & Pitch</div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(MOOD_PRESETS) as PlaybackMoodPresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectMood(id)}
              className={`aurora-press px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold ${
                moodPreset === id
                  ? 'bg-white text-black'
                  : 'bg-[#212229] text-white/75 hover:text-white'
              }`}
            >
              {MOOD_PRESETS[id].label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-white/70">Kecepatan</span>
            <span className="font-mono-num font-semibold text-white">{playbackRate.toFixed(2)}×</span>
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

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
          <div>
            <div className="text-[13.5px] font-medium text-white">Ubah pitch mengikuti tempo</div>
            <div className="text-[12px] text-white/50">Untuk efek Slowed & Nightcore autentik</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pitchShiftWithSpeed}
            onClick={() => onChangePitchShift(!pitchShiftWithSpeed)}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${
              pitchShiftWithSpeed ? 'bg-[#6bdcff] justify-end' : 'bg-white/20 justify-start'
            }`}
          >
            <span className="w-6 h-6 rounded-full bg-white block" />
          </button>
        </div>
      </section>

      {/* Crossfade, Sleep Timer, Quality, SponsorBlock */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="text-[15px] font-bold text-white">Pemutaran & Kualitas</div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[13px]">
            <span className="text-white/70">Crossfade antar lagu</span>
            <span className="font-mono-num font-semibold text-white">{crossfadeSeconds} detik</span>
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

        <div className="space-y-2 pt-2 border-t border-white/[0.08]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/70">Timer Tidur</span>
            {sleepTimerRemainingSeconds !== null && (
              <span className="font-mono-num text-[#6bdcff] font-semibold">
                {formatDuration(sleepTimerRemainingSeconds)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {[null, 15, 30, 45, 60].map((min) => (
              <button
                key={String(min)}
                type="button"
                onClick={() => onSetSleepTimer(min)}
                className="aurora-press px-3.5 py-1.5 rounded-full bg-[#212229] hover:bg-white/15 text-[12px] font-medium text-white"
              >
                {min === null ? 'Mati' : `${min} menit`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/[0.08]">
          <div className="text-[13px] text-white/70">Kualitas Streaming</div>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'high', label: 'Tinggi' },
              { id: 'balanced', label: 'Seimbang' },
              { id: 'dataSaver', label: 'Hemat Kuota' },
            ] as Array<{ id: AudioQuality; label: string }>).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onChangeQuality(q.id)}
                className={`aurora-press py-2 rounded-full text-[12.5px] font-semibold ${
                  quality === q.id ? 'bg-white text-black' : 'bg-[#212229] text-white/75 hover:text-white'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
          <div>
            <div className="text-[13.5px] font-medium text-white">SponsorBlock</div>
            <div className="text-[12px] text-white/50">Lewati intro & bagian non-musik otomatis</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sponsorBlockEnabled}
            onClick={() => onToggleSponsorBlock(!sponsorBlockEnabled)}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${
              sponsorBlockEnabled ? 'bg-[#6bdcff] justify-end' : 'bg-white/20 justify-start'
            }`}
          >
            <span className="w-6 h-6 rounded-full bg-white block" />
          </button>
        </div>
      </section>
    </div>
  );
};
