export interface FetchedLyricsPayload {
  syncedLrc: string;
  lrcDurationSeconds?: number;
  source: string;
}

export interface LyricsCandidateInput {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const INSTRUMENTAL_PATTERNS = [
  /\binstrumental\b/i,
  /\bkaraoke\b/i,
  /\bno\s+vocals?\b/i,
  /\bwithout\s+vocals?\b/i,
  /\bbacking\s+track\b/i,
  /\bminus\s+one\b/i,
  /\btype\s+beat\b/i,
  /\bbeat\s+only\b/i,
  /\bofficial\s+beat\b/i,
];

const SPEED_MOD_PATTERN =
  /\b(slowed|super\s*slowed|ultra\s*slowed|sped\s*up|speed\s*up|nightcore|daycore|8d|reverb)\b/i;

export function isInstrumentalTrackTitle(rawTitle: string): boolean {
  return INSTRUMENTAL_PATTERNS.some((re) => re.test(rawTitle));
}

export function isSpeedModifiedTrackTitle(rawTitle: string): boolean {
  return SPEED_MOD_PATTERN.test(rawTitle);
}

export function cleanTrackTitleForLyrics(raw: string): string {
  return raw
    .replace(
      /\s*\((?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|remastered|live|instrumental|bass boosted|8d|nightcore|remix|edit|tiktok|explicit|clean)[^)]*\)/gi,
      ''
    )
    .replace(
      /\s*\[(?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|instrumental|remix|edit|explicit|clean)[^\]]*\]/gi,
      ''
    )
    .replace(/\s*\(feat\.[^)]*\)/gi, '')
    .replace(/\s*(?:ft\.|feat\.)\s+.*$/i, '')
    .replace(
      /\s*[-–|]\s*(?:slowed|super slowed|ultra slowed|sped up|speed up|reverb|nightcore|instrumental|official|lyric|audio).*$/i,
      ''
    )
    .trim();
}

export function cleanArtistForLyrics(raw: string): string {
  return (
    raw
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\s*VEVO$/i, '')
      .split(/[,&•×]/)[0]
      ?.trim() || raw.trim()
  );
}

function normalizeForCompare(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeForCompare(text)
    .split(' ')
    .filter((w) => w.length > 0);
}

