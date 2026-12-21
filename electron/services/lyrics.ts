import fs from 'fs';
import path from 'path';
import { fetchYTMusicNativeLyrics, type YTMusicCookieSession } from './ytmusic';

const LYRICS_USER_AGENT = 'AuroraMusic/1.6.0 (Windows)';
const MAX_LYRICS_CACHE_ENTRIES = 400;
const MAX_CACHED_ENTRY_CHARS = 32_768;
const DISK_PERSIST_DEBOUNCE_MS = 1_500;
const VALID_VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

export interface FetchedLyricsPayload {
  syncedLrc?: string;
  plainLyrics?: string;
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

interface DiskLyricsCacheEntry {
  payload: FetchedLyricsPayload;
  cachedAt: number;
}

const memoryLyricsCache = new Map<string, DiskLyricsCacheEntry>();
let diskCachePath: string | null = null;
let diskLoaded = false;
let persistTimer: NodeJS.Timeout | null = null;
let persistChain: Promise<void> = Promise.resolve();
let persistWriteSeq = 0;
let cacheEpoch = 0;

function isWithinCacheSizeLimit(payload: FetchedLyricsPayload): boolean {
  const syncedLen = typeof payload.syncedLrc === 'string' ? payload.syncedLrc.length : 0;
  const plainLen = typeof payload.plainLyrics === 'string' ? payload.plainLyrics.length : 0;
  return syncedLen + plainLen > 0 && syncedLen + plainLen <= MAX_CACHED_ENTRY_CHARS;
}

function ensureDiskCacheLoaded(): void {
  if (diskLoaded || !diskCachePath) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(diskCachePath)) return;
    const raw = fs.readFileSync(diskCachePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    const rawEntries: Array<[string, DiskLyricsCacheEntry]> = Array.isArray(parsed)
      ? parsed.filter(
          (pair): pair is [string, DiskLyricsCacheEntry] =>
            Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string'
        )
      : parsed && typeof parsed === 'object'
        ? (Object.entries(parsed as Record<string, DiskLyricsCacheEntry>) as Array<
            [string, DiskLyricsCacheEntry]
          >)
        : [];
    const bounded = rawEntries.slice(-MAX_LYRICS_CACHE_ENTRIES);
    for (const [vid, entry] of bounded) {
      if (
        VALID_VIDEO_ID_RE.test(vid) &&
        entry &&
        typeof entry === 'object' &&
        entry.payload &&
        typeof entry.payload === 'object' &&
        typeof entry.payload.source === 'string' &&
        isWithinCacheSizeLimit(entry.payload)
      ) {
        memoryLyricsCache.set(vid, {
          payload: entry.payload,
          cachedAt: typeof entry.cachedAt === 'number' && Number.isFinite(entry.cachedAt) ? entry.cachedAt : Date.now(),
        });
      }
    }
  } catch {
    // Ignore corrupted cache cleanly
  }
}

function scheduleDiskCachePersist(): void {
  if (!diskCachePath) return;
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
  }
  const scheduledEpoch = cacheEpoch;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const targetPath = diskCachePath;
    if (!targetPath || scheduledEpoch !== cacheEpoch) return;
    const snapshot = Array.from(memoryLyricsCache.entries());
    const seq = ++persistWriteSeq;
    persistChain = persistChain.then(async () => {
      if (scheduledEpoch !== cacheEpoch) return;
      const tmpPath = `${targetPath}.${process.pid}.${seq}.tmp`;
      try {
        await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.promises.writeFile(tmpPath, JSON.stringify(snapshot), 'utf8');
        await fs.promises.rename(tmpPath, targetPath);
      } catch {
        try {
          await fs.promises.unlink(tmpPath);
        } catch {
          // ignore cleanup failure
        }
      }
    });
  }, DISK_PERSIST_DEBOUNCE_MS);
}

export function setLyricsCacheDir(userDataDir: string): void {
  diskCachePath = path.join(userDataDir, 'lyrics-cache.json');
  diskLoaded = false;
  ensureDiskCacheLoaded();
}

export function clearLyricsCache(): void {
  cacheEpoch += 1;
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  memoryLyricsCache.clear();
  const targetPath = diskCachePath;
  if (targetPath) {
    persistChain = persistChain.then(async () => {
      try {
        await fs.promises.unlink(targetPath);
      } catch {
        // ignore missing file
      }
    });
  }
}

