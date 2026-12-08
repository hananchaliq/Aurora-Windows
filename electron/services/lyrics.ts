export interface FetchedLyricsPayload {
  syncedLrc?: string;
  plainLyrics?: string;
  source: string;
}

export async function fetchLyrics(title: string, artist: string, durationSeconds: number): Promise<FetchedLyricsPayload | null> {
  const cleanTitle = title.replace(/\s*\((?:official|lyric|audio|slowed|sped up|reverb|super slowed|ultra slowed|video)[^)]*\)/gi, '').trim();
  const cleanArtist = artist.split(/[,&•]/)[0]?.trim() || artist;

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle || title,
      artist_name: cleanArtist,
    });
    if (durationSeconds > 10) params.set('duration', String(Math.round(durationSeconds)));

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'AuroraMusic/1.0.1 (Windows)' },
    });
    if (res.ok) {
      const data: any = await res.json();
      if (data?.syncedLyrics || data?.plainLyrics) {
        return {
          syncedLrc: data.syncedLyrics || undefined,
          plainLyrics: data.plainLyrics || undefined,
          source: data.syncedLyrics ? 'LRCLIB Synced' : 'LRCLIB',
        };
      }
    }

    // Fallback search query on LRCLIB
    const q = new URLSearchParams({ q: `${cleanTitle} ${cleanArtist}` });
    const searchRes = await fetch(`https://lrclib.net/api/search?${q.toString()}`, {
      headers: { 'User-Agent': 'AuroraMusic/1.0.1 (Windows)' },
    });
    if (searchRes.ok) {
      const list = (await searchRes.json()) as any[];
      const best = list.find((x) => x.syncedLyrics) || list[0];
      if (best) {
        return {
          syncedLrc: best.syncedLyrics || undefined,
          plainLyrics: best.plainLyrics || undefined,
          source: best.syncedLyrics ? 'LRCLIB Synced' : 'LRCLIB',
        };
      }
    }
  } catch {
    // Offline or network unavailable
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
      const res = await fetch(url);
      if (res.ok) {
        const data: any = await res.json();
        const combined = Array.isArray(data?.[0]) ? data[0].map((seg: any) => seg?.[0] ?? '').join('') : '';
        const parts = combined.split('\n');
        for (let i = 0; i < slice.length; i++) {
          translated[start + i] = (parts[i] || slice[i]).trim();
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