export function computeTextSimilarity(a: string, b: string): number {
  const normA = normalizeForCompare(a);
  const normB = normalizeForCompare(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) {
    const shorter = Math.min(normA.length, normB.length);
    const longer = Math.max(normA.length, normB.length);
    if (shorter >= 3 && shorter / longer >= 0.55) return 0.88;
  }

  const tokensA = new Set(tokenize(normA));
  const tokensB = new Set(tokenize(normB));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

function countSyncedLines(lrc: string): number {
  const matches = lrc.match(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g);
  return matches ? matches.length : 0;
}

/**
 * Strict anti-hallucination validator: rejects wrong songs, instrumentals,
 * unsynced plain lyrics, and mismatched durations so Aurora NEVER shows
 * wrong or drifting lyrics.
 */
export function evaluateLyricsCandidate(
  rawTitle: string,
  rawArtist: string,
  trackDurationSeconds: number,
  candidate: LyricsCandidateInput
): { valid: boolean; score: number } {
  if (isInstrumentalTrackTitle(rawTitle)) return { valid: false, score: 0 };
  if (candidate.instrumental) return { valid: false, score: 0 };
  const synced = typeof candidate.syncedLyrics === 'string' ? candidate.syncedLyrics.trim() : '';
  if (!synced || countSyncedLines(synced) < 4) return { valid: false, score: 0 };

  const cleanTitle = cleanTrackTitleForLyrics(rawTitle) || rawTitle.trim();
  const cleanArtist = cleanArtistForLyrics(rawArtist);
  const candTitle = cleanTrackTitleForLyrics(String(candidate.trackName || ''));
  const candArtist = cleanArtistForLyrics(String(candidate.artistName || ''));

  const titleSim = computeTextSimilarity(cleanTitle, candTitle);
  const isSpeedMod = isSpeedModifiedTrackTitle(rawTitle);
  const minTitleSim = isSpeedMod ? 0.72 : 0.62;
  if (titleSim < minTitleSim) return { valid: false, score: 0 };

  const normRawTitle = normalizeForCompare(rawTitle);
  const normCandArtist = normalizeForCompare(candArtist);
  const artistSim = computeTextSimilarity(cleanArtist, candArtist);
  const artistMentionedInRaw =
    normCandArtist.length >= 3 &&
    (normRawTitle.includes(normCandArtist) ||
      normalizeForCompare(rawArtist).includes(normCandArtist));

  const artistOk = artistSim >= 0.5 || artistMentionedInRaw;
  if (!artistOk) return { valid: false, score: 0 };

  const candDur = Number(candidate.duration);
  let durationScore = 0.5;
  if (trackDurationSeconds > 15 && Number.isFinite(candDur) && candDur > 15) {
    const diff = Math.abs(candDur - trackDurationSeconds);
    if (isSpeedMod) {
      const ratio = trackDurationSeconds / candDur;
      if (ratio < 0.62 || ratio > 1.55) return { valid: false, score: 0 };
      durationScore = Math.max(0.2, 1 - Math.abs(ratio - 1) * 0.9);
    } else {
      if (diff > 14) return { valid: false, score: 0 };
      durationScore = Math.max(0.2, 1 - diff / 16);
    }
  } else if (titleSim < 0.85 || artistSim < 0.65) {
    // Without reliable duration on either side, require an almost exact title+artist match
    return { valid: false, score: 0 };
  }

  const score = titleSim * 0.5 + Math.max(artistSim, artistMentionedInRaw ? 0.78 : 0) * 0.3 + durationScore * 0.2;
  return { valid: true, score };
}

export async function fetchLyrics(
  title: string,
  artist: string,
  durationSeconds: number
): Promise<FetchedLyricsPayload | null> {
  if (!title.trim() || isInstrumentalTrackTitle(title)) {
    return null;
  }

  const cleanTitle = cleanTrackTitleForLyrics(title) || title.trim();
  const cleanArtist = cleanArtistForLyrics(artist);

  try {
    // 1. Try exact LRCLIB /api/get first
    if (cleanArtist && !isSpeedModifiedTrackTitle(title)) {
      const params = new URLSearchParams({
        track_name: cleanTitle,
        artist_name: cleanArtist,
      });
      if (durationSeconds > 15) params.set('duration', String(Math.round(durationSeconds)));

      const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
        headers: { 'User-Agent': 'AuroraMusic/1.2.0 (Windows)' },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data: LyricsCandidateInput = await res.json();
        const check = evaluateLyricsCandidate(title, artist, durationSeconds, data);
        if (check.valid && data.syncedLyrics) {
          return {
            syncedLrc: String(data.syncedLyrics),
            lrcDurationSeconds: Number.isFinite(Number(data.duration)) ? Number(data.duration) : undefined,
            source: 'LRCLIB Synced',
          };
        }
      }
    }

    // 2. Search LRCLIB and strictly validate every candidate before accepting
    const queries = Array.from(
      new Set([`${cleanTitle} ${cleanArtist}`.trim(), cleanTitle].filter((q) => q.length >= 2))
    );
    let bestHit: { candidate: LyricsCandidateInput; score: number } | null = null;

    for (const qStr of queries) {
      const q = new URLSearchParams({ q: qStr });
      const searchRes = await fetch(`https://lrclib.net/api/search?${q.toString()}`, {
        headers: { 'User-Agent': 'AuroraMusic/1.2.0 (Windows)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!searchRes.ok) continue;
      const list = (await searchRes.json()) as LyricsCandidateInput[];
      if (!Array.isArray(list) || list.length === 0) continue;

      for (const item of list) {
        const check = evaluateLyricsCandidate(title, artist, durationSeconds, item);
        if (check.valid && (!bestHit || check.score > bestHit.score)) {
          bestHit = { candidate: item, score: check.score };
        }
      }
      if (bestHit && bestHit.score >= 0.84) break;
    }

    if (bestHit?.candidate.syncedLyrics) {
      return {
        syncedLrc: String(bestHit.candidate.syncedLyrics),
        lrcDurationSeconds: Number.isFinite(Number(bestHit.candidate.duration))
          ? Number(bestHit.candidate.duration)
          : undefined,
        source: 'LRCLIB Synced',
      };
    }
  } catch {
    // Offline or network unavailable — never fabricate lyrics
  }

  return null;
}

export async function translateLines(lines: string[], targetLang: 'id' | 'en'): Promise<string[]> {
  if (lines.length === 0) return [];
  const translated: string[] = new Array(lines.length).fill('');
  const chunkSize = 14;

  for (let start = 0; start < lines.length; start += chunkSize) {
    const slice = lines.slice(start, start + chunkSize);
    const joined = slice.join('\n');
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(joined)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data: any = await res.json();
        const combined = Array.isArray(data?.[0]) ? data[0].map((seg: any) => seg?.[0] ?? '').join('') : '';
        const parts = combined.split('\n');
        for (let i = 0; i < slice.length; i++) {
          translated[start + i] = (parts[i] || slice[i]).trim();
        }
      } else {
        for (let i = 0; i < slice.length; i++) {
          translated[start + i] = slice[i];
        }
      }
    } catch {
      for (let i = 0; i < slice.length; i++) {
        translated[start + i] = slice[i];
      }
    }
  }
  return translated;
}

export async function fetchSponsorBlockSegments(videoId: string) {
  try {
    const categories = encodeURIComponent(JSON.stringify(['music_offtopic', 'sponsor', 'intro', 'outro']));
    const res = await fetch(`https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${categories}`);
    if (!res.ok) return [];
    const data = (await res.json()) as any[];
    return data
      .filter((s) => Array.isArray(s.segment) && s.segment.length === 2)
      .map((s) => ({
        startSeconds: Number(s.segment[0]),
        endSeconds: Number(s.segment[1]),
        category: String(s.category || 'non-music'),
      }));
  } catch {
    return [];
  }
}