function readCachedLyrics(videoId?: string): FetchedLyricsPayload | null {
  if (!videoId || !VALID_VIDEO_ID_RE.test(videoId)) return null;
  ensureDiskCacheLoaded();
  const entry = memoryLyricsCache.get(videoId);
  if (!entry) return null;
  // Touch LRU
  memoryLyricsCache.delete(videoId);
  memoryLyricsCache.set(videoId, entry);
  return entry.payload;
}

function writeCachedLyrics(videoId: string | undefined, payload: FetchedLyricsPayload): void {
  if (!videoId || !VALID_VIDEO_ID_RE.test(videoId) || !isWithinCacheSizeLimit(payload)) return;
  ensureDiskCacheLoaded();
  memoryLyricsCache.delete(videoId);
  memoryLyricsCache.set(videoId, { payload, cachedAt: Date.now() });
  while (memoryLyricsCache.size > MAX_LYRICS_CACHE_ENTRIES) {
    const oldest = memoryLyricsCache.keys().next().value;
    if (oldest) memoryLyricsCache.delete(oldest);
    else break;
  }
  scheduleDiskCachePersist();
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
  /\b(slowed|super\s*slowed|ultra\s*slowed|sped\s*up|speed\s*up|nightcore|daycore)\b/i;

const VERSION_TAG_PATTERNS: Array<{ tag: 'live' | 'remix' | 'acoustic'; re: RegExp }> = [
  { tag: 'live', re: /\b(?:live(?:\s+at|\s+from|\s+in|\s+version|\s+performance)?|unplugged)\b/i },
  { tag: 'remix', re: /\b(?:remix|bootleg|club\s+mix|vip\s+mix|extended\s+mix)\b/i },
  { tag: 'acoustic', re: /\b(?:acoustic|akustik)\b/i },
];

const PRESERVED_AMPERSAND_BANDS = [
  'simon & garfunkel',
  'above & beyond',
  'hall & oates',
  'florence & the machine',
  'mumford & sons',
  'of monsters & men',
  'tegan & sara',
  'iron & wine',
  'angus & julia stone',
  'belle & sebastian',
  'chase & status',
  'kool & the gang',
  'earth, wind & fire',
  'earth wind & fire',
  'tom petty & the heartbreakers',
  'bob marley & the wailers',
  'derek & the dominos',
  'huey lewis & the news',
  'maliq & d essentials',
  "maliq & d'essentials",
  'yovie & nuno',
];

function extractVersionTags(rawTitle: string): Set<'live' | 'remix' | 'acoustic'> {
  const out = new Set<'live' | 'remix' | 'acoustic'>();
  for (const { tag, re } of VERSION_TAG_PATTERNS) {
    if (re.test(rawTitle)) out.add(tag);
  }
  return out;
}

function versionCompatibilityPenalty(rawTitle: string, candTitleRaw: string): number {
  const a = extractVersionTags(rawTitle);
  const b = extractVersionTags(candTitleRaw);
  let penalty = 0;
  // Mismatching live or remix versions can have very different timing/structure
  if (a.has('live') !== b.has('live')) penalty += 0.18;
  if (a.has('remix') !== b.has('remix')) penalty += 0.16;
  if (a.has('acoustic') !== b.has('acoustic')) penalty += 0.08;
  return penalty;
}

export function isInstrumentalTrackTitle(rawTitle: string): boolean {
  return INSTRUMENTAL_PATTERNS.some((re) => re.test(rawTitle));
}

export function isSpeedModifiedTrackTitle(rawTitle: string): boolean {
  return SPEED_MOD_PATTERN.test(rawTitle);
}

/**
 * Strips cosmetic YouTube noise (`Official Video`, `HD`, `4K`, `Lyrics`, `Slowed`, etc.)
 * while intentionally NOT blindly discarding `(live)` / `(remix)` when `preserveVersionTags` is true
 * so callers can verify version compatibility first.
 */
export function cleanTrackTitleForLyrics(raw: string, preserveVersionTags = false): string {
  const parenPattern = preserveVersionTags
    ? /\s*\((?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|remastered|instrumental|bass boosted|8d|nightcore|edit|tiktok|explicit|clean)[^)]*\)/gi
    : /\s*\((?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|remastered|live|instrumental|bass boosted|8d|nightcore|remix|edit|tiktok|explicit|clean)[^)]*\)/gi;

  const bracketPattern = preserveVersionTags
    ? /\s*\[(?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|instrumental|edit|explicit|clean)[^\]]*\]/gi
    : /\s*\[(?:official|lyric|lyrics|audio|slowed|sped up|speed up|reverb|super slowed|ultra slowed|video|music video|hd|4k|visualizer|instrumental|remix|edit|explicit|clean)[^\]]*\]/gi;

  return raw
    .replace(parenPattern, '')
    .replace(bracketPattern, '')
    .replace(/\s*\(feat\.[^)]*\)/gi, '')
    .replace(/\s*(?:ft\.|feat\.)\s+.*$/i, '')
    .replace(
      /\s*[-–|]\s*(?:slowed|super slowed|ultra slowed|sped up|speed up|reverb|nightcore|instrumental|official|lyric|audio).*$/i,
      ''
    )
    .trim();
}

