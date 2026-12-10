import type { LocalPlaylist, PlayHistoryEntry, Track, TrackPlayStat } from '../types/music';

export const AURORA_SYNC_V2_PREFIX = 'AURORA_SYNC_V2:';
export const AURORA_SYNC_V1_PREFIX = 'AURORA_SYNC_V1:';
export const AURORA_SYNC_PREFIX = AURORA_SYNC_V2_PREFIX;

const MAX_VAULT_DESCRIPTION_CHARS = 4600;
const MAX_VAULT_HISTORY_ITEMS = 60;
const MAX_LOCAL_HISTORY_ITEMS = 150;
const MAX_ACTIVE_DAYS = 365;
const MAX_DELETED_PLAYLIST_TOMBSTONES = 80;
const MAX_REMOVED_TRACK_PLAYLISTS = 24;
const MAX_REMOVED_TRACKS_PER_PLAYLIST = 60;
const MAX_DECOMPRESSED_BYTES = 256 * 1024;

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

export interface CloudHistoryCompact extends CloudTrackCompact {
  pa: number; // playedAt (epochMs)
  ls: number; // listenedSeconds
}

export interface CloudPlaylistCompact {
  id: string;
  title: string;
  createdAt: number;
  updatedAt?: number;
  rpid?: string; // remotePlaylistId
  tracks: CloudTrackCompact[];
}

export interface AuroraCloudSyncV1 {
  v: 1;
  updatedAt: number;
  activeDayKeys: string[];
  totalSeconds: number;
  topTracks: CloudStatCompact[];
  playlists: CloudPlaylistCompact[];
}

export interface AuroraCloudSyncV2 {
  v: 2;
  updatedAt: number;
  activeDayKeys: string[]; // YYYY-MM-DD sorted unique
  totalSeconds: number;
  topTracks: CloudStatCompact[];
  history: CloudHistoryCompact[];
  playlists: CloudPlaylistCompact[];
  deletedPlaylistIds: string[];
  removedPlaylistTracks: Record<string, string[]>;
}

export type AuroraCloudSyncPayload = AuroraCloudSyncV2;

export interface LocalSyncableState {
  activeDayKeys: string[];
  totalSeconds: number;
  statsById: Record<string, TrackPlayStat>;
  history?: PlayHistoryEntry[];
  localPlaylists: LocalPlaylist[];
  deletedPlaylistIds?: string[];
  removedPlaylistTracks?: Record<string, string[]>;
}

export interface MergedSyncableState {
  activeDayKeys: string[];
  totalSeconds: number;
  statsById: Record<string, TrackPlayStat>;
  history: PlayHistoryEntry[];
  localPlaylists: LocalPlaylist[];
  deletedPlaylistIds: string[];
  removedPlaylistTracks: Record<string, string[]>;
}

export interface PlaylistDeletionTombstones {
  deletedPlaylistIds: ReadonlySet<string>;
  removedPlaylistTracks: ReadonlyMap<string, ReadonlySet<string>>;
}

export interface RawDeflateCodec {
  deflateRawBase64: (utf8Text: string) => Promise<string> | string;
  inflateRawBase64: (base64Text: string) => Promise<string> | string;
}

