import type { LocalPlaylist, Track, TrackPlayStat } from '../types/music';

export const AURORA_SYNC_PREFIX = 'AURORA_SYNC_V1:';
const MAX_VAULT_DESCRIPTION_CHARS = 4600;
const SAFE_TRACK_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const SAFE_PLAYLIST_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);

export interface CloudTrackCompact {
  id: string;
  t: string; // title
  a: string; // artist
  th?: string; // thumbnailURL
  d?: number; // durationSeconds
}

export interface CloudStatCompact extends CloudTrackCompact {
  c: number; // playCount
  s: number; // totalSeconds
  lp: number; // lastPlayedAt
}

export interface CloudPlaylistCompact {
  id: string;
  title: string;
  createdAt: number;
  tracks: CloudTrackCompact[];
}

export interface AuroraCloudSyncV1 {
  v: 1;
  updatedAt: number;
  activeDayKeys: string[]; // YYYY-MM-DD sorted unique
  totalSeconds: number;
  topTracks: CloudStatCompact[];
  playlists: CloudPlaylistCompact[];
}

export interface LocalSyncableState {
  activeDayKeys: string[];
  totalSeconds: number;
  statsById: Record<string, TrackPlayStat>;
  localPlaylists: LocalPlaylist[];
}

export interface PlaylistDeletionTombstones {
  deletedPlaylistIds: ReadonlySet<string>;
  removedPlaylistTracks: ReadonlyMap<string, ReadonlySet<string>>;
}

export function applyPlaylistDeletionTombstones(
  remote: AuroraCloudSyncV1,
  tombstones?: PlaylistDeletionTombstones
): AuroraCloudSyncV1 {
  if (
    !tombstones ||
    (tombstones.deletedPlaylistIds.size === 0 && tombstones.removedPlaylistTracks.size === 0)
  ) {
    return remote;
  }

  const filteredPlaylists: CloudPlaylistCompact[] = [];
  for (const rpl of remote.playlists) {
    if (!rpl || typeof rpl !== 'object' || typeof rpl.id !== 'string') continue;
    const plId = rpl.id.trim();
    if (tombstones.deletedPlaylistIds.has(plId)) continue;
    const removedTrackIds = tombstones.removedPlaylistTracks.get(plId);
    if (!removedTrackIds || removedTrackIds.size === 0) {
      filteredPlaylists.push(rpl);
    } else {
      filteredPlaylists.push({
        ...rpl,
        tracks: (Array.isArray(rpl.tracks) ? rpl.tracks : []).filter(
          (t) => !t || typeof t.id !== 'string' || !removedTrackIds.has(t.id.trim())
        ),
      });
    }
  }

  return {
    ...remote,
    playlists: filteredPlaylists,
  };
}

function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const normalized = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = normalized.length % 4;
  const padded = padLen === 0 ? normalized : normalized + '='.repeat(4 - padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function isValidDayKey(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

function sanitizeSafeHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://') || trimmed.length > 260) return undefined;
  return trimmed;
}

function sanitizeSafeTrackId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!SAFE_TRACK_ID_RE.test(trimmed) || FORBIDDEN_KEYS.has(trimmed)) return null;
  return trimmed;
}

