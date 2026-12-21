import crypto from 'crypto';

export interface YTMusicCookieSession {
  cookies: Record<string, string>;
  updatedAt: number;
  profile?: {
    displayName: string;
    handle?: string;
    avatarURL?: string;
  };
}

export interface InnerTubeProfile {
  clientName: string;
  clientVersion: string;
  clientId: string;
  userAgent: string;
  host: string;
  osName?: string;
  osVersion?: string;
  deviceModel?: string;
}

export const INNERTUBE_PROFILES: Record<string, InnerTubeProfile> = {
  webRemix: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20250317.01.00',
    clientId: '67',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    host: 'https://music.youtube.com',
  },
  visionOS01: {
    clientName: 'VISIONOS',
    clientVersion: '0.1',
    clientId: '101',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    host: 'https://www.youtube.com',
    osName: 'visionOS',
    osVersion: '1.0',
    deviceModel: 'RealityDevice14,1',
  },
  visionOS102: {
    clientName: 'VISIONOS',
    clientVersion: '1.02',
    clientId: '101',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    host: 'https://www.youtube.com',
    osName: 'visionOS',
    osVersion: '1.2',
    deviceModel: 'RealityDevice14,1',
  },
  iosProducer: {
    clientName: 'IOS_PRODUCER',
    clientVersion: '0.10',
    clientId: '71',
    userAgent: 'com.google.ios.youtubeproducer/0.10 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X)',
    host: 'https://www.youtube.com',
    osName: 'iOS',
    osVersion: '17.5.1',
    deviceModel: 'iPhone16,2',
  },
};

export const ALLOWED_YTMUSIC_COOKIES = new Set<string>([
  'SAPISID',
  '__Secure-3PAPISID',
  '__Secure-1PAPISID',
  'SID',
  'HSID',
  'SSID',
  'APISID',
  '__Secure-1PSID',
  '__Secure-3PSID',
  '__Secure-1PSIDTS',
  '__Secure-3PSIDTS',
  'LOGIN_INFO',
  'PREF',
  'VISITOR_INFO1_LIVE',
  'YSC',
  'SOCS',
]);

export function filterAllowedYTMusicCookies(cookies: Record<string, string>): Record<string, string> {
  const filtered: Record<string, string> = {};
  for (const [key, value] of Object.entries(cookies)) {
    if (
      ALLOWED_YTMUSIC_COOKIES.has(key) &&
      typeof value === 'string' &&
      value.length > 0 &&
      !/[\r\n;]/.test(value)
    ) {
      filtered[key] = value;
    }
  }
  return filtered;
}

export function buildAllowedCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(filterAllowedYTMusicCookies(cookies))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export function createSAPISIDHash(
  sapisid: string,
  origin = 'https://music.youtube.com',
  timestamp = Math.floor(Date.now() / 1000)
): string {
  const digest = crypto.createHash('sha1').update(`${timestamp} ${sapisid} ${origin}`).digest('hex');
  return `SAPISIDHASH ${timestamp}_${digest}`;
}

export function extractVisitorData(raw: string): string | null {
  const patterns = [
    /"VISITOR_DATA"\s*:\s*"([^"]+)"/,
    /"visitorData"\s*:\s*"([^"]+)"/,
    /\["(Cg[A-Za-z0-9_%-]{18,})"/,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

let cachedVisitorData: { value: string; fetchedAt: number } | null = null;

export async function getVisitorData(forceRefresh = false): Promise<string | undefined> {
  if (!forceRefresh && cachedVisitorData && Date.now() - cachedVisitorData.fetchedAt < 30 * 60_000) {
    return cachedVisitorData.value;
  }
  const urls = [
    'https://music.youtube.com/sw.js_data',
    'https://www.youtube.com/watch?v=5F28ye50-Kc&hl=en',
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': INNERTUBE_PROFILES.webRemix.userAgent, 'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8' },
      });
      if (!res.ok) continue;
      const text = await res.text();
      const extracted = extractVisitorData(text);
      if (extracted) {
        cachedVisitorData = { value: extracted, fetchedAt: Date.now() };
        return extracted;
      }
    } catch {
      // Try next endpoint
    }
  }
  return cachedVisitorData?.value;
}