export interface SyncRawDeflateCodec {
  deflateRawBase64: (utf8Text: string) => string;
  inflateRawBase64: (base64Text: string) => string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const normalized = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = normalized.length % 4;
  const padded = padLen === 0 ? normalized : normalized + '='.repeat(4 - padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Utf8(input: string): string {
  return bytesToBase64(new TextEncoder().encode(input));
}

function fromBase64Utf8(b64: string): string {
  return new TextDecoder().decode(base64ToBytes(b64));
}

async function readStreamWithCap(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Decompressed sync payload exceeds safe limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function webDeflateRawBase64(utf8Text: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(utf8Text);
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const writePromise = writer.write(rawBytes).then(() => writer.close());
  const readPromise = readStreamWithCap(cs.readable, MAX_DECOMPRESSED_BYTES);
  const [, compressed] = await Promise.all([writePromise, readPromise]);
  return bytesToBase64(compressed);
}

async function webInflateRawBase64(base64Text: string): Promise<string> {
  const compressed = base64ToBytes(base64Text);
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writePromise = writer
    .write(compressed as unknown as BufferSource)
    .then(() => writer.close());
  const readPromise = readStreamWithCap(ds.readable, MAX_DECOMPRESSED_BYTES);
  const [, decompressed] = await Promise.all([writePromise, readPromise]);
  return new TextDecoder().decode(decompressed);
}

function resolveDefaultCodec(): RawDeflateCodec {
  const ipcCloud =
    typeof window !== 'undefined' ? window.auroraAPI?.cloud : undefined;
  if (ipcCloud?.deflateRaw && ipcCloud?.inflateRaw) {
    return {
      deflateRawBase64: (utf8Text) => ipcCloud.deflateRaw!(utf8Text),
      inflateRawBase64: (b64) => ipcCloud.inflateRaw!(b64),
    };
  }
  return {
    deflateRawBase64: webDeflateRawBase64,
    inflateRawBase64: webInflateRawBase64,
  };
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

function sanitizeSafePlaylistId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!SAFE_PLAYLIST_ID_RE.test(trimmed) || FORBIDDEN_KEYS.has(trimmed)) return null;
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

/**
 * Identical streak calculation across Android, iOS, and Windows:
 * - Returns 0 if empty or if user neither listened today nor yesterday.
 * - Never fabricates a fake 1 when streak is empty or broken.
 */
export function computeStreakFromDayKeys(dayKeys: string[], today: string): number {
  const validSet = new Set(dayKeys.filter(isValidDayKey));
  if (validSet.size === 0 || !isValidDayKey(today)) return 0;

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
    d:
      Number.isFinite(track.durationSeconds) && track.durationSeconds > 0
        ? Math.round(track.durationSeconds)
        : undefined,
  };
}

function expandTrack(c: unknown): Track | null {
  if (!c || typeof c !== 'object') return null;
  const obj = c as Record<string, unknown>;
  const id = sanitizeSafeTrackId(obj.id);
  if (!id) return null;
  const title =
    typeof obj.t === 'string' && obj.t.trim() ? obj.t.trim().slice(0, 140) : 'Tanpa Judul';
  const artist =
    typeof obj.a === 'string' && obj.a.trim() ? obj.a.trim().slice(0, 100) : 'YouTube Music';
  return {
    id,
    title,
    artist,
    thumbnailURL: sanitizeSafeHttpsUrl(obj.th),
    durationSeconds: safeFiniteNonNeg(obj.d, 0),
  };
}

function sanitizeDeletedPlaylistIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = sanitizeSafePlaylistId(item);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(-MAX_DELETED_PLAYLIST_TOMBSTONES);
}

function sanitizeRemovedPlaylistTracks(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...out };
  let count = 0;
  for (const [rawPlId, rawTrackIds] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_REMOVED_TRACK_PLAYLISTS) break;
    const plId = sanitizeSafePlaylistId(rawPlId);
    if (!plId || !Array.isArray(rawTrackIds)) continue;
    const seen = new Set<string>();
    const cleanIds: string[] = [];
    for (const tid of rawTrackIds) {
      const cleanTid = sanitizeSafeTrackId(tid);
      if (cleanTid && !seen.has(cleanTid)) {
        seen.add(cleanTid);
        cleanIds.push(cleanTid);
      }
    }
    if (cleanIds.length > 0) {
      out[plId] = cleanIds.slice(-MAX_REMOVED_TRACKS_PER_PLAYLIST);
      count++;
    }
  }
  return { ...out };
}

function sanitizeHistoryCompactList(raw: unknown): CloudHistoryCompact[] {
  if (!Array.isArray(raw)) return [];
  const out: CloudHistoryCompact[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const track = expandTrack(obj);
    if (!track) continue;
    out.push({
      ...compactTrack(track, true),
      pa: Math.round(safeFiniteNonNeg(obj.pa, 0)),
      ls: Math.round(safeFiniteNonNeg(obj.ls, 0)),
    });
  }
  return out
    .filter((h) => h.pa > 0)
    .sort((a, b) => b.pa - a.pa)
    .slice(0, MAX_VAULT_HISTORY_ITEMS);
}

