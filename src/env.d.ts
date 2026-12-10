import type {
  AudioQuality,
  CollectionDetail,
  HomeShelf,
  ListenRoomState,
  MusicCollectionItem,
  OfflineTrackRecord,
  PosterAspectId,
  ResolvedStreamInfo,
  SearchFilter,
  SearchResults,
  SponsorBlockSegment,
  SpotifyPreviewResult,
  Track,
  YTMusicSessionSummary,
} from './types/music';

export interface RawLyricsPayload {
  syncedLrc?: string;
  plainLyrics?: string;
  lrcDurationSeconds?: number;
  source: string;
}

export interface AuroraBridgeAPI {
  version: string;
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    isFocused: () => Promise<boolean>;
    getVersion: () => Promise<string>;
    getCloseToTray: () => Promise<boolean>;
    setCloseToTray: (enabled: boolean) => Promise<boolean>;
    onFocusChanged: (cb: (focused: boolean) => void) => () => void;
    onMaximizeChanged: (cb: (maximized: boolean) => void) => () => void;
  };
  auth: {
    getSummary: () => Promise<YTMusicSessionSummary>;
    signIn: () => Promise<YTMusicSessionSummary>;
    signOut: () => Promise<YTMusicSessionSummary>;
  };
  cloud: {
    pullVault: () => Promise<{ playlistId?: string; rawBlob?: string }>;
    pushVault: (
      encodedBlob: string,
      knownPlaylistId?: string
    ) => Promise<{ ok: boolean; playlistId?: string }>;
  };
  yt: {
    getHome: () => Promise<HomeShelf[]>;
    search: (query: string, filter: SearchFilter) => Promise<SearchResults>;
    getCollection: (browseId: string, item: MusicCollectionItem) => Promise<CollectionDetail>;
    getNext: (videoId: string, playlistId?: string) => Promise<Track[]>;
    getHistory: () => Promise<Track[]>;
    getLiked: () => Promise<Track[]>;
    getPlaylists: () => Promise<MusicCollectionItem[]>;
    getAlbums: () => Promise<MusicCollectionItem[]>;
    setLike: (videoId: string, like: boolean) => Promise<boolean>;
    resolveStream: (
      videoId: string,
      quality: AudioQuality,
      forceRefresh?: boolean
    ) => Promise<ResolvedStreamInfo>;
    clearCache: () => Promise<boolean>;
  };
  lyrics: {
    fetch: (title: string, artist: string, duration: number) => Promise<RawLyricsPayload | null>;
    translate: (lines: string[], lang: 'id' | 'en') => Promise<string[]>;
    sponsorBlock: (videoId: string) => Promise<SponsorBlockSegment[]>;
  };
  spotify: {
    preview: (url: string) => Promise<SpotifyPreviewResult>;
    match: (seeds: Array<{ title: string; artist: string }>) => Promise<Track[]>;
  };
  offline: {
    list: () => Promise<OfflineTrackRecord[]>;
    download: (track: Track, quality: AudioQuality) => Promise<OfflineTrackRecord>;
    remove: (trackId: string) => Promise<OfflineTrackRecord[]>;
    clearAll: () => Promise<OfflineTrackRecord[]>;
  };
  sync: {
    getState: () => Promise<ListenRoomState>;
    host: () => Promise<ListenRoomState>;
    join: (hostAddress: string, roomCode: string) => Promise<ListenRoomState>;
    leave: () => Promise<ListenRoomState>;
    broadcast: (track: Track | null, currentTime: number, isPlaying: boolean) => Promise<void>;
    onStateChanged: (cb: (state: ListenRoomState) => void) => () => void;
    onRemoteSync: (
      cb: (payload: { track?: Track; currentTime: number; isPlaying: boolean; updatedAt: number }) => void
    ) => () => void;
  };
  poster: {
    savePNG: (
      dataUrl: string,
      filename: string
    ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
    exportMP4: (params: {
      pngDataUrl: string;
      trackId: string;
      trackTitle: string;
      clipStartSeconds: number;
      clipDurationSeconds: number;
      aspect?: PosterAspectId;
    }) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
    exportLiveMotionMP4: (params: {
      frames: string[];
      fps?: number;
      trackId?: string;
      trackTitle: string;
      clipStartSeconds?: number;
    }) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  };
  onMediaKey: (cb: (action: string) => void) => () => void;
}

declare global {
  interface Window {
    auroraAPI?: AuroraBridgeAPI;
  }
}

export {};