/**
 * Cleans YouTube Music uploader/artist names (stripping `- Topic`, `VEVO`, `Official`, `Records`)
 * while preserving `&` band names like `Simon & Garfunkel`, `Above & Beyond`, `Maliq & D'Essentials`.
 */
export function cleanArtistForLyrics(raw: string): string {
  let cleaned = raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*\bVEVO\b$/i, '')
    .replace(/\s*\bOfficial(?:\s+(?:Channel|Music|Audio|Artist))?\b$/i, '')
    .replace(/\s*\b(?:Records|Recordings|Entertainment|Music\s+Official)\b$/i, '')
    .trim();

  // Split multi-artist lists on comma/bullet/feat, but preserve `&` band names!
  cleaned = cleaned.split(/[,•×;]|(?:\s+(?:feat\.|ft\.)\s+)/i)[0]?.trim() || cleaned;

  const lower = cleaned.toLowerCase();
  if (lower.includes('&')) {
    const isKnownBand = PRESERVED_AMPERSAND_BANDS.some((b) => lower.includes(b));
    // Also preserve concise 2-part band names ("X & Y", "X & The Y") up to 4 words
    const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
    if (isKnownBand || wordCount <= 4) {
      return cleaned;
    }
    return cleaned.split('&')[0]?.trim() || cleaned;
  }

  return cleaned || raw.trim();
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
  const matches = lrc.match(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g);
  return matches ? matches.length : 0;
}

function countPlainLines(plain: string): number {
  return plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0).length;
}

/**
 * Extracts alternate title/artist hints when YouTube titles are formatted like "Artist - Song Title".
 */
function splitDashTitleAndArtist(rawTitle: string): { altArtist?: string; altTitle?: string } {
  const parts = rawTitle.split(/\s+[-–—|]\s+/);
  if (parts.length < 2) return {};
  const left = parts[0]?.trim() || '';
  const right = parts.slice(1).join(' - ').trim();
  if (left.length >= 2 && right.length >= 2) {
    return { altArtist: left, altTitle: cleanTrackTitleForLyrics(right) || right };
  }
  return {};
}

/**
 * Tier 2 relaxed fuzzy validator for LRCLIB:
 * - Strictly rejects explicit instrumentals (by track title or LRCLIB flag).
 * - Checks version compatibility (`live` / `remix`) before accepting loose matches.
 */