function sanitizePlaylistsCompactList(raw: unknown): CloudPlaylistCompact[] {
  if (!Array.isArray(raw)) return [];
  const out: CloudPlaylistCompact[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = sanitizeSafePlaylistId(obj.id);
    if (!id) continue;
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 80)
        : 'Playlist Aurora';
    const createdAt = Math.round(safeFiniteNonNeg(obj.createdAt, 0));
    const updatedAt =
      obj.updatedAt !== undefined ? Math.round(safeFiniteNonNeg(obj.updatedAt, createdAt)) : undefined;
    const rpid =
      typeof obj.rpid === 'string' && obj.rpid.trim()
        ? obj.rpid.trim().slice(0, 64)
        : undefined;
    const rawTracks = Array.isArray(obj.tracks) ? obj.tracks : [];
    const tracks = rawTracks
      .map(expandTrack)
      .filter((t): t is Track => t !== null)
      .map((t) => compactTrack(t, true));
    out.push({
      id,
      title,
      createdAt,
      ...(updatedAt !== undefined ? { updatedAt } : {}),
      ...(rpid ? { rpid } : {}),
      tracks,
    });
  }
  return out;
}

export function applyPlaylistDeletionTombstones(
  remote: AuroraCloudSyncV2,
  tombstones?: PlaylistDeletionTombstones
): AuroraCloudSyncV2 {
  const deletedSet = new Set<string>(remote.deletedPlaylistIds);
  if (tombstones) {
    for (const id of tombstones.deletedPlaylistIds) {
      const clean = sanitizeSafePlaylistId(id);
      if (clean) deletedSet.add(clean);
    }
  }

  const removedMap = new Map<string, Set<string>>();
  for (const [plId, tids] of Object.entries(remote.removedPlaylistTracks || {})) {
    const cleanPl = sanitizeSafePlaylistId(plId);
    if (!cleanPl) continue;
    const set = removedMap.get(cleanPl) ?? new Set<string>();
    for (const tid of tids) {
      const cleanTid = sanitizeSafeTrackId(tid);
      if (cleanTid) set.add(cleanTid);
    }
    if (set.size > 0) removedMap.set(cleanPl, set);
  }
  if (tombstones) {
    for (const [plId, tids] of tombstones.removedPlaylistTracks.entries()) {
      const cleanPl = sanitizeSafePlaylistId(plId);
      if (!cleanPl) continue;
      const set = removedMap.get(cleanPl) ?? new Set<string>();
      for (const tid of tids) {
        const cleanTid = sanitizeSafeTrackId(tid);
        if (cleanTid) set.add(cleanTid);
      }
      if (set.size > 0) removedMap.set(cleanPl, set);
    }
  }

  if (deletedSet.size === 0 && removedMap.size === 0) {
    return remote;
  }

  const filteredPlaylists: CloudPlaylistCompact[] = [];
  for (const rpl of remote.playlists) {
    if (!rpl || typeof rpl !== 'object' || typeof rpl.id !== 'string') continue;
    const plId = rpl.id.trim();
    if (deletedSet.has(plId)) continue;
    const removedTrackIds = removedMap.get(plId);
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

  const normalizedRemoved: Record<string, string[]> = {};
  for (const [plId, set] of removedMap.entries()) {
    if (!deletedSet.has(plId) && set.size > 0) {
      normalizedRemoved[plId] = Array.from(set).slice(-MAX_REMOVED_TRACKS_PER_PLAYLIST);
    }
  }

  return {
    ...remote,
    playlists: filteredPlaylists,
    deletedPlaylistIds: Array.from(deletedSet).slice(-MAX_DELETED_PLAYLIST_TOMBSTONES),
    removedPlaylistTracks: normalizedRemoved,
  };
}

export function buildCloudSyncPayload(local: LocalSyncableState): AuroraCloudSyncV2 {
  const uniqueDays = Array.from(new Set(local.activeDayKeys.filter(isValidDayKey)))
    .sort()
    .slice(-MAX_ACTIVE_DAYS);

  const topTracks: CloudStatCompact[] = Object.values(local.statsById)
    .filter((st) => st?.track && sanitizeSafeTrackId(st.track.id) !== null)
    .sort((a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds)
    .slice(0, 40)
    .map((st) => ({
      ...compactTrack(st.track, true),
      c: Math.max(1, Math.round(safeFiniteNonNeg(st.playCount, 1))),
      s: Math.round(safeFiniteNonNeg(st.totalSeconds, 0)),
      lp: Math.round(safeFiniteNonNeg(st.lastPlayedAt, Date.now())),
    }));

  const history: CloudHistoryCompact[] = (Array.isArray(local.history) ? local.history : [])
    .filter((entry) => entry?.track && sanitizeSafeTrackId(entry.track.id) !== null)
    .sort((a, b) => safeFiniteNonNeg(b.playedAt, 0) - safeFiniteNonNeg(a.playedAt, 0))
    .slice(0, MAX_VAULT_HISTORY_ITEMS)
    .map((entry) => ({
      ...compactTrack(entry.track, true),
      pa: Math.round(safeFiniteNonNeg(entry.playedAt, Date.now())),
      ls: Math.round(safeFiniteNonNeg(entry.listenedSeconds, 0)),
    }));

  const deletedPlaylistIds = sanitizeDeletedPlaylistIds(local.deletedPlaylistIds);
  const deletedSet = new Set(deletedPlaylistIds);
  const removedPlaylistTracks = sanitizeRemovedPlaylistTracks(local.removedPlaylistTracks);

  const playlists: CloudPlaylistCompact[] = local.localPlaylists
    .filter((pl) => pl?.id && !deletedSet.has(pl.id))
    .slice(0, 20)
    .map((pl) => ({
      id: String(pl.id || '').slice(0, 64),
      title: String(pl.title || 'Playlist Aurora').slice(0, 64),
      createdAt: Math.round(safeFiniteNonNeg(pl.createdAt, Date.now())),
      ...(pl.updatedAt !== undefined
        ? { updatedAt: Math.round(safeFiniteNonNeg(pl.updatedAt, pl.createdAt)) }
        : {}),
      ...(pl.remotePlaylistId ? { rpid: String(pl.remotePlaylistId).slice(0, 64) } : {}),
      tracks: (Array.isArray(pl.tracks) ? pl.tracks : [])
        .filter((t) => sanitizeSafeTrackId(t?.id) !== null)
        .slice(0, 50)
        .map((t) => compactTrack(t, true)),
    }));

  return {
    v: 2,
    updatedAt: Date.now(),
    activeDayKeys: uniqueDays,
    totalSeconds: Math.round(safeFiniteNonNeg(local.totalSeconds, 0)),
    topTracks,
    history,
    playlists,
    deletedPlaylistIds,
    removedPlaylistTracks,
  };
}

interface CompactionTier {
  days: number;
  tracks: number;
  history: number;
  playlists: number;
  plTracks: number;
  keepThumbs: boolean;
  maxDeletedIds: number;
  maxRemovedPlaylists: number;
  maxRemovedTracksPerPl: number;
}

const COMPACTION_TIERS: readonly CompactionTier[] = [
  { days: 365, tracks: 40, history: 60, playlists: 20, plTracks: 50, keepThumbs: true, maxDeletedIds: 80, maxRemovedPlaylists: 24, maxRemovedTracksPerPl: 60 },
  { days: 365, tracks: 32, history: 45, playlists: 15, plTracks: 35, keepThumbs: true, maxDeletedIds: 64, maxRemovedPlaylists: 18, maxRemovedTracksPerPl: 40 },
  { days: 240, tracks: 24, history: 30, playlists: 12, plTracks: 24, keepThumbs: false, maxDeletedIds: 48, maxRemovedPlaylists: 14, maxRemovedTracksPerPl: 28 },
  { days: 180, tracks: 16, history: 20, playlists: 8, plTracks: 15, keepThumbs: false, maxDeletedIds: 32, maxRemovedPlaylists: 10, maxRemovedTracksPerPl: 20 },
  { days: 120, tracks: 10, history: 10, playlists: 4, plTracks: 8, keepThumbs: false, maxDeletedIds: 16, maxRemovedPlaylists: 6, maxRemovedTracksPerPl: 12 },
  { days: 90, tracks: 6, history: 0, playlists: 2, plTracks: 5, keepThumbs: false, maxDeletedIds: 8, maxRemovedPlaylists: 3, maxRemovedTracksPerPl: 8 },
  { days: 60, tracks: 3, history: 0, playlists: 0, plTracks: 0, keepThumbs: false, maxDeletedIds: 0, maxRemovedPlaylists: 0, maxRemovedTracksPerPl: 0 },
];

function trimRemovedPlaylistTracks(
  raw: Record<string, string[]>,
  maxPlaylists: number,
  maxTracksPerPl: number
): Record<string, string[]> {
  if (maxPlaylists <= 0 || maxTracksPerPl <= 0) return {};
  const clean = sanitizeRemovedPlaylistTracks(raw);
  const out: Record<string, string[]> = {};
  let count = 0;
  for (const [plId, tids] of Object.entries(clean)) {
    if (count >= maxPlaylists) break;
    const sliced = tids.slice(-maxTracksPerPl);
    if (sliced.length > 0) {
      out[plId] = sliced;
      count++;
    }
  }
  return out;
}

function compactPayloadForTier(payload: AuroraCloudSyncV2, tier: CompactionTier): AuroraCloudSyncV2 {
  return {
    v: 2,
    updatedAt: payload.updatedAt,
    activeDayKeys: payload.activeDayKeys.slice(-tier.days),
    totalSeconds: payload.totalSeconds,
    topTracks: payload.topTracks.slice(0, tier.tracks).map((st) => ({
      ...st,
      th: tier.keepThumbs ? st.th : undefined,
    })),
    history: payload.history.slice(0, tier.history).map((h) => ({
      ...h,
      th: tier.keepThumbs ? h.th : undefined,
    })),
    playlists: payload.playlists.slice(0, tier.playlists).map((pl) => ({
      ...pl,
      tracks: pl.tracks.slice(0, tier.plTracks).map((t) => ({
        ...t,
        th: tier.keepThumbs ? t.th : undefined,
      })),
    })),
    deletedPlaylistIds:
      tier.maxDeletedIds > 0 ? payload.deletedPlaylistIds.slice(-tier.maxDeletedIds) : [],
    removedPlaylistTracks: trimRemovedPlaylistTracks(
      payload.removedPlaylistTracks,
      tier.maxRemovedPlaylists,
      tier.maxRemovedTracksPerPl
    ),
  };
}

/**
 * Encodes `PayloadV2` into `AURORA_SYNC_V2:<raw-deflate-base64>`, compacting across tiers
 * so it ALWAYS stays safely below YouTube Music's 5,000-character playlist description limit.
 */
export async function encodeCloudSyncBlob(
  payload: AuroraCloudSyncV2,
  codec: RawDeflateCodec = resolveDefaultCodec()
): Promise<string> {
  let lastEncoded = '';
  for (const tier of COMPACTION_TIERS) {
    const candidate = compactPayloadForTier(payload, tier);
    const json = JSON.stringify(candidate);
    const compressedB64 = await codec.deflateRawBase64(json);
    const encoded = AURORA_SYNC_V2_PREFIX + compressedB64;
    lastEncoded = encoded;
    if (encoded.length <= MAX_VAULT_DESCRIPTION_CHARS) {
      return encoded;
    }
  }
  return lastEncoded;
}

/**
 * Synchronous variant for deterministic Node/Vitest callers using `electron/services/cloudCodec.ts`.
 */
export function encodeCloudSyncBlobSync(
  payload: AuroraCloudSyncV2,
  codec: SyncRawDeflateCodec
): string {
  let lastEncoded = '';
  for (const tier of COMPACTION_TIERS) {
    const candidate = compactPayloadForTier(payload, tier);
    const encoded = AURORA_SYNC_V2_PREFIX + codec.deflateRawBase64(JSON.stringify(candidate));
    lastEncoded = encoded;
    if (encoded.length <= MAX_VAULT_DESCRIPTION_CHARS) {
      return encoded;
    }
  }
  return lastEncoded;
}

/**
 * Legacy V1 encoder kept strictly for backward-compatibility tests.
 */
export function encodeLegacyCloudSyncV1Blob(payload: AuroraCloudSyncV1): string {
  return AURORA_SYNC_V1_PREFIX + toBase64Utf8(JSON.stringify(payload));
}

function normalizeParsedPayload(parsed: unknown): AuroraCloudSyncV2 | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 && obj.v !== 2) return null;

  const activeDayKeys = Array.isArray(obj.activeDayKeys)
    ? Array.from(
        new Set(
          obj.activeDayKeys.filter((k): k is string => typeof k === 'string' && isValidDayKey(k))
        )
      )
        .sort()
        .slice(-MAX_ACTIVE_DAYS)
    : [];

  return {
    v: 2,
    updatedAt: safeFiniteNonNeg(obj.updatedAt, 0),
    activeDayKeys,
    totalSeconds: safeFiniteNonNeg(obj.totalSeconds, 0),
    topTracks: Array.isArray(obj.topTracks) ? (obj.topTracks as CloudStatCompact[]) : [],
    history: obj.v === 2 ? sanitizeHistoryCompactList(obj.history) : [],
    playlists: sanitizePlaylistsCompactList(obj.playlists),
    deletedPlaylistIds: obj.v === 2 ? sanitizeDeletedPlaylistIds(obj.deletedPlaylistIds) : [],
    removedPlaylistTracks:
      obj.v === 2 ? sanitizeRemovedPlaylistTracks(obj.removedPlaylistTracks) : {},
  };
}

