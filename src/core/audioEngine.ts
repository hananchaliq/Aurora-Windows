import {
  AUDIO_EFFECT_TEMPLATES,
  AudioEQPresetId,
  AudioEffectTemplateId,
  AudioQuality,
  AudioToneFilterMode,
  BatchDownloadState,
  CloudSyncState,
  EQ_PRESETS,
  HomeShelf,
  ListenRoomState,
  LocalPlaylist,
  LyricsTranslateLang,
  MOOD_PRESETS,
  MusicCollectionItem,
  OfflineCacheLimitMB,
  OfflineStorageStats,
  OfflineTrackRecord,
  PlayHistoryEntry,
  PlaybackMoodPresetId,
  QueueSource,
  RepeatMode,
  ShuffleMode,
  SponsorBlockSegment,
  Track,
  TrackLyrics,
  TrackPlayStat,
  YTMusicSessionSummary,
  upgradeArtworkURL,
} from '../types/music';
import {
  curateNextTracks,
  interleaveSmartRecommendations,
  smartShuffleQueue,
} from './smartQueueCurator';
import { buildTrackLyrics, isSpeedModifiedTrackTitle } from './lrcParser';
import { buildMediaPositionState } from './mediaSessionUtils';
import {
  ZERO_AUDIO_ENERGY,
  computeAudioEnergyFromBuffers,
  smoothAudioEnergyFrame,
  type AudioEnergyFrame,
} from './audioEnergy';
import {
  applyPlaylistDeletionTombstones,
  buildCloudSyncPayload,
  computeStreakFromDayKeys,
  decodeCloudSyncBlob,
  encodeCloudSyncBlob,
  mergeCloudSyncState,
} from './cloudSync';
import {
  computeSyncDriftCorrection,
  predictTargetPositionSeconds,
} from './listenSyncMath';
import {
  DEMO_COLLECTIONS,
  DEMO_HISTORY,
  DEMO_HOME_SHELVES,
  DEMO_LOCAL_PLAYLISTS,
  DEMO_LYRICS,
  DEMO_STATS,
  DEMO_TRACKS,
} from './demoFallback';

const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
const STREAM_PRELOAD_TTL_MS = 18 * 60 * 1000;

const STORAGE_KEYS = {
  liked: 'aurora.win.liked.v1',
  playlists: 'aurora.win.playlists.v1',
  playlistTombstones: 'aurora.win.playlistTombstones.v1',
  history: 'aurora.win.history.v1',
  stats: 'aurora.win.stats.v1',
  streak: 'aurora.win.streak.v1',
  prefs: 'aurora.win.prefs.v1',
};

interface PersistedPlaylistTombstones {
  deletedPlaylistIds: string[];
  removedPlaylistTracks: Record<string, string[]>;
}

export interface AuroraPlayerSnapshot {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  smartInjectedTrackIDs: string[];
  isPlaying: boolean;
  isLoadingStream: boolean;
  isSeeking: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  streamBadge: string;
  playbackError: string | null;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  quality: AudioQuality;
  effectTemplate: AudioEffectTemplateId;
  spatial8DEnabled: boolean;
  reverbWet: number;
  toneFilterMode: AudioToneFilterMode;
  eqPreset: AudioEQPresetId;
  eqBands: [number, number, number, number, number];
  moodPreset: PlaybackMoodPresetId;
  playbackRate: number;
  pitchShiftWithSpeed: boolean;
  crossfadeSeconds: number;
  sponsorBlockEnabled: boolean;
  autoplayEnabled: boolean;
  audioOutputDeviceId: string;
  sleepTimerRemainingSeconds: number | null;

  lyrics: TrackLyrics | null;
  isLoadingLyrics: boolean;
  lyricsTimingOffsetSeconds: number;
  translateLang: LyricsTranslateLang;
  translatedLines: string[] | null;
  isTranslatingLyrics: boolean;

  session: YTMusicSessionSummary;
  homeShelves: HomeShelf[];
  isLoadingHome: boolean;
  ytHistory: Track[];
  ytPlaylists: MusicCollectionItem[];
  ytAlbums: MusicCollectionItem[];

  likedTracks: Track[];
  localPlaylists: LocalPlaylist[];
  offlineTracks: OfflineTrackRecord[];
  offlineStorageStats: OfflineStorageStats;
  downloadingIds: string[];
  batchDownload: BatchDownloadState | null;
  history: PlayHistoryEntry[];
  statsById: Record<string, TrackPlayStat>;
  streakDays: number;
  listenedToday: boolean;
  totalMinutesListened: number;
  autoCloudSync: boolean;
  cloudSyncState: CloudSyncState;
  lastCloudSyncAt: number | null;

  listenRoom: ListenRoomState;
}

interface StreakRecord {
  days: number;
  lastDateKey: string;
  totalSeconds: number;
  activeDayKeys?: string[];
}

interface PersistedPrefs {
  volume: number;
  quality: AudioQuality;
  effectTemplate: AudioEffectTemplateId;
  spatial8DEnabled: boolean;
  reverbWet: number;
  toneFilterMode: AudioToneFilterMode;
  eqPreset: AudioEQPresetId;
  eqBands: [number, number, number, number, number];
  moodPreset: PlaybackMoodPresetId;
  playbackRate: number;
  pitchShiftWithSpeed: boolean;
  crossfadeSeconds: number;
  sponsorBlockEnabled: boolean;
  autoplayEnabled: boolean;
  audioOutputDeviceId: string;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  autoCloudSync: boolean;
  lyricsTimingOffsetSeconds?: number;
}

type AudioElementWithSinkId = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

type AudioContextWithSinkId = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export {
  ZERO_AUDIO_ENERGY,
  buildMediaPositionState,
  computeAudioEnergyFromBuffers,
  smoothAudioEnergyFrame,
  type AudioEnergyFrame,
};

interface PreloadedStreamEntry {
  streamUrl: string;
  durationSeconds?: number;
  badge: string;
  expiresAt: number;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function createStereoHallImpulse(ctx: AudioContext, durationSec = 2.3, decay = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const white = Math.random() * 2 - 1;
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env * 0.72;
    }
  }
  return impulse;
}

