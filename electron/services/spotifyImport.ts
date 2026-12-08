import { searchYTMusic, YTMusicCookieSession } from './ytmusic';

export interface SpotifySeed {
  title: string;
  artist: string;
}

export function parseSpotifyTarget(rawInput: string): { kind: string; id: string } | null {
  const trimmed = rawInput.trim();
  const patterns = [
    /open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track)\/([A-Za-z0-9]{16,32})/i,
    /spotify:(playlist|album|track):([A-Za-z0-9]{16,32})/i,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1] && m?.[2]) {
      return { kind: m[1].toLowerCase(), id: m[2] };
    }
  }
  return null;
}

export function parseSpotifyEmbedHTML(html: string): { title: string; seeds: SpotifySeed[] } {
  const marker = '<script id="__NEXT_DATA__" type="application/json">';
  const startIdx = html.indexOf(marker);
  if (startIdx < 0) return { title: 'Spotify Import', seeds: [] };
  const endIdx = html.indexOf('</script>', startIdx + marker.length);
  if (endIdx < 0) return { title: 'Spotify Import', seeds: [] };

  try {
    const root = JSON.parse(html.slice(startIdx + marker.length, endIdx));
    const entity = root?.props?.pageProps?.state?.data?.entity;
    if (!entity) return { title: 'Spotify Import', seeds: [] };

    const title = entity.name || entity.title || 'Spotify Playlist';
    const seeds: SpotifySeed[] = [];

    if (Array.isArray(entity.trackList)) {
      for (const item of entity.trackList) {
        const t = String(item?.title || '').trim();
        const a = String(item?.subtitle || '').trim();
        if (t) seeds.push({ title: t, artist: a });
      }
    } else if (entity.name) {
      const artists = Array.isArray(entity.artists)
        ? entity.artists.map((x: any) => x?.name).filter(Boolean).join(', ')
        : '';
      seeds.push({ title: String(entity.name), artist: artists });
    }
    return { title, seeds };
  } catch {
    return { title: 'Spotify Import', seeds: [] };
  }
}

export async function fetchSpotifyPreview(rawUrl: string) {
  const target = parseSpotifyTarget(rawUrl);
  if (!target) {
    throw new Error('Tautan Spotify tidak valid. Tempel link open.spotify.com/playlist/... atau album/...');
  }
  const embedUrl = `https://open.spotify.com/embed/${target.kind}/${target.id}`;
  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    },
  });
  if (!res.ok) throw new Error('Playlist tidak dapat diakses. Pastikan bersifat publik.');
  const html = await res.text();
  const parsed = parseSpotifyEmbedHTML(html);
  if (parsed.seeds.length === 0) {
    throw new Error('Lagu tidak ditemukan pada tautan Spotify tersebut.');
  }
  return parsed;
}

export async function matchSpotifySeedsToYTMusic(
  seeds: SpotifySeed[],
  session?: YTMusicCookieSession | null,
  onProgress?: (done: number, total: number) => void
) {
  const capped = seeds.slice(0, 60);
  const matched: any[] = [];
  const seen = new Set<string>();
  let done = 0;

  for (let i = 0; i < capped.length; i += 4) {
    const batch = capped.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (seed) => {
        const q = seed.artist ? `${seed.title} ${seed.artist}` : seed.title;
        try {
          const r = await searchYTMusic(q, 'songs', session);
          return r.tracks[0] || null;
        } catch {
          return null;
        }
      })
    );
    for (const track of results) {
      done += 1;
      if (track && !seen.has(track.id)) {
        seen.add(track.id);
        matched.push(track);
      }
      onProgress?.(done, capped.length);
    }
  }
  return matched;
}