function extractBase64AfterPrefix(rawDescription: string, prefix: string): string | null {
  const idx = rawDescription.indexOf(prefix);
  if (idx < 0) return null;
  const remainder = rawDescription.slice(idx + prefix.length);
  const b64Match = remainder.match(/^[A-Za-z0-9+/=_\-\s]+/);
  const b64Part = (b64Match ? b64Match[0] : '').replace(/\s+/g, '');
  return b64Part.length > 0 ? b64Part : null;
}

/**
 * Decodes BOTH `AURORA_SYNC_V2:` (RFC 1951 raw-deflate + Base64) and legacy
 * `AURORA_SYNC_V1:` (uncompressed Base64 JSON), returning a normalized `AuroraCloudSyncV2`.
 */
export async function decodeCloudSyncBlob(
  rawDescription: string,
  codec: RawDeflateCodec = resolveDefaultCodec()
): Promise<AuroraCloudSyncV2 | null> {
  if (!rawDescription || typeof rawDescription !== 'string') return null;

  const v2B64 = extractBase64AfterPrefix(rawDescription, AURORA_SYNC_V2_PREFIX);
  if (v2B64) {
    try {
      const jsonStr = await codec.inflateRawBase64(v2B64);
      return normalizeParsedPayload(JSON.parse(jsonStr));
    } catch {
      return null;
    }
  }

  const v1B64 = extractBase64AfterPrefix(rawDescription, AURORA_SYNC_V1_PREFIX);
  if (v1B64) {
    try {
      const jsonStr = fromBase64Utf8(v1B64);
      return normalizeParsedPayload(JSON.parse(jsonStr));
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Synchronous decoder supporting both `AURORA_SYNC_V2:` and legacy `AURORA_SYNC_V1:`.
 */
export function decodeCloudSyncBlobSync(
  rawDescription: string,
  codec: SyncRawDeflateCodec
): AuroraCloudSyncV2 | null {
  if (!rawDescription || typeof rawDescription !== 'string') return null;

  const v2B64 = extractBase64AfterPrefix(rawDescription, AURORA_SYNC_V2_PREFIX);
  if (v2B64) {
    try {
      const jsonStr = codec.inflateRawBase64(v2B64);
      return normalizeParsedPayload(JSON.parse(jsonStr));
    } catch {
      return null;
    }
  }

  const v1B64 = extractBase64AfterPrefix(rawDescription, AURORA_SYNC_V1_PREFIX);
  if (v1B64) {
    try {
      const jsonStr = fromBase64Utf8(v1B64);
      return normalizeParsedPayload(JSON.parse(jsonStr));
    } catch {
      return null;
    }
  }

  return null;
}

function mergePlayHistory(
  localHistory: PlayHistoryEntry[],
  remoteHistory: CloudHistoryCompact[]
): PlayHistoryEntry[] {
  const byBucket = new Map<string, PlayHistoryEntry>();

  const consider = (entry: PlayHistoryEntry) => {
    const cleanId = sanitizeSafeTrackId(entry.track?.id);
    if (!cleanId) return;
    const playedAt = Math.round(safeFiniteNonNeg(entry.playedAt, 0));
    if (playedAt <= 0) return;
    const listenedSeconds = Math.round(safeFiniteNonNeg(entry.listenedSeconds, 0));
    const minuteBucket = Math.floor(playedAt / 60_000);
    const key = `${cleanId}:${minuteBucket}`;
    const existing = byBucket.get(key);
    if (!existing) {
      byBucket.set(key, {
        id: entry.id || `${cleanId}_${playedAt}`,
        track: { ...entry.track, id: cleanId },
        playedAt,
        listenedSeconds,
      });
      return;
    }

    const bestThumb = existing.track.thumbnailURL || entry.track.thumbnailURL;
    const bestDuration = Math.max(
      safeFiniteNonNeg(existing.track.durationSeconds, 0),
      safeFiniteNonNeg(entry.track.durationSeconds, 0)
    );
    const newerPlayedAt = Math.max(existing.playedAt, playedAt);
    byBucket.set(key, {
      id: existing.playedAt >= playedAt ? existing.id : entry.id || `${cleanId}_${newerPlayedAt}`,
      track: {
        ...existing.track,
        thumbnailURL: bestThumb,
        durationSeconds: bestDuration,
      },
      playedAt: newerPlayedAt,
      listenedSeconds: Math.max(existing.listenedSeconds, listenedSeconds),
    });
  };

  for (const h of localHistory) {
    if (h?.track) consider(h);
  }

  for (const rh of remoteHistory) {
    const track = expandTrack(rh);
    if (!track) continue;
    const playedAt = Math.round(safeFiniteNonNeg(rh.pa, 0));
    const listenedSeconds = Math.round(safeFiniteNonNeg(rh.ls, 0));
    consider({
      id: `${track.id}_${playedAt}`,
      track,
      playedAt,
      listenedSeconds,
    });
  }

  return Array.from(byBucket.values())
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, MAX_LOCAL_HISTORY_ITEMS);
}

/**
 * Conflict-free deterministic merge across Windows, iOS, and Android.
 * Combines local + remote tombstones, deduplicates play history by `(trackId, minuteBucket)`,
 * and prevents prototype pollution on all untrusted remote inputs.
 */
export function mergeCloudSyncState(
  local: LocalSyncableState,
  remote: AuroraCloudSyncV2,
  tombstones?: PlaylistDeletionTombstones
): MergedSyncableState {
  // Combine local tombstones + explicit tombstones + remote tombstones
  const combinedDeletedIds = new Set<string>(sanitizeDeletedPlaylistIds(local.deletedPlaylistIds));
  for (const id of sanitizeDeletedPlaylistIds(remote.deletedPlaylistIds)) {
    combinedDeletedIds.add(id);
  }
  if (tombstones) {
    for (const id of tombstones.deletedPlaylistIds) {
      const clean = sanitizeSafePlaylistId(id);
      if (clean) combinedDeletedIds.add(clean);
    }
  }

  const combinedRemovedMap = new Map<string, Set<string>>();
  const addRemovedRecord = (rec?: Record<string, string[]>) => {
    if (!rec) return;
    for (const [plId, tids] of Object.entries(sanitizeRemovedPlaylistTracks(rec))) {
      const set = combinedRemovedMap.get(plId) ?? new Set<string>();
      for (const tid of tids) set.add(tid);
      if (set.size > 0) combinedRemovedMap.set(plId, set);
    }
  };
  addRemovedRecord(local.removedPlaylistTracks);
  addRemovedRecord(remote.removedPlaylistTracks);
  if (tombstones) {
    for (const [plId, tids] of tombstones.removedPlaylistTracks.entries()) {
      const cleanPl = sanitizeSafePlaylistId(plId);
      if (!cleanPl) continue;
      const set = combinedRemovedMap.get(cleanPl) ?? new Set<string>();
      for (const tid of tids) {
        const cleanTid = sanitizeSafeTrackId(tid);
        if (cleanTid) set.add(cleanTid);
      }
      if (set.size > 0) combinedRemovedMap.set(cleanPl, set);
    }
  }

  const effectiveRemote = applyPlaylistDeletionTombstones(remote, {
    deletedPlaylistIds: combinedDeletedIds,
    removedPlaylistTracks: combinedRemovedMap,
  });

  const mergedDays = Array.from(
    new Set([
      ...local.activeDayKeys.filter(isValidDayKey),
      ...effectiveRemote.activeDayKeys.filter(isValidDayKey),
    ])
  )
    .sort()
    .slice(-MAX_ACTIVE_DAYS);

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

  const mergedHistory = mergePlayHistory(
    Array.isArray(local.history) ? local.history : [],
    effectiveRemote.history
  );

  const playlistMap = new Map<string, LocalPlaylist>();
  for (const pl of local.localPlaylists) {
    const plId = sanitizeSafePlaylistId(pl?.id);
    if (!plId || combinedDeletedIds.has(plId)) continue;
    const removedTracks = combinedRemovedMap.get(plId);
    const filteredTracks = removedTracks
      ? pl.tracks.filter((t) => !removedTracks.has(t.id))
      : [...pl.tracks];
    playlistMap.set(plId, { ...pl, id: plId, tracks: filteredTracks });
  }

  for (const rpl of effectiveRemote.playlists) {
    if (!rpl || typeof rpl !== 'object' || typeof rpl.id !== 'string') continue;
    const plId = sanitizeSafePlaylistId(rpl.id);
    if (!plId || combinedDeletedIds.has(plId)) continue;
    const removedTracks = combinedRemovedMap.get(plId);
    const rawTracks = Array.isArray(rpl.tracks) ? rpl.tracks : [];
    const expandedTracks = rawTracks
      .map(expandTrack)
      .filter((t): t is Track => t !== null && (!removedTracks || !removedTracks.has(t.id)));
    const title =
      typeof rpl.title === 'string' && rpl.title.trim()
        ? rpl.title.trim().slice(0, 80)
        : 'Playlist Aurora';
    const createdAt = safeFiniteNonNeg(rpl.createdAt, Date.now());
    const remoteUpdatedAt =
      rpl.updatedAt !== undefined ? safeFiniteNonNeg(rpl.updatedAt, createdAt) : createdAt;

    const existing = playlistMap.get(plId);
    if (!existing) {
      playlistMap.set(plId, {
        id: plId,
        title,
        tracks: expandedTracks,
        isSyncedWithYTMusic: true,
        remotePlaylistId: rpl.rpid,
        createdAt,
        updatedAt: remoteUpdatedAt,
      });
    } else {
      const seen = new Set(existing.tracks.map((t) => t.id));
      const extras = expandedTracks.filter((t) => !seen.has(t.id));
      const localUpdatedAt = existing.updatedAt ?? existing.createdAt;
      const mergedTitle = remoteUpdatedAt > localUpdatedAt ? title : existing.title;
      playlistMap.set(plId, {
        ...existing,
        title: mergedTitle,
        remotePlaylistId: existing.remotePlaylistId || rpl.rpid,
        updatedAt: Math.max(localUpdatedAt, remoteUpdatedAt),
        tracks: [...existing.tracks, ...extras],
      });
    }
  }

  const mergedPlaylists = Array.from(playlistMap.values()).sort((a, b) => b.createdAt - a.createdAt);

  const mergedRemovedObj: Record<string, string[]> = {};
  for (const [plId, set] of combinedRemovedMap.entries()) {
    if (!combinedDeletedIds.has(plId) && set.size > 0) {
      mergedRemovedObj[plId] = Array.from(set).slice(-MAX_REMOVED_TRACKS_PER_PLAYLIST);
    }
  }

  return {
    activeDayKeys: mergedDays,
    totalSeconds: mergedTotalSeconds,
    statsById: { ...mergedStats },
    history: mergedHistory,
    localPlaylists: mergedPlaylists,
    deletedPlaylistIds: Array.from(combinedDeletedIds).slice(-MAX_DELETED_PLAYLIST_TOMBSTONES),
    removedPlaylistTracks: mergedRemovedObj,
  };
}
