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
      const frac = fracRaw.length === 3 ? parseInt(fracRaw, 10) / 1000 : parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      entries.push({ time: mins * 60 + secs + frac, text: text || '•••' });
    }
  }

  entries.sort((a, b) => a.time - b.time);
  return entries.map((e, idx) => ({ id: idx, timeSeconds: e.time, text: e.text }));
}

export function buildTrackLyrics(payload: { syncedLrc?: string; plainLyrics?: string; source: string } | null): TrackLyrics | null {
  if (!payload) return null;
  if (payload.syncedLrc) {
    const parsed = parseLRC(payload.syncedLrc);
    if (parsed.length > 0) {
      return { lines: parsed, isSynced: true, source: payload.source };
    }
  }
  if (payload.plainLyrics) {
    const lines: LyricLine[] = payload.plainLyrics
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text, idx) => ({ id: idx, timeSeconds: null, text }));
    if (lines.length > 0) {
      return { lines, isSynced: false, source: payload.source };
    }
  }
  return null;
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeSeconds: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSeconds;
    if (t !== null && t <= currentTimeSeconds + 0.25) {
      active = i;
    }
  }
  return active;
}