function safeFiniteNonNeg(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function prevDayKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function computeStreakFromDayKeys(dayKeys: string[], today: string): number {
  const validSet = new Set(dayKeys.filter(isValidDayKey));
  if (validSet.size === 0) return 0;

  let cursor = validSet.has(today) ? today : prevDayKey(today);
  if (!validSet.has(cursor)) return 0;

  let streak = 0;
  while (validSet.has(cursor) && streak < 3650) {
    streak++;
    cursor = prevDayKey(cursor);
  }
  return streak;
}

function compactTrack(track: Track, keepThumb = true): CloudTrackCompact {
  return {
    id: track.id,
    t: String(track.title || '').slice(0, 72),
    a: String(track.artist || '').slice(0, 48),
    th: keepThumb ? sanitizeSafeHttpsUrl(track.thumbnailURL)?.slice(0, 178) : undefined,
    d: Number.isFinite(track.durationSeconds) && track.durationSeconds > 0 ? Math.round(track.durationSeconds) : undefined,
  };
}

function expandTrack(c: unknown): Track | null {
  if (!c || typeof c !== 'object') return null;
  const obj = c as Record<string, unknown>;
  const id = sanitizeSafeTrackId(obj.id);
  if (!id) return null;
  const title = typeof obj.t === 'string' && obj.t.trim() ? obj.t.trim().slice(0, 140) : 'Tanpa Judul';
  const artist = typeof obj.a === 'string' && obj.a.trim() ? obj.a.trim().slice(0, 100) : 'YouTube Music';
  return {
    id,
    title,
    artist,
    thumbnailURL: sanitizeSafeHttpsUrl(obj.th),
    durationSeconds: safeFiniteNonNeg(obj.d, 0),
  };
}

export function buildCloudSyncPayload(local: LocalSyncableState): AuroraCloudSyncV1 {
  const uniqueDays = Array.from(new Set(local.activeDayKeys.filter(isValidDayKey)))
    .sort()
    .slice(-180);

  const topTracks: CloudStatCompact[] = Object.values(local.statsById)
    .filter((st) => st?.track && sanitizeSafeTrackId(st.track.id) !== null)
    .sort((a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds)
    .slice(0, 28)
    .map((st) => ({
      ...compactTrack(st.track, true),
      c: Math.max(1, Math.round(safeFiniteNonNeg(st.playCount, 1))),
      s: Math.round(safeFiniteNonNeg(st.totalSeconds, 0)),
      lp: Math.round(safeFiniteNonNeg(st.lastPlayedAt, Date.now())),
    }));

  const playlists: CloudPlaylistCompact[] = local.localPlaylists.slice(0, 10).map((pl) => ({
    id: String(pl.id || '').slice(0, 64),
    title: String(pl.title || 'Playlist Aurora').slice(0, 48),
    createdAt: Math.round(safeFiniteNonNeg(pl.createdAt, Date.now())),
    tracks: (Array.isArray(pl.tracks) ? pl.tracks : [])
      .filter((t) => sanitizeSafeTrackId(t?.id) !== null)
      .slice(0, 24)
      .map((t) => compactTrack(t, true)),
  }));

  return {
    v: 1,
    updatedAt: Date.now(),
    activeDayKeys: uniqueDays,
    totalSeconds: Math.round(safeFiniteNonNeg(local.totalSeconds, 0)),
    topTracks,
    playlists,
  };
}

/**
 * Iteratively compacts payload across tiers so the encoded description ALWAYS fits
 * safely below YouTube Music's 5,000-char playlist description limit.
 */
export function encodeCloudSyncBlob(payload: AuroraCloudSyncV1): string {
  const tiers: Array<{ days: number; tracks: number; playlists: number; plTracks: number; keepThumbs: boolean }> = [
    { days: 180, tracks: 28, playlists: 10, plTracks: 24, keepThumbs: true },
    { days: 180, tracks: 16, playlists: 6, plTracks: 10, keepThumbs: true },
    { days: 120, tracks: 12, playlists: 4, plTracks: 8, keepThumbs: false },
    { days: 90, tracks: 8, playlists: 3, plTracks: 5, keepThumbs: false },
    { days: 60, tracks: 5, playlists: 1, plTracks: 4, keepThumbs: false },
    { days: 45, tracks: 3, playlists: 0, plTracks: 0, keepThumbs: false },
  ];

  let lastEncoded = '';
  for (const tier of tiers) {
    const candidate: AuroraCloudSyncV1 = {
      v: 1,
      updatedAt: payload.updatedAt,
      activeDayKeys: payload.activeDayKeys.slice(-tier.days),
      totalSeconds: payload.totalSeconds,
      topTracks: payload.topTracks.slice(0, tier.tracks).map((st) => ({
        ...st,
        th: tier.keepThumbs ? st.th : undefined,
      })),
      playlists: payload.playlists.slice(0, tier.playlists).map((pl) => ({
        ...pl,
        tracks: pl.tracks.slice(0, tier.plTracks).map((t) => ({
          ...t,
          th: tier.keepThumbs ? t.th : undefined,
        })),
      })),
    };
    const encoded = AURORA_SYNC_PREFIX + toBase64Utf8(JSON.stringify(candidate));
    lastEncoded = encoded;
    if (encoded.length <= MAX_VAULT_DESCRIPTION_CHARS) {
      return encoded;
    }
  }
  return lastEncoded;
}

export function decodeCloudSyncBlob(rawDescription: string): AuroraCloudSyncV1 | null {
  if (!rawDescription || typeof rawDescription !== 'string') return null;
  const idx = rawDescription.indexOf(AURORA_SYNC_PREFIX);
  if (idx < 0) return null;
  // Tolerate line-wrapped Base64 (e.g., 76-char wrapping or YouTube description formatting)
  const remainder = rawDescription.slice(idx + AURORA_SYNC_PREFIX.length);
  const b64Match = remainder.match(/^[A-Za-z0-9+/=_\-\s]+/);
  const b64Part = (b64Match ? b64Match[0] : '').replace(/\s+/g, '');
  if (!b64Part) return null;

  try {
    const parsed = JSON.parse(fromBase64Utf8(b64Part)) as Partial<AuroraCloudSyncV1>;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
    return {
      v: 1,
      updatedAt: safeFiniteNonNeg(parsed.updatedAt, 0),
      activeDayKeys: Array.isArray(parsed.activeDayKeys)
        ? parsed.activeDayKeys.filter((k): k is string => typeof k === 'string' && isValidDayKey(k))
        : [],
      totalSeconds: safeFiniteNonNeg(parsed.totalSeconds, 0),
      topTracks: Array.isArray(parsed.topTracks) ? parsed.topTracks : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
    };
  } catch {
    return null;
  }
}

/**
 * Conflict-free deterministic merge across Windows, iOS, and Android.
 * Validates all untrusted remote fields and prevents prototype pollution.
 */
export function mergeCloudSyncState(
  local: LocalSyncableState,
  remote: AuroraCloudSyncV1,
  tombstones?: PlaylistDeletionTombstones
): LocalSyncableState {
  const effectiveRemote = applyPlaylistDeletionTombstones(remote, tombstones);
  const mergedDays = Array.from(
    new Set([...local.activeDayKeys.filter(isValidDayKey), ...effectiveRemote.activeDayKeys.filter(isValidDayKey)])
  )
    .sort()
    .slice(-180);

  const mergedTotalSeconds = Math.max(
    safeFiniteNonNeg(local.totalSeconds, 0),
    safeFiniteNonNeg(effectiveRemote.totalSeconds, 0)
  );

  const statsMap = new Map<string, TrackPlayStat>();
  for (const [k, v] of Object.entries(local.statsById)) {
    if (!FORBIDDEN_KEYS.has(k) && v?.track) {
      statsMap.set(k, v);
    }
  }

  for (const rt of effectiveRemote.topTracks) {
    const expanded = expandTrack(rt);
    if (!expanded) continue;
    const playCount = Math.max(1, Math.round(safeFiniteNonNeg((rt as CloudStatCompact).c, 1)));
    const secs = safeFiniteNonNeg((rt as CloudStatCompact).s, 0);
    const lp = safeFiniteNonNeg((rt as CloudStatCompact).lp, effectiveRemote.updatedAt || Date.now());
    const existing = statsMap.get(expanded.id);
    if (!existing) {
      statsMap.set(expanded.id, {
        track: expanded,
        playCount,
        totalSeconds: secs,
        lastPlayedAt: lp,
      });
    } else {
      statsMap.set(expanded.id, {
        track: existing.track,
        playCount: Math.max(existing.playCount, playCount),
        totalSeconds: Math.max(existing.totalSeconds, secs),
        lastPlayedAt: Math.max(existing.lastPlayedAt, lp),
      });
    }
  }

  const mergedStats: Record<string, TrackPlayStat> = Object.create(null);
  for (const [k, v] of statsMap.entries()) {
    mergedStats[k] = v;
  }

  const playlistMap = new Map<string, LocalPlaylist>();
  for (const pl of local.localPlaylists) {
    if (pl?.id) playlistMap.set(pl.id, pl);
  }
  for (const rpl of effectiveRemote.playlists) {
    if (!rpl || typeof rpl !== 'object' || typeof rpl.id !== 'string') continue;
    const plId = rpl.id.trim();
    if (!SAFE_PLAYLIST_ID_RE.test(plId) || FORBIDDEN_KEYS.has(plId)) continue;
    const rawTracks = Array.isArray(rpl.tracks) ? rpl.tracks : [];
    const expandedTracks = rawTracks.map(expandTrack).filter((t): t is Track => t !== null);
    const title = typeof rpl.title === 'string' && rpl.title.trim() ? rpl.title.trim().slice(0, 80) : 'Playlist Aurora';
    const createdAt = safeFiniteNonNeg(rpl.createdAt, Date.now());

    const existing = playlistMap.get(plId);
    if (!existing) {
      playlistMap.set(plId, {
        id: plId,
        title,
        tracks: expandedTracks,
        isSyncedWithYTMusic: true,
        createdAt,
      });
    } else {
      const seen = new Set(existing.tracks.map((t) => t.id));
      const extras = expandedTracks.filter((t) => !seen.has(t.id));
      playlistMap.set(plId, {
        ...existing,
        tracks: [...existing.tracks, ...extras],
      });
    }
  }

  const mergedPlaylists = Array.from(playlistMap.values()).sort((a, b) => b.createdAt - a.createdAt);

  return {
    activeDayKeys: mergedDays,
    totalSeconds: mergedTotalSeconds,
    statsById: { ...mergedStats },
    localPlaylists: mergedPlaylists,
  };
}
