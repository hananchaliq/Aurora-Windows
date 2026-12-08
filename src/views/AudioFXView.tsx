import React from 'react';
import { ArrowLeft, Headphones, Sparkles, Waves } from 'lucide-react';
import {
  AUDIO_EFFECT_TEMPLATES,
  EQ_PRESETS,
  MOOD_PRESETS,
  formatDuration,
  type AudioEQPresetId,
  type AudioEffectTemplateId,
  type AudioQuality,
  type AudioToneFilterMode,
  type PlaybackMoodPresetId,
} from '../types/music';

const BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];

interface AudioFXViewProps {
  effectTemplate: AudioEffectTemplateId;
  spatial8DEnabled: boolean;
  reverbWet: number;
  toneFilterMode: AudioToneFilterMode;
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
  onSelectEffectTemplate: (id: AudioEffectTemplateId) => void;
  onToggleSpatial8D: (enabled: boolean) => void;
  onChangeReverbWet: (wet: number) => void;
  onChangeToneFilter: (mode: AudioToneFilterMode) => void;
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
  effectTemplate,
  spatial8DEnabled,
  reverbWet,
  toneFilterMode,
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
  onSelectEffectTemplate,
  onToggleSpatial8D,
  onChangeReverbWet,
  onChangeToneFilter,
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
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[900px]">
      <button
        type="button"
        onClick={onBack}
        className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kamu</span>
      </button>

      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-white">Efek Audio &amp; Equalizer</h1>
        <p className="text-[13px] text-white/55 mt-0.5">
          Template efek ruang 8D, Slowed + Reverb, Nightcore, hingga EQ parametrik 5-band real-time
        </p>
      </div>