export async function innerTubePost(
  endpoint: string,
  body: Record<string, unknown>,
  profile: InnerTubeProfile = INNERTUBE_PROFILES.webRemix,
  session?: YTMusicCookieSession | null,
  forceVisitorRefresh = false
): Promise<Record<string, unknown>> {
  const visitorData = await getVisitorData(forceVisitorRefresh);
  const clientCtx: Record<string, unknown> = {
    clientName: profile.clientName,
    clientVersion: profile.clientVersion,
    hl: 'id',
    gl: 'ID',
  };
  if (visitorData) clientCtx.visitorData = visitorData;
  if (profile.osName) clientCtx.osName = profile.osName;
  if (profile.osVersion) clientCtx.osVersion = profile.osVersion;
  if (profile.deviceModel) clientCtx.deviceModel = profile.deviceModel;

  const payload = {
    ...body,
    context: {
      client: clientCtx,
    },
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': profile.userAgent,
    'X-YouTube-Client-Name': profile.clientId,
    'X-YouTube-Client-Version': profile.clientVersion,
    Origin: profile.host,
    Referer: `${profile.host}/`,
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
  };
  if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData;

  // Only attach browser Cookie + SAPISIDHASH auth headers to WEB InnerTube clients;
  // native Apple/Android clients reject web SAPISIDHASH auth with HTTP 400.
  if (session?.cookies && profile.clientName.startsWith('WEB')) {
    const allowedCookies = filterAllowedYTMusicCookies(session.cookies);
    const sapisid =
      allowedCookies.SAPISID ||
      allowedCookies['__Secure-3PAPISID'] ||
      allowedCookies['__Secure-1PAPISID'];
    if (sapisid) {
      headers.Authorization = createSAPISIDHash(sapisid, profile.host);
      headers['X-Origin'] = profile.host;
      headers['X-Goog-AuthUser'] = '0';
      const cookieHeader = buildAllowedCookieHeader(allowedCookies);
      if (cookieHeader) {
        headers.Cookie = cookieHeader;
      }
    }
  }

  const res = await fetch(`${profile.host}/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`InnerTube ${endpoint} HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

// MARK: - InnerTube Parsers (Ported 1:1 from Aurora iOS)

export function parsePlayCountEstimate(raw: string): number | undefined {
  const lower = raw.toLowerCase();
  const hasMetricUnit = /(pemutaran|plays?|views?|ditonton|x diputar)/i.test(lower);
  if (!hasMetricUnit) return undefined;

  const m = lower.match(/(\d+(?:[.,]\d+)?)\s*(rb|jt|m|b|k)?\s*(?:pemutaran|plays?|views?|ditonton)/i);
  if (!m) return undefined;
  let numStr = m[1];
  const suffix = (m[2] || '').toLowerCase();

  if (suffix) {
    numStr = numStr.replace(',', '.');
    const base = parseFloat(numStr);
    if (!Number.isFinite(base)) return undefined;
    if (suffix === 'b') return Math.round(base * 1_000_000_000);
    if (suffix === 'm') {
      // Indonesian "M" = Miliar (1B), English "M" = Million (1M)
      const isIndo = lower.includes('pemutaran') || lower.includes('ditonton');
      return Math.round(base * (isIndo ? 1_000_000_000 : 1_000_000));
    }
    if (suffix === 'jt') return Math.round(base * 1_000_000);
    if (suffix === 'rb' || suffix === 'k') return Math.round(base * 1_000);
    return Math.round(base);
  }
  const plain = parseInt(numStr.replace(/[.,]/g, ''), 10);
  return Number.isFinite(plain) ? plain : undefined;
}

export function parseDurationText(text: string): number {
  const parts = text.trim().split(':').map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function runsText(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => r?.text ?? '').join('');
  }
  return obj.simpleText ?? '';
}

function bestThumbnail(renderer: any): string | undefined {
  const thumbs =
    renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    renderer?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    renderer?.thumbnail?.thumbnails ||
    [];
  if (!Array.isArray(thumbs) || thumbs.length === 0) return undefined;
  return thumbs[thumbs.length - 1]?.url;
}

function parseResponsiveTrack(item: any): any | null {
  const videoId =
    item?.playlistItemData?.videoId ||
    item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId || typeof videoId !== 'string') return null;

  const cols = item?.flexColumns || [];
  const title = runsText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text).trim();
  if (!title) return null;

  const subRuns = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const subParts = subRuns
    .map((r: any) => (r?.text ?? '').trim())
    .filter((s: string) => s && s !== '•' && s !== '·' && s !== 'Lagu' && s !== 'Song' && s !== 'Video');

  let artist = 'YouTube Music';
  let durationSeconds = 0;
  let playCountEstimate: number | undefined;

  for (const part of subParts) {
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(part)) {
      durationSeconds = parseDurationText(part);
    } else if (parsePlayCountEstimate(part) !== undefined) {
      playCountEstimate = parsePlayCountEstimate(part);
    } else if (artist === 'YouTube Music') {
      artist = part;
    }
  }

  const fixedCols = item?.fixedColumns || [];
  if (durationSeconds === 0 && fixedCols.length > 0) {
    const fixedText = runsText(fixedCols[0]?.musicResponsiveListItemFixedColumnRenderer?.text);
    if (/^\d{1,2}:\d{2}/.test(fixedText)) {
      durationSeconds = parseDurationText(fixedText);
    }
  }

  return {
    id: videoId,
    title,
    artist,
    durationSeconds,
    thumbnailURL: bestThumbnail(item),
    playCountEstimate,
    playlistId:
      item?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.playlistId,
  };
}

