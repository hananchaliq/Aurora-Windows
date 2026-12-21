import { LyricLine, LyricWord, TrackLyrics } from '../types/music';

const SPEED_MOD_PATTERN =
  /\b(slowed|super\s*slowed|ultra\s*slowed|sped\s*up|speed\s*up|nightcore|daycore)\b/i;

const INSTRUMENTAL_GAP_MIN_SECONDS = 5.0;

export function isSpeedModifiedTrackTitle(rawTitle: string): boolean {
  return SPEED_MOD_PATTERN.test(rawTitle || '');
}

function parseTimestampToSeconds(minsRaw: string, secsRaw: string, fracRaw?: string): number {
  const mins = parseInt(minsRaw, 10);
  const secs = parseInt(secsRaw, 10);
  const cleanFrac = fracRaw || '0';
  const frac =
    cleanFrac.length === 3
      ? parseInt(cleanFrac, 10) / 1000
      : parseInt(cleanFrac, 10) / Math.pow(10, cleanFrac.length);
  return mins * 60 + secs + frac;
}

/**
 * Parses Enhanced LRC `<mm:ss.xx>` or `<mm:ss:xx>` inline word timestamps,
 * returning clean display text (NEVER leaving raw `<00:12.34>` tags!) plus optional word timing array.
 */
function parseEnhancedLrcWords(
  rawText: string,
  lineStartSeconds: number,
  offsetSeconds: number
): { text: string; words?: LyricWord[] } {
  const wordTagRegex = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
  if (!wordTagRegex.test(rawText)) {
    return { text: rawText.trim() };
  }
  wordTagRegex.lastIndex = 0;

  const words: LyricWord[] = [];
  let lastIndex = 0;
  let currentTime = lineStartSeconds;
  let match: RegExpExecArray | null;

  while ((match = wordTagRegex.exec(rawText)) !== null) {
    const chunk = rawText.slice(lastIndex, match.index);
    if (chunk.trim()) {
      words.push({ timeSeconds: currentTime, text: chunk });
    }
    const rawWordSec = parseTimestampToSeconds(match[1], match[2], match[3]);
    currentTime = Math.max(0, Number((rawWordSec - offsetSeconds).toFixed(3)));
    lastIndex = wordTagRegex.lastIndex;
  }

  const trailing = rawText.slice(lastIndex);
  if (trailing.trim()) {
    words.push({ timeSeconds: currentTime, text: trailing });
  }

  const cleanedText = rawText
    .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (words.length < 2) {
    return { text: cleanedText };
  }
  return { text: cleanedText, words };
}

export function parseLRC(raw: string): LyricLine[] {
  let offsetMs = 0;
  const offsetTagRegex = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  const rawLines = raw.split(/\r?\n/);
  for (const rawLine of rawLines) {
    const m = rawLine.trim().match(offsetTagRegex);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed)) offsetMs = parsed;
    }
  }
  const offsetSeconds = offsetMs / 1000;

  const entries: Array<{ time: number; text: string; words?: LyricWord[]; isBlank: boolean }> = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;
    const matches = Array.from(line.matchAll(timeTagRegex));
    if (matches.length === 0) continue;

    const rawText = line.replace(timeTagRegex, '').trim();
    for (const m of matches) {
      const baseTime = parseTimestampToSeconds(m[1], m[2], m[3]);
      const adjustedTime = Math.max(0, Number((baseTime - offsetSeconds).toFixed(3)));
      const { text, words } = parseEnhancedLrcWords(rawText, adjustedTime, offsetSeconds);
      entries.push({
        time: adjustedTime,
        text,
        words,
        isBlank: text.length === 0,
      });
    }
  }

  entries.sort((a, b) => a.time - b.time);

  // Filter out bogus trailing/short blank tags; only keep `'•••'` instrumental breathers on real >= 5.0s gaps
  const filtered: Array<{ time: number; text: string; words?: LyricWord[] }> = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry.isBlank) {
      filtered.push({ time: entry.time, text: entry.text, words: entry.words });
      continue;
    }
    // Find next non-blank sung line
    let nextSungTime: number | null = null;
    for (let j = i + 1; j < entries.length; j++) {
      if (!entries[j].isBlank) {
        nextSungTime = entries[j].time;
        break;
      }
    }
    // Never emit trailing blank fillers after the last sung line or consecutive breathers
    if (nextSungTime === null) continue;
    const prev = filtered[filtered.length - 1];
    if (prev && prev.text === '•••') continue;
    const gapToNext = nextSungTime - entry.time;
    if (gapToNext >= INSTRUMENTAL_GAP_MIN_SECONDS) {
      filtered.push({ time: entry.time, text: '•••' });
    }
  }

  return filtered.map((e, idx) => ({
    id: idx,
    timeSeconds: e.time,
    text: e.text,
    ...(e.words ? { words: e.words } : {}),
  }));
}

/**
 * Builds synced lyrics from genuine LRC timestamps when available, OR returns
 * honest unsynced plain lyrics (e.g. "Lirik YT Music" fallback) with `isSynced: false`
 * and `timeSeconds: null` — NEVER fabricates fake timestamps!
 *
 * CRITICAL: Linear duration scaling is ONLY applied when `isSpeedModifiedTrackTitle(trackTitle)`
 * is true, so studio lyrics on normal Music Videos with intros/outros are NEVER stretched out of sync!
 */
export function buildTrackLyrics(
  payload: { syncedLrc?: string; plainLyrics?: string; lrcDurationSeconds?: number; source: string } | null,
  trackDurationSeconds = 0,
  trackTitle = ''
): TrackLyrics | null {
  if (!payload) return null;

  if (payload.syncedLrc) {
    const parsed = parseLRC(payload.syncedLrc);
    if (parsed.length >= 4) {
      const refDur = payload.lrcDurationSeconds || 0;
      let finalLines = parsed;
      if (
        isSpeedModifiedTrackTitle(trackTitle) &&
        refDur > 20 &&
        trackDurationSeconds > 20
      ) {
        const ratio = trackDurationSeconds / refDur;
        if (Math.abs(ratio - 1) >= 0.08 && ratio >= 0.62 && ratio <= 1.55) {
          finalLines = parsed.map((line) => ({
            ...line,
            timeSeconds:
              line.timeSeconds !== null ? Number((line.timeSeconds * ratio).toFixed(2)) : null,
            ...(line.words
              ? {
                  words: line.words.map((w) => ({
                    ...w,
                    timeSeconds: Number((w.timeSeconds * ratio).toFixed(2)),
                  })),
                }
              : {}),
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

/**
 * O(log n) binary search for active lyric index with unified `0.15 * playbackRate` lead offset
 * and optional user timing calibration offset (`timingOffsetSeconds`, positive shifts lyrics earlier).
 */
export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTimeSeconds: number,
  playbackRate = 1.0,
  timingOffsetSeconds = 0
): number {
  if (lines.length === 0) return -1;
  const safeRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1.0;
  const safeOffset = Number.isFinite(timingOffsetSeconds) ? timingOffsetSeconds : 0;
  const target = currentTimeSeconds + safeOffset + 0.15 * safeRate;

  let lo = 0;
  let hi = lines.length - 1;
  let active = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const t = lines[mid].timeSeconds;
    if (t === null) {
      // Unsynced or missing timestamp — fall back to linear scan safely
      let fallback = -1;
      for (let i = 0; i < lines.length; i++) {
        const lt = lines[i].timeSeconds;
        if (lt !== null && lt <= target) fallback = i;
        else if (lt !== null && lt > target) break;
      }
      return fallback;
    }
    if (t <= target) {
      active = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return active;
}