      {/* 12 Auralys-Style Audio Effect Templates */}
      <section className="p-5 rounded-[18px] ios-card space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[15px] font-bold text-white">
            <Sparkles className="w-4 h-4 text-[#6bdcff]" />
            <span>Template Efek Audio</span>
          </div>
          <span className="text-[11.5px] text-white/45 font-mono-num">
            {AUDIO_EFFECT_TEMPLATES.length} preset DSP
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {AUDIO_EFFECT_TEMPLATES.map((tpl) => {
            const active = effectTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectEffectTemplate(tpl.id)}
                className={`aurora-press px-3 py-2.5 rounded-[14px] text-left border transition-all ${
                  active
                    ? 'bg-white text-black border-white shadow-md'
                    : 'bg-[#212229] text-white/85 border-white/[0.06] hover:bg-white/[0.12] hover:text-white'
                }`}
              >
                <div className="text-[13px] font-bold leading-tight">{tpl.label}</div>
                <div
                  className={`text-[11px] mt-0.5 truncate ${
                    active ? 'text-black/65' : 'text-white/45'
                  }`}
                >
                  {tpl.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Spatial 8D + Reverb + Tone Filter Live Controls */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="flex items-center gap-2 text-[15px] font-bold text-white">
          <Headphones className="w-4 h-4 text-[#6bdcff]" />
          <span>Ruang 8D &amp; Gema Studio</span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[13.5px] font-semibold text-white">8D Spatial Audio (360° Panning)</div>
            <div className="text-[12px] text-white/50">
              Suara berputar halus dari telinga kiri ke kanan (paling terasa dengan headphone/earphone)
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Aktifkan 8D Spatial Audio"
            aria-checked={spatial8DEnabled}
            onClick={() => onToggleSpatial8D(!spatial8DEnabled)}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              spatial8DEnabled ? 'bg-[#6bdcff]' : 'bg-white/20'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                spatial8DEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="space-y-2 pt-1 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/80 inline-flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-white/60" />
              <span>Kedalaman Reverb / Gema</span>
            </span>
            <span className="font-mono-num font-bold text-white">{Math.round(reverbWet * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={reverbWet}
            aria-label="Kedalaman Reverb"
            onChange={(e) => onChangeReverbWet(parseFloat(e.target.value))}
            className="aurora-slider w-full"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
          <span className="text-[13px] text-white/80">Filter Karakter Suara</span>
          <div className="flex gap-1.5">
            {(
              [
                { id: 'off', label: 'Jernih' },
                { id: 'lofi', label: 'Lo-Fi' },
                { id: 'underwater', label: 'Underwater' },
              ] as Array<{ id: AudioToneFilterMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeToneFilter(opt.id)}
                className={`aurora-press px-3 py-1 rounded-full text-[12px] font-semibold ${
                  toneFilterMode === opt.id
                    ? 'bg-white text-black'
                    : 'bg-[#212229] text-white/75 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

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

        <div className="grid grid-cols-5 gap-3">
          {eqBands.map((db, idx) => (
            <div
              key={BAND_LABELS[idx]}
              className="flex flex-col items-center gap-2.5 p-3 rounded-[14px] bg-[#212229]"
            >
              <span className="font-mono-num text-[12px] font-bold text-[#6bdcff]">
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
                aria-label={BAND_LABELS[idx]}
              />
              <span className="font-mono-num text-[11px] text-white/55">{BAND_LABELS[idx]}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Tempo & Pitch */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="text-[15px] font-bold text-white">Tempo &amp; Pitch</div>
        <div className="flex flex-wrap gap-1.5">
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

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/70">Kecepatan</span>
            <span className="font-mono-num font-bold text-white">{playbackRate.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.65}
            max={1.5}
            step={0.01}
            value={playbackRate}
            aria-label="Kecepatan pemutaran"
            onChange={(e) => onChangeRate(parseFloat(e.target.value))}
            className="aurora-slider w-full"
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13.5px] font-semibold text-white">Ubah pitch mengikuti tempo</div>
            <div className="text-[12px] text-white/50">Untuk efek Slowed &amp; Nightcore autentik</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Ubah pitch mengikuti tempo"
            aria-checked={pitchShiftWithSpeed}
            onClick={() => onChangePitchShift(!pitchShiftWithSpeed)}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              pitchShiftWithSpeed ? 'bg-[#6bdcff]' : 'bg-white/20'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                pitchShiftWithSpeed ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Crossfade, Sleep Timer, SponsorBlock, Quality */}
      <section className="p-5 rounded-[18px] ios-card space-y-4">
        <div className="text-[15px] font-bold text-white">Pemutaran &amp; Kualitas</div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/70">Crossfade antar lagu</span>
            <span className="font-mono-num font-bold text-white">
              {crossfadeSeconds === 0 ? 'Mati' : `${crossfadeSeconds} detik`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={1}
            value={crossfadeSeconds}
            aria-label="Durasi crossfade"
            onChange={(e) => onChangeCrossfade(parseInt(e.target.value, 10))}
            className="aurora-slider w-full"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/70">Timer Tidur</span>
            <span className="font-mono-num text-white/70">
              {sleepTimerRemainingSeconds ? formatDuration(sleepTimerRemainingSeconds) : 'Nonaktif'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[null, 15, 30, 45, 60].map((m) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => onSetSleepTimer(m)}
                className={`aurora-press px-3 py-1 rounded-full text-[12px] font-semibold ${
                  m === null && !sleepTimerRemainingSeconds
                    ? 'bg-white text-black'
                    : 'bg-[#212229] text-white/75 hover:text-white'
                }`}
              >
                {m === null ? 'Mati' : `${m} mnt`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="text-[13px] text-white/70">Kualitas Stream Audio</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'high', label: 'Tinggi (AAC/Opus)' },
                { id: 'balanced', label: 'Seimbang' },
                { id: 'dataSaver', label: 'Hemat Kuota' },
              ] as Array<{ id: AudioQuality; label: string }>
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onChangeQuality(q.id)}
                className={`aurora-press py-2 rounded-full text-[12px] font-semibold ${
                  quality === q.id
                    ? 'bg-white text-black'
                    : 'bg-[#212229] text-white/75 hover:text-white'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
          <div>
            <div className="text-[13.5px] font-semibold text-white">SponsorBlock Otomatis</div>
            <div className="text-[12px] text-white/50">Lewati intro, outro, dan jeda non-musik</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Aktifkan SponsorBlock"
            aria-checked={sponsorBlockEnabled}
            onClick={() => onToggleSponsorBlock(!sponsorBlockEnabled)}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              sponsorBlockEnabled ? 'bg-[#6bdcff]' : 'bg-white/20'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                sponsorBlockEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>
    </div>
  );
};
