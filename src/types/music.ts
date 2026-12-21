export type AppView =
  | 'beranda'
  | 'cari'
  | 'pustaka'
  | 'kamu'
  | 'riwayat'
  | 'statistik'
  | 'poster'
  | 'audiofx'
  | 'settings';

export type LibrarySegment = 'semua' | 'playlist' | 'lagu' | 'album' | 'artis' | 'diunduh';

export type RightPanelTab = 'lyrics' | 'chords' | 'queue' | 'sync';

export type ShuffleMode = 'off' | 'standard' | 'smart';
export type RepeatMode = 'off' | 'all' | 'one';
export type QueueSource = 'home' | 'search' | 'playlist' | 'library';
export type SearchScope = 'semua' | 'youtube' | 'spotify' | 'perangkat';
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

export type AudioToneFilterMode = 'off' | 'lofi' | 'underwater';

export type AudioEffectTemplateId =
  | 'original'
  | 'audio8d'
  | 'slowedReverb'
  | 'ultraSlowed'
  | 'spedUp'
  | 'nightcore'
  | 'bassBoost'
  | 'phonkClub'
  | 'concertHall'
  | 'lofiRadio'
  | 'underwater'
  | 'vocalStudio';

export interface AudioEffectTemplate {
  id: AudioEffectTemplateId;
  label: string;
  subtitle: string;
  eqPreset: AudioEQPresetId;
  bands: [number, number, number, number, number];
  rate: number;
  pitchShift: boolean;
  spatial8D: boolean;
  reverbWet: number; // 0..1
  toneFilter: AudioToneFilterMode;
}

export type PosterTemplateId =
  | 'depthCollage'
  | 'auvalysCard'
  | 'auroraFloat'
  | 'fotolive'
  | 'lyricCinema'
  | 'vinyl'
  | 'cdjewel'
  | 'cassette'
  | 'polaroid'
  | 'magazine'
  | 'receipt'
  | 'lockscreen'
  | 'neon';

export type PosterAspectId = '9x16' | '4x5' | '1x1';
export type PosterThemeId = 'auto' | 'mocha' | 'obsidian' | 'midnight' | 'forest' | 'rose';
export type DepthLayoutPresetId = 'viralFloat' | 'diagonalCascade' | 'crownArc' | 'dualSide';

export interface DepthCardPlacement {
  id: string;
  track: Track;
  x: number; // 0..1 normalized center X
  y: number; // 0..1 normalized center Y
  scale: number; // 0.65..1.35
  tiltX: number; // -26..26 deg
  tiltY: number; // -28..28 deg
  rotateZ: number; // -22..22 deg
  progressRatio: number; // 0.08..0.92
  liked: boolean;
}

export interface PosterEmojiSticker {
  id: string;
  emoji: string;
  x: number; // 0..1
  y: number; // 0..1
  scale: number; // 0.5..2.2
  rotation: number; // -45..45 deg
  inFrontOfSubject: boolean;
}

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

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
  source?: 'youtube' | 'spotify';
  spotifyId?: string;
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
  updatedAt?: number;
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

export interface LyricWord {
  timeSeconds: number;
  text: string;
}