function parseTwoRowItem(item: any): { track?: any; collection?: any } {
  const title = runsText(item?.title).trim();
  const subtitle = runsText(item?.subtitle).trim();
  const thumb = bestThumbnail(item);
  const nav = item?.navigationEndpoint;
  const watch = nav?.watchEndpoint;
  const browse = nav?.browseEndpoint;

  if (watch?.videoId) {
    return {
      track: {
        id: watch.videoId,
        title: title || 'Tanpa Judul',
        artist: subtitle.split('•')[0]?.trim() || 'YouTube Music',
        durationSeconds: 0,
        thumbnailURL: thumb,
        playlistId: watch.playlistId,
        playCountEstimate: parsePlayCountEstimate(subtitle),
      },
    };
  }
  if (browse?.browseId && title) {
    const bid: string = browse.browseId;
    const kind = bid.startsWith('UC')
      ? 'artist'
      : bid.startsWith('MPRE')
        ? 'album'
        : bid === 'VLLM'
          ? 'likedSongs'
          : 'playlist';
    return {
      collection: {
        id: bid,
        title,
        subtitle,
        thumbnailURL: thumb,
        kind,
        browseId: bid,
      },
    };
  }
  return {};
}

export async function fetchHomeShelves(session?: YTMusicCookieSession | null) {
  const json: any = await innerTubePost('browse', { browseId: 'FEmusic_home' }, INNERTUBE_PROFILES.webRemix, session);
  const tabs = json?.contents?.singleColumnBrowseResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const shelves: any[] = [];

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const carousel = sec?.musicCarouselShelfRenderer;
    const listShelf = sec?.musicShelfRenderer;
    const header =
      carousel?.header?.musicCarouselShelfBasicHeaderRenderer ||
      listShelf?.title;
    const title = runsText(header?.title || listShelf?.title).trim();
    const subtitle = runsText(header?.strapline).trim() || undefined;
    const contents = carousel?.contents || listShelf?.contents || [];

    const tracks: any[] = [];
    const collections: any[] = [];
    for (const c of contents) {
      if (c?.musicResponsiveListItemRenderer) {
        const t = parseResponsiveTrack(c.musicResponsiveListItemRenderer);
        if (t) tracks.push(t);
      } else if (c?.musicTwoRowItemRenderer) {
        const parsed = parseTwoRowItem(c.musicTwoRowItemRenderer);
        if (parsed.track) tracks.push(parsed.track);
        if (parsed.collection) collections.push(parsed.collection);
      }
    }
    if (tracks.length > 0 || collections.length > 0) {
      const lower = title.toLowerCase();
      const isQuickPicks = lower.includes('pilihan cepat') || lower.includes('quick picks');
      shelves.push({
        id: `shelf_${i}_${title}`,
        title: title || 'Rekomendasi',
        subtitle,
        layout: isQuickPicks ? 'quickPicksTracks' : 'horizontalCards',
        tracks,
        collections,
      });
    }
  }
  return shelves;
}

