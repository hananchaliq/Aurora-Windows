import crypto from 'crypto';
import { searchYTMusic, type YTMusicCookieSession } from './ytmusic';
import { fetchSpotifyPreview, parseSpotifyTarget } from './spotifyImport';

export interface SpotifyCatalogTrack {
  id: string;
  spotifyId: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  thumbnailURL?: string;
  isExplicit?: boolean;
  source: 'spotify';
}

export interface YTMusicTrackLike {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  thumbnailURL?: string;
  isExplicit?: boolean;
  source?: 'youtube' | 'spotify';
  spotifyId?: string;
}

const MAX_MATCH_CACHE_ENTRIES = 300;
const spotifyToYtCache = new Map<string, YTMusicTrackLike>();

let cachedAnonToken: { token: string; expiresAt: number } | null = null;
let spotifyAnonBlockedUntil = 0;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    if (ratio >= 0.5) return 0.88;
  }
  const ta = new Set(na.split(' ').filter(Boolean));
  const tb = new Set(nb.split(' ').filter(Boolean));
  let hit = 0;
  for (const w of ta) {
    if (tb.has(w)) hit++;
  }
  return (2 * hit) / (ta.size + tb.size);
}

const ALT_VERSION_RE = /\b(remix|live|karaoke|instrumental|cover|sped up|slowed|8d|nightcore|acoustic|concert)\b/i;

/**
 * Scores a YouTube Music search candidate against a Spotify catalog track seed.
 * Exported for deterministic unit testing.
 */
export function scoreYTCandidateForSpotifyTrack(
  seed: { title: string; artist: string; durationSeconds?: number },
  candidate: { title: string; artist: string; durationSeconds?: number }
): number {
  const titleSim = diceSimilarity(seed.title, candidate.title);
  const artistSim = diceSimilarity(seed.artist, candidate.artist);

  let durationScore = 0.6;
  if (
    seed.durationSeconds &&
    seed.durationSeconds > 15 &&
    candidate.durationSeconds &&
    candidate.durationSeconds > 15
  ) {
    const diff = Math.abs(candidate.durationSeconds - seed.durationSeconds);
    if (diff <= 4) durationScore = 1.0;
    else if (diff <= 12) durationScore = 0.82;
    else if (diff <= 25) durationScore = 0.45;
    else durationScore = 0.1;
  }

  let penalty = 0;
  const seedWantsAlt = ALT_VERSION_RE.test(seed.title);
  const candIsAlt = ALT_VERSION_RE.test(candidate.title);
  if (!seedWantsAlt && candIsAlt) {
    penalty += 0.24;
  }

  return titleSim * 0.55 + artistSim * 0.3 + durationScore * 0.15 - penalty;
}

async function getSpotifyAnonymousToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedAnonToken && cachedAnonToken.expiresAt > now + 30_000) {
    return cachedAnonToken.token;
  }
  if (now < spotifyAnonBlockedUntil) {
    return null;
  }
  try {
    const res = await fetch(
      'https://open.spotify.com/get_access_token?reason=transport&productType=web_player',
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) {
      spotifyAnonBlockedUntil = now + 5 * 60_000;
      return null;
    }
    const json = (await res.json()) as {
      accessToken?: string;
      accessTokenExpirationTimestampMs?: number;
    };
    if (typeof json.accessToken === 'string' && json.accessToken.length > 20) {
      const expiresAt =
        typeof json.accessTokenExpirationTimestampMs === 'number' &&
        json.accessTokenExpirationTimestampMs > now
          ? json.accessTokenExpirationTimestampMs
          : now + 15 * 60_000;
      cachedAnonToken = { token: json.accessToken, expiresAt };
      return json.accessToken;
    }
    spotifyAnonBlockedUntil = now + 5 * 60_000;
    return null;
  } catch {
    spotifyAnonBlockedUntil = now + 3 * 60_000;
    return null;
  }
}

