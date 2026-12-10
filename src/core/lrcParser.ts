import { LyricLine, TrackLyrics } from '../types/music';

export function parseLRC(raw: string): LyricLine[] {
  const entries: Array<{ time: number; text: string }> = [];
  const timeTagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const matches = Array.from(line.matchAll(timeTagRegex));
    if (matches.length === 0) continue;

    const text = line.replace(timeTagRegex, '').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] || '0';
      const frac =
        fracRaw.length === 3
          ? parseInt(fracRaw, 10) / 1000
          : parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      entries.push({ time: mins * 60 + secs + frac, text: text || '•••' });
    }
  }

  entries.sort((a, b) => a.time - b.time);
  return entries.map((e, idx) => ({ id: idx, timeSeconds: e.time, text: e.text }));
}

/**
 * Builds synced lyrics from genuine LRC timestamps when available, OR returns
 * honest unsynced plain lyrics (e.g. "Lirik YT Music" fallback) with `isSynced: false`
 * and `timeSeconds: null` — NEVER fabricates fake timestamps!
 */
export function buildTrackLyrics(
  payload: { syncedLrc?: string; plainLyrics?: string; lrcDurationSeconds?: number; source: string } | null,
  trackDurationSeconds = 0
): TrackLyrics | null {
  if (!payload) return null;

  if (payload.syncedLrc) {
    const parsed = parseLRC(payload.syncedLrc);
    if (parsed.length >= 4) {
      // Scale timestamps cleanly ONLY for confirmed slowed/sped-up versions within safe ratio bounds
      const refDur = payload.lrcDurationSeconds || 0;
      let finalLines = parsed;
      if (refDur > 20 && trackDurationSeconds > 20) {
        const ratio = trackDurationSeconds / refDur;
        if (Math.abs(ratio - 1) >= 0.1 && ratio >= 0.62 && ratio <= 1.55) {
          finalLines = parsed.map((line) => ({
            ...line,
            timeSeconds: line.timeSeconds !== null ? Number((line.timeSeconds * ratio).toFixed(2)) : null,
          }));
        }
      }

      return {
        lines: finalLines,
        isSynced: true,
        source: payload.source || 'LRCLIB Synced',
      };
    }
  }

  if (payload.plainLyrics) {
    const plainLines = payload.plainLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (plainLines.length >= 4) {
      return {
        lines: plainLines.map((text, idx) => ({ id: idx, timeSeconds: null, text })),
        isSynced: false,
        source: payload.source || 'Lirik YT Music',
      };
    }
  }

  return null;
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeSeconds: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSeconds;
    if (t !== null && t <= currentTimeSeconds + 0.18) {
      active = i;
    } else if (t !== null && t > currentTimeSeconds + 0.18) {
      break;
    }
  }
  return active;
}