const FILTER_PARAMS: Record<string, string> = {
  songs: 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV',
  albums: 'EgWKAQIYAWoMEAMQBBAJEAoQBRAV',
  artists: 'EgWKAQIgAWoMEAMQBBAJEAoQBRAV',
  playlists: 'EgeKAQQoAEABagwQAxAEEAkQChAFEBU=',
};

export async function searchYTMusic(
  query: string,
  filter: string = 'songs',
  session?: YTMusicCookieSession | null
) {
  const body: Record<string, unknown> = { query };
  if (FILTER_PARAMS[filter]) body.params = FILTER_PARAMS[filter];
  const json: any = await innerTubePost('search', body, INNERTUBE_PROFILES.webRemix, session);
  const tabs = json?.contents?.tabbedSearchResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  const tracks: any[] = [];
  const collections: any[] = [];
  const seenTrack = new Set<string>();
  const seenCol = new Set<string>();

  for (const sec of sections) {
    const shelf = sec?.musicShelfRenderer;
    const cardShelf = sec?.musicCardShelfRenderer;
    if (cardShelf) {
      const vid = cardShelf?.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
      if (vid && !seenTrack.has(vid)) {
        seenTrack.add(vid);
        tracks.push({
          id: vid,
          title: runsText(cardShelf.title),
          artist: runsText(cardShelf.subtitle).split('•')[1]?.trim() || runsText(cardShelf.subtitle) || 'YouTube Music',
          durationSeconds: 0,
          thumbnailURL: bestThumbnail(cardShelf),
        });
      }
    }
    for (const c of shelf?.contents || []) {
      const item = c?.musicResponsiveListItemRenderer;
      if (!item) continue;
      const track = parseResponsiveTrack(item);
      if (track) {
        if (!seenTrack.has(track.id)) {
          seenTrack.add(track.id);
          tracks.push(track);
        }
        continue;
      }
      const browseId = item?.navigationEndpoint?.browseEndpoint?.browseId;
      if (browseId && !seenCol.has(browseId)) {
        seenCol.add(browseId);
        const title = runsText(item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text);
        const subtitle = runsText(item?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text);
        if (title) {
          collections.push({
            id: browseId,
            title,
            subtitle,
            thumbnailURL: bestThumbnail(item),
            kind: browseId.startsWith('UC') ? 'artist' : browseId.startsWith('MPRE') ? 'album' : 'playlist',
            browseId,
          });
        }
      }
    }
  }
  return { tracks, collections };
}

export async function fetchNextUpTracks(
  videoId: string,
  playlistId?: string,
  session?: YTMusicCookieSession | null
): Promise<{ upNext: any[]; lyricsBrowseId?: string }> {
  const body: Record<string, unknown> = {
    videoId,
    isAudioOnly: true,
    playlistId: playlistId || `RDAMVM${videoId}`,
  };
  const json: any = await innerTubePost('next', body, INNERTUBE_PROFILES.webRemix, session);
  const tabs =
    json?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];

  const upNext: any[] = [];
  let lyricsBrowseId: string | undefined;

  for (const t of tabs) {
    const tab = t?.tabRenderer;
    const title = (tab?.title || '').toLowerCase();
    const endpointBrowseId = tab?.endpoint?.browseEndpoint?.browseId;
    if (
      (typeof endpointBrowseId === 'string' && endpointBrowseId.startsWith('MPLYt')) ||
      title.includes('lirik') ||
      title.includes('lyric')
    ) {
      if (typeof endpointBrowseId === 'string' && endpointBrowseId.length > 0) {
        lyricsBrowseId = endpointBrowseId;
      }
    }
    const items =
      tab?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || [];
    for (const entry of items) {
      const r =
        entry?.playlistPanelVideoRenderer ||
        entry?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
      if (!r?.videoId) continue;
      const longText = runsText(r.longBylineText);
      const shortText = runsText(r.shortBylineText);
      upNext.push({
        id: r.videoId,
        title: runsText(r.title) || 'Tanpa Judul',
        artist: shortText.split('•')[0]?.trim() || longText.split('•')[0]?.trim() || 'YouTube Music',
        durationSeconds: parseDurationText(runsText(r.lengthText)),
        thumbnailURL: bestThumbnail(r),
        playCountEstimate: parsePlayCountEstimate(longText),
      });
    }
  }
  return { upNext, lyricsBrowseId };
}

