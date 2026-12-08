export type AppView =
  | 'beranda'
  | 'cari'
  | 'pustaka'
  | 'kamu'
  | 'poster'
  | 'audiofx'
  | 'liquidglass'
  | 'settings';

export type RightPanelTab = 'lyrics' | 'chords' | 'queue' | 'sync';

export type ShuffleMode = 'off' | 'standard' | 'smart';
export type RepeatMode = 'off' | 'all' | 'one';
export type QueueSource = 'home' | 'search' | 'playlist' | 'library';
export type SearchScope = 'youtube' | 'perangkat';
export type SearchFilter = 'songs' | 'playlists' | 'albums' | 'artists';
export type AudioQuality = 'high' | 'balanced' | 'dataSaver';
export type LyricsTranslateLang = 'off' | 'id' | 'en';

export type AudioEQPresetId =
  | 'flat'
  | 'bassBoost'
  | 'phonkClub'
  | 'vocalClarity'
  | 'airPodsIEM'
  | 'acoustic'
  | 'lateNight'
  | 'custom';

export type PlaybackMoodPresetId = 'ultraSlowed' | 'slowed' | 'normal' | 'spedUp' | 'nightcore';

export type PosterTemplateId =
  | 'fotolive'
  | 'vinyl'
  | 'polaroid'
  | 'receipt'
  | 'cdjewel'
  | 'magazine'
  | 'lockscreen'
  | 'neon';

export type PosterAspectId = '9x16' | '4x5';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSeconds: number;
  thumbnailURL?: string;
  browseId?: string;
  playlistId?: string;
  isExplicit?: boolean;
  playCountEstimate?: number;
}

export interface MusicCollectionItem {
  id: string;
  title: string;
  subtitle: string;
  thumbnailURL?: string;
  kind: 'playlist' | 'album' | 'artist' | 'likedSongs';
  browseId: string;
}

export interface LocalPlaylist {
  id: string;
  title: string;
  tracks: Track[];
  isSyncedWithYTMusic: boolean;
  remotePlaylistId?: string;
  createdAt: number;
}

export interface HomeShelf {
  id: string;
  title: string;
  subtitle?: string;
  layout: 'horizontalCards' | 'quickPicksTracks';
  tracks: Track[];
  collections: MusicCollectionItem[];
}

export interface CollectionDetail {
  item: MusicCollectionItem;
  description?: string;
  year?: string;
  tracks: Track[];
}

export interface SearchResults {
  tracks: Track[];
  collections: MusicCollectionItem[];
}

export interface LyricLine {
  id: number;
  timeSeconds: number | null;
  text: string;
}

export interface TrackLyrics {
  lines: LyricLine[];
  isSynced: boolean;
  source: string;
}

export interface SponsorBlockSegment {
  startSeconds: number;
  endSeconds: number;
  category: string;
}

export interface YTMusicAccountProfile {
  displayName: string;
  handle?: string;
  avatarURL?: string;
}

export interface YTMusicSessionSummary {
  isSignedIn: boolean;
  profile?: YTMusicAccountProfile;
  updatedAt?: number;
}

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  localPath: string;
  fileSizeBytes: number;
  downloadedAt: number;
}

export interface PlayHistoryEntry {
  id: string;
  track: Track;
  playedAt: number;
  listenedSeconds: number;
}

export interface TrackPlayStat {
  track: Track;
  playCount: number;
  totalSeconds: number;
  lastPlayedAt: number;
}

export interface LiquidGlassConfig {
  refraction: number;
  chromatic: number;
  bezelWidth: number;
  barBlur: number;
  tintOpacity: number;
  saturation: number;
  loupePop: number;
  jelly: number;
  alwaysShowLens: boolean;
  overLight: boolean;
  labels: [string, string, string, string];
}

export const DEFAULT_LIQUID_GLASS_CONFIG: LiquidGlassConfig = {
  refraction: 13,
  chromatic: 6,
  bezelWidth: 20,
  barBlur: 7,
  tintOpacity: 38,
  saturation: 220,
  loupePop: 1.06,
  jelly: 0.70,
  alwaysShowLens: false,
  overLight: false,
  labels: ['Beranda', 'Cari', 'Pustaka', 'Kamu'],
};

export const EQ_PRESETS: Record<AudioEQPresetId, { label: string; bands: [number, number, number, number, number] }> = {
  flat: { label: 'Flat (Original)', bands: [0, 0, 0, 0, 0] },
  bassBoost: { label: 'Bass Boost', bands: [6.5, 4.0, 0.5, 1.0, 2.0] },
  phonkClub: { label: 'Phonk / Club', bands: [7.5, 5.0, -1.0, 2.5, 4.5] },
  vocalClarity: { label: 'Vokal Jernih', bands: [-1.5, 1.5, 4.5, 3.5, 1.0] },
  airPodsIEM: { label: 'Headphone / IEM', bands: [3.0, 1.5, 0.5, 2.5, 3.5] },
  acoustic: { label: 'Akustik', bands: [2.5, 1.0, 1.5, 3.0, 2.5] },
  lateNight: { label: 'Late Night', bands: [4.0, 2.0, -1.5, 1.0, -2.0] },
  custom: { label: 'Kustom', bands: [0, 0, 0, 0, 0] },
};

export const MOOD_PRESETS: Record<PlaybackMoodPresetId, { label: string; rate: number; pitchShift: boolean }> = {
  ultraSlowed: { label: 'Ultra Slowed', rate: 0.78, pitchShift: true },
  slowed: { label: 'Slowed', rate: 0.87, pitchShift: true },
  normal: { label: 'Normal', rate: 1.0, pitchShift: false },
  spedUp: { label: 'Sped Up', rate: 1.15, pitchShift: true },
  nightcore: { label: 'Nightcore', rate: 1.24, pitchShift: true },
};

export interface ListenRoomState {
  isActive: boolean;
  isHost: boolean;
  roomCode: string;
  hostAddress: string;
  peersCount: number;
  statusMessage: string;
}

export interface ResolvedStreamInfo {
  streamUrl: string;
  directUrl: string;
  durationSeconds?: number;
  bitrate: number;
  badge: string;
  isOffline: boolean;
}

export interface SpotifyPreviewResult {
  title: string;
  seeds: Array<{ title: string; artist: string }>;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function upgradeArtworkURL(raw?: string, trackId?: string): string {
  if (!raw) {
    return trackId ? `https://i.ytimg.com/vi/${trackId}/hqdefault.jpg` : '';
  }
  if (raw.includes('googleusercontent.com')) {
    return raw.replace(/=w\d+-h\d+[^&]*/g, '=w800-h800-l90-rj');
  }
  return raw;
}
