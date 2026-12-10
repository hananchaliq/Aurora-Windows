export interface AudioEnergyFrame {
  /** 0..1 low-frequency bass energy (sub-bass & kick drums) */
  bass: number;
  /** 0..1 time-domain RMS amplitude */
  rms: number;
  /** 0..1 combined beat punch envelope */
  beat: number;
  /** 4-band live spectrum (sub, bass, mid, high) normalized 0..1 */
  bars: [number, number, number, number];
  /** true when WebAudio AnalyserNode returned live non-silent samples */
  isLiveSignal: boolean;
}

export const ZERO_AUDIO_ENERGY: AudioEnergyFrame = {
  bass: 0,
  rms: 0,
  beat: 0,
  bars: [0.12, 0.12, 0.12, 0.12],
  isLiveSignal: false,
};

/**
 * Pure beat-energy analyzer from WebAudio AnalyserNode frequency + time-domain buffers.
 * Computes low-frequency bass energy, time-domain RMS loudness, and 4 musical spectrum bands.
 */
export function computeAudioEnergyFromBuffers(
  freqData: Uint8Array,
  timeData: Uint8Array
): AudioEnergyFrame {
  const fLen = freqData.length;
  const tLen = timeData.length;
  if (fLen === 0 && tLen === 0) return ZERO_AUDIO_ENERGY;

  // 1. Low-frequency bass energy (bins 0..4 ~ 0-850 Hz at fftSize=256)
  const bassEnd = Math.min(fLen, 5);
  let bassSum = 0;
  for (let i = 0; i < bassEnd; i++) {
    const w = i < 2 ? 1.25 : 1.0;
    bassSum += (freqData[i] / 255) * w;
  }
  const rawBass = bassEnd > 0 ? Math.min(1, bassSum / (bassEnd * 1.1)) : 0;
  const bass = Math.min(1, Math.pow(rawBass, 1.1));

  // 2. Time-domain RMS amplitude
  let sqSum = 0;
  for (let i = 0; i < tLen; i++) {
    const centered = (timeData[i] - 128) / 128;
    sqSum += centered * centered;
  }
  const rawRms = tLen > 0 ? Math.sqrt(sqSum / tLen) : 0;
  const rms = Math.min(1, rawRms * 2.4);

  // 3. 4-band musical spectrum (sub, bass, mid, presence)
  const avgBand = (startFrac: number, endFrac: number): number => {
    if (fLen === 0) return 0.12;
    const s = Math.min(fLen - 1, Math.floor(startFrac * fLen));
    const e = Math.max(s + 1, Math.min(fLen, Math.ceil(endFrac * fLen)));
    let acc = 0;
    for (let i = s; i < e; i++) acc += freqData[i];
    return Math.max(0.12, Math.min(1, acc / ((e - s) * 235)));
  };

  const b0 = avgBand(0.0, 0.04);
  const b1 = avgBand(0.04, 0.12);
  const b2 = avgBand(0.12, 0.34);
  const b3 = avgBand(0.34, 0.7);
  const beat = Math.min(1, bass * 0.72 + rms * 0.42);
  const isLiveSignal = rawBass > 0.006 || rawRms > 0.004;

  return {
    bass,
    rms,
    beat,
    bars: [b0, b1, b2, b3],
    isLiveSignal,
  };
}

/**
 * Asymmetric attack/release envelope smoothing for crisp bass punch & silky decay.
 */
export function smoothAudioEnergyFrame(
  prev: AudioEnergyFrame,
  next: AudioEnergyFrame
): AudioEnergyFrame {
  const step = (p: number, n: number) => (n > p ? p + (n - p) * 0.56 : p + (n - p) * 0.18);
  return {
    bass: step(prev.bass, next.bass),
    rms: step(prev.rms, next.rms),
    beat: step(prev.beat, next.beat),
    bars: [
      step(prev.bars[0], next.bars[0]),
      step(prev.bars[1], next.bars[1]),
      step(prev.bars[2], next.bars[2]),
      step(prev.bars[3], next.bars[3]),
    ],
    isLiveSignal: next.isLiveSignal,
  };
}
