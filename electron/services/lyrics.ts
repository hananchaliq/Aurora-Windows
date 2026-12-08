export interface FetchedLyricsPayload {
  syncedLrc?: string;
  plainLyrics?: string;
  lrcDurationSeconds?: number;
  source: string;
}

function cleanTrackTitleForLyrics(raw: string): string {
  return raw
    .replace(
      /\s*\((?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|remastered|live|instrumental|bass boosted|8d|nightcore|remix|edit|tiktok)[^)]*\)/gi,
      ''
    )
    .replace(
      /\s*\[(?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|instrumental|remix|edit)[^\]]*\]/gi,
      ''
    )
    .replace(/\s*\(feat\.[^)]*\)/gi, '')
    .replace(/\s*(?:ft\.|feat\.)\s+.*$/i, '')
    .replace(/\s*[-–|]\s*(?:slowed|super slowed|ultra slowed|sped up|reverb|nightcore|instrumental).*$/i, '')
    .trim();
}

function cleanArtistForLyrics(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, '')
    .split(/[,&•xX×]/)[0]
    ?.trim() || raw.trim();
}

export async function fetchLyrics(
  title: string,
  artist: string,
  durationSeconds: number
): Promise<FetchedLyricsPayload | null> {
  const cleanTitle = cleanTrackTitleForLyrics(title) || title.trim();
  const cleanArtist = cleanArtistForLyrics(artist);
  let fallbackPlain: FetchedLyricsPayload | null = null;

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (durationSeconds > 10) params.set('duration', String(Math.round(durationSeconds)));

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'AuroraMusic/1.1.0 (Windows)' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data: any = await res.json();
      if (data?.syncedLyrics) {
        return {
          syncedLrc: String(data.syncedLyrics),
          plainLyrics: data.plainLyrics ? String(data.plainLyrics) : undefined,
          lrcDurationSeconds: Number.isFinite(Number(data.duration)) ? Number(data.duration) : undefined,
          source: 'LRCLIB Synced',
        };
      }
      if (data?.plainLyrics) {
        fallbackPlain = {
          plainLyrics: String(data.plainLyrics),
          lrcDurationSeconds: Number.isFinite(Number(data.duration)) ? Number(data.duration) : undefined,
          source: 'LRCLIB',
        };
      }
    }

    // Always search LRCLIB for a synced version before falling back to plain lyrics
    const queries = [`${cleanTitle} ${cleanArtist}`.trim(), cleanTitle];
    for (const qStr of queries) {
      if (!qStr) continue;
      const q = new URLSearchParams({ q: qStr });
      const searchRes = await fetch(`https://lrclib.net/api/search?${q.toString()}`, {
        headers: { 'User-Agent': 'AuroraMusic/1.1.0 (Windows)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!searchRes.ok) continue;
      const list = (await searchRes.json()) as any[];
      if (!Array.isArray(list) || list.length === 0) continue;

      const syncedMatches = list.filter((x) => typeof x?.syncedLyrics === 'string' && x.syncedLyrics.trim().length > 0);
      if (syncedMatches.length > 0) {
        // Prefer closest duration match among synced entries (durationless entries rank last)
        syncedMatches.sort((a, b) => {
          const durA = Number(a?.duration);
          const durB = Number(b?.duration);
          const da = durA > 0 && durationSeconds > 0 ? Math.abs(durA - durationSeconds) : Number.MAX_SAFE_INTEGER;
          const db = durB > 0 && durationSeconds > 0 ? Math.abs(durB - durationSeconds) : Number.MAX_SAFE_INTEGER;
          return da - db;
        });
        const best = syncedMatches[0];
        return {
          syncedLrc: String(best.syncedLyrics),
          plainLyrics: best.plainLyrics ? String(best.plainLyrics) : undefined,
          lrcDurationSeconds: Number.isFinite(Number(best.duration)) ? Number(best.duration) : undefined,
          source: 'LRCLIB Synced',
        };
      }

      if (!fallbackPlain) {
        const plainMatch = list.find((x) => typeof x?.plainLyrics === 'string' && x.plainLyrics.trim().length > 0);
        if (plainMatch) {
          fallbackPlain = {
            plainLyrics: String(plainMatch.plainLyrics),
            lrcDurationSeconds: Number.isFinite(Number(plainMatch.duration)) ? Number(plainMatch.duration) : undefined,
            source: 'LRCLIB',
          };
        }
      }
    }
  } catch {
    // Offline or network unavailable
  }
  return fallbackPlain;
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