async function searchViaSpotifyWebApi(query: string, limit = 18): Promise<SpotifyCatalogTrack[]> {
  const token = await getSpotifyAnonymousToken();
  if (!token) return [];
  try {
    const params = new URLSearchParams({
      q: query,
      type: 'track',
      limit: String(limit),
    });
    const res = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      cachedAnonToken = null;
      spotifyAnonBlockedUntil = Date.now() + 5 * 60_000;
      return [];
    }
    if (!res.ok) return [];
    const json = (await res.json()) as {
      tracks?: {
        items?: Array<{
          id?: string;
          name?: string;
          duration_ms?: number;
          explicit?: boolean;
          artists?: Array<{ name?: string }>;
          album?: { name?: string; images?: Array<{ url?: string }> };
        }>;
      };
    };
    const items = json.tracks?.items || [];
    const out: SpotifyCatalogTrack[] = [];
    for (const item of items) {
      const spId = typeof item.id === 'string' ? item.id.trim() : '';
      const title = typeof item.name === 'string' ? item.name.trim() : '';
      if (!spId || !title) continue;
      const artist = Array.isArray(item.artists)
        ? item.artists
            .map((a) => a?.name)
            .filter(Boolean)
            .join(', ')
        : 'Spotify';
      const thumb = item.album?.images?.[0]?.url;
      out.push({
        id: `sp_${spId}`,
        spotifyId: spId,
        title,
        artist: artist || 'Spotify',
        album: item.album?.name || undefined,
        durationSeconds: Math.round((Number(item.duration_ms) || 0) / 1000),
        thumbnailURL: typeof thumb === 'string' && thumb.startsWith('https://') ? thumb : undefined,
        isExplicit: Boolean(item.explicit),
        source: 'spotify',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchViaDeezerPublicCatalog(query: string, limit = 18): Promise<SpotifyCatalogTrack[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      limit: String(limit),
    });
    const res = await fetch(`https://api.deezer.com/search/track?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        id?: number | string;
        title?: string;
        duration?: number;
        explicit_lyrics?: boolean;
        artist?: { name?: string };
        album?: { title?: string; cover_xl?: string; cover_big?: string; cover_medium?: string };
      }>;
    };
    const items = Array.isArray(json.data) ? json.data : [];
    const out: SpotifyCatalogTrack[] = [];
    for (const item of items) {
      const rawId = item.id !== undefined ? String(item.id) : '';
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!rawId || !title) continue;
      const spId = `dz_${rawId}`;
      const thumb = item.album?.cover_big || item.album?.cover_xl || item.album?.cover_medium;
      out.push({
        id: `sp_${spId}`,
        spotifyId: spId,
        title,
        artist: item.artist?.name?.trim() || 'Artis',
        album: item.album?.title?.trim() || undefined,
        durationSeconds: Math.max(0, Math.round(Number(item.duration) || 0)),
        thumbnailURL: typeof thumb === 'string' && thumb.startsWith('https://') ? thumb : undefined,
        isExplicit: Boolean(item.explicit_lyrics),
        source: 'spotify',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchViaItunesPublicCatalog(query: string, limit = 18): Promise<SpotifyCatalogTrack[]> {
  try {
    const params = new URLSearchParams({
      term: query,
      media: 'music',
      entity: 'song',
      limit: String(limit),
    });
    const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        trackTimeMillis?: number;
        artworkUrl100?: string;
        trackExplicitness?: string;
      }>;
    };
    const items = Array.isArray(json.results) ? json.results : [];
    const out: SpotifyCatalogTrack[] = [];
    for (const item of items) {
      if (!item.trackId || !item.trackName) continue;
      const spId = `it_${item.trackId}`;
      const thumb =
        typeof item.artworkUrl100 === 'string'
          ? item.artworkUrl100.replace(/100x100bb/i, '600x600bb')
          : undefined;
      out.push({
        id: `sp_${spId}`,
        spotifyId: spId,
        title: item.trackName.trim(),
        artist: item.artistName?.trim() || 'Artis',
        album: item.collectionName?.trim() || undefined,
        durationSeconds: Math.max(0, Math.round((Number(item.trackTimeMillis) || 0) / 1000)),
        thumbnailURL: thumb && thumb.startsWith('https://') ? thumb : undefined,
        isExplicit: item.trackExplicitness === 'explicit',
        source: 'spotify',
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Keyless Spotify Catalog Search with safe timeout and graceful studio-catalog fallback.
 * Zero user API keys required, zero crashes on rate limit.
 */
export async function searchSpotifyCatalog(query: string, limit = 18): Promise<SpotifyCatalogTrack[]> {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  // Direct Spotify link / URI support right inside the search box
  if (parseSpotifyTarget(trimmed)) {
    try {
      const preview = await fetchSpotifyPreview(trimmed);
      return preview.seeds.slice(0, limit).map((seed) => {
        const hash = crypto
          .createHash('sha256')
          .update(`${normalizeText(seed.title)}::${normalizeText(seed.artist)}`)
          .digest('hex')
          .slice(0, 12);
        const spId = `embed_${hash}`;
        return {
          id: `sp_${spId}`,
          spotifyId: spId,
          title: seed.title,
          artist: seed.artist || 'Spotify',
          album: preview.title,
          durationSeconds: 0,
          source: 'spotify',
        };
      });
    } catch {
      return [];
    }
  }

  // Tier 1: Direct Spotify Web API via anonymous token
  const direct = await searchViaSpotifyWebApi(trimmed, limit);
  if (direct.length > 0) return direct;

  // Tier 2: Keyless studio catalog fallback (Deezer -> iTunes)
  const deezer = await searchViaDeezerPublicCatalog(trimmed, limit);
  if (deezer.length > 0) return deezer;

  return searchViaItunesPublicCatalog(trimmed, limit);
}

/**
 * Resolves a Spotify catalog track to an exact playable YouTube Music videoId track,
 * caching `spotifyId -> ytTrack` in memory for instant repeat playback.
 */
export async function resolveSpotifyTrackToYTMusic(
  track: {
    id?: string;
    spotifyId?: string;
    title: string;
    artist: string;
    album?: string;
    durationSeconds?: number;
    thumbnailURL?: string;
    isExplicit?: boolean;
  },
  session?: YTMusicCookieSession | null
): Promise<YTMusicTrackLike | null> {
  const cacheKey =
    (track.spotifyId && track.spotifyId.trim()) ||
    `${normalizeText(track.title)}::${normalizeText(track.artist)}`;

  const cached = spotifyToYtCache.get(cacheKey);
  if (cached) {
    // LRU touch
    spotifyToYtCache.delete(cacheKey);
    spotifyToYtCache.set(cacheKey, cached);
    return cached;
  }

  const query = `${track.title} ${track.artist}`.trim();
  if (!query) return null;

  try {
    const res = await searchYTMusic(query, 'songs', session);
    const candidates = Array.isArray(res?.tracks) ? res.tracks : [];
    if (candidates.length === 0) return null;

    let best: YTMusicTrackLike = candidates[0];
    let bestScore = -Infinity;
    for (const cand of candidates.slice(0, 8)) {
      const score = scoreYTCandidateForSpotifyTrack(
        {
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds,
        },
        {
          title: cand.title,
          artist: cand.artist,
          durationSeconds: cand.durationSeconds,
        }
      );
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    const resolved: YTMusicTrackLike = {
      id: best.id,
      title: track.title || best.title,
      artist: track.artist || best.artist,
      album: track.album || best.album,
      durationSeconds: best.durationSeconds || track.durationSeconds || 0,
      thumbnailURL: track.thumbnailURL || best.thumbnailURL,
      isExplicit: track.isExplicit ?? best.isExplicit,
      source: 'spotify',
      spotifyId: track.spotifyId,
    };

    spotifyToYtCache.set(cacheKey, resolved);
    while (spotifyToYtCache.size > MAX_MATCH_CACHE_ENTRIES) {
      const oldest = spotifyToYtCache.keys().next().value;
      if (oldest) spotifyToYtCache.delete(oldest);
      else break;
    }
    return resolved;
  } catch {
    return null;
  }
}

export function clearSpotifyMatchCache(): void {
  spotifyToYtCache.clear();
}