function fisherYatesShuffleList(tracks: Track[]): Track[] {
  const arr = [...tracks];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function fisherYatesShuffle(tracks: Track[], seed: Track): Track[] {
  const rest = tracks.filter((t) => t.id !== seed.id);
  return [seed, ...fisherYatesShuffleList(rest)];
}

export class AuroraAudioEngine {
  private audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private toneFilterNode: BiquadFilterNode | null = null;
  private dryGainNode: GainNode | null = null;
  private wetGainNode: GainNode | null = null;
  private convolverNode: ConvolverNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private gainNode: GainNode | null = null;
  private volumeGainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private timeDomainBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private energyListeners = new Set<(frame: AudioEnergyFrame) => void>();
  private energyRafHandle: number | null = null;
  private lastEnergyEmitAt = 0;
  private smoothedEnergy: AudioEnergyFrame = ZERO_AUDIO_ENERGY;
  private spatialLfoOsc: OscillatorNode | null = null;
  private spatialLfoDepth: GainNode | null = null;
  private fadeGeneration = 0;
  private activeFadeTimer: number | null = null;
  private pendingSwitchFadeResolve: (() => void) | null = null;
  private isFadingPause = false;
  private pendingFadeInOnPlaying = false;
  private pendingFadeInDurationSec = 0.18;
  private playbackClockHandle: number | null = null;
  private lastClockEmitAt = 0;
  private lastMediaSessionPosAt = 0;
  private cloudSyncVaultPlaylistId: string | undefined = undefined;
  private cloudPushDebounceHandle: number | null = null;
  private cloudSyncInFlight = false;
  private deletedPlaylistIds = new Set<string>();
  private removedPlaylistTracks = new Map<string, Set<string>>();

  private listeners = new Set<(snap: AuroraPlayerSnapshot) => void>();
  private state: AuroraPlayerSnapshot;
  private originalPlaylistOrder: Track[] = [];
  private manualUpNextIDs = new Set<string>();
  private activeQueueSource: QueueSource = 'home';
  private recentlyPlayedSessionIDs = new Set<string>();
  private sponsorSegments: SponsorBlockSegment[] = [];
  private skippedSegmentKeys = new Set<string>();
  private playGeneration = 0;
  private playRequestGeneration = 0;
  private navGeneration = 0;
  private nextTrackInFlight = false;
  private hydrateGeneration = 0;
  private lyricsFetchGeneration = 0;
  private pausedWhileLoading = false;
  private lastLyricsTrackId: string | null = null;
  private lastLyricsFetchDuration = 0;
  private didRetryLyricsWithRealDuration = false;
  private streamAutoRetryTrackId: string | null = null;
  private streamAutoRetryCount = 0;
  private seekResumePlaying = false;
  private pendingSeekSeconds: number | null = null;
  private pendingRemoteSyncTarget: {
    trackId: string;
    targetPosition: number;
    isPlaying: boolean;
    capturedAtMs: number;
  } | null = null;
  private sleepTimerHandle: number | null = null;
  private sleepTimerEndAt: number | null = null;
  private crossfadeTimerHandle: number | null = null;
  private lastTickTimestamp = 0;
  private lastStatsPersistAt = 0;
  private streakCache: StreakRecord;
  private crossfadeInProgress = false;
  private isApplyingRemoteSync = false;
  private listenSyncNudgeFactor = 1.0;
  private batchDownloadCancelled = false;
  private batchDownloadGeneration = 0;
  private preloadedStreams = new Map<string, PreloadedStreamEntry>();
  private preloadingIds = new Set<string>();
  private unsubMediaKey: (() => void) | null = null;
  private unsubSyncState: (() => void) | null = null;
  private unsubRemoteSync: (() => void) | null = null;
  private audioCleanupFns: Array<() => void> = [];

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

    const prefs = loadJson<Partial<PersistedPrefs>>(STORAGE_KEYS.prefs, {});
    const volume = typeof prefs.volume === 'number' && Number.isFinite(prefs.volume)
      ? Math.max(0, Math.min(1, prefs.volume))
      : 0.85;
    const eqBands: [number, number, number, number, number] =
      Array.isArray(prefs.eqBands) && prefs.eqBands.length === 5
        ? (prefs.eqBands.map((b) => (Number.isFinite(Number(b)) ? Math.max(-12, Math.min(12, Number(b))) : 0)) as [
            number,
            number,
            number,
            number,
            number,
          ])
        : [0, 0, 0, 0, 0];

    this.streakCache = loadJson<StreakRecord>(STORAGE_KEYS.streak, {
      days: 0,
      lastDateKey: '',
      totalSeconds: 0,
      activeDayKeys: [],
    });
    if (!Array.isArray(this.streakCache.activeDayKeys)) {
      this.streakCache.activeDayKeys =
        this.streakCache.totalSeconds > 0 && this.streakCache.lastDateKey
          ? [this.streakCache.lastDateKey]
          : [];
    }

    const likedTracks = loadJson<Track[]>(STORAGE_KEYS.liked, []);
    const localPlaylists = loadJson<LocalPlaylist[]>(STORAGE_KEYS.playlists, []);
    const savedTombstones = loadJson<Partial<PersistedPlaylistTombstones>>(STORAGE_KEYS.playlistTombstones, {});
    if (Array.isArray(savedTombstones.deletedPlaylistIds)) {
      for (const id of savedTombstones.deletedPlaylistIds) {
        if (typeof id === 'string' && id.trim()) this.deletedPlaylistIds.add(id.trim());
      }
    }
    if (savedTombstones.removedPlaylistTracks && typeof savedTombstones.removedPlaylistTracks === 'object') {
      for (const [plId, trackIds] of Object.entries(savedTombstones.removedPlaylistTracks)) {
        if (typeof plId === 'string' && plId.trim() && Array.isArray(trackIds)) {
          const cleanSet = new Set(trackIds.filter((t): t is string => typeof t === 'string' && t.trim().length > 0));
          if (cleanSet.size > 0) this.removedPlaylistTracks.set(plId.trim(), cleanSet);
        }
      }
    }
    const history = loadJson<PlayHistoryEntry[]>(STORAGE_KEYS.history, []);
    const statsById = loadJson<Record<string, TrackPlayStat>>(STORAGE_KEYS.stats, {});
    const computedStreak = computeStreakFromDayKeys(this.streakCache.activeDayKeys, todayKey());

    this.state = {
      currentTrack: null,
      queue: [],
      currentIndex: -1,
      smartInjectedTrackIDs: [],
      isPlaying: false,
      isLoadingStream: false,
      isSeeking: false,
      currentTime: 0,
      duration: 0,
      volume,
      isMuted: volume === 0,
      streamBadge: 'Aurora Music',
      playbackError: null,
      shuffleMode: prefs.shuffleMode ?? 'off',
      repeatMode: prefs.repeatMode ?? 'off',
      quality: prefs.quality ?? 'high',
      effectTemplate: prefs.effectTemplate ?? 'original',
      spatial8DEnabled: Boolean(prefs.spatial8DEnabled),
      reverbWet: typeof prefs.reverbWet === 'number' && Number.isFinite(prefs.reverbWet) ? Math.max(0, Math.min(1, prefs.reverbWet)) : 0,
      toneFilterMode: prefs.toneFilterMode ?? 'off',
      eqPreset: prefs.eqPreset ?? 'flat',
      eqBands,
      moodPreset: prefs.moodPreset ?? 'normal',
      playbackRate: typeof prefs.playbackRate === 'number' && Number.isFinite(prefs.playbackRate) ? prefs.playbackRate : 1.0,
      pitchShiftWithSpeed: Boolean(prefs.pitchShiftWithSpeed),
      crossfadeSeconds: typeof prefs.crossfadeSeconds === 'number' ? Math.max(0, Math.min(8, prefs.crossfadeSeconds)) : 2,
      sponsorBlockEnabled: prefs.sponsorBlockEnabled !== false,
      autoplayEnabled: prefs.autoplayEnabled !== false,
      audioOutputDeviceId:
        typeof prefs.audioOutputDeviceId === 'string' && prefs.audioOutputDeviceId.trim().length > 0
          ? prefs.audioOutputDeviceId.trim()
          : 'default',
      sleepTimerRemainingSeconds: null,

      lyrics: null,
      isLoadingLyrics: false,
      lyricsTimingOffsetSeconds:
        typeof prefs.lyricsTimingOffsetSeconds === 'number' && Number.isFinite(prefs.lyricsTimingOffsetSeconds)
          ? Math.max(-2.5, Math.min(2.5, Number(prefs.lyricsTimingOffsetSeconds.toFixed(1))))
          : 0,
      translateLang: 'off',
      translatedLines: null,
      isTranslatingLyrics: false,

      session: { isSignedIn: false },
      homeShelves: [],
      isLoadingHome: false,
      ytHistory: [],
      ytPlaylists: [],
      ytAlbums: [],

      likedTracks,
      localPlaylists,
      offlineTracks: [],
      offlineStorageStats: {
        usedBytes: 0,
        trackCount: 0,
        maxCacheMB: 250,
      },
      downloadingIds: [],
      batchDownload: null,
      history,
      statsById,
      streakDays: computedStreak,
      listenedToday: this.streakCache.activeDayKeys.includes(todayKey()),
      totalMinutesListened: Math.floor(this.streakCache.totalSeconds / 60),
      autoCloudSync: prefs.autoCloudSync !== false,
      cloudSyncState: 'idle',
      lastCloudSyncAt: null,

      listenRoom: {
        isActive: false,
        isHost: false,
        mode: 'internet',
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage: 'Siap memulai Dengar Bersama lintas Android, iOS & Windows.',
      },
    };

    this.audio.volume = volume;
    if (this.state.audioOutputDeviceId !== 'default') {
      void this.applyOutputSink(this.state.audioOutputDeviceId).then((ok) => {
        if (!ok && this.state.audioOutputDeviceId !== 'default') {
          void this.applyOutputSink('default');
          this.emit({ audioOutputDeviceId: 'default' });
          this.persistPrefs();
        }
      });
    }
    this.bindAudioEvents();
    this.bindBridgeEvents();
    void this.bootstrap();
  }

  public getSnapshot(): AuroraPlayerSnapshot {
    return this.state;
  }

  public subscribe(listener: (snap: AuroraPlayerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getAudioEnergy(): AudioEnergyFrame {
    if (!this.state.isPlaying) return ZERO_AUDIO_ENERGY;
    return this.smoothedEnergy;
  }

  public subscribeAudioEnergy(listener: (frame: AudioEnergyFrame) => void): () => void {
    this.energyListeners.add(listener);
    listener(this.state.isPlaying ? this.smoothedEnergy : ZERO_AUDIO_ENERGY);
    this.syncAudioEnergyLoop();
    return () => {
      this.energyListeners.delete(listener);
      if (this.energyListeners.size === 0) {
        this.stopAudioEnergyLoop(false);
      }
    };
  }

  private syncAudioEnergyLoop(): void {
    const shouldRun = this.state.isPlaying && !this.audio.paused && this.energyListeners.size > 0;
    if (!shouldRun) {
      this.stopAudioEnergyLoop(true);
      return;
    }
    if (this.energyRafHandle !== null) return;

    const tick = (ts: number) => {
      if (!this.state.isPlaying || this.audio.paused || this.energyListeners.size === 0) {
        this.stopAudioEnergyLoop(true);
        return;
      }
      this.energyRafHandle = window.requestAnimationFrame(tick);
      if (document.hidden || ts - this.lastEnergyEmitAt < 26) return;
      this.lastEnergyEmitAt = ts;

      if (!this.analyserNode) {
        this.smoothedEnergy = ZERO_AUDIO_ENERGY;
        this.energyListeners.forEach((cb) => cb(ZERO_AUDIO_ENERGY));
        return;
      }

      this.analyserNode.getByteFrequencyData(this.freqBuffer);
      this.analyserNode.getByteTimeDomainData(this.timeDomainBuffer);
      const raw = computeAudioEnergyFromBuffers(this.freqBuffer, this.timeDomainBuffer);
      const nextFrame = smoothAudioEnergyFrame(this.smoothedEnergy, raw);
      this.smoothedEnergy = nextFrame;
      this.energyListeners.forEach((cb) => cb(nextFrame));
    };

    this.energyRafHandle = window.requestAnimationFrame(tick);
  }

  private stopAudioEnergyLoop(notifyZero: boolean): void {
    if (this.energyRafHandle !== null) {
      window.cancelAnimationFrame(this.energyRafHandle);
      this.energyRafHandle = null;
    }
    this.smoothedEnergy = ZERO_AUDIO_ENERGY;
    if (notifyZero && this.energyListeners.size > 0) {
      this.energyListeners.forEach((cb) => cb(ZERO_AUDIO_ENERGY));
    }
  }

  public getVisualizerBars(barCount = 24): number[] {
    if (!this.analyserNode || !this.state.isPlaying) {
      return Array.from({ length: barCount }, () => 0.08);
    }
    this.analyserNode.getByteFrequencyData(this.freqBuffer);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(this.freqBuffer.length / barCount));
    for (let i = 0; i < barCount; i++) {
      const val = this.freqBuffer[Math.min(this.freqBuffer.length - 1, i * step)] ?? 0;
      out.push(Math.max(0.08, Math.min(1, val / 235)));
    }
    return out;
  }

  private emit(patch: Partial<AuroraPlayerSnapshot>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((cb) => cb(this.state));
  }

  private persistPrefs(): void {
    const p: PersistedPrefs = {
      volume: this.state.volume,
      quality: this.state.quality,
      effectTemplate: this.state.effectTemplate,
      spatial8DEnabled: this.state.spatial8DEnabled,
      reverbWet: this.state.reverbWet,
      toneFilterMode: this.state.toneFilterMode,
      eqPreset: this.state.eqPreset,
      eqBands: this.state.eqBands,
      moodPreset: this.state.moodPreset,
      playbackRate: this.state.playbackRate,
      pitchShiftWithSpeed: this.state.pitchShiftWithSpeed,
      crossfadeSeconds: this.state.crossfadeSeconds,
      sponsorBlockEnabled: this.state.sponsorBlockEnabled,
      autoplayEnabled: this.state.autoplayEnabled,
      audioOutputDeviceId: this.state.audioOutputDeviceId,
      shuffleMode: this.state.shuffleMode,
      repeatMode: this.state.repeatMode,
      autoCloudSync: this.state.autoCloudSync,
      lyricsTimingOffsetSeconds: this.state.lyricsTimingOffsetSeconds,
    };
    saveJson(STORAGE_KEYS.prefs, p);
  }

  private persistPlaylistTombstones(): void {
    const removedObj: Record<string, string[]> = {};
    for (const [plId, trackSet] of this.removedPlaylistTracks.entries()) {
      if (trackSet.size > 0) {
        removedObj[plId] = Array.from(trackSet);
      }
    }
    const payload: PersistedPlaylistTombstones = {
      deletedPlaylistIds: Array.from(this.deletedPlaylistIds),
      removedPlaylistTracks: removedObj,
    };
    saveJson(STORAGE_KEYS.playlistTombstones, payload);
  }

  private currentTargetVolume(): number {
    return this.state.isMuted ? 0 : this.state.volume;
  }

  private clearActiveFadeTimer(): void {
    if (this.activeFadeTimer !== null) {
      window.clearTimeout(this.activeFadeTimer);
      this.activeFadeTimer = null;
    }
    if (this.pendingSwitchFadeResolve) {
      const resolveSwitch = this.pendingSwitchFadeResolve;
      this.pendingSwitchFadeResolve = null;
      resolveSwitch();
    }
  }

  private safeCurrentGain(fallback = 1.0): number {
    if (!this.gainNode) return fallback;
    const val = this.gainNode.gain.value;
    return Number.isFinite(val) ? Math.max(0.001, Math.min(1.0, val)) : fallback;
  }

  private cancelActiveFade(): void {
    this.fadeGeneration += 1;
    this.clearActiveFadeTimer();
    this.isFadingPause = false;
    if (this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      const cur = this.safeCurrentGain(1.0);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(cur, now);
    }
  }

  private runFallbackVolumeRamp(
    fromVol: number,
    toVol: number,
    durationMs: number,
    fGen: number,
    onComplete?: () => void
  ): void {
    this.clearActiveFadeTimer();
    const clampedFrom = Math.max(0, Math.min(1, fromVol));
    const clampedTo = Math.max(0, Math.min(1, toVol));
    if (durationMs <= 16 || Math.abs(clampedTo - clampedFrom) < 0.002) {
      this.audio.volume = clampedTo;
      onComplete?.();
      return;
    }
    const startAt = Date.now();
    const stepMs = 18;
    const tick = () => {
      if (fGen !== this.fadeGeneration) return;
      const elapsed = Date.now() - startAt;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth cubic ease-out for natural perceived loudness curve
      const eased = 1 - Math.pow(1 - t, 3);
      this.audio.volume = Math.max(0, Math.min(1, clampedFrom + (clampedTo - clampedFrom) * eased));
      if (t >= 1) {
        this.activeFadeTimer = null;
        onComplete?.();
      } else {
        this.activeFadeTimer = window.setTimeout(tick, stepMs);
      }
    };
    this.audio.volume = clampedFrom;
    this.activeFadeTimer = window.setTimeout(tick, stepMs);
  }

  private triggerPlayingFadeIn(): void {
    if (!this.pendingFadeInOnPlaying || this.isFadingPause) return;
    this.pendingFadeInOnPlaying = false;
    const durationSec = Math.max(0.05, this.pendingFadeInDurationSec || 0.18);
    if (this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      const startGain = this.safeCurrentGain(0.001);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(startGain, now);
      this.gainNode.gain.exponentialRampToValueAtTime(1.0, now + durationSec);
    } else {
      const targetVol = this.currentTargetVolume();
      if (targetVol <= 0.001) {
        this.audio.volume = 0;
      } else {
        const fGen = ++this.fadeGeneration;
        this.runFallbackVolumeRamp(
          Math.max(0.001, Math.min(targetVol, this.audio.volume)),
          targetVol,
          Math.round(durationSec * 1000),
          fGen
        );
      }
    }
  }

  private fadeDownAndPauseForSwitch(durationMs: number, expectedPlayGen: number): Promise<void> {
    if (this.audio.paused || !this.audio.getAttribute('src')) {
      try {
        this.audio.pause();
      } catch {
        // ignore
      }
      return Promise.resolve();
    }
    const fGen = ++this.fadeGeneration;
    this.clearActiveFadeTimer();
    return new Promise<void>((resolve) => {
      this.pendingSwitchFadeResolve = resolve;
      const finish = () => {
        if (expectedPlayGen === this.playGeneration && fGen === this.fadeGeneration) {
          try {
            this.audio.pause();
          } catch {
            // ignore
          }
          if (this.gainNode && this.audioCtx) {
            const t = this.audioCtx.currentTime;
            this.gainNode.gain.cancelScheduledValues(t);
            this.gainNode.gain.setValueAtTime(0.001, t);
          }
        }
        if (this.pendingSwitchFadeResolve === resolve) {
          this.pendingSwitchFadeResolve = null;
        }
        resolve();
      };

      if (this.gainNode && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        const cur = this.safeCurrentGain(1.0);
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(cur, now);
        this.gainNode.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
        this.activeFadeTimer = window.setTimeout(() => {
          this.activeFadeTimer = null;
          finish();
        }, durationMs);
      } else {
        const startVol = Math.max(0.001, this.audio.volume || this.currentTargetVolume());
        this.runFallbackVolumeRamp(startVol, 0.001, durationMs, fGen, finish);
      }
    });
  }

  /**
   * Cancels any scheduled end-of-track crossfade timer WITHOUT spiking gainNode back to 1.0
   * before pause or track switch (eliminates audible volume-spike clicks).
   */
  private cancelPendingCrossfade(): void {
    if (this.crossfadeTimerHandle !== null) {
      window.clearTimeout(this.crossfadeTimerHandle);
      this.crossfadeTimerHandle = null;
    }
    this.crossfadeInProgress = false;
    if (this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      const cur = this.safeCurrentGain(1.0);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(cur, now);
    }
  }

  private ensureAudioGraph(): void {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    let createdCtx: AudioContext | null = null;
    try {
      createdCtx = new Ctx();
      const source = createdCtx.createMediaElementSource(this.audio);
      const eqNodes = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = createdCtx!.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.1;
        filter.gain.value = this.state.eqBands[idx] ?? 0;
        return filter;
      });
      const toneFilter = createdCtx.createBiquadFilter();
      toneFilter.type = 'allpass';
      toneFilter.frequency.value = 20000;

      const dryGain = createdCtx.createGain();
      const wetGain = createdCtx.createGain();
      const convolver = createdCtx.createConvolver();
      convolver.buffer = createStereoHallImpulse(createdCtx, 2.3, 2.6);

      const panner = createdCtx.createStereoPanner();
      panner.pan.value = 0;

      // Native WebAudio LFO for 8D Spatial Panning (butter-smooth even when minimized to tray!)
      const lfoOsc = createdCtx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.value = 0.16; // ~6.25s per 360° L<->R orbit
      const lfoDepth = createdCtx.createGain();
      lfoDepth.gain.value = 0;
      lfoOsc.connect(lfoDepth);
      lfoDepth.connect(panner.pan);
      lfoOsc.start();

      // Dedicated crossfade/fade gain (always rests at 1.0 when playing) separated from master user volume
      const crossfadeGain = createdCtx.createGain();
      crossfadeGain.gain.value = 1.0;

      const volumeGain = createdCtx.createGain();
      volumeGain.gain.value = this.state.isMuted ? 0 : this.state.volume;

      const analyser = createdCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.74;

      let node: AudioNode = source;
      for (const eq of eqNodes) {
        node.connect(eq);
        node = eq;
      }
      node.connect(toneFilter);
      toneFilter.connect(dryGain);
      toneFilter.connect(convolver);
      convolver.connect(wetGain);

      dryGain.connect(panner);
      wetGain.connect(panner);
      panner.connect(crossfadeGain);
      crossfadeGain.connect(volumeGain);
      volumeGain.connect(analyser);
      analyser.connect(createdCtx.destination);

      // Auto-recover AudioContext after Windows audio device switches or system sleep/wake
      createdCtx.onstatechange = () => {
        if (!this.audioCtx || this.audioCtx !== createdCtx) return;
        const st = createdCtx.state as string;
        if ((st === 'suspended' || st === 'interrupted') && this.state.isPlaying && !this.audio.paused && !this.isFadingPause) {
          void createdCtx.resume().catch(() => undefined);
        }
      };

      this.audioCtx = createdCtx;
      this.sourceNode = source;
      this.eqNodes = eqNodes;
      this.toneFilterNode = toneFilter;
      this.dryGainNode = dryGain;
      this.wetGainNode = wetGain;
      this.convolverNode = convolver;
      this.pannerNode = panner;
      this.spatialLfoOsc = lfoOsc;
      this.spatialLfoDepth = lfoDepth;
      this.gainNode = crossfadeGain;
      this.volumeGainNode = volumeGain;
      this.analyserNode = analyser;
      this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.timeDomainBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.audio.volume = 1;
      if (this.state.audioOutputDeviceId !== 'default') {
        void this.applyOutputSink(this.state.audioOutputDeviceId).then((ok) => {
          if (!ok && this.state.audioOutputDeviceId !== 'default') {
            void this.applyOutputSink('default');
            this.emit({ audioOutputDeviceId: 'default' });
            this.persistPrefs();
          }
        });
      }
      this.applyReverbAndToneDSP();
      this.syncSpatial8DLFO();
    } catch {
      void createdCtx?.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }

  private applyReverbAndToneDSP(): void {
    const wet = Math.max(0, Math.min(1, this.state.reverbWet));
    if (this.dryGainNode && this.wetGainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      this.dryGainNode.gain.setTargetAtTime(1 - wet * 0.35, now, 0.03);
      this.wetGainNode.gain.setTargetAtTime(wet * 0.85, now, 0.03);
    }
    if (this.toneFilterNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      if (this.state.toneFilterMode === 'underwater') {
        this.toneFilterNode.type = 'lowpass';
        this.toneFilterNode.frequency.setTargetAtTime(540, now, 0.04);
        this.toneFilterNode.Q.setTargetAtTime(1.4, now, 0.04);
      } else if (this.state.toneFilterMode === 'lofi') {
        this.toneFilterNode.type = 'bandpass';
        this.toneFilterNode.frequency.setTargetAtTime(1350, now, 0.04);
        this.toneFilterNode.Q.setTargetAtTime(0.65, now, 0.04);
      } else {
        this.toneFilterNode.type = 'allpass';
        this.toneFilterNode.frequency.setTargetAtTime(20000, now, 0.04);
        this.toneFilterNode.Q.setTargetAtTime(0.7, now, 0.04);
      }
    }
  }

  private syncSpatial8DLFO(): void {
    if (!this.audioCtx || !this.pannerNode || !this.spatialLfoDepth) {
      return;
    }
    const now = this.audioCtx.currentTime;
    const shouldOrbit =
      this.state.spatial8DEnabled &&
      this.state.isPlaying &&
      !this.audio.paused &&
      !this.isFadingPause;
    this.spatialLfoDepth.gain.setTargetAtTime(shouldOrbit ? 0.88 : 0, now, 0.08);
    if (!shouldOrbit) {
      this.pannerNode.pan.setTargetAtTime(0, now, 0.08);
    }
  }

  private startPlaybackClock(): void {
    if (this.playbackClockHandle !== null) return;
    const tick = (ts: number) => {
      this.playbackClockHandle = window.requestAnimationFrame(tick);
      if (this.state.isSeeking || !this.state.isPlaying || this.audio.paused) return;
      if (ts - this.lastClockEmitAt < 30) return; // Smooth ~33fps React update synced to VSync for razor-sharp lyrics
      const ct = this.audio.currentTime || 0;
      if (Math.abs(ct - this.state.currentTime) >= 0.025) {
        this.lastClockEmitAt = ts;
        this.emit({ currentTime: ct });
      }
    };
    this.playbackClockHandle = window.requestAnimationFrame(tick);
  }

  private stopPlaybackClock(): void {
    if (this.playbackClockHandle !== null) {
      window.cancelAnimationFrame(this.playbackClockHandle);
      this.playbackClockHandle = null;
    }
  }

  private applyPlaybackSpeedAndPitch(): void {
    const baseRate = Math.max(0.65, Math.min(1.5, this.state.playbackRate));
    const nudge = Number.isFinite(this.listenSyncNudgeFactor) ? this.listenSyncNudgeFactor : 1.0;
    const effectiveRate = Math.max(0.65, Math.min(1.5, baseRate * nudge));
    this.audio.playbackRate = effectiveRate;
    const preserve = !this.state.pitchShiftWithSpeed;
    const el = this.audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in el) el.preservesPitch = preserve;
    if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = preserve;
  }

  private resetListenSyncNudge(): void {
    if (this.listenSyncNudgeFactor !== 1.0) {
      this.listenSyncNudgeFactor = 1.0;
      this.applyPlaybackSpeedAndPitch();
    }
  }

  private addAudioListener<K extends keyof HTMLMediaElementEventMap>(
    type: K,
    handler: (ev: HTMLMediaElementEventMap[K]) => void
  ): void {
    this.audio.addEventListener(type, handler);
    this.audioCleanupFns.push(() => this.audio.removeEventListener(type, handler));
  }

  private bindAudioEvents(): void {
    this.addAudioListener('timeupdate', () => {
      if (this.state.isSeeking) return;
      const now = Date.now();
      const ct = this.audio.currentTime || 0;
      const dur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.state.currentTrack?.durationSeconds || this.state.duration;

      if (this.lastTickTimestamp > 0 && !this.audio.paused) {
        const deltaSec = Math.min(2, (now - this.lastTickTimestamp) / 1000);
        if (deltaSec > 0.25 && this.state.currentTrack) {
          this.accumulateListening(this.state.currentTrack, deltaSec);
        }
      }
      this.lastTickTimestamp = now;

      if (this.state.sponsorBlockEnabled && this.sponsorSegments.length > 0) {
        for (const seg of this.sponsorSegments) {
          const key = `${seg.startSeconds.toFixed(1)}-${seg.endSeconds.toFixed(1)}`;
          if (!this.skippedSegmentKeys.has(key) && ct >= seg.startSeconds && ct < seg.endSeconds - 0.5) {
            this.skippedSegmentKeys.add(key);
            this.audio.currentTime = seg.endSeconds;
            break;
          }
        }
      }

      // Smooth Crossfade near end of track
      const effectiveRemaining = (dur - ct) / Math.max(0.65, this.state.playbackRate);
      if (
        !this.audio.paused &&
        !this.isFadingPause &&
        this.state.crossfadeSeconds > 0 &&
        this.state.repeatMode !== 'one' &&
        !this.crossfadeInProgress &&
        dur > 20 &&
        effectiveRemaining > 0.3 &&
        effectiveRemaining <= this.state.crossfadeSeconds &&
        this.hasNextTrack()
      ) {
        this.crossfadeInProgress = true;
        if (!this.state.isMuted) {
          this.fadeGainTo(0.04, effectiveRemaining * 0.8);
        }
        const expectedGen = this.playGeneration;
        this.crossfadeTimerHandle = window.setTimeout(() => {
          this.crossfadeTimerHandle = null;
          this.crossfadeInProgress = false;
          if (expectedGen === this.playGeneration) {
            void this.nextTrack(true, true);
          }
        }, Math.max(350, effectiveRemaining * 750));
      }

      if (now - this.lastMediaSessionPosAt >= 1000) {
        this.lastMediaSessionPosAt = now;
        this.updateMediaSessionPositionState(ct, dur);
      }

      this.emit({ currentTime: ct, duration: dur });
    });

    const applyPendingSeek = () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.emit({ duration: this.audio.duration });
        this.updateMediaSessionPositionState(this.audio.currentTime || 0, this.audio.duration);
        this.maybeRetryLyricsWithRealDuration(this.audio.duration, this.playGeneration);
      }
      if (this.pendingSeekSeconds !== null && this.audio.readyState >= 1) {
        const target = this.pendingSeekSeconds;
        this.pendingSeekSeconds = null;
        try {
          this.audio.currentTime = Math.max(0, Math.min(this.audio.duration || target, target));
        } catch {
          // ignore
        }
      }
    };

    this.addAudioListener('loadedmetadata', applyPendingSeek);
    this.addAudioListener('canplay', applyPendingSeek);

    this.addAudioListener('play', () => {
      this.lastTickTimestamp = Date.now();
      this.emit({ isPlaying: true, playbackError: null });
      this.setMediaSessionPlaybackState('playing');
      this.updateMediaSessionPositionState();
      this.startPlaybackClock();
      this.syncSpatial8DLFO();
      this.syncAudioEnergyLoop();
      this.broadcastSyncIfHost();
    });

    this.addAudioListener('playing', () => {
      // Only reset auto-retry budget once media frames are buffered and actual playback begins
      this.streamAutoRetryTrackId = null;
      this.streamAutoRetryCount = 0;
      if (this.pendingFadeInOnPlaying && !this.isFadingPause) {
        this.triggerPlayingFadeIn();
      }
    });

    this.addAudioListener('pause', () => {
      this.lastTickTimestamp = 0;
      this.cancelPendingCrossfade();
      this.pendingFadeInOnPlaying = false;
      this.seekResumePlaying = false;
      this.stopPlaybackClock();
      if (!this.isApplyingRemoteSync) {
        this.resetListenSyncNudge();
      }
      this.emit({ isPlaying: false });
      this.setMediaSessionPlaybackState('paused');
      this.updateMediaSessionPositionState();
      this.syncSpatial8DLFO();
      this.syncAudioEnergyLoop();
      this.broadcastSyncIfHost();
    });

    this.addAudioListener('seeked', () => {
      const shouldResumeAfterSeek = this.seekResumePlaying;
      this.seekResumePlaying = false;
      if (shouldResumeAfterSeek && this.audio.paused) {
        this.cancelActiveFade();
        this.ensureAudioGraph();
        void this.smoothResume(120);
      }
      if (!this.state.isSeeking) {
        this.emit({ currentTime: this.audio.currentTime || this.state.currentTime });
      }
      this.updateMediaSessionPositionState();
    });

    this.addAudioListener('ended', () => {
      this.cancelPendingCrossfade();
      if (this.state.repeatMode === 'one') {
        this.cancelActiveFade();
        this.audio.currentTime = 0;
        void this.smoothResume(120);
        return;
      }
      void this.nextTrack(true, false);
    });

    this.addAudioListener('error', () => {
      const track = this.state.currentTrack;
      if (!track || !this.audio.getAttribute('src')) return;
      this.cancelPendingCrossfade();
      // Silent 1x auto-recovery for stale preloaded tickets or transient CDN/proxy errors
      const attempts = this.streamAutoRetryTrackId === track.id ? this.streamAutoRetryCount : 0;
      if (window.auroraAPI && attempts < 1) {
        this.streamAutoRetryTrackId = track.id;
        this.streamAutoRetryCount = attempts + 1;
        this.preloadedStreams.delete(track.id);
        const resumeSec =
          Number.isFinite(this.audio.currentTime) && this.audio.currentTime > 1
            ? this.audio.currentTime
            : this.pendingSeekSeconds;
        void this.loadAndStartTrack(track, true, resumeSec);
        return;
      }
      this.setMediaSessionPlaybackState('paused');
      this.emit({
        isPlaying: false,
        isLoadingStream: false,
        playbackError: 'Stream gagal dimuat. Klik Coba putar ulang untuk memuat stream baru.',
      });
    });

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => this.play());
        navigator.mediaSession.setActionHandler('pause', () => this.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => void this.nextTrack());
        navigator.mediaSession.setActionHandler('previoustrack', () => void this.previousTrack());
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
            this.commitSeek(details.seekTime);
          }
        });
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const offset = typeof details.seekOffset === 'number' && Number.isFinite(details.seekOffset) ? details.seekOffset : 10;
          this.commitSeek(Math.max(0, this.state.currentTime - offset));
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const offset = typeof details.seekOffset === 'number' && Number.isFinite(details.seekOffset) ? details.seekOffset : 10;
          this.commitSeek(this.state.currentTime + offset);
        });
      } catch {
        // Ignore unsupported media session actions
      }
    }
  }

  private bindBridgeEvents(): void {
    const api = window.auroraAPI;
    if (!api) return;

    this.unsubMediaKey = api.onMediaKey((action) => {
      if (action === 'playPause') this.togglePlayPause();
      else if (action === 'next') void this.nextTrack();
      else if (action === 'previous') void this.previousTrack();
    });

    this.unsubSyncState = api.sync.onStateChanged((listenRoom) => {
      if (!listenRoom.isActive || listenRoom.isHost) {
        this.resetListenSyncNudge();
      }
      this.emit({ listenRoom });
    });

    this.unsubRemoteSync = api.sync.onRemoteSync((payload) => {
      void this.applyRemoteSync(payload);
    });
  }

  public dispose(): void {
    this.cancelPendingCrossfade();
    this.cancelActiveFade();
    this.stopPlaybackClock();
    this.stopAudioEnergyLoop(false);
    this.energyListeners.clear();
    if (this.cloudPushDebounceHandle !== null) {
      window.clearTimeout(this.cloudPushDebounceHandle);
      this.cloudPushDebounceHandle = null;
    }
    try {
      this.spatialLfoOsc?.stop();
      this.spatialLfoOsc?.disconnect();
      this.spatialLfoDepth?.disconnect();
    } catch {
      // ignore oscillator stop errors
    }
    this.spatialLfoOsc = null;
    this.spatialLfoDepth = null;
    this.unsubMediaKey?.();
    this.unsubSyncState?.();
    this.unsubRemoteSync?.();
    this.audioCleanupFns.forEach((fn) => fn());
    this.audioCleanupFns = [];
    if (this.sleepTimerHandle) {
      window.clearInterval(this.sleepTimerHandle);
      this.sleepTimerHandle = null;
    }
    this.sleepTimerEndAt = null;
    this.audio.pause();
    this.audio.src = '';
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
  }

  public clearLocalStreamCache(): void {
    this.preloadedStreams.clear();
  }

  private async bootstrap(): Promise<void> {
    const api = window.auroraAPI;
    if (!api) {
      this.emit({
        homeShelves: DEMO_HOME_SHELVES,
        currentTrack: DEMO_TRACKS[1],
        queue: DEMO_TRACKS,
        currentIndex: 1,
        currentTime: 74,
        duration: DEMO_TRACKS[1].durationSeconds,
        streamBadge: 'Aurora Music',
        lyrics: DEMO_LYRICS,
        likedTracks: DEMO_TRACKS.slice(0, 4),
        localPlaylists: DEMO_LOCAL_PLAYLISTS,
        ytPlaylists: DEMO_COLLECTIONS.filter((c) => c.kind === 'playlist'),
        ytAlbums: DEMO_COLLECTIONS.filter((c) => c.kind === 'album'),
        history: DEMO_HISTORY,
        statsById: DEMO_STATS,
        streakDays: 14,
        listenedToday: true,
        totalMinutesListened: 342,
      });
      return;
    }

    this.emit({ isLoadingHome: true });
    try {
      const [session, offlineTracks, offlineStorageStats, listenRoom] = await Promise.all([
        api.auth.getSummary(),
        api.offline.list(),
        api.offline.getStorageStats().catch(() => ({
          usedBytes: 0,
          trackCount: 0,
          maxCacheMB: 250 as OfflineCacheLimitMB,
        })),
        api.sync.getState(),
      ]);
      this.emit({ session, offlineTracks, offlineStorageStats, listenRoom });
      await this.refreshHomeAndAccount();
    } catch {
      this.emit({ homeShelves: DEMO_HOME_SHELVES, isLoadingHome: false });
    }
  }

  public async refreshHomeAndAccount(): Promise<void> {
    const api = window.auroraAPI;
    if (!api) {
      this.emit({ homeShelves: DEMO_HOME_SHELVES, isLoadingHome: false });
      return;
    }
    this.emit({ isLoadingHome: true });
    try {
      const shelves = await api.yt.getHome();
      const patch: Partial<AuroraPlayerSnapshot> = {
        homeShelves: shelves.length > 0 ? shelves : DEMO_HOME_SHELVES,
        isLoadingHome: false,
      };
      if (this.state.session.isSignedIn) {
        const [ytHistory, ytLiked, ytPlaylists, ytAlbums] = await Promise.all([
          api.yt.getHistory().catch(() => []),
          api.yt.getLiked().catch(() => []),
          api.yt.getPlaylists().catch(() => []),
          api.yt.getAlbums().catch(() => []),
        ]);
        patch.ytHistory = ytHistory;
        patch.ytPlaylists = ytPlaylists;
        patch.ytAlbums = ytAlbums;
        if (ytLiked.length > 0) {
          const merged = this.mergeTracks(ytLiked, this.state.likedTracks);
          patch.likedTracks = merged;
          saveJson(STORAGE_KEYS.liked, merged);
        }
      }
      this.emit(patch);
      if (this.state.session.isSignedIn && this.state.autoCloudSync) {
        void this.syncCloudAccountNow();
      }
    } catch {
      this.emit({ homeShelves: DEMO_HOME_SHELVES, isLoadingHome: false });
    }
  }

  public setAutoCloudSync(enabled: boolean): void {
    this.emit({ autoCloudSync: enabled });
    this.persistPrefs();
    if (enabled && this.state.session.isSignedIn) {
      void this.syncCloudAccountNow();
    }
  }

  private scheduleCloudSyncPush(): void {
    if (!this.state.session.isSignedIn || !this.state.autoCloudSync || !window.auroraAPI?.cloud) {
      return;
    }
    if (this.cloudPushDebounceHandle !== null) {
      window.clearTimeout(this.cloudPushDebounceHandle);
    }
    this.cloudPushDebounceHandle = window.setTimeout(() => {
      this.cloudPushDebounceHandle = null;
      void this.syncCloudAccountNow();
    }, 4_000);
  }

  private getTombstonesRecord(): {
    deletedPlaylistIds: string[];
    removedPlaylistTracks: Record<string, string[]>;
  } {
    const removedObj: Record<string, string[]> = {};
    for (const [plId, trackSet] of this.removedPlaylistTracks.entries()) {
      if (trackSet.size > 0) {
        removedObj[plId] = Array.from(trackSet);
      }
    }
    return {
      deletedPlaylistIds: Array.from(this.deletedPlaylistIds),
      removedPlaylistTracks: removedObj,
    };
  }

  /**
   * 3-Device 1-Account Sync (`AURORA_SYNC_V2:` RFC-1951 Raw Deflate):
   * Pulls private YouTube Music vault, conflict-free merges streak days, total minutes,
   * top track play stats, play history, playlists & tombstones, then pushes the merged V2 snapshot back.
   */
  public async syncCloudAccountNow(): Promise<void> {
    const api = window.auroraAPI;
    if (!api?.cloud || !this.state.session.isSignedIn || this.cloudSyncInFlight) return;

    this.cloudSyncInFlight = true;
    this.emit({ cloudSyncState: 'syncing' });
    const appliedDeletedIds = new Set(this.deletedPlaylistIds);
    const appliedRemovedTracks = new Map<string, Set<string>>();
    for (const [plId, trackSet] of this.removedPlaylistTracks.entries()) {
      appliedRemovedTracks.set(plId, new Set(trackSet));
    }
    try {
      const vault = await api.cloud.pullVault();
      if (vault.playlistId) {
        this.cloudSyncVaultPlaylistId = vault.playlistId;
      }

      // Include any local deletions recorded while pullVault was in flight
      for (const plId of this.deletedPlaylistIds) {
        appliedDeletedIds.add(plId);
      }
      for (const [plId, trackSet] of this.removedPlaylistTracks.entries()) {
        const mergedSet = appliedRemovedTracks.get(plId) ?? new Set<string>();
        for (const tid of trackSet) mergedSet.add(tid);
        appliedRemovedTracks.set(plId, mergedSet);
      }

      let activeDayKeys = Array.isArray(this.streakCache.activeDayKeys)
        ? [...this.streakCache.activeDayKeys]
        : [];
      let totalSeconds = this.streakCache.totalSeconds;
      let statsById = this.state.statsById;
      let history = this.state.history;
      let localPlaylists = this.state.localPlaylists;
      let tombstonesRecord = this.getTombstonesRecord();

      if (vault.rawBlob) {
        const remote = await decodeCloudSyncBlob(vault.rawBlob);
        if (remote) {
          const sanitizedRemote = applyPlaylistDeletionTombstones(remote, {
            deletedPlaylistIds: appliedDeletedIds,
            removedPlaylistTracks: appliedRemovedTracks,
          });
          const merged = mergeCloudSyncState(
            {
              activeDayKeys,
              totalSeconds,
              statsById,
              history,
              localPlaylists,
              deletedPlaylistIds: tombstonesRecord.deletedPlaylistIds,
              removedPlaylistTracks: tombstonesRecord.removedPlaylistTracks,
            },
            sanitizedRemote,
            {
              deletedPlaylistIds: appliedDeletedIds,
              removedPlaylistTracks: appliedRemovedTracks,
            }
          );
          activeDayKeys = merged.activeDayKeys;
          totalSeconds = merged.totalSeconds;
          statsById = merged.statsById;
          history = merged.history;
          localPlaylists = merged.localPlaylists;
          tombstonesRecord = {
            deletedPlaylistIds: merged.deletedPlaylistIds,
            removedPlaylistTracks: merged.removedPlaylistTracks,
          };

          // Sync merged tombstones into local engine state so remote deletions propagate cleanly
          this.deletedPlaylistIds = new Set(merged.deletedPlaylistIds);
          this.removedPlaylistTracks = new Map<string, Set<string>>();
          for (const [plId, tids] of Object.entries(merged.removedPlaylistTracks)) {
            if (tids.length > 0) this.removedPlaylistTracks.set(plId, new Set(tids));
          }
          this.persistPlaylistTombstones();

          const nextStreak = computeStreakFromDayKeys(activeDayKeys, todayKey());
          const latestKey = activeDayKeys[activeDayKeys.length - 1] || this.streakCache.lastDateKey;
          this.streakCache = {
            days: nextStreak,
            lastDateKey: latestKey,
            totalSeconds,
            activeDayKeys,
          };
          saveJson(STORAGE_KEYS.streak, this.streakCache);
          saveJson(STORAGE_KEYS.stats, statsById);
          saveJson(STORAGE_KEYS.history, history);
          saveJson(STORAGE_KEYS.playlists, localPlaylists);

          this.emit({
            streakDays: nextStreak,
            listenedToday: activeDayKeys.includes(todayKey()),
            totalMinutesListened: Math.floor(totalSeconds / 60),
            statsById,
            history,
            localPlaylists,
          });
        }
      }

      const payload = buildCloudSyncPayload({
        activeDayKeys,
        totalSeconds,
        statsById,
        history,
        localPlaylists,
        deletedPlaylistIds: tombstonesRecord.deletedPlaylistIds,
        removedPlaylistTracks: tombstonesRecord.removedPlaylistTracks,
      });
      const encoded = await encodeCloudSyncBlob(payload);
      const pushRes = await api.cloud.pushVault(encoded, this.cloudSyncVaultPlaylistId);
      if (pushRes.ok && pushRes.playlistId) {
        this.cloudSyncVaultPlaylistId = pushRes.playlistId;
      } else if (!pushRes.ok) {
        this.cloudSyncVaultPlaylistId = undefined;
      }
      this.emit({
        cloudSyncState: pushRes.ok ? 'synced' : 'error',
        lastCloudSyncAt: pushRes.ok ? Date.now() : this.state.lastCloudSyncAt,
      });
    } catch {
      this.emit({ cloudSyncState: 'error' });
    } finally {
      this.cloudSyncInFlight = false;
    }
  }

  public async signInYouTubeMusic(): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    const session = await api.auth.signIn();
    this.emit({ session });
    if (session.isSignedIn) {
      await this.refreshHomeAndAccount();
    }
  }

  public async signOutYouTubeMusic(): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    if (this.cloudPushDebounceHandle !== null) {
      window.clearTimeout(this.cloudPushDebounceHandle);
      this.cloudPushDebounceHandle = null;
    }
    const session = await api.auth.signOut();
    this.cloudSyncVaultPlaylistId = undefined;
    this.deletedPlaylistIds.clear();
    this.removedPlaylistTracks.clear();
    this.persistPlaylistTombstones();
    this.emit({
      session,
      ytHistory: [],
      ytPlaylists: [],
      ytAlbums: [],
      cloudSyncState: 'idle',
      lastCloudSyncAt: null,
    });
    await this.refreshHomeAndAccount();
  }

  private mergeTracks(primary: Track[], secondary: Track[]): Track[] {
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of [...primary, ...secondary]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    return out;
  }

  private fadeGainTo(target: number, durationSec: number): void {
    if (!this.gainNode || !this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    this.gainNode.gain.cancelScheduledValues(now);
    this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, now);
    this.gainNode.gain.linearRampToValueAtTime(Math.max(0.001, target), now + Math.max(0.05, durationSec));
  }

  private hasNextTrack(): boolean {
    if (this.state.queue.length === 0) return false;
    if (this.state.currentIndex + 1 < this.state.queue.length) return true;
    return this.state.repeatMode === 'all';
  }

  public async resolvePlayableTrack(track: Track): Promise<Track | null> {
    if (!(track.source === 'spotify' && track.id.startsWith('sp_'))) {
      return track;
    }
    const api = window.auroraAPI;
    if (!api?.spotify?.resolveTrack) {
      return track;
    }
    try {
      const matched = await api.spotify.resolveTrack(track);
      return matched || null;
    } catch {
      return null;
    }
  }

  private recordSessionPlayed(trackId: string): void {
    this.recentlyPlayedSessionIDs.delete(trackId);
    this.recentlyPlayedSessionIDs.add(trackId);
    while (this.recentlyPlayedSessionIDs.size > 50) {
      const oldest = this.recentlyPlayedSessionIDs.values().next().value;
      if (oldest) this.recentlyPlayedSessionIDs.delete(oldest);
      else break;
    }
  }

  private getPlayCountMap(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const [id, stat] of Object.entries(this.state.statsById)) {
      counts[id] = stat.playCount;
    }
    return counts;
  }

  public async playTrack(
    rawTrack: Track,
    contextQueue: Track[] = [],
    source: QueueSource = 'home'
  ): Promise<void> {
    this.cancelPendingCrossfade();
    this.navGeneration += 1;
    const reqGen = ++this.playRequestGeneration;
    let track = rawTrack;
    if (rawTrack.source === 'spotify' && rawTrack.id.startsWith('sp_')) {
      this.emit({ isLoadingStream: true, playbackError: null });
      const resolved = await this.resolvePlayableTrack(rawTrack);
      if (reqGen !== this.playRequestGeneration) return;
      if (!resolved) {
        this.emit({
          isLoadingStream: false,
          playbackError: `Tidak dapat menemukan audio YouTube Music untuk "${rawTrack.title}".`,
        });
        return;
      }
      track = resolved;
    }
    if (reqGen !== this.playRequestGeneration) return;

    // Preserve search context & Spotify catalog entries cleanly instead of wiping contextQueue to 1 track!
    const preservedContext = contextQueue.map((item) => (item.id === rawTrack.id ? track : item));

    this.activeQueueSource = source;
    this.manualUpNextIDs.clear();
    this.recordSessionPlayed(track.id);

    const deduped = this.mergeTracks([track], preservedContext);
    const fullList =
      preservedContext.length > 0 && preservedContext.some((t) => t.id === track.id)
        ? this.mergeTracks(preservedContext, [])
        : deduped;

    this.originalPlaylistOrder = [...fullList];
    let nextQueue = [...fullList];
    if (this.state.shuffleMode === 'standard' && fullList.length > 1) {
      nextQueue = fisherYatesShuffle(fullList, track);
    } else if (this.state.shuffleMode === 'smart' && fullList.length > 1) {
      nextQueue = smartShuffleQueue(
        fullList,
        track,
        this.state.ytHistory,
        new Set(this.state.likedTracks.map((t) => t.id)),
        this.recentlyPlayedSessionIDs,
        this.getPlayCountMap()
      );
    }

    const idx = Math.max(
      0,
      nextQueue.findIndex((t) => t.id === track.id)
    );

    this.pausedWhileLoading = false;
    this.streamAutoRetryTrackId = null;
    this.streamAutoRetryCount = 0;
    this.emit({
      currentTrack: track,
      queue: nextQueue,
      currentIndex: idx,
      smartInjectedTrackIDs: [],
      currentTime: 0,
      duration: track.durationSeconds || 0,
      playbackError: null,
      translatedLines: null,
      translateLang: 'off',
    });

    await this.loadAndStartTrack(track);
    if (reqGen !== this.playRequestGeneration) return;

    if (
      this.state.shuffleMode === 'smart' ||
      (this.state.autoplayEnabled && nextQueue.length <= 2)
    ) {
      void this.hydrateSmartQueueTail(track, source, false);
    } else {
      void this.preloadNextTrack();
    }
  }

  private async hydrateSmartQueueTail(
    seed: Track,
    source: QueueSource,
    appendAtEnd = false
  ): Promise<void> {
    const hGen = ++this.hydrateGeneration;
    const expectedShuffle = this.state.shuffleMode;
    const api = window.auroraAPI;
    let radio: Track[] = [];
    if (api) {
      try {
        const res = await api.yt.getNext(seed.id, seed.playlistId);
        radio = Array.isArray(res) ? res : [];
      } catch {
        radio = [];
      }
    } else {
      radio = DEMO_TRACKS.filter((t) => t.id !== seed.id);
    }

    if (
      hGen !== this.hydrateGeneration ||
      this.state.currentTrack?.id !== seed.id ||
      this.state.shuffleMode !== expectedShuffle
    ) {
      return;
    }

    const curated = curateNextTracks(
      {
        seed,
        radioCandidates: radio,
        ytMusicHistory: this.state.ytHistory,
        likedTrackIDs: new Set(this.state.likedTracks.map((t) => t.id)),
        localRecent: this.state.history.map((h) => h.track),
        recentlyPlayedSessionIDs: this.recentlyPlayedSessionIDs,
        playCountById: this.getPlayCountMap(),
      },
      24
    );

    if (curated.length === 0) return;

    const existingIds = new Set(this.state.queue.map((t) => t.id));
    if (appendAtEnd || this.state.currentIndex >= this.state.queue.length - 1) {
      // CRITICAL FIX: Always append curated tracks when reaching end of ANY playlist under autoplay!
      const extras = curated.filter((t) => !existingIds.has(t.id));
      if (extras.length > 0) {
        const mergedSmart = new Set([
          ...this.state.smartInjectedTrackIDs,
          ...extras.map((e) => e.id),
        ]);
        this.emit({
          queue: [...this.state.queue, ...extras],
          smartInjectedTrackIDs: Array.from(mergedSmart),
        });
      }
    } else if (this.state.shuffleMode === 'smart') {
      const head = this.state.queue.slice(0, this.state.currentIndex + 1);
      const tail = this.state.queue.slice(this.state.currentIndex + 1);
      const freshCurated = curated.filter((t) => !existingIds.has(t.id));
      const { tracks, injectedIDs } = interleaveSmartRecommendations(tail, freshCurated, 2);
      const mergedSmart = new Set([...this.state.smartInjectedTrackIDs, ...injectedIDs]);
      this.emit({
        queue: [...head, ...tracks],
        smartInjectedTrackIDs: Array.from(mergedSmart),
      });
    } else if (this.state.queue.length <= 2 || (source === 'search' && this.originalPlaylistOrder.length <= 1)) {
      const extras = curated.filter((t) => !existingIds.has(t.id));
      if (extras.length > 0) {
        const mergedSmart = new Set([
          ...this.state.smartInjectedTrackIDs,
          ...extras.map((e) => e.id),
        ]);
        this.emit({
          queue: [...this.state.queue, ...extras],
          smartInjectedTrackIDs: Array.from(mergedSmart),
        });
      }
    }
    void this.preloadNextTrack();
  }

  private async loadAndStartTrack(
    track: Track,
    forceRefresh = false,
    initialSeekSeconds: number | null = null,
    fromCrossfade = false
  ): Promise<void> {
    this.cancelPendingCrossfade();
    this.cancelActiveFade();
    const gen = ++this.playGeneration;
    this.sponsorSegments = [];
    this.skippedSegmentKeys.clear();
    this.seekResumePlaying = false;
    this.pendingSeekSeconds = initialSeekSeconds;
    this.didRetryLyricsWithRealDuration = false;
    if (this.pendingRemoteSyncTarget && this.pendingRemoteSyncTarget.trackId !== track.id) {
      this.pendingRemoteSyncTarget = null;
    }
    this.recordHistoryEntry(track);
    this.updateMediaSessionMetadata(track);

    const api = window.auroraAPI;
    if (!api) {
      this.emit({
        isLoadingStream: false,
        isPlaying: true,
        streamBadge: 'Aurora Music',
        lyrics: DEMO_LYRICS,
      });
      return;
    }

    // Smooth 120ms fade-down on manual track switches (runs in parallel with stream resolve for 0ms extra lag!),
    // while error/forceRefresh retries stop immediately for instant recovery.
    const shouldFadeOutPrev =
      !forceRefresh &&
      !fromCrossfade &&
      !this.audio.paused &&
      Boolean(this.audio.getAttribute('src'));

    let fadeOutPromise: Promise<void> = Promise.resolve();
    if (shouldFadeOutPrev) {
      fadeOutPromise = this.fadeDownAndPauseForSwitch(120, gen).then(() => {
        if (gen !== this.playGeneration) return;
        try {
          this.audio.removeAttribute('src');
          this.audio.load();
        } catch {
          // ignore
        }
      });
    } else {
      try {
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch {
        // ignore
      }
    }

    this.emit({ isLoadingStream: true, isPlaying: false, playbackError: null });
    void this.fetchLyricsAndSponsorBlock(track, gen, false);

    let usedPreloadedCache = false;
    try {
      const cached = !forceRefresh ? this.preloadedStreams.get(track.id) : undefined;
      let resolved: PreloadedStreamEntry;
      if (cached && cached.expiresAt > Date.now()) {
        resolved = cached;
        usedPreloadedCache = true;
      } else {
        const info = await api.yt.resolveStream(track.id, this.state.quality, forceRefresh);
        if (gen !== this.playGeneration) return;
        const realExpiresAt =
          typeof info.expiresAt === 'number' && info.expiresAt > Date.now() + 60_000
            ? info.expiresAt - 120_000
            : Date.now() + STREAM_PRELOAD_TTL_MS;
        resolved = {
          streamUrl: info.streamUrl,
          durationSeconds: info.durationSeconds,
          badge: info.badge,
          expiresAt: realExpiresAt,
        };
        this.preloadedStreams.set(track.id, resolved);
        if (this.preloadedStreams.size > 30) {
          const oldest = this.preloadedStreams.keys().next().value;
          if (oldest) this.preloadedStreams.delete(oldest);
        }
      }

      await fadeOutPromise;
      if (gen !== this.playGeneration) return;

      this.ensureAudioGraph();
      this.resetListenSyncNudge();
      this.audio.src = resolved.streamUrl;
      this.applyPlaybackSpeedAndPitch();

      const targetVol = this.currentTargetVolume();
      const fadeInSec =
        fromCrossfade && this.state.crossfadeSeconds > 0
          ? Math.min(1.2, this.state.crossfadeSeconds * 0.4)
          : 0.18;
      this.pendingFadeInDurationSec = fadeInSec;
      this.pendingFadeInOnPlaying = targetVol > 0;

      if (this.gainNode && this.volumeGainNode && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        this.volumeGainNode.gain.cancelScheduledValues(now);
        this.volumeGainNode.gain.setValueAtTime(targetVol, now);
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(targetVol > 0 ? (fromCrossfade ? 0.08 : 0.001) : 1.0, now);
      } else {
        this.audio.volume = targetVol > 0 ? Math.min(targetVol, 0.001) : 0;
      }

      const nextDuration =
        resolved.durationSeconds && resolved.durationSeconds > 0
          ? resolved.durationSeconds
          : track.durationSeconds;

      // Consume any remote sync update queued while this stream was resolving
      let shouldStartPlayback = true;
      if (this.pendingRemoteSyncTarget && this.pendingRemoteSyncTarget.trackId === track.id) {
        const pendingSync = this.pendingRemoteSyncTarget;
        this.pendingRemoteSyncTarget = null;
        const elapsedSec = pendingSync.isPlaying
          ? Math.max(0, (Date.now() - pendingSync.capturedAtMs) / 1000)
          : 0;
        const rawTarget = pendingSync.targetPosition + elapsedSec;
        const clampedTarget =
          nextDuration > 0 ? Math.max(0, Math.min(nextDuration - 0.2, rawTarget)) : Math.max(0, rawTarget);
        this.pendingSeekSeconds = clampedTarget;
        shouldStartPlayback = pendingSync.isPlaying;
      }

      this.emit({
        isLoadingStream: false,
        streamBadge: resolved.badge,
        duration: nextDuration,
        ...(this.pendingSeekSeconds !== null ? { currentTime: this.pendingSeekSeconds } : {}),
      });

      // Fix duration === 0 race: if initial lyrics fetch ran without duration and resolveStream gave us real duration
      if (nextDuration > 15) {
        this.maybeRetryLyricsWithRealDuration(nextDuration, gen);
      }

      if (this.pausedWhileLoading) {
        shouldStartPlayback = false;
        this.pausedWhileLoading = false;
      }

      if (shouldStartPlayback) {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume().catch(() => undefined);
          if (gen !== this.playGeneration) return;
        }
        if (this.pausedWhileLoading) {
          this.pausedWhileLoading = false;
          this.pendingFadeInOnPlaying = false;
        } else {
          await this.audio.play();
          if (gen !== this.playGeneration) return;
          // Safety net if buffer was already ready and 'playing' fired before handler or in sync playback
          if (this.pendingFadeInOnPlaying && this.audio.readyState >= 3) {
            this.triggerPlayingFadeIn();
          }
        }
      } else {
        this.pendingFadeInOnPlaying = false;
      }
      this.broadcastSyncIfHost();
    } catch (err) {
      if (gen !== this.playGeneration) return;
      this.pendingFadeInOnPlaying = false;
      const attempts = this.streamAutoRetryTrackId === track.id ? this.streamAutoRetryCount : 0;
      if (usedPreloadedCache && !forceRefresh && attempts < 1) {
        this.streamAutoRetryTrackId = track.id;
        this.streamAutoRetryCount = attempts + 1;
        this.preloadedStreams.delete(track.id);
        await this.loadAndStartTrack(track, true, initialSeekSeconds, fromCrossfade);
        return;
      }
      this.emit({
        isLoadingStream: false,
        isPlaying: false,
        playbackError: err instanceof Error ? err.message : 'Gagal memuat stream audio.',
      });
    }
  }

  private async preloadNextTrack(): Promise<void> {
    const api = window.auroraAPI;
    if (!api || this.state.queue.length === 0) return;
    const nextIdx =
      this.state.currentIndex + 1 < this.state.queue.length
        ? this.state.currentIndex + 1
        : this.state.repeatMode === 'all'
          ? 0
          : -1;
    if (nextIdx < 0) return;
    const next = this.state.queue[nextIdx];
    if (!next || next.id === this.state.currentTrack?.id) return;
    if (next.source === 'spotify' && next.id.startsWith('sp_')) return;

    const existing = this.preloadedStreams.get(next.id);
    if (existing && existing.expiresAt > Date.now()) return;
    if (this.preloadingIds.has(next.id)) return;

    const requestedQuality = this.state.quality;
    this.preloadingIds.add(next.id);
    try {
      const info = await api.yt.resolveStream(next.id, requestedQuality, false, true);
      if (this.state.quality !== requestedQuality) return;
      const realExpiresAt =
        typeof info.expiresAt === 'number' && info.expiresAt > Date.now() + 60_000
          ? info.expiresAt - 120_000
          : Date.now() + STREAM_PRELOAD_TTL_MS;
      this.preloadedStreams.set(next.id, {
        streamUrl: info.streamUrl,
        durationSeconds: info.durationSeconds,
        badge: info.badge,
        expiresAt: realExpiresAt,
      });
      while (this.preloadedStreams.size > 30) {
        const oldest = this.preloadedStreams.keys().next().value;
        if (oldest) this.preloadedStreams.delete(oldest);
        else break;
      }
    } catch {
      // Non-critical prefetch failure
    } finally {
      this.preloadingIds.delete(next.id);
    }
  }

  private maybeRetryLyricsWithRealDuration(realDuration: number, gen: number): void {
    const track = this.state.currentTrack;
    if (
      !track ||
      gen !== this.playGeneration ||
      !Number.isFinite(realDuration) ||
      realDuration <= 15 ||
      this.didRetryLyricsWithRealDuration ||
      this.lastLyricsTrackId !== track.id ||
      this.lastLyricsFetchDuration > 15
    ) {
      return;
    }
    const needsRefetch =
      !this.state.lyrics ||
      !this.state.lyrics.isSynced ||
      isSpeedModifiedTrackTitle(track.title);
    if (needsRefetch) {
      this.didRetryLyricsWithRealDuration = true;
      void this.fetchLyricsAndSponsorBlock(
        { ...track, durationSeconds: Math.round(realDuration) },
        gen,
        true
      );
    }
  }

  private async fetchLyricsAndSponsorBlock(
    track: Track,
    gen: number,
    isDurationRefetch = false
  ): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    const lGen = ++this.lyricsFetchGeneration;
    this.lastLyricsTrackId = track.id;
    this.lastLyricsFetchDuration = track.durationSeconds || 0;
    if (!isDurationRefetch) {
      this.emit({ isLoadingLyrics: true, lyrics: null });
      // Fetch SponsorBlock independently so a duration-triggered lyrics refetch never drops segments
      void api.lyrics
        .sponsorBlock(track.id)
        .then((segments) => {
          if (gen !== this.playGeneration) return;
          this.sponsorSegments = Array.isArray(segments) ? segments : [];
        })
        .catch(() => {
          if (gen === this.playGeneration) {
            this.sponsorSegments = [];
          }
        });
    }
    try {
      const rawLyrics = await api.lyrics
        .fetch(track.title, track.artist, track.durationSeconds, track.id)
        .catch(() => null);
      if (gen !== this.playGeneration || lGen !== this.lyricsFetchGeneration) return;
      const effectiveDur =
        track.durationSeconds > 15
          ? track.durationSeconds
          : Number.isFinite(this.audio.duration) && this.audio.duration > 15
            ? this.audio.duration
            : this.state.duration;
      const parsedLyrics = buildTrackLyrics(rawLyrics, effectiveDur, track.title);
      if (isDurationRefetch) {
        // Only overwrite existing lyrics if refetch improved (got synced or non-null)
        if (parsedLyrics && (parsedLyrics.isSynced || !this.state.lyrics)) {
          this.emit({ lyrics: parsedLyrics, isLoadingLyrics: false });
        } else {
          this.emit({ isLoadingLyrics: false });
        }
      } else {
        this.emit({ lyrics: parsedLyrics, isLoadingLyrics: false });
        // If duration arrived while initial fetch was in flight with 0s duration, trigger recovery now
        if (this.lastLyricsFetchDuration <= 15 && this.state.duration > 15) {
          this.maybeRetryLyricsWithRealDuration(this.state.duration, gen);
        }
      }
    } catch {
      if (gen === this.playGeneration && lGen === this.lyricsFetchGeneration) {
        this.emit({ isLoadingLyrics: false });
      }
    }
  }

  public setLyricsTimingOffset(offsetSeconds: number): void {
    const clamped = Math.max(
      -2.5,
      Math.min(2.5, Number((Number.isFinite(offsetSeconds) ? offsetSeconds : 0).toFixed(1)))
    );
    this.emit({ lyricsTimingOffsetSeconds: clamped });
    this.persistPrefs();
  }

  public nudgeLyricsTimingOffset(deltaSeconds: number): void {
    this.setLyricsTimingOffset(this.state.lyricsTimingOffsetSeconds + deltaSeconds);
  }

  public async setLyricsTranslation(lang: LyricsTranslateLang): Promise<void> {
    if (lang === 'off') {
      this.emit({ translateLang: 'off', translatedLines: null, isTranslatingLyrics: false });
      return;
    }
    const lyrics = this.state.lyrics;
    if (!lyrics || lyrics.lines.length === 0) return;

    const gen = this.playGeneration;
    this.emit({ translateLang: lang, isTranslatingLyrics: true });
    const api = window.auroraAPI;
    if (!api) {
      this.emit({
        isTranslatingLyrics: false,
        translatedLines: lyrics.lines.map((l) => `[${lang.toUpperCase()}] ${l.text}`),
      });
      return;
    }
    try {
      const translated = await api.lyrics.translate(
        lyrics.lines.map((l) => l.text),
        lang
      );
      if (gen !== this.playGeneration) return;
      this.emit({ translatedLines: translated, isTranslatingLyrics: false });
    } catch {
      if (gen === this.playGeneration) {
        this.emit({ isTranslatingLyrics: false });
      }
    }
  }

  public play(): void {
    void this.smoothResume();
  }

  public pause(): void {
    this.smoothPause();
  }

  public smoothPause(durationMs = 220): void {
    if (!window.auroraAPI) {
      this.pausedWhileLoading = false;
      this.emit({ isPlaying: false });
      return;
    }
    if (this.isFadingPause) {
      if (this.state.isLoadingStream) this.pausedWhileLoading = true;
      return;
    }

    // Always cancel any pending smoothResume / fade-in even if audio is currently paused or still loading
    const fGen = ++this.fadeGeneration;
    this.clearActiveFadeTimer();
    this.pendingFadeInOnPlaying = false;
    if (this.state.isLoadingStream) {
      this.pausedWhileLoading = true;
    }

    if (this.audio.paused) {
      if (this.state.isPlaying) this.emit({ isPlaying: false });
      this.setMediaSessionPlaybackState('paused');
      return;
    }

    this.cancelPendingCrossfade();
    this.isFadingPause = true;
    this.emit({ isPlaying: false });
    this.setMediaSessionPlaybackState('paused');
    this.syncSpatial8DLFO();

    if (this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      const cur = this.safeCurrentGain(1.0);
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(cur, now);
      this.gainNode.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
      this.activeFadeTimer = window.setTimeout(() => {
        if (fGen !== this.fadeGeneration) return;
        this.activeFadeTimer = null;
        this.isFadingPause = false;
        this.audio.pause();
        if (this.gainNode && this.audioCtx) {
          const t = this.audioCtx.currentTime;
          this.gainNode.gain.cancelScheduledValues(t);
          this.gainNode.gain.setValueAtTime(0.001, t);
        }
      }, durationMs);
    } else {
      const startVol = Math.max(0.001, this.audio.volume || this.currentTargetVolume());
      this.runFallbackVolumeRamp(startVol, 0.001, durationMs, fGen, () => {
        this.isFadingPause = false;
        this.audio.pause();
        this.audio.volume = this.currentTargetVolume();
      });
    }
  }

  public async smoothResume(durationMs = 180): Promise<void> {
    this.pausedWhileLoading = false;
    if (!this.state.currentTrack) {
      const fallback = this.state.homeShelves.flatMap((s) => s.tracks)[0] || DEMO_TRACKS[0];
      if (fallback) void this.playTrack(fallback, this.state.homeShelves.flatMap((s) => s.tracks), 'home');
      return;
    }
    if (!window.auroraAPI) {
      this.emit({ isPlaying: true });
      return;
    }
    // If stream is currently resolving, clearing pausedWhileLoading lets loadAndStartTrack start playback cleanly
    if (this.state.isLoadingStream && this.audio.paused) {
      return;
    }
    // Idempotent: already playing cleanly
    if (!this.audio.paused && !this.isFadingPause) {
      if (!this.state.isPlaying) this.emit({ isPlaying: true });
      return;
    }

    const wasMidFadeOut = this.isFadingPause;
    const fGen = ++this.fadeGeneration;
    this.clearActiveFadeTimer();
    this.isFadingPause = false;
    this.pendingFadeInOnPlaying = false;
    this.ensureAudioGraph();

    if (!this.audio.src) {
      void this.loadAndStartTrack(this.state.currentTrack, true);
      return;
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => undefined);
      if (fGen !== this.fadeGeneration) return;
    }

    const targetVol = this.currentTargetVolume();
    if (this.gainNode && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      const startGain = wasMidFadeOut ? this.safeCurrentGain(0.001) : 0.001;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(startGain, now);
    } else {
      const startVol = wasMidFadeOut
        ? Math.max(0.001, Math.min(targetVol, this.audio.volume))
        : Math.min(targetVol, 0.001);
      this.audio.volume = startVol;
    }

    if (this.audio.paused) {
      try {
        await this.audio.play();
      } catch {
        return;
      }
      if (fGen !== this.fadeGeneration) return;
    } else if (wasMidFadeOut) {
      this.lastTickTimestamp = Date.now();
      this.emit({ isPlaying: true, playbackError: null });
      this.setMediaSessionPlaybackState('playing');
      this.updateMediaSessionPositionState();
      this.startPlaybackClock();
      this.syncSpatial8DLFO();
      this.syncAudioEnergyLoop();
      this.broadcastSyncIfHost();
    }

    // Ramp smoothly UP only AFTER playback has started
    if (this.gainNode && this.audioCtx) {
      const t = this.audioCtx.currentTime;
      const cur = this.safeCurrentGain(0.001);
      this.gainNode.gain.cancelScheduledValues(t);
      this.gainNode.gain.setValueAtTime(cur, t);
      this.gainNode.gain.exponentialRampToValueAtTime(1.0, t + durationMs / 1000);
    } else if (targetVol <= 0.001) {
      this.audio.volume = 0;
    } else {
      this.runFallbackVolumeRamp(Math.max(0.001, this.audio.volume), targetVol, durationMs, fGen);
    }
  }

  public togglePlayPause(): void {
    if (!this.state.currentTrack) {
      const fallback = this.state.homeShelves.flatMap((s) => s.tracks)[0] || DEMO_TRACKS[0];
      if (fallback) void this.playTrack(fallback, this.state.homeShelves.flatMap((s) => s.tracks), 'home');
      return;
    }
    if (!window.auroraAPI) {
      this.emit({ isPlaying: !this.state.isPlaying });
      return;
    }
    if (this.audio.paused || this.isFadingPause) {
      void this.smoothResume();
    } else {
      this.smoothPause();
    }
  }

  public retryCurrentStream(): void {
    if (this.state.currentTrack) {
      this.pausedWhileLoading = false;
      this.streamAutoRetryTrackId = null;
      this.streamAutoRetryCount = 0;
      this.preloadedStreams.delete(this.state.currentTrack.id);
      void this.loadAndStartTrack(this.state.currentTrack, true);
    }
  }

  public beginSeek(previewSeconds: number): void {
    this.cancelPendingCrossfade();
    if (!this.state.isSeeking) {
      this.seekResumePlaying = this.state.isPlaying || !this.audio.paused;
    }
    const maxDur =
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : this.state.duration || 0;
    this.emit({
      isSeeking: true,
      currentTime: Math.max(0, Math.min(maxDur, previewSeconds)),
    });
  }

  public commitSeek(targetSeconds: number, forcePlay = false): void {
    this.cancelPendingCrossfade();
    const maxDur =
      Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : this.state.duration || this.state.currentTrack?.durationSeconds || 0;
    const clamped = Math.max(0, Math.min(Math.max(0, maxDur - 0.2), targetSeconds));
    const shouldResume = forcePlay || this.seekResumePlaying || this.state.isPlaying;
    this.seekResumePlaying = shouldResume;
    this.emit({ isSeeking: false, currentTime: clamped });
    this.updateMediaSessionPositionState(clamped, maxDur);

    if (!window.auroraAPI) {
      if (forcePlay) this.emit({ isPlaying: true });
      return;
    }
    if (forcePlay) {
      this.pausedWhileLoading = false;
    }
    if (this.state.isLoadingStream) {
      this.pendingSeekSeconds = clamped;
      return;
    }
    if (!this.audio.src) {
      if (this.state.currentTrack) {
        void this.loadAndStartTrack(this.state.currentTrack, false, clamped);
      }
      return;
    }
    if (this.audio.readyState < 1) {
      this.pendingSeekSeconds = clamped;
      if (shouldResume) {
        this.cancelActiveFade();
        this.ensureAudioGraph();
        void this.smoothResume(120);
      }
      return;
    }
    try {
      // Micro-duck 25ms across seek jump when actively playing (and not waiting on initial fade-in) to eliminate click/pop
      if (
        !this.audio.paused &&
        !this.isFadingPause &&
        !this.pendingFadeInOnPlaying &&
        this.gainNode &&
        this.audioCtx
      ) {
        const now = this.audioCtx.currentTime;
        const cur = this.safeCurrentGain(1.0);
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(cur, now);
        this.gainNode.gain.linearRampToValueAtTime(0.05, now + 0.01);
        this.audio.currentTime = clamped;
        this.gainNode.gain.linearRampToValueAtTime(1.0, now + 0.035);
      } else {
        this.audio.currentTime = clamped;
      }
      if (shouldResume) {
        this.ensureAudioGraph();
        if (this.audio.paused || this.isFadingPause) {
          void this.smoothResume(120);
        }
      }
      this.broadcastSyncIfHost();
    } catch {
      this.pendingSeekSeconds = clamped;
    }
  }

  public seekAndPlay(targetSeconds: number): void {
    this.commitSeek(targetSeconds, true);
  }

  private async ensureResolvedQueueTrackAt(index: number): Promise<Track | null> {
    const raw = this.state.queue[index];
    if (!raw) return null;
    if (!(raw.source === 'spotify' && raw.id.startsWith('sp_'))) return raw;
    const resolved = await this.resolvePlayableTrack(raw);
    if (!resolved) return null;
    const nextQueue = this.state.queue.map((t, i) => (i === index ? resolved : t));
    this.originalPlaylistOrder = this.originalPlaylistOrder.map((t) => (t.id === raw.id ? resolved : t));
    this.emit({ queue: nextQueue });
    return resolved;
  }

  public async nextTrack(fromAutoAdvance = false, fromCrossfade = false): Promise<void> {
    this.cancelPendingCrossfade();
    if (this.state.queue.length === 0) return;
    if (this.nextTrackInFlight && fromAutoAdvance) return;

    const myNavGen = ++this.navGeneration;
    this.nextTrackInFlight = true;
    try {
      // Fix manual Next on 1-track queue (including repeatMode === 'one')
      if (!fromAutoAdvance && this.state.queue.length === 1) {
        if (this.state.autoplayEnabled && this.state.currentTrack && this.state.repeatMode !== 'one') {
          await this.hydrateSmartQueueTail(this.state.currentTrack, this.activeQueueSource, true);
          if (myNavGen !== this.navGeneration) return;
        }
        if (this.state.queue.length <= 1) {
          this.commitSeek(0, true);
          return;
        }
      }

      let nextIdx = this.state.currentIndex + 1;
      if (nextIdx >= this.state.queue.length) {
        if (this.state.repeatMode === 'all') {
          nextIdx = 0;
        } else if (this.state.autoplayEnabled && this.state.currentTrack) {
          await this.hydrateSmartQueueTail(this.state.currentTrack, this.activeQueueSource, true);
          if (myNavGen !== this.navGeneration) return;
          if (this.state.currentIndex + 1 < this.state.queue.length) {
            nextIdx = this.state.currentIndex + 1;
          } else if (!fromAutoAdvance) {
            nextIdx = 0;
          } else {
            this.setMediaSessionPlaybackState('paused');
            this.emit({ isPlaying: false });
            return;
          }
        } else if (!fromAutoAdvance && this.state.queue.length > 1) {
          nextIdx = 0;
        } else {
          this.setMediaSessionPlaybackState('paused');
          this.emit({ isPlaying: false });
          return;
        }
      }

      // Skip past any unresolvable Spotify placeholder entries instead of stalling silently
      let resolvedIdx = nextIdx;
      let target: Track | null = null;
      const maxAttempts = Math.min(this.state.queue.length, 6);
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const candidateIdx =
          attempt === 0
            ? nextIdx
            : nextIdx + attempt < this.state.queue.length
              ? nextIdx + attempt
              : this.state.repeatMode === 'all'
                ? (nextIdx + attempt) % this.state.queue.length
                : -1;
        if (candidateIdx < 0 || candidateIdx >= this.state.queue.length) break;
        const candidate = await this.ensureResolvedQueueTrackAt(candidateIdx);
        if (myNavGen !== this.navGeneration) return;
        if (candidate) {
          resolvedIdx = candidateIdx;
          target = candidate;
          break;
        }
      }
      if (!target) {
        this.setMediaSessionPlaybackState('paused');
        this.emit({
          isPlaying: false,
          playbackError: 'Tidak dapat memutar lagu berikutnya di antrean.',
        });
        return;
      }

      this.pausedWhileLoading = false;
      this.manualUpNextIDs.delete(target.id);
      this.streamAutoRetryTrackId = null;
      this.streamAutoRetryCount = 0;
      this.recordSessionPlayed(target.id);
      this.emit({
        currentTrack: target,
        currentIndex: resolvedIdx,
        currentTime: 0,
        duration: target.durationSeconds || 0,
        translatedLines: null,
        translateLang: 'off',
      });
      await this.loadAndStartTrack(target, false, null, fromCrossfade);
      if (myNavGen !== this.navGeneration) return;
      void this.preloadNextTrack();
    } finally {
      if (myNavGen === this.navGeneration) {
        this.nextTrackInFlight = false;
      }
    }
  }

  public async previousTrack(): Promise<void> {
    this.cancelPendingCrossfade();
    const liveTime =
      Number.isFinite(this.audio.currentTime) && this.audio.currentTime > 0
        ? this.audio.currentTime
        : this.state.currentTime;
    if (liveTime > 3.5) {
      this.commitSeek(0);
      return;
    }
    if (this.state.queue.length === 0) return;
    if (this.state.currentIndex <= 0 && this.state.repeatMode !== 'all') {
      this.commitSeek(0);
      return;
    }
    const myNavGen = ++this.navGeneration;
    const prevIdx =
      this.state.currentIndex > 0
        ? this.state.currentIndex - 1
        : this.state.queue.length - 1;
    const target = await this.ensureResolvedQueueTrackAt(prevIdx);
    if (myNavGen !== this.navGeneration || !target) return;

    this.pausedWhileLoading = false;
    this.manualUpNextIDs.delete(target.id);
    this.streamAutoRetryTrackId = null;
    this.streamAutoRetryCount = 0;
    this.recordSessionPlayed(target.id);
    this.emit({
      currentTrack: target,
      currentIndex: prevIdx,
      currentTime: 0,
      duration: target.durationSeconds || 0,
      translatedLines: null,
      translateLang: 'off',
    });
    await this.loadAndStartTrack(target);
    if (myNavGen !== this.navGeneration) return;
    void this.preloadNextTrack();
  }

  public async jumpToQueueIndex(index: number): Promise<void> {
    this.cancelPendingCrossfade();
    if (index < 0 || index >= this.state.queue.length) return;
    const myNavGen = ++this.navGeneration;
    const target = await this.ensureResolvedQueueTrackAt(index);
    if (myNavGen !== this.navGeneration || !target) return;

    this.pausedWhileLoading = false;
    this.manualUpNextIDs.delete(target.id);
    this.streamAutoRetryTrackId = null;
    this.streamAutoRetryCount = 0;
    this.recordSessionPlayed(target.id);
    this.emit({
      currentTrack: target,
      currentIndex: index,
      currentTime: 0,
      duration: target.durationSeconds || 0,
      translatedLines: null,
      translateLang: 'off',
    });
    await this.loadAndStartTrack(target);
    if (myNavGen !== this.navGeneration) return;
    void this.preloadNextTrack();
  }

  public playNextInQueue(track: Track): void {
    if (track.source === 'spotify' && track.id.startsWith('sp_')) {
      void this.resolvePlayableTrack(track).then((resolved) => {
        if (resolved) this.playNextInQueue(resolved);
      });
      return;
    }
    const currentId = this.state.currentTrack?.id;
    if (track.id === currentId) return;

    if (this.state.queue.length === 0) {
      this.originalPlaylistOrder = [track];
      this.manualUpNextIDs.add(track.id);
      this.emit({ queue: [track], currentIndex: -1 });
      void this.preloadNextTrack();
      return;
    }

    const currentIdx = Math.max(0, Math.min(this.state.queue.length - 1, this.state.currentIndex));
    // Deduplicate across the ENTIRE queue (including before currentIdx) while preserving currentIndex invariant
    const rawBefore = this.state.queue.slice(0, currentIdx + 1);
    const before = rawBefore.filter((t, i) => i === currentIdx || t.id !== track.id);
    const nextCurrentIdx = before.length - 1;
    const after = this.state.queue.slice(currentIdx + 1).filter((t) => t.id !== track.id);
    const nextQueue = [...before, track, ...after];

    // Keep originalPlaylistOrder synced & deduplicated
    if (this.originalPlaylistOrder.length === 0) {
      this.originalPlaylistOrder = [...nextQueue];
    } else {
      const cleanedOrig = this.originalPlaylistOrder.filter((t) => t.id !== track.id);
      const origCurIdx = currentId ? cleanedOrig.findIndex((t) => t.id === currentId) : -1;
      if (origCurIdx >= 0) {
        cleanedOrig.splice(origCurIdx + 1, 0, track);
      } else {
        cleanedOrig.push(track);
      }
      this.originalPlaylistOrder = cleanedOrig;
    }

    this.manualUpNextIDs.add(track.id);
    this.emit({ queue: nextQueue, currentIndex: nextCurrentIdx });
    void this.preloadNextTrack();
  }

  public addToQueue(track: Track): void {
    if (track.source === 'spotify' && track.id.startsWith('sp_')) {
      void this.resolvePlayableTrack(track).then((resolved) => {
        if (resolved) this.addToQueue(resolved);
      });
      return;
    }
    if (this.state.queue.some((t) => t.id === track.id)) return;
    const nextQueue = [...this.state.queue, track];
    if (!this.originalPlaylistOrder.some((t) => t.id === track.id)) {
      this.originalPlaylistOrder = [...this.originalPlaylistOrder, track];
    }
    this.emit({ queue: nextQueue });
    if (nextQueue.length === this.state.currentIndex + 2) {
      void this.preloadNextTrack();
    }
  }

  public removeFromQueueAt(index: number): void {
    if (index < 0 || index >= this.state.queue.length || index === this.state.currentIndex) return;
    const removed = this.state.queue[index];
    const nextQueue = this.state.queue.filter((_, idx) => idx !== index);
    const nextCurrentIdx = index < this.state.currentIndex ? this.state.currentIndex - 1 : this.state.currentIndex;
    if (removed) {
      this.originalPlaylistOrder = this.originalPlaylistOrder.filter((t) => t.id !== removed.id);
      this.manualUpNextIDs.delete(removed.id);
    }
    const nextSmartIds = removed
      ? this.state.smartInjectedTrackIDs.filter((id) => id !== removed.id)
      : this.state.smartInjectedTrackIDs;
    this.emit({
      queue: nextQueue,
      currentIndex: nextQueue.length === 0 ? -1 : nextCurrentIdx,
      smartInjectedTrackIDs: nextSmartIds,
    });
    void this.preloadNextTrack();
  }

  public reorderQueueItem(fromIndex: number, toIndex: number): void {
    const cur = this.state.currentIndex;
    if (
      fromIndex === toIndex ||
      fromIndex <= cur ||
      toIndex <= cur ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.state.queue.length ||
      toIndex >= this.state.queue.length
    ) {
      return;
    }
    const nextQueue = [...this.state.queue];
    const [moved] = nextQueue.splice(fromIndex, 1);
    nextQueue.splice(toIndex, 0, moved);
    if (this.state.shuffleMode === 'off') {
      this.originalPlaylistOrder = [...nextQueue];
    }
    this.emit({ queue: nextQueue });
    void this.preloadNextTrack();
  }

  public clearUpNext(): void {
    if (this.state.queue.length === 0) return;
    const cur = this.state.currentIndex;
    const kept = cur >= 0 ? this.state.queue.slice(0, cur + 1) : [];
    const keptIds = new Set(kept.map((t) => t.id));
    this.manualUpNextIDs.clear();
    this.originalPlaylistOrder = this.originalPlaylistOrder.filter((t) => keptIds.has(t.id));
    if (this.originalPlaylistOrder.length === 0 && kept.length > 0) {
      this.originalPlaylistOrder = [...kept];
    }
    this.emit({
      queue: kept,
      smartInjectedTrackIDs: this.state.smartInjectedTrackIDs.filter((id) => keptIds.has(id)),
    });
    void this.preloadNextTrack();
  }

  public cycleShuffleMode(): void {
    const order: ShuffleMode[] = ['off', 'standard', 'smart'];
    const nextMode = order[(order.indexOf(this.state.shuffleMode) + 1) % order.length];
    const current = this.state.currentTrack;

    // Always initialize originalPlaylistOrder if empty so shuffle never loses track list
    if (this.originalPlaylistOrder.length === 0 && this.state.queue.length > 0) {
      const smartSet = new Set(this.state.smartInjectedTrackIDs);
      const base = this.state.queue.filter((t) => !smartSet.has(t.id) || t.id === current?.id);
      this.originalPlaylistOrder = base.length > 0 ? [...base] : [...this.state.queue];
    }

    if (!current || this.originalPlaylistOrder.length === 0) {
      this.emit({ shuffleMode: nextMode });
      this.persistPrefs();
      return;
    }

    const curIdx = Math.max(0, Math.min(this.state.queue.length - 1, this.state.currentIndex));
    const backHistory = this.state.queue.slice(0, curIdx + 1);
    const backHistoryIds = new Set(backHistory.map((t) => t.id));
    const manualPinned = this.state.queue
      .slice(curIdx + 1)
      .filter((t) => this.manualUpNextIDs.has(t.id) && !backHistoryIds.has(t.id));
    const lockedIds = new Set([...backHistoryIds, ...manualPinned.map((t) => t.id)]);

    if (nextMode === 'off') {
      const hasCurrent = this.originalPlaylistOrder.some((t) => t.id === current.id);
      let baseRestored: Track[];
      if (hasCurrent) {
        baseRestored = [...this.originalPlaylistOrder];
      } else {
        // Preserve Back history before a smart-injected track, then append remaining original order
        const prevHistory = this.state.queue.slice(0, curIdx);
        const prefixIds = new Set([...prevHistory.map((t) => t.id), current.id]);
        const remainingOriginal = this.originalPlaylistOrder.filter((t) => !prefixIds.has(t.id));
        baseRestored = [...prevHistory, current, ...remainingOriginal];
      }
      const restoredWithoutManual = baseRestored.filter(
        (t) => t.id === current.id || !this.manualUpNextIDs.has(t.id)
      );
      const curPos = Math.max(
        0,
        restoredWithoutManual.findIndex((t) => t.id === current.id)
      );
      const restored = [
        ...restoredWithoutManual.slice(0, curPos + 1),
        ...manualPinned.filter((m) => m.id !== current.id),
        ...restoredWithoutManual.slice(curPos + 1),
      ];
      const finalIdx = Math.max(
        0,
        restored.findIndex((t) => t.id === current.id)
      );
      this.emit({
        shuffleMode: 'off',
        queue: restored,
        currentIndex: finalIdx,
        smartInjectedTrackIDs: [],
      });
    } else if (nextMode === 'standard') {
      const poolToShuffle = this.originalPlaylistOrder.filter((t) => !lockedIds.has(t.id));
      const shuffledTail = fisherYatesShuffleList(poolToShuffle);
      const nextQueue = [...backHistory, ...manualPinned, ...shuffledTail];
      const finalIdx = Math.max(
        0,
        nextQueue.findIndex((t) => t.id === current.id)
      );
      this.emit({
        shuffleMode: 'standard',
        queue: nextQueue,
        currentIndex: finalIdx,
        smartInjectedTrackIDs: [],
      });
      // Only hydrate radio if there are no remaining search/playlist tracks to shuffle
      if (shuffledTail.length === 0 && manualPinned.length === 0 && this.state.autoplayEnabled) {
        void this.hydrateSmartQueueTail(current, this.activeQueueSource, true);
      }
    } else {
      const poolToSmartShuffle = this.originalPlaylistOrder.filter((t) => !lockedIds.has(t.id));
      const smartTail =
        poolToSmartShuffle.length > 0
          ? smartShuffleQueue(
              [current, ...poolToSmartShuffle],
              current,
              this.state.ytHistory,
              new Set(this.state.likedTracks.map((t) => t.id)),
              this.recentlyPlayedSessionIDs,
              this.getPlayCountMap()
            ).slice(1)
          : [];
      const nextQueue = [...backHistory, ...manualPinned, ...smartTail];
      const finalIdx = Math.max(
        0,
        nextQueue.findIndex((t) => t.id === current.id)
      );
      this.emit({
        shuffleMode: 'smart',
        queue: nextQueue,
        currentIndex: finalIdx,
      });
      void this.hydrateSmartQueueTail(current, this.activeQueueSource, false);
    }
    this.persistPrefs();
    void this.preloadNextTrack();
  }

  public cycleRepeatMode(): void {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(this.state.repeatMode) + 1) % order.length];
    this.emit({ repeatMode: next });
    this.persistPrefs();
    if (next === 'all') {
      void this.preloadNextTrack();
    }
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.85));
    const isMuted = clamped === 0;
    if (this.volumeGainNode && this.audioCtx) {
      this.volumeGainNode.gain.setTargetAtTime(clamped, this.audioCtx.currentTime, 0.02);
    } else {
      this.audio.volume = clamped;
    }
    this.emit({ volume: clamped, isMuted });
    this.persistPrefs();
  }

  public toggleMute(): void {
    const nextMuted = !this.state.isMuted;
    const restoredVol = this.state.volume > 0 ? this.state.volume : 0.5;
    const effective = nextMuted ? 0 : restoredVol;
    if (this.volumeGainNode && this.audioCtx) {
      this.volumeGainNode.gain.setTargetAtTime(effective, this.audioCtx.currentTime, 0.02);
    } else {
      this.audio.volume = effective;
    }
    this.emit({ isMuted: nextMuted, volume: nextMuted ? this.state.volume : restoredVol });
    this.persistPrefs();
  }

  public setQuality(quality: AudioQuality): void {
    this.emit({ quality });
    this.persistPrefs();
    this.preloadedStreams.clear();
  }

  public setEQPreset(preset: AudioEQPresetId): void {
    const bands = [...EQ_PRESETS[preset].bands] as [number, number, number, number, number];
    this.applyEQBands(bands);
    this.emit({ eqPreset: preset, eqBands: bands });
    this.persistPrefs();
  }

  public setEQBand(index: number, db: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= EQ_FREQUENCIES.length) return;
    const clamped = Math.max(-12, Math.min(12, Number.isFinite(db) ? db : 0));
    const next = [...this.state.eqBands] as [number, number, number, number, number];
    next[index] = clamped;
    this.applyEQBands(next);
    this.emit({ eqPreset: 'custom', eqBands: next });
    this.persistPrefs();
  }

  private applyEQBands(bands: [number, number, number, number, number]): void {
    this.eqNodes.forEach((node, idx) => {
      if (this.audioCtx) {
        node.gain.setTargetAtTime(bands[idx] ?? 0, this.audioCtx.currentTime, 0.02);
      } else {
        node.gain.value = bands[idx] ?? 0;
      }
    });
  }

  public setMoodPreset(mood: PlaybackMoodPresetId): void {
    const cfg = MOOD_PRESETS[mood];
    this.emit({
      moodPreset: mood,
      playbackRate: cfg.rate,
      pitchShiftWithSpeed: cfg.pitchShift,
    });
    this.applyPlaybackSpeedAndPitch();
    this.updateMediaSessionPositionState();
    this.persistPrefs();
  }

  public setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.65, Math.min(1.5, Number.isFinite(rate) ? rate : 1.0));
    this.emit({ playbackRate: clamped });
    this.applyPlaybackSpeedAndPitch();
    this.updateMediaSessionPositionState();
    this.persistPrefs();
  }

  public setPitchShiftWithSpeed(enabled: boolean): void {
    this.emit({ pitchShiftWithSpeed: enabled });
    this.applyPlaybackSpeedAndPitch();
    this.persistPrefs();
  }

  public setCrossfadeSeconds(seconds: number): void {
    this.emit({ crossfadeSeconds: Math.max(0, Math.min(8, Math.round(seconds))) });
    this.persistPrefs();
  }

  public applyAudioEffectTemplate(templateId: AudioEffectTemplateId): void {
    const tpl = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === templateId) ?? AUDIO_EFFECT_TEMPLATES[0];
    this.ensureAudioGraph();
    const bands: [number, number, number, number, number] = [...tpl.bands];
    const moodMatch: PlaybackMoodPresetId =
      tpl.rate <= 0.80
        ? 'ultraSlowed'
        : tpl.rate <= 0.90
          ? 'slowed'
          : tpl.rate >= 1.22
            ? 'nightcore'
            : tpl.rate >= 1.12
              ? 'spedUp'
              : 'normal';
    this.emit({
      effectTemplate: tpl.id,
      eqPreset: tpl.eqPreset,
      eqBands: bands,
      moodPreset: moodMatch,
      playbackRate: tpl.rate,
      pitchShiftWithSpeed: tpl.pitchShift,
      spatial8DEnabled: tpl.spatial8D,
      reverbWet: tpl.reverbWet,
      toneFilterMode: tpl.toneFilter,
    });
    this.applyEQBands(bands);
    this.applyPlaybackSpeedAndPitch();
    this.updateMediaSessionPositionState();
    this.applyReverbAndToneDSP();
    this.syncSpatial8DLFO();
    this.persistPrefs();
  }

  public setSpatial8D(enabled: boolean): void {
    this.ensureAudioGraph();
    this.emit({ spatial8DEnabled: enabled });
    this.syncSpatial8DLFO();
    this.persistPrefs();
  }

  public setReverbWet(amount: number): void {
    this.ensureAudioGraph();
    const clamped = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 0));
    this.emit({ reverbWet: clamped });
    this.applyReverbAndToneDSP();
    this.persistPrefs();
  }

  public setToneFilterMode(mode: AudioToneFilterMode): void {
    this.ensureAudioGraph();
    this.emit({ toneFilterMode: mode });
    this.applyReverbAndToneDSP();
    this.persistPrefs();
  }

  public setSponsorBlockEnabled(enabled: boolean): void {
    this.emit({ sponsorBlockEnabled: enabled });
    this.persistPrefs();
  }

  public setAutoplayEnabled(enabled: boolean): void {
    this.emit({ autoplayEnabled: Boolean(enabled) });
    this.persistPrefs();
  }

  private async applyOutputSink(deviceId: string): Promise<boolean> {
    const isDefault = !deviceId || deviceId === 'default';
    const ctxTarget = isDefault ? '' : deviceId;
    const elTarget = isDefault ? 'default' : deviceId;

    const audioWithSink = this.audio as AudioElementWithSinkId;
    let elAttempted = false;
    let elOk = false;
    if (typeof audioWithSink.setSinkId === 'function') {
      elAttempted = true;
      try {
        await audioWithSink.setSinkId(elTarget);
        elOk = true;
      } catch {
        elOk = false;
      }
    }

    const ctxWithSink = this.audioCtx as AudioContextWithSinkId | null;
    if (ctxWithSink) {
      if (typeof ctxWithSink.setSinkId === 'function') {
        try {
          await ctxWithSink.setSinkId(ctxTarget);
          return true;
        } catch {
          return false;
        }
      }
      // AudioContext destination is active, so non-default switch requires AudioContext.setSinkId
      return isDefault;
    }

    return elAttempted ? elOk : isDefault;
  }

  public async setAudioOutputDevice(deviceId: string): Promise<boolean> {
    const normalized = typeof deviceId === 'string' && deviceId.trim().length > 0 ? deviceId.trim() : 'default';
    const ok = await this.applyOutputSink(normalized);
    if (!ok && normalized !== 'default') {
      await this.applyOutputSink('default');
      this.emit({ audioOutputDeviceId: 'default' });
      this.persistPrefs();
      return false;
    }
    this.emit({ audioOutputDeviceId: normalized });
    this.persistPrefs();
    return ok;
  }

  public setSleepTimer(minutes: number | null): void {
    if (this.sleepTimerHandle) {
      window.clearInterval(this.sleepTimerHandle);
      this.sleepTimerHandle = null;
    }
    if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) {
      this.sleepTimerEndAt = null;
      this.emit({ sleepTimerRemainingSeconds: null });
      return;
    }
    const endAt = Date.now() + minutes * 60_000;
    this.sleepTimerEndAt = endAt;
    this.emit({ sleepTimerRemainingSeconds: Math.ceil((endAt - Date.now()) / 1000) });
    this.sleepTimerHandle = window.setInterval(() => {
      if (this.sleepTimerEndAt === null) return;
      const rem = Math.ceil((this.sleepTimerEndAt - Date.now()) / 1000);
      if (rem <= 0) {
        if (this.sleepTimerHandle) window.clearInterval(this.sleepTimerHandle);
        this.sleepTimerHandle = null;
        this.sleepTimerEndAt = null;
        this.cancelPendingCrossfade();
        this.emit({ sleepTimerRemainingSeconds: null });
        this.smoothPause();
      } else if (rem !== this.state.sleepTimerRemainingSeconds) {
        this.emit({ sleepTimerRemainingSeconds: rem });
      }
    }, 1000);
  }

  public isLiked(trackId: string): boolean {
    return this.state.likedTracks.some((t) => t.id === trackId);
  }

  public async toggleLike(rawTrack: Track): Promise<void> {
    const track = (await this.resolvePlayableTrack(rawTrack)) ?? rawTrack;
    const alreadyLiked = this.isLiked(track.id);
    const nextLiked = alreadyLiked
      ? this.state.likedTracks.filter((t) => t.id !== track.id)
      : [track, ...this.state.likedTracks];
    saveJson(STORAGE_KEYS.liked, nextLiked);
    this.emit({ likedTracks: nextLiked });

    if (window.auroraAPI && this.state.session.isSignedIn && !track.id.startsWith('sp_')) {
      void window.auroraAPI.yt.setLike(track.id, !alreadyLiked);
    }
  }

  public createLocalPlaylist(title: string, tracks: Track[] = []): LocalPlaylist {
    const now = Date.now();
    const playlist: LocalPlaylist = {
      id: `local_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || 'Playlist Aurora',
      tracks,
      isSyncedWithYTMusic: false,
      createdAt: now,
      updatedAt: now,
    };
    const next = [playlist, ...this.state.localPlaylists];
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
    return playlist;
  }

  public renameLocalPlaylist(playlistId: string, newTitle: string): void {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;
    const now = Date.now();
    const next = this.state.localPlaylists.map((pl) =>
      pl.id === playlistId ? { ...pl, title: cleanTitle.slice(0, 80), updatedAt: now } : pl
    );
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
  }

  public reorderLocalPlaylistTracks(
    playlistId: string,
    fromIndex: number,
    toIndex: number
  ): void {
    if (fromIndex === toIndex) return;
    const now = Date.now();
    const next = this.state.localPlaylists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= pl.tracks.length ||
        toIndex >= pl.tracks.length
      ) {
        return pl;
      }
      const reordered = [...pl.tracks];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      return { ...pl, tracks: reordered, updatedAt: now };
    });
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
  }

  public addTrackToLocalPlaylist(playlistId: string, track: Track): void {
    if (track.source === 'spotify' && track.id.startsWith('sp_')) {
      void this.resolvePlayableTrack(track).then((resolved) => {
        if (resolved) this.addTrackToLocalPlaylist(playlistId, resolved);
      });
      return;
    }
    this.deletedPlaylistIds.delete(playlistId);
    const removedSet = this.removedPlaylistTracks.get(playlistId);
    if (removedSet) {
      removedSet.delete(track.id);
      if (removedSet.size === 0) this.removedPlaylistTracks.delete(playlistId);
    }
    this.persistPlaylistTombstones();

    const now = Date.now();
    const next = this.state.localPlaylists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      if (pl.tracks.some((t) => t.id === track.id)) return pl;
      return { ...pl, tracks: [...pl.tracks, track], updatedAt: now };
    });
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
  }

  public removeTrackFromLocalPlaylist(playlistId: string, trackId: string): void {
    const existingSet = this.removedPlaylistTracks.get(playlistId) ?? new Set<string>();
    const nextSet = new Set(existingSet);
    nextSet.add(trackId);
    this.removedPlaylistTracks.set(playlistId, nextSet);
    this.persistPlaylistTombstones();

    const now = Date.now();
    const next = this.state.localPlaylists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      return { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId), updatedAt: now };
    });
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
  }

  public deleteLocalPlaylist(playlistId: string): void {
    this.deletedPlaylistIds.add(playlistId);
    this.removedPlaylistTracks.delete(playlistId);
    this.persistPlaylistTombstones();

    const next = this.state.localPlaylists.filter((pl) => pl.id !== playlistId);
    saveJson(STORAGE_KEYS.playlists, next);
    this.emit({ localPlaylists: next });
    this.scheduleCloudSyncPush();
  }

  private async refreshOfflineState(): Promise<void> {
    const api = window.auroraAPI;
    if (!api?.offline) return;
    try {
      const [offlineTracks, offlineStorageStats] = await Promise.all([
        api.offline.list(),
        api.offline.getStorageStats(),
      ]);
      this.emit({ offlineTracks, offlineStorageStats });
    } catch {
      // ignore
    }
  }

  public async downloadOffline(rawTrack: Track): Promise<boolean> {
    const api = window.auroraAPI;
    if (!api) return false;
    const track = await this.resolvePlayableTrack(rawTrack);
    if (!track) return false;
    if (this.state.downloadingIds.includes(track.id)) return false;
    this.emit({ downloadingIds: [...this.state.downloadingIds, track.id] });
    try {
      await api.offline.download(track, this.state.quality);
      await this.refreshOfflineState();
      this.emit({
        downloadingIds: this.state.downloadingIds.filter((id) => id !== track.id),
      });
      return true;
    } catch {
      this.emit({
        downloadingIds: this.state.downloadingIds.filter((id) => id !== track.id),
      });
      return false;
    }
  }

  public async startBatchDownloadOffline(playlistId: string, tracks: Track[]): Promise<void> {
    const api = window.auroraAPI;
    if (!api || tracks.length === 0) return;

    const offlineIdSet = new Set(this.state.offlineTracks.map((r) => r.id));
    const inFlightSet = new Set(this.state.downloadingIds);
    const pending = tracks.filter((t) => !offlineIdSet.has(t.id) && !inFlightSet.has(t.id));
    if (pending.length === 0) return;

    const gen = ++this.batchDownloadGeneration;
    this.batchDownloadCancelled = false;
    let completed = 0;
    let failed = 0;
    const total = pending.length;

    this.emit({
      batchDownload: { playlistId, completed: 0, total, failed: 0, active: true },
    });

    let cursor = 0;
    const concurrency = 2;
    const worker = async () => {
      while (!this.batchDownloadCancelled && gen === this.batchDownloadGeneration) {
        const idx = cursor++;
        if (idx >= pending.length) break;
        const candidate = pending[idx];
        if (this.state.downloadingIds.includes(candidate.id)) {
          // Already downloading from an earlier overlapping request; skip without counting as failure
          completed += 1;
        } else {
          const ok = await this.downloadOffline(candidate);
          if (gen !== this.batchDownloadGeneration) break;
          if (ok) completed += 1;
          else failed += 1;
        }
        if (gen !== this.batchDownloadGeneration) break;
        this.emit({
          batchDownload: {
            playlistId,
            completed,
            total,
            failed,
            active: !this.batchDownloadCancelled && completed + failed < total,
          },
        });
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
    if (gen === this.batchDownloadGeneration) {
      this.emit({ batchDownload: null });
    }
  }

  public cancelBatchDownloadOffline(): void {
    this.batchDownloadCancelled = true;
    this.batchDownloadGeneration += 1;
    this.emit({ batchDownload: null });
  }

  public async setOfflineCacheLimit(limitMB: OfflineCacheLimitMB): Promise<void> {
    const api = window.auroraAPI;
    if (!api?.offline?.setCacheLimit) {
      this.emit({
        offlineStorageStats: {
          ...this.state.offlineStorageStats,
          maxCacheMB: limitMB,
        },
      });
      return;
    }
    try {
      const res = await api.offline.setCacheLimit(limitMB);
      this.preloadedStreams.clear();
      this.emit({
        offlineTracks: res.records,
        offlineStorageStats: {
          usedBytes: res.usedBytes,
          trackCount: res.trackCount,
          maxCacheMB: res.maxCacheMB,
        },
      });
    } catch {
      // ignore
    }
  }

  public async removeOffline(trackId: string): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    await api.offline.remove(trackId);
    this.preloadedStreams.delete(trackId);
    await this.refreshOfflineState();
  }

  public async clearAllOffline(): Promise<void> {
    const api = window.auroraAPI;
    if (api) {
      await api.offline.clearAll();
    }
    this.preloadedStreams.clear();
    this.emit({
      offlineTracks: [],
      offlineStorageStats: {
        ...this.state.offlineStorageStats,
        usedBytes: 0,
        trackCount: 0,
      },
    });
  }

  public async hostInternetListenRoom(hostName?: string): Promise<void> {
    const api = window.auroraAPI;
    if (!api?.sync?.hostInternet) return;
    const label = hostName || this.state.session.profile?.displayName || 'Aurora Windows';
    const room = await api.sync.hostInternet(label);
    this.emit({ listenRoom: room });
    if (room.isActive) {
      this.broadcastSyncIfHost();
    }
  }

  public async joinInternetListenRoom(roomCodeOrUrl: string): Promise<void> {
    const api = window.auroraAPI;
    if (!api?.sync?.joinInternet) return;
    this.resetListenSyncNudge();
    const room = await api.sync.joinInternet(roomCodeOrUrl);
    this.emit({ listenRoom: room });
  }

  public async hostListenRoom(): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    const room = await api.sync.host();
    this.emit({ listenRoom: room });
    this.broadcastSyncIfHost();
  }

  public async joinListenRoom(hostAddress: string, roomCode: string): Promise<void> {
    const api = window.auroraAPI;
    if (!api) return;
    this.resetListenSyncNudge();
    const room = await api.sync.join(hostAddress, roomCode);
    this.emit({ listenRoom: room });
  }

  public async leaveListenRoom(): Promise<void> {
    this.pendingRemoteSyncTarget = null;
    this.resetListenSyncNudge();
    const api = window.auroraAPI;
    if (!api) return;
    const room = await api.sync.leave();
    this.emit({ listenRoom: room });
  }

  private broadcastSyncIfHost(): void {
    if (this.isApplyingRemoteSync) return;
    const api = window.auroraAPI;
    if (!api || !this.state.listenRoom.isActive || !this.state.listenRoom.isHost) return;
    void api.sync.broadcast(this.state.currentTrack, this.audio.currentTime || 0, !this.audio.paused);
  }

  private async applyRemoteSync(payload: {
    track?: Track;
    positionSeconds?: number;
    currentTime: number;
    isPlaying: boolean;
    updatedAtMs?: number;
    updatedAt: number;
    serverNowMs?: number;
    clockOffsetMs?: number;
  }): Promise<void> {
    if (this.state.listenRoom.isHost) return;
    this.isApplyingRemoteSync = true;
    try {
      const targetPosition = predictTargetPositionSeconds({
        positionSeconds: payload.positionSeconds ?? payload.currentTime,
        isPlaying: payload.isPlaying,
        updatedAtMs: payload.updatedAtMs ?? payload.updatedAt,
        nowMs: Date.now(),
        clockOffsetMs: payload.clockOffsetMs ?? this.state.listenRoom.clockOffsetMs ?? 0,
        durationSeconds:
          Number.isFinite(this.audio.duration) && this.audio.duration > 0
            ? this.audio.duration
            : payload.track?.durationSeconds || this.state.duration,
      });

      if (payload.track && payload.track.id !== this.state.currentTrack?.id) {
        this.resetListenSyncNudge();
        this.pendingRemoteSyncTarget = {
          trackId: payload.track.id,
          targetPosition,
          isPlaying: payload.isPlaying,
          capturedAtMs: Date.now(),
        };
        await this.playTrack(payload.track, [payload.track], 'home');
        return;
      }

      if (
        this.state.isLoadingStream &&
        this.state.currentTrack &&
        (!payload.track || payload.track.id === this.state.currentTrack.id)
      ) {
        this.pendingRemoteSyncTarget = {
          trackId: this.state.currentTrack.id,
          targetPosition,
          isPlaying: payload.isPlaying,
          capturedAtMs: Date.now(),
        };
        return;
      }

      if (!payload.isPlaying) {
        this.resetListenSyncNudge();
        if (!this.audio.paused && !this.isFadingPause) this.smoothPause();
        if (Math.abs((this.audio.currentTime || 0) - targetPosition) > 0.45) {
          this.commitSeek(targetPosition, false);
        }
        return;
      }

      if ((this.audio.paused || this.isFadingPause) && this.state.currentTrack) {
        void this.smoothResume();
      }

      const localPosition = this.audio.currentTime || 0;
      const correction = computeSyncDriftCorrection(
        targetPosition,
        localPosition,
        this.state.playbackRate
      );

      if (correction.action === 'seek') {
        this.resetListenSyncNudge();
        this.commitSeek(targetPosition, true);
      } else if (correction.action === 'nudge') {
        this.listenSyncNudgeFactor = correction.nudgeFactor;
        this.applyPlaybackSpeedAndPitch();
      } else {
        this.resetListenSyncNudge();
      }

      const driftMs = Math.round(correction.driftSeconds * 1000);
      if (this.state.listenRoom.driftMs !== driftMs) {
        this.emit({
          listenRoom: {
            ...this.state.listenRoom,
            driftMs,
          },
        });
      }
    } catch {
      // ignore remote sync failure
    } finally {
      this.isApplyingRemoteSync = false;
    }
  }

  private recordHistoryEntry(track: Track): void {
    const now = Date.now();
    const entry: PlayHistoryEntry = {
      id: `${track.id}_${now}`,
      track,
      playedAt: now,
      listenedSeconds: 0,
    };
    const nextHistory = [entry, ...this.state.history.filter((h) => h.track.id !== track.id)].slice(0, 150);
    saveJson(STORAGE_KEYS.history, nextHistory);

    const prevStat = this.state.statsById[track.id];
    const nextStats: Record<string, TrackPlayStat> = {
      ...this.state.statsById,
      [track.id]: {
        track,
        playCount: (prevStat?.playCount ?? 0) + 1,
        totalSeconds: prevStat?.totalSeconds ?? 0,
        lastPlayedAt: now,
      },
    };
    saveJson(STORAGE_KEYS.stats, nextStats);
    this.emit({ history: nextHistory, statsById: nextStats });
    this.scheduleCloudSyncPush();
  }

  private accumulateListening(track: Track, deltaSec: number): void {
    const today = todayKey();
    const prevDays = Array.isArray(this.streakCache.activeDayKeys) ? this.streakCache.activeDayKeys : [];
    const activeDayKeys = prevDays.includes(today) ? prevDays : [...prevDays, today].slice(-365);
    const days = computeStreakFromDayKeys(activeDayKeys, today);

    this.streakCache = {
      days,
      lastDateKey: today,
      totalSeconds: this.streakCache.totalSeconds + deltaSec,
      activeDayKeys,
    };

    const prev = this.state.statsById[track.id];
    const nextStats = prev
      ? {
          ...this.state.statsById,
          [track.id]: { ...prev, totalSeconds: prev.totalSeconds + deltaSec },
        }
      : this.state.statsById;

    // Update listenedSeconds on the active top history entry for cross-OS V2 history accuracy
    const topHist = this.state.history[0];
    const nextHistory =
      topHist && topHist.track.id === track.id
        ? [{ ...topHist, listenedSeconds: topHist.listenedSeconds + deltaSec }, ...this.state.history.slice(1)]
        : this.state.history;

    const now = Date.now();
    if (now - this.lastStatsPersistAt >= 5000) {
      this.lastStatsPersistAt = now;
      saveJson(STORAGE_KEYS.streak, this.streakCache);
      saveJson(STORAGE_KEYS.stats, nextStats);
      saveJson(STORAGE_KEYS.history, nextHistory);
    }

    const totalMinutes = Math.floor(this.streakCache.totalSeconds / 60);
    if (
      totalMinutes !== this.state.totalMinutesListened ||
      days !== this.state.streakDays ||
      !this.state.listenedToday
    ) {
      this.emit({
        streakDays: days,
        listenedToday: true,
        totalMinutesListened: totalMinutes,
        statsById: nextStats,
        history: nextHistory,
      });
      this.scheduleCloudSyncPush();
    } else if (prev) {
      this.state = { ...this.state, statsById: nextStats, history: nextHistory };
    }
  }

  private setMediaSessionPlaybackState(playbackState: MediaSessionPlaybackState): void {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = playbackState;
    } catch {
      // Ignore MediaSession playbackState errors
    }
  }

  private updateMediaSessionPositionState(positionSec?: number, durationSec?: number): void {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') {
      return;
    }
    const resolvedDuration =
      durationSec ??
      (Number.isFinite(this.audio.duration) && this.audio.duration > 0
        ? this.audio.duration
        : this.state.duration);
    const resolvedPosition = positionSec ?? (this.audio.currentTime || this.state.currentTime);
    const positionState = buildMediaPositionState(
      resolvedPosition,
      resolvedDuration,
      this.state.playbackRate
    );
    if (!positionState) return;
    try {
      navigator.mediaSession.setPositionState(positionState);
    } catch {
      // Ignore MediaSession setPositionState errors
    }
  }

  private updateMediaSessionMetadata(track: Track): void {
    if (!('mediaSession' in navigator)) return;
    try {
      const art = upgradeArtworkURL(track.thumbnailURL, track.id);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Aurora Music',
        artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {
      // Ignore MediaMetadata errors
    }
  }
}

export const auroraEngine = new AuroraAudioEngine();