export async function fetchHistory(session?: YTMusicCookieSession | null): Promise<any[]> {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) return [];
  const json: any = await innerTubePost('browse', { browseId: 'FEmusic_history' }, INNERTUBE_PROFILES.webRemix, session);
  const tabs = json?.contents?.singleColumnBrowseResultsRenderer?.tabs || [];
  const sections = tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const tracks: any[] = [];
  const seen = new Set<string>();
  for (const sec of sections) {
    for (const c of sec?.musicShelfRenderer?.contents || []) {
      const t = parseResponsiveTrack(c?.musicResponsiveListItemRenderer);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        tracks.push(t);
      }
    }
  }
  return tracks;
}

export async function fetchCollectionDetail(browseId: string, itemFallback: any, session?: YTMusicCookieSession | null) {
  const json: any = await innerTubePost('browse', { browseId }, INNERTUBE_PROFILES.webRemix, session);
  const tracks: any[] = [];
  const seen = new Set<string>();

  function walk(node: any) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (node.musicResponsiveListItemRenderer) {
      const t = parseResponsiveTrack(node.musicResponsiveListItemRenderer);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        tracks.push(t);
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }
  walk(json?.contents);
  return {
    item: itemFallback,
    tracks,
  };
}

export async function fetchLikedSongs(session?: YTMusicCookieSession | null) {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) return [];
  const detail = await fetchCollectionDetail('VLLM', { id: 'VLLM', title: 'Disukai', subtitle: '', kind: 'likedSongs', browseId: 'VLLM' }, session);
  return detail.tracks;
}

export const AURORA_SYNC_VAULT_TITLE = 'Aurora Sync Vault';

export async function fetchLibraryCollections(browseId: 'FEmusic_liked_playlists' | 'FEmusic_liked_albums', session?: YTMusicCookieSession | null) {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) return [];
  const json: any = await innerTubePost('browse', { browseId }, INNERTUBE_PROFILES.webRemix, session);
  const cols: any[] = [];
  const seen = new Set<string>();
  function walk(node: any) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (node.musicTwoRowItemRenderer) {
      const parsed = parseTwoRowItem(node.musicTwoRowItemRenderer);
      if (
        parsed.collection &&
        parsed.collection.title?.trim() !== AURORA_SYNC_VAULT_TITLE &&
        !seen.has(parsed.collection.id)
      ) {
        seen.add(parsed.collection.id);
        cols.push(parsed.collection);
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }
  walk(json?.contents);
  return cols;
}