export interface LyricLine {
  id: number;
  timeSeconds: number | null;
  text: string;
  words?: LyricWord[];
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

export const AUDIO_EFFECT_TEMPLATES: AudioEffectTemplate[] = [
  {
    id: 'original',
    label: 'Original',
    subtitle: 'Suara murni studio',
    eqPreset: 'flat',
    bands: [0, 0, 0, 0, 0],
    rate: 1.0,
    pitchShift: false,
    spatial8D: false,
    reverbWet: 0,
    toneFilter: 'off',
  },
  {
    id: 'audio8d',
    label: '8D Audio',
    subtitle: 'Putar ruang 360° L↔R',
    eqPreset: 'airPodsIEM',
    bands: [2.5, 1.5, 0.5, 2.5, 3.5],
    rate: 1.0,
    pitchShift: false,
    spatial8D: true,
    reverbWet: 0.32,
    toneFilter: 'off',
  },
  {
    id: 'slowedReverb',
    label: 'Slowed + Reverb',
    subtitle: '0.86× pitch + gema luas',
    eqPreset: 'lateNight',
    bands: [4.5, 2.5, -1.0, 0.5, -1.0],
    rate: 0.86,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.52,
    toneFilter: 'off',
  },
  {
    id: 'ultraSlowed',
    label: 'Ultra Slowed',
    subtitle: '0.76× dalam + sub-bass',
    eqPreset: 'bassBoost',
    bands: [6.5, 4.0, -1.5, 0.0, -2.0],
    rate: 0.76,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.58,
    toneFilter: 'off',
  },
  {
    id: 'spedUp',
    label: 'Sped Up',
    subtitle: '1.16× cepat & enerjik',
    eqPreset: 'flat',
    bands: [1.5, 0.5, 1.0, 2.0, 2.5],
    rate: 1.16,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.08,
    toneFilter: 'off',
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    subtitle: '1.24× tinggi & cerah',
    eqPreset: 'vocalClarity',
    bands: [2.0, 1.0, 2.0, 3.5, 4.0],
    rate: 1.24,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.14,
    toneFilter: 'off',
  },
  {
    id: 'bassBoost',
    label: 'Bass Boost',
    subtitle: 'Dentuman sub-bass kuat',
    eqPreset: 'bassBoost',
    bands: [8.0, 5.0, 0.5, 1.0, 2.0],
    rate: 1.0,
    pitchShift: false,
    spatial8D: false,
    reverbWet: 0.05,
    toneFilter: 'off',
  },
  {
    id: 'phonkClub',
    label: 'Phonk / Club',
    subtitle: 'Sub-bass + punch ruang',
    eqPreset: 'phonkClub',
    bands: [7.5, 5.0, -1.0, 2.5, 4.5],
    rate: 1.0,
    pitchShift: false,
    spatial8D: false,
    reverbWet: 0.22,
    toneFilter: 'off',
  },
  {
    id: 'concertHall',
    label: 'Concert Hall',
    subtitle: 'Gema panggung live luas',
    eqPreset: 'acoustic',
    bands: [3.0, 1.5, 1.5, 3.0, 3.5],
    rate: 1.0,
    pitchShift: false,
    spatial8D: false,
    reverbWet: 0.65,
    toneFilter: 'off',
  },
  {
    id: 'lofiRadio',
    label: 'Lo-Fi Nostalgia',
    subtitle: 'Hangat ala kaset retro',
    eqPreset: 'lateNight',
    bands: [2.0, 3.0, 1.5, -3.5, -6.5],
    rate: 0.96,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.25,
    toneFilter: 'lofi',
  },
  {
    id: 'underwater',
    label: 'Underwater',
    subtitle: 'Teredam lembut & dalam',
    eqPreset: 'custom',
    bands: [5.5, 2.0, -4.0, -8.0, -10.0],
    rate: 0.94,
    pitchShift: true,
    spatial8D: false,
    reverbWet: 0.45,
    toneFilter: 'underwater',
  },
  {
    id: 'vocalStudio',
    label: 'Vokal Studio',
    subtitle: 'Vokal jernih & fokus',
    eqPreset: 'vocalClarity',
    bands: [-1.5, 1.5, 5.0, 4.0, 1.5],
    rate: 1.0,
    pitchShift: false,
    spatial8D: false,
    reverbWet: 0.12,
    toneFilter: 'off',
  },
];

export type OfflineCacheLimitMB = 100 | 250 | 500 | 0;

export interface OfflineStorageStats {
  usedBytes: number;
  trackCount: number;
  maxCacheMB: OfflineCacheLimitMB;
}

export interface BatchDownloadState {
  playlistId: string;
  completed: number;
  total: number;
  failed: number;
  active: boolean;
}

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  changelog: string;
  downloadUrl: string;
  checkedAt: number;
}

export type ListenRoomMode = 'internet' | 'lan';

export interface ListenRoomState {
  isActive: boolean;
  isHost: boolean;
  mode: ListenRoomMode;
  roomCode: string;
  hostAddress: string;
  shareUrl?: string;
  hostName?: string;
  peersCount: number;
  clockOffsetMs?: number;
  driftMs?: number;
  statusMessage: string;
}

export interface ResolvedStreamInfo {
  streamUrl: string;
  durationSeconds?: number;
  bitrate: number;
  badge: string;
  isOffline: boolean;
  expiresAt?: number;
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
