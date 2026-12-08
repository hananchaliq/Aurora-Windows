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

export function buildTrackLyrics(
  payload: { syncedLrc?: string; plainLyrics?: string; lrcDurationSeconds?: number; source: string } | null,
  trackDurationSeconds = 0
): TrackLyrics | null {
  if (!payload) return null;
  if (payload.syncedLrc) {
    const parsed = parseLRC(payload.syncedLrc);
    if (parsed.length > 0) {
      // Auto-scale timestamps for Slowed / Sped Up YouTube uploads whose duration differs significantly from original
      const refDur = payload.lrcDurationSeconds || 0;
      let finalLines = parsed;
      if (refDur > 20 && trackDurationSeconds > 20) {
        const ratio = trackDurationSeconds / refDur;
        if (Math.abs(ratio - 1) >= 0.12 && ratio >= 0.55 && ratio <= 1.85) {
          finalLines = parsed.map((line) => ({
            ...line,
            timeSeconds: line.timeSeconds !== null ? Number((line.timeSeconds * ratio).toFixed(2)) : null,
          }));
        }
      }
      return { lines: finalLines, isSynced: true, source: payload.source };
    }
  }
  if (payload.plainLyrics) {
    const rawLines = payload.plainLyrics
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (rawLines.length > 0) {
      // Synthesize smooth proportional timestamps so plain lyrics ALSO stay alive, scroll, and seek on click!
      const effectiveDur = trackDurationSeconds > 15 ? trackDurationSeconds : Math.max(120, rawLines.length * 4.2);
      const startOffset = Math.min(12, effectiveDur * 0.06);
      const endOffset = Math.max(startOffset + 10, effectiveDur * 0.93);
      const span = endOffset - startOffset;
      const lines: LyricLine[] = rawLines.map((text, idx) => ({
        id: idx,
        timeSeconds: Number((startOffset + (idx / Math.max(1, rawLines.length)) * span).toFixed(2)),
        text,
      }));
      return {
        lines,
        isSynced: true,
        source: `${payload.source} • Sinkron Otomatis`,
      };
    }
  }
  return null;
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeSeconds: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSeconds;
    if (t !== null && t <= currentTimeSeconds + 0.22) {
      active = i;
    }
  }
  return active;
}