function findSyncVaultBrowseIdInTree(root: any): string | null {
  let found: string | null = null;
  function walk(node: any) {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (node.musicTwoRowItemRenderer) {
      const parsed = parseTwoRowItem(node.musicTwoRowItemRenderer);
      if (parsed.collection?.title?.trim() === AURORA_SYNC_VAULT_TITLE) {
        found = parsed.collection.browseId;
        return;
      }
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }
  walk(root);
  return found;
}

function extractSyncBlobFromTree(root: any): string | null {
  let bestV2: string | null = null;
  let bestV1: string | null = null;
  function consider(candidate: string) {
    if (candidate.includes('AURORA_SYNC_V2:')) {
      if (!bestV2 || candidate.length > bestV2.length) {
        bestV2 = candidate;
      }
      return;
    }
    if (candidate.includes('AURORA_SYNC_V1:')) {
      if (!bestV1 || candidate.length > bestV1.length) {
        bestV1 = candidate;
      }
    }
  }
  function walk(node: any) {
    if (!node) return;
    if (typeof node === 'string') {
      consider(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (typeof node === 'object') {
      const text = runsText(node);
      if (text) consider(text);
      for (const val of Object.values(node)) {
        walk(val);
      }
    }
  }
  walk(root);
  return bestV2 ?? bestV1;
}

export async function readAuroraSyncVault(
  session?: YTMusicCookieSession | null
): Promise<{ playlistId?: string; rawBlob?: string }> {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) {
    return {};
  }
  try {
    const libJson: any = await innerTubePost(
      'browse',
      { browseId: 'FEmusic_liked_playlists' },
      INNERTUBE_PROFILES.webRemix,
      session
    );
    const browseId = findSyncVaultBrowseIdInTree(libJson?.contents);
    if (!browseId) return {};
    const playlistId = browseId.startsWith('VL') ? browseId.slice(2) : browseId;
    const detailJson: any = await innerTubePost(
      'browse',
      { browseId: browseId.startsWith('VL') ? browseId : `VL${browseId}` },
      INNERTUBE_PROFILES.webRemix,
      session
    );
    const rawBlob = extractSyncBlobFromTree(detailJson);
    return { playlistId, rawBlob: rawBlob ?? undefined };
  } catch {
    return {};
  }
}

export async function writeAuroraSyncVault(
  encodedBlob: string,
  knownPlaylistId?: string,
  session?: YTMusicCookieSession | null
): Promise<{ ok: boolean; playlistId?: string }> {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) {
    return { ok: false };
  }
  try {
    let playlistId = knownPlaylistId;
    if (!playlistId) {
      const existing = await readAuroraSyncVault(session);
      playlistId = existing.playlistId;
    }
    if (!playlistId) {
      const created: any = await innerTubePost(
        'playlist/create',
        {
          title: AURORA_SYNC_VAULT_TITLE,
          description: encodedBlob,
          privacyStatus: 'PRIVATE',
        },
        INNERTUBE_PROFILES.webRemix,
        session
      );
      const newId = created?.playlistId;
      if (typeof newId === 'string' && newId.length > 0) {
        return { ok: true, playlistId: newId };
      }
      return { ok: false };
    }

    await innerTubePost(
      'browse/edit_playlist',
      {
        playlistId,
        actions: [
          {
            action: 'ACTION_SET_PLAYLIST_DESCRIPTION',
            playlistDescription: encodedBlob,
          },
        ],
      },
      INNERTUBE_PROFILES.webRemix,
      session
    );
    return { ok: true, playlistId };
  } catch {
    return { ok: false };
  }
}

export async function setLikeStatus(videoId: string, like: boolean, session?: YTMusicCookieSession | null) {
  if (!session?.cookies?.SAPISID && !session?.cookies?.['__Secure-3PAPISID']) return false;
  const endpoint = like ? 'like/like' : 'like/removelike';
  await innerTubePost(endpoint, { target: { videoId } }, INNERTUBE_PROFILES.webRemix, session);
  return true;
}

const YT_NO_LYRICS_PATTERNS = [
  /^lyrics?\s+(not\s+available|unavailable)/i,
  /^lirik\s+tidak\s+tersedia/i,
  /^no\s+lyrics/i,
];

function formatMsToLrcTag(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSecs = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  const centis = Math.floor((clamped % 1000) / 10);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

/**
 * Pure extractor for YouTube Music InnerTube `browse` (`MPLYt...`) responses.
 * Preserves `cueRange.startTimeMilliseconds` from `timedLyricsData` as genuine `[mm:ss.xx]` LRC lines
 * when available, or extracts clean plain lyrics text from `musicDescriptionShelfRenderer`.
 */
export function extractYTMusicLyricsFromBrowse(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null;

  let foundPlain: string | null = null;
  const timedSyncedLines: Array<{ timeMs: number; text: string }> = [];
  const timedPlainLines: string[] = [];
  let capturedTimedLyrics = false;

  function walk(node: any): void {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node.musicDescriptionShelfRenderer?.description) {
      const text = runsText(node.musicDescriptionShelfRenderer.description).trim();
      if (text && (!foundPlain || text.length > foundPlain.length)) {
        foundPlain = text;
      }
    }
    if (typeof node.lyricsData?.lyrics === 'string' && node.lyricsData.lyrics.trim()) {
      const text = node.lyricsData.lyrics.trim();
      if (!foundPlain || text.length > foundPlain.length) {
        foundPlain = text;
      }
    }
    if (!capturedTimedLyrics && Array.isArray(node.timedLyricsData)) {
      let localCount = 0;
      for (const entry of node.timedLyricsData) {
        if (typeof entry?.lyricLine === 'string' && entry.lyricLine.trim()) {
          const cleanLine = entry.lyricLine.trim();
          timedPlainLines.push(cleanLine);
          localCount++;
          const startRaw = entry?.cueRange?.startTimeMilliseconds;
          const hasValidStart =
            typeof startRaw === 'number' ||
            (typeof startRaw === 'string' && startRaw.trim().length > 0);
          if (hasValidStart) {
            const startMs = typeof startRaw === 'number' ? startRaw : Number(startRaw.trim());
            if (Number.isFinite(startMs) && startMs >= 0) {
              timedSyncedLines.push({ timeMs: startMs, text: cleanLine });
            }
          }
        }
      }
      if (localCount > 0) {
        capturedTimedLyrics = true;
      }
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }

  walk(json);

  // Prefer genuine synced timedLyricsData with cueRange.startTimeMilliseconds!
  if (timedSyncedLines.length >= 4) {
    const cleanedTimed = timedSyncedLines
      .filter((item) => !/^source:\s*/i.test(item.text) && !/^sumber:\s*/i.test(item.text))
      .sort((a, b) => a.timeMs - b.timeMs);
    if (cleanedTimed.length >= 4) {
      const plainCheck = cleanedTimed.map((i) => i.text).join('\n');
      if (plainCheck.length >= 24 && !YT_NO_LYRICS_PATTERNS.some((re) => re.test(plainCheck))) {
        return cleanedTimed.map((i) => `${formatMsToLrcTag(i.timeMs)}${i.text}`).join('\n');
      }
    }
  }

  const candidate = foundPlain || (timedPlainLines.length >= 4 ? timedPlainLines.join('\n') : '');
  if (!candidate) return null;

  const cleanedLines = candidate
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^source:\s*/i.test(l) && !/^sumber:\s*/i.test(l));

  if (cleanedLines.length < 4) return null;
  const joined = cleanedLines.join('\n');
  if (joined.length < 30 || YT_NO_LYRICS_PATTERNS.some((re) => re.test(joined))) {
    return null;
  }
  return joined;
}

export function extractYTMusicLyricsPayloadFromBrowse(
  json: unknown
): { syncedLrc?: string; plainLyrics?: string; source: string } | null {
  const extracted = extractYTMusicLyricsFromBrowse(json);
  if (!extracted) return null;
  const syncedMatches = extracted.match(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g);
  if (syncedMatches && syncedMatches.length >= 4) {
    return {
      syncedLrc: extracted,
      source: 'YT Music Synced',
    };
  }
  return {
    plainLyrics: extracted,
    source: 'Lirik YT Music',
  };
}

/**
 * Fetches native YouTube Music lyrics (synced timedLyricsData when available, else plain)
 * via InnerTube `next` -> `browse` (`MPLYt...`).
 */
export async function fetchYTMusicNativeLyrics(
  videoId: string,
  session?: YTMusicCookieSession | null
): Promise<{ syncedLrc?: string; plainLyrics?: string; source: string } | null> {
  const cleanId = String(videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(cleanId)) return null;
  try {
    const nextRes = await fetchNextUpTracks(cleanId, undefined, session);
    const browseId = nextRes.lyricsBrowseId;
    if (!browseId) return null;
    const browseJson = await innerTubePost(
      'browse',
      { browseId },
      INNERTUBE_PROFILES.webRemix,
      session
    );
    return extractYTMusicLyricsPayloadFromBrowse(browseJson);
  } catch {
    return null;
  }
}

/**
 * Fetches native YouTube Music plain/synced lyrics text via InnerTube `next` -> `browse` (`MPLYt...`).
 */
export async function fetchYTMusicPlainLyrics(
  videoId: string,
  session?: YTMusicCookieSession | null
): Promise<string | null> {
  const res = await fetchYTMusicNativeLyrics(videoId, session);
  return res?.syncedLrc ?? res?.plainLyrics ?? null;
}