export function evaluateRelaxedLyricsCandidate(
  rawTitle: string,
  rawArtist: string,
  trackDurationSeconds: number,
  candidate: LyricsCandidateInput
): { valid: boolean; score: number; hasSynced: boolean } {
  if (isInstrumentalTrackTitle(rawTitle)) return { valid: false, score: 0, hasSynced: false };
  if (candidate.instrumental) return { valid: false, score: 0, hasSynced: false };

  const synced = typeof candidate.syncedLyrics === 'string' ? candidate.syncedLyrics.trim() : '';
  const plain = typeof candidate.plainLyrics === 'string' ? candidate.plainLyrics.trim() : '';
  const hasSynced = Boolean(synced && countSyncedLines(synced) >= 4);
  const hasPlain = Boolean(plain && countPlainLines(plain) >= 4);
  if (!hasSynced && !hasPlain) return { valid: false, score: 0, hasSynced: false };

  const candRawTitle = String(candidate.trackName || '');
  const versionPenalty = versionCompatibilityPenalty(rawTitle, candRawTitle);

  const cleanTitle = cleanTrackTitleForLyrics(rawTitle) || rawTitle.trim();
  const cleanArtist = cleanArtistForLyrics(rawArtist);
  const { altTitle, altArtist } = splitDashTitleAndArtist(rawTitle);

  const candTitle = cleanTrackTitleForLyrics(candRawTitle) || candRawTitle.trim();
  const candArtist = cleanArtistForLyrics(String(candidate.artistName || ''));

  const titleSim = Math.max(
    computeTextSimilarity(cleanTitle, candTitle),
    altTitle ? computeTextSimilarity(altTitle, candTitle) : 0
  );
  if (titleSim < 0.54) return { valid: false, score: 0, hasSynced: false };

  const normRawTitle = normalizeForCompare(rawTitle);
  const normRawArtist = normalizeForCompare(rawArtist);
  const normCandArtist = normalizeForCompare(candArtist);

  const artistSim = Math.max(
    computeTextSimilarity(cleanArtist, candArtist),
    altArtist ? computeTextSimilarity(cleanArtistForLyrics(altArtist), candArtist) : 0
  );
  const artistTokens = new Set(tokenize(cleanArtist));
  const candArtistTokens = tokenize(candArtist);
  const sharedArtistToken = candArtistTokens.some((tok) => tok.length >= 3 && artistTokens.has(tok));
  const artistMentioned =
    normCandArtist.length >= 3 &&
    (normRawTitle.includes(normCandArtist) || normRawArtist.includes(normCandArtist));

  const candDur = Number(candidate.duration);
  const hasDur = trackDurationSeconds > 15 && Number.isFinite(candDur) && candDur > 15;
  const isSpeedMod = isSpeedModifiedTrackTitle(rawTitle);

  let durationScore = 0.45;
  let durationTight = false;
  if (hasDur) {
    const diff = Math.abs(candDur - trackDurationSeconds);
    if (isSpeedMod) {
      const ratio = trackDurationSeconds / candDur;
      if (ratio < 0.55 || ratio > 1.75) return { valid: false, score: 0, hasSynced: false };
      durationScore = Math.max(0.15, 1 - Math.abs(ratio - 1) * 0.7);
      durationTight = ratio >= 0.7 && ratio <= 1.45;
    } else {
      if (diff > 38) return { valid: false, score: 0, hasSynced: false };
      durationScore = Math.max(0.15, 1 - diff / 42);
      durationTight = diff <= 20;
    }
  } else if (titleSim < 0.72) {
    return { valid: false, score: 0, hasSynced: false };
  }

  const artistOk =
    artistSim >= 0.3 ||
    sharedArtistToken ||
    artistMentioned ||
    (titleSim >= 0.86 && durationTight);
  if (!artistOk) return { valid: false, score: 0, hasSynced: false };

  const syncedBonus = hasSynced ? 0.14 : 0;
  const effectiveArtist = Math.max(artistSim, artistMentioned ? 0.75 : sharedArtistToken ? 0.58 : 0.32);
  const score = Math.max(
    0,
    titleSim * 0.52 + effectiveArtist * 0.28 + durationScore * 0.2 + syncedBonus - versionPenalty
  );
  return { valid: true, score, hasSynced };
}

