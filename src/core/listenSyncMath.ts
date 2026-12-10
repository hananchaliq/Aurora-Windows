export type SyncDriftActionKind = 'aligned' | 'nudge' | 'seek';

export interface SyncDriftCorrection {
  action: SyncDriftActionKind;
  driftSeconds: number;
  /** Multiplier applied cleanly on top of user's base playbackRate (0.985..1.015 or 1.0) */
  nudgeFactor: number;
  /** Resulting effective playbackRate clamped safely to [0.65, 1.5] */
  effectiveRate: number;
}

export const SYNC_ALIGNED_THRESHOLD_SEC = 0.20;
export const SYNC_HARD_SEEK_THRESHOLD_SEC = 1.50;
export const SYNC_MIN_NUDGE_FACTOR = 0.985;
export const SYNC_MAX_NUDGE_FACTOR = 1.015;

/**
 * Computes NTP-style clock offset: `serverNowMs - (reqStartMs + reqEndMs) / 2`.
 * Positive offset means server clock is ahead of local clock.
 */
export function computeNtpClockOffsetMs(
  reqStartMs: number,
  reqEndMs: number,
  serverNowMs: number
): number {
  if (
    !Number.isFinite(reqStartMs) ||
    !Number.isFinite(reqEndMs) ||
    !Number.isFinite(serverNowMs) ||
    reqEndMs < reqStartMs
  ) {
    return 0;
  }
  const midpoint = (reqStartMs + reqEndMs) / 2;
  return Math.round(serverNowMs - midpoint);
}

/**
 * Smooths NTP clock offset across recent polls using median-of-window (ignoring spikes).
 */
export function smoothClockOffsetMs(samples: number[], nextSample: number, maxSamples = 5): {
  samples: number[];
  offsetMs: number;
} {
  if (!Number.isFinite(nextSample)) {
    const sorted = [...samples].sort((a, b) => a - b);
    const mid = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0;
    return { samples: [...samples], offsetMs: mid };
  }
  const next = [...samples, nextSample].slice(-maxSamples);
  const sorted = [...next].sort((a, b) => a - b);
  const offsetMs = sorted[Math.floor(sorted.length / 2)] ?? 0;
  return { samples: next, offsetMs };
}

/**
 * Predicts exact target playback position in seconds using NTP clock offset:
 * `isPlaying ? positionSeconds + (nowMs + offsetMs - updatedAtMs) / 1000 : positionSeconds`
 */
export function predictTargetPositionSeconds(params: {
  positionSeconds: number;
  isPlaying: boolean;
  updatedAtMs: number;
  nowMs: number;
  clockOffsetMs: number;
  durationSeconds?: number;
}): number {
  const base =
    Number.isFinite(params.positionSeconds) && params.positionSeconds >= 0
      ? params.positionSeconds
      : 0;
  if (!params.isPlaying) return base;

  const offset = Number.isFinite(params.clockOffsetMs) ? params.clockOffsetMs : 0;
  const updatedAt = Number.isFinite(params.updatedAtMs) ? params.updatedAtMs : params.nowMs;
  const elapsedSec = Math.max(0, (params.nowMs + offset - updatedAt) / 1000);
  // Guard against stale rooms jumping hours ahead
  const predicted = base + Math.min(elapsedSec, 60);
  if (params.durationSeconds && Number.isFinite(params.durationSeconds) && params.durationSeconds > 0) {
    return Math.min(params.durationSeconds, predicted);
  }
  return predicted;
}

/**
 * Computes zero-gap playback drift correction:
 * - `|drift| < 0.20s`: aligned -> restore `nudgeFactor = 1.0`
 * - `0.20s <= |drift| <= 1.50s` (smoothly ramped across `0.20s..1.40s`): micro playback-rate nudge (`0.985x..1.015x`)
 * - `|drift| > 1.50s`: hard seek + restore `nudgeFactor = 1.0`
 */
export function computeSyncDriftCorrection(
  targetSeconds: number,
  localSeconds: number,
  basePlaybackRate = 1.0
): SyncDriftCorrection {
  const safeBase =
    Number.isFinite(basePlaybackRate) && basePlaybackRate > 0
      ? Math.max(0.65, Math.min(1.5, basePlaybackRate))
      : 1.0;
  const drift =
    (Number.isFinite(targetSeconds) ? targetSeconds : 0) -
    (Number.isFinite(localSeconds) ? localSeconds : 0);
  const absDrift = Math.abs(drift);

  if (absDrift < SYNC_ALIGNED_THRESHOLD_SEC) {
    return {
      action: 'aligned',
      driftSeconds: drift,
      nudgeFactor: 1.0,
      effectiveRate: safeBase,
    };
  }

  if (absDrift > SYNC_HARD_SEEK_THRESHOLD_SEC) {
    return {
      action: 'seek',
      driftSeconds: drift,
      nudgeFactor: 1.0,
      effectiveRate: safeBase,
    };
  }

  // Smooth linear ramp from 0.20s..1.40s into ±0.015 playback-rate nudge (clamped 0.985..1.015)
  const normalized = Math.min(1, Math.max(0, (absDrift - 0.20) / (1.40 - 0.20)));
  const delta = 0.004 + normalized * 0.011; // 0.004 .. 0.015
  const rawFactor = drift > 0 ? 1 + delta : 1 - delta;
  const nudgeFactor = Math.max(SYNC_MIN_NUDGE_FACTOR, Math.min(SYNC_MAX_NUDGE_FACTOR, rawFactor));
  const effectiveRate = Math.max(0.65, Math.min(1.5, safeBase * nudgeFactor));

  return {
    action: 'nudge',
    driftSeconds: drift,
    nudgeFactor,
    effectiveRate,
  };
}

/**
 * Extracts a clean `AUR-XXXX` room code from raw code, web share link, or `aurora-sync://` deep link.
 */
export function extractRoomCodeFromInput(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Match aurora-sync://listen?room=AUR-XXXX or https://aurora.naan.my.id/listen/AUR-XXXX or bare AUR-XXXX
  const urlMatch = trimmed.match(/(?:room=|\/listen\/)(AUR-[A-Z0-9]{4,8})/i);
  if (urlMatch?.[1]) {
    return urlMatch[1].toUpperCase();
  }
  const bareMatch = trimmed.match(/\b(AUR-[A-Z0-9]{4,8})\b/i);
  if (bareMatch?.[1]) {
    return bareMatch[1].toUpperCase();
  }
  return null;
}

export function parseAuroraDeepLink(rawUrl: string): { action: 'listen'; roomCode: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!/^aurora-sync:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (host !== 'listen' && !pathname.startsWith('/listen')) return null;
    const roomParam =
      parsed.searchParams.get('room') ||
      parsed.pathname.replace(/^\/listen\/?/i, '').replace(/^\//, '');
    const roomCode = extractRoomCodeFromInput(roomParam || '');
    if (!roomCode) return null;
    return { action: 'listen', roomCode };
  } catch {
    return null;
  }
}