/**
 * Tier 1 strict anti-hallucination validator:
 * - Rejects wrong songs, instrumentals, unsynced plain lyrics, version clashes, and mismatched durations.
 * - Supports "Artist - Title" YouTube formatting via `splitDashTitleAndArtist`.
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

  const candRawTitle = String(candidate.trackName || '');
  const versionPenalty = versionCompatibilityPenalty(rawTitle, candRawTitle);

  const cleanTitle = cleanTrackTitleForLyrics(rawTitle) || rawTitle.trim();
  const cleanArtist = cleanArtistForLyrics(rawArtist);
  const { altTitle, altArtist } = splitDashTitleAndArtist(rawTitle);

  const candTitle = cleanTrackTitleForLyrics(candRawTitle) || candRawTitle.trim();
  const candArtist = cleanArtistForLyrics(String(candidate.artistName || ''));

  const titleSim = Math.max(
    computeTextSimilarity(cleanTitle, candTitle),
    altTitle ? computeTextSimilarity(altTitle, candTitle) : 0
  );
  const isSpeedMod = isSpeedModifiedTrackTitle(rawTitle);
  const minTitleSim = isSpeedMod ? 0.72 : 0.62;
  if (titleSim < minTitleSim) return { valid: false, score: 0 };

  const normRawTitle = normalizeForCompare(rawTitle);
  const normCandArtist = normalizeForCompare(candArtist);
  const artistSim = Math.max(
    computeTextSimilarity(cleanArtist, candArtist),
    altArtist ? computeTextSimilarity(cleanArtistForLyrics(altArtist), candArtist) : 0
  );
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
      // If version mismatched (e.g. live vs studio) require tight duration <= 6s
      const maxDiff = versionPenalty >= 0.16 ? 6 : 14;
      if (diff > maxDiff) return { valid: false, score: 0 };
      durationScore = Math.max(0.2, 1 - diff / 16);
    }
  } else if (titleSim < 0.85 || artistSim < 0.65) {
    return { valid: false, score: 0 };
  }

  const score = Math.max(
    0,
    titleSim * 0.5 +
      Math.max(artistSim, artistMentionedInRaw ? 0.78 : 0) * 0.3 +
      durationScore * 0.2 -
      versionPenalty
  );
  return { valid: true, score };
}

async function fetchLrcLibGet(
  trackName: string,
  artistName: string,
  durationSeconds: number
): Promise<LyricsCandidateInput | null> {
  try {
    const params = new URLSearchParams({
      track_name: trackName,
      artist_name: artistName,
    });
    if (durationSeconds > 15) params.set('duration', String(Math.round(durationSeconds)));
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': LYRICS_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return (await res.json()) as LyricsCandidateInput;
  } catch {
    return null;
  }
}

async function fetchLrcLibSearch(query: string): Promise<LyricsCandidateInput[]> {
  try {
    const q = new URLSearchParams({ q: query });
    const res = await fetch(`https://lrclib.net/api/search?${q.toString()}`, {
      headers: { 'User-Agent': LYRICS_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const list = (await res.json()) as LyricsCandidateInput[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function fetchLyrics(
  title: string,
  artist: string,
  durationSeconds: number,
  videoId?: string,
  session?: YTMusicCookieSession | null
): Promise<FetchedLyricsPayload | null> {
  if (!title.trim() || isInstrumentalTrackTitle(title)) {
    return null;
  }

  // Fast path: instant in-memory / disk cache hit keyed by videoId (also works offline!)
  const cached = readCachedLyrics(videoId);
  if (cached) {
    // If cached hit is already synced, return instantaneously; if plain and we now have real duration,
    // allow a fresh attempt only when caller provides a valid duration > 15s and cache had no syncedLrc
    if (cached.syncedLrc || durationSeconds <= 15) {
      return cached;
    }
  }

  const cleanTitle = cleanTrackTitleForLyrics(title) || title.trim();
  const cleanArtist = cleanArtistForLyrics(artist);
  const { altTitle, altArtist } = splitDashTitleAndArtist(title);
  const collectedCandidates: LyricsCandidateInput[] = [];

  try {
    // Tier 1: Run /api/get + primary targeted searches in PARALLEL (eliminates 40s serial stall!)
    const primaryQueries = Array.from(
      new Set(
        [
          `${cleanTitle} ${cleanArtist}`.trim(),
          altTitle && altArtist ? `${altTitle} ${cleanArtistForLyrics(altArtist)}`.trim() : '',
        ].filter((q) => q.length >= 2)
      )
    );

    const parallelTasks: Array<Promise<LyricsCandidateInput[]>> = [];
    if (cleanArtist && !isSpeedModifiedTrackTitle(title)) {
      parallelTasks.push(
        fetchLrcLibGet(cleanTitle, cleanArtist, durationSeconds).then((item) => (item ? [item] : []))
      );
    }
    if (altTitle && altArtist && !isSpeedModifiedTrackTitle(title)) {
      const cleanedAltArtist = cleanArtistForLyrics(altArtist);
      if (cleanedAltArtist && (altTitle !== cleanTitle || cleanedAltArtist !== cleanArtist)) {
        parallelTasks.push(
          fetchLrcLibGet(altTitle, cleanedAltArtist, durationSeconds).then((item) => (item ? [item] : []))
        );
      }
    }
    for (const qStr of primaryQueries) {
      parallelTasks.push(fetchLrcLibSearch(qStr));
    }

    const batchResults = await Promise.all(parallelTasks);
    let bestStrictHit: { candidate: LyricsCandidateInput; score: number } | null = null;

    const pickBetterStrictHit = (
      current: { candidate: LyricsCandidateInput; score: number } | null,
      list: LyricsCandidateInput[]
    ): { candidate: LyricsCandidateInput; score: number } | null => {
      let best = current;
      for (const item of list) {
        collectedCandidates.push(item);
        const check = evaluateLyricsCandidate(title, artist, durationSeconds, item);
        if (check.valid && (!best || check.score > best.score)) {
          best = { candidate: item, score: check.score };
        }
      }
      return best;
    };

    for (const list of batchResults) {
      bestStrictHit = pickBetterStrictHit(bestStrictHit, list);
    }

    // Secondary title-only search ONLY if primary parallel batch did not find a high-confidence strict hit
    if (!bestStrictHit || bestStrictHit.score < 0.78) {
      const fallbackQueries = Array.from(
        new Set([cleanTitle, altTitle || ''].filter((q) => q.length >= 2 && !primaryQueries.includes(q)))
      );
      if (fallbackQueries.length > 0) {
        const secondaryResults = await Promise.all(fallbackQueries.map((qStr) => fetchLrcLibSearch(qStr)));
        for (const list of secondaryResults) {
          bestStrictHit = pickBetterStrictHit(bestStrictHit, list);
        }
      }
    }

    if (bestStrictHit?.candidate.syncedLyrics) {
      const payload: FetchedLyricsPayload = {
        syncedLrc: String(bestStrictHit.candidate.syncedLyrics),
        lrcDurationSeconds: Number.isFinite(Number(bestStrictHit.candidate.duration))
          ? Number(bestStrictHit.candidate.duration)
          : undefined,
        source: 'LRCLIB Synced',
      };
      writeCachedLyrics(videoId, payload);
      return payload;
    }

    // Tier 2: LRCLIB relaxed fuzzy match (looser duration/artist matching; rejects instrumentals)
    let bestRelaxedSynced: { candidate: LyricsCandidateInput; score: number } | null = null;
    let bestRelaxedPlain: { candidate: LyricsCandidateInput; score: number } | null = null;

    for (const item of collectedCandidates) {
      const relaxed = evaluateRelaxedLyricsCandidate(title, artist, durationSeconds, item);
      if (!relaxed.valid) continue;
      if (relaxed.hasSynced && item.syncedLyrics) {
        if (!bestRelaxedSynced || relaxed.score > bestRelaxedSynced.score) {
          bestRelaxedSynced = { candidate: item, score: relaxed.score };
        }
      } else if (item.plainLyrics) {
        if (!bestRelaxedPlain || relaxed.score > bestRelaxedPlain.score) {
          bestRelaxedPlain = { candidate: item, score: relaxed.score };
        }
      }
    }

    if (bestRelaxedSynced?.candidate.syncedLyrics) {
      const payload: FetchedLyricsPayload = {
        syncedLrc: String(bestRelaxedSynced.candidate.syncedLyrics),
        lrcDurationSeconds: Number.isFinite(Number(bestRelaxedSynced.candidate.duration))
          ? Number(bestRelaxedSynced.candidate.duration)
          : undefined,
        source: 'LRCLIB Synced',
      };
      writeCachedLyrics(videoId, payload);
      return payload;
    }

    // Tier 3: YouTube Music native lyrics (returns synced timedLyricsData if available, else plain)
    if (videoId) {
      const ytNative = await fetchYTMusicNativeLyrics(videoId, session);
      if (ytNative) {
        writeCachedLyrics(videoId, ytNative);
        return ytNative;
      }
    }

    // Secondary plain fallback from Tier 2 LRCLIB relaxed match if YT Music has no lyrics tab
    if (bestRelaxedPlain?.candidate.plainLyrics) {
      const payload: FetchedLyricsPayload = {
        plainLyrics: String(bestRelaxedPlain.candidate.plainLyrics).trim(),
        lrcDurationSeconds: Number.isFinite(Number(bestRelaxedPlain.candidate.duration))
          ? Number(bestRelaxedPlain.candidate.duration)
          : undefined,
        source: 'LRCLIB',
      };
      writeCachedLyrics(videoId, payload);
      return payload;
    }
  } catch {
    if (videoId) {
      try {
        const ytNative = await fetchYTMusicNativeLyrics(videoId, session);
        if (ytNative) {
          writeCachedLyrics(videoId, ytNative);
          return ytNative;
        }
      } catch {
        // Offline or network unavailable — fall back to disk cache if available
      }
    }
  }

  return cached;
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
