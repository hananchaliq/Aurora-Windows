import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Play,
  Shuffle,
  DownloadCloud,
  Download,
  LayoutGrid,
  List,
  ListMusic,
  ArrowLeft,
  Pencil,
  Check,
  X,
  Search,
  Loader2,
  Pin,
  Heart,
  Flame,
  Clock,
  HardDrive,
  Disc3,
  User,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type BatchDownloadState,
  type LibrarySegment,
  type LocalPlaylist,
  type MusicCollectionItem,
  type OfflineStorageStats,
  type OfflineTrackRecord,
  type PlayHistoryEntry,
  type Track,
  type TrackPlayStat,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { DEMO_TRACKS } from '../core/demoFallback';
import {
  AURORA_SPRINGS,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';

type LibrarySortMode = 'newest' | 'az' | 'trackCount' | 'mostPlayed';

const PINNED_STORAGE_KEY = 'aurora.win.pinnedPlaylists.v1';

interface LibraryArtistItem {
  name: string;
  key: string;
  artworkUrl: string;
  tracks: Track[];
  totalPlays: number;
  lastPlayedAt: number;
}

interface LibraryViewProps {
  activeSegment: LibrarySegment;
  onChangeSegment: (seg: LibrarySegment) => void;
  likedTracks: Track[];
  recentlyPlayed: Track[];
  history: PlayHistoryEntry[];
  localPlaylists: LocalPlaylist[];
  ytPlaylists: MusicCollectionItem[];
  ytAlbums: MusicCollectionItem[];
  offlineTracks: OfflineTrackRecord[];
  offlineStorageStats: OfflineStorageStats;
  topStats: TrackPlayStat[];
  selectedPlaylistId: string | null;
  onSelectPlaylistId: (id: string | null) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  batchDownload: BatchDownloadState | null;
  onPlayTrack: (track: Track, list: Track[], source: 'library' | 'playlist') => void;
  onCreatePlaylist: (title: string, tracks?: Track[]) => void;
  onRenamePlaylist: (id: string, newTitle: string) => void;
  onReorderPlaylistTrack: (id: string, fromIndex: number, toIndex: number) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onOpenSpotifyImport: () => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onBatchDownloadPlaylist: (playlistId: string, tracks: Track[]) => void;
  onCancelBatchDownload: () => void;
  onRemoveOffline: (trackId: string) => void;
  onAddNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (track: Track) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onOpenPoster: (track: Track) => void;
}

const SEGMENTS: Array<{ id: LibrarySegment; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'playlist', label: 'Playlist' },
  { id: 'lagu', label: 'Lagu' },
  { id: 'album', label: 'Album' },
  { id: 'artis', label: 'Artis' },
  { id: 'diunduh', label: 'Diunduh' },
];

const SORT_OPTIONS: Array<{ id: LibrarySortMode; label: string }> = [
  { id: 'newest', label: 'Terbaru' },
  { id: 'az', label: 'A–Z' },
  { id: 'trackCount', label: 'Jumlah Lagu' },
  { id: 'mostPlayed', label: 'Sering Diputar' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatTotalDuration(tracks: Track[]): string {
  const totalSec = tracks.reduce((acc, t) => acc + (Number(t.durationSeconds) || 0), 0);
  if (totalSec <= 0) return '0 mnt';
  const mins = Math.round(totalSec / 60);
  if (mins < 60) return `${mins} mnt`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} jam ${rem} mnt` : `${hrs} jam`;
}

function shuffleTracksForPlay(tracks: Track[]): Track[] {
  const arr = [...tracks];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadPinnedPlaylistIds(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function extractPrimaryArtistName(raw: string): string {
  const clean = (raw || '')
    .replace(/\s*-\s*Topic$/i, '')
    .split(/[,•·]|(?:\s+(?:feat\.|ft\.)\s+)/i)[0]
    ?.trim();
  return clean && clean.toLowerCase() !== 'youtube music' ? clean : '';
}

const PlaylistCollageCover: React.FC<{
  tracks: Track[];
  title: string;
  sizeClass?: string;
  iconClass?: string;
}> = ({ tracks, title, sizeClass = 'w-full h-full', iconClass = 'w-10 h-10 text-white/35' }) => {
  const uniqueArtworkTracks = useMemo(() => {
    const out: Track[] = [];
    const seen = new Set<string>();
    for (const t of tracks) {
      const url = upgradeArtworkURL(t.thumbnailURL, t.id);
      if (url && !seen.has(url)) {
        seen.add(url);
        out.push(t);
      }
      if (out.length >= 4) break;
    }
    return out;
  }, [tracks]);

  if (uniqueArtworkTracks.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 ${sizeClass}`}>
        {uniqueArtworkTracks.slice(0, 4).map((t, idx) => (
          <img
            key={`${t.id}_${idx}`}
            src={upgradeArtworkURL(t.thumbnailURL, t.id)}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover"
          />
        ))}
      </div>
    );
  }
  if (tracks[0]) {
    return (
      <img
        src={upgradeArtworkURL(tracks[0].thumbnailURL, tracks[0].id)}
        alt={title}
        loading="lazy"
        className={`${sizeClass} object-cover`}
      />
    );
  }
  return <ListMusic className={iconClass} />;
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  activeSegment,
  onChangeSegment,
  likedTracks,
  recentlyPlayed,
  history,
  localPlaylists,
  ytPlaylists,
  ytAlbums,
  offlineTracks,
  offlineStorageStats,
  topStats,
  selectedPlaylistId,
  onSelectPlaylistId,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  downloadingIds,
  batchDownload,
  onPlayTrack,
  onCreatePlaylist,
  onRenamePlaylist,
  onReorderPlaylistTrack,
  onDeletePlaylist,
  onOpenCollection,
  onOpenSpotifyImport,
  onToggleLike,
  onDownload,
  onBatchDownloadPlaylist,
  onCancelBatchDownload,
  onRemoveOffline,
  onAddNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveTrackFromPlaylist,
  onOpenPoster,
}) => {
  const [libraryFilter, setLibraryFilter] = useState('');
  const [sortMode, setSortMode] = useState<LibrarySortMode>('newest');
  const [isGridView, setIsGridView] = useState(true);
  const [pinnedPlaylistIds, setPinnedPlaylistIds] = useState<string[]>(loadPinnedPlaylistIds);
  const [selectedArtistKey, setSelectedArtistKey] = useState<string | null>(null);

  // "+ Buat Playlist" modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [seedTracks, setSeedTracks] = useState<Track[]>([]);
  const [createSearchQuery, setCreateSearchQuery] = useState('');
  const [createSearchResults, setCreateSearchResults] = useState<Track[]>([]);
  const [isSearchingCreate, setIsSearchingCreate] = useState(false);

  // Playlist Detail management state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [addSongsDrawerOpen, setAddSongsDrawerOpen] = useState(false);
  const [addSongsQuery, setAddSongsQuery] = useState('');
  const [addSongsResults, setAddSongsResults] = useState<Track[]>([]);
  const [isSearchingAddSongs, setIsSearchingAddSongs] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const pinnedSet = useMemo(() => new Set(pinnedPlaylistIds), [pinnedPlaylistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedPlaylistIds));
    } catch {
      // ignore storage quota
    }
  }, [pinnedPlaylistIds]);

  const togglePinPlaylist = (id: string) => {
    setPinnedPlaylistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]
    );
  };

  const statById = useMemo(() => {
    const map = new Map<string, TrackPlayStat>();
    for (const s of topStats) map.set(s.track.id, s);
    return map;
  }, [topStats]);

  const topTrackList = useMemo(() => topStats.map((s) => s.track), [topStats]);

  // Real timestamp-filtered Smart Playlists (7-day Weekly / 30-day Monthly) with graceful fallback
  const smartPlaylists = useMemo<LocalPlaylist[]>(() => {
    const now = Date.now();
    const buildWindowTracks = (days: number, limit: number): Track[] => {
      const cutoff = now - days * 86_400_000;
      const scored = new Map<string, { track: Track; weight: number; latest: number }>();

      for (const h of history) {
        if (h.playedAt >= cutoff) {
          const prev = scored.get(h.track.id);
          const bonus = 1 + Math.min(3, (h.listenedSeconds || 0) / 120);
          scored.set(h.track.id, {
            track: h.track,
            weight: (prev?.weight ?? 0) + bonus,
            latest: Math.max(prev?.latest ?? 0, h.playedAt),
          });
        }
      }
      for (const st of topStats) {
        if (st.lastPlayedAt >= cutoff) {
          const prev = scored.get(st.track.id);
          scored.set(st.track.id, {
            track: st.track,
            weight: Math.max(prev?.weight ?? 0, st.playCount),
            latest: Math.max(prev?.latest ?? 0, st.lastPlayedAt),
          });
        }
      }

      const ranked = Array.from(scored.values())
        .sort((a, b) => b.weight - a.weight || b.latest - a.latest)
        .map((x) => x.track)
        .slice(0, limit);

      if (ranked.length >= 3) return ranked;
      // Graceful fallback when history is brand new
      const fallback = topTrackList.length > 0 ? topTrackList : recentlyPlayed;
      return fallback.slice(0, limit);
    };

    return [
      {
        id: 'smart_monthly',
        title: 'Terpopuler Bulanan',
        tracks: buildWindowTracks(30, 25),
        isSyncedWithYTMusic: false,
        createdAt: 0,
      },
      {
        id: 'smart_weekly',
        title: 'Terpopuler Mingguan',
        tracks: buildWindowTracks(7, 15),
        isSyncedWithYTMusic: false,
        createdAt: 0,
      },
    ];
  }, [history, topStats, topTrackList, recentlyPlayed]);

  const allLocal = useMemo(() => [...smartPlaylists, ...localPlaylists], [smartPlaylists, localPlaylists]);
  const activeLocal = allLocal.find((p) => p.id === selectedPlaylistId) || null;

  const totalOfflineBytes = useMemo(
    () =>
      offlineStorageStats.usedBytes > 0
        ? offlineStorageStats.usedBytes
        : offlineTracks.reduce((sum, rec) => sum + (Number(rec.fileSizeBytes) || 0), 0),
    [offlineTracks, offlineStorageStats.usedBytes]
  );

  // Aggregate unique primary artists across user's library
  const libraryArtists = useMemo<LibraryArtistItem[]>(() => {
    const map = new Map<string, LibraryArtistItem>();
    const ingest = (t: Track) => {
      const name = extractPrimaryArtistName(t.artist);
      if (!name) return;
      const key = name.toLowerCase();
      const stat = statById.get(t.id);
      const existing = map.get(key);
      if (existing) {
        if (!existing.tracks.some((x) => x.id === t.id)) {
          existing.tracks.push(t);
          existing.totalPlays += stat?.playCount ?? 0;
        }
        if ((stat?.lastPlayedAt ?? 0) > existing.lastPlayedAt) {
          existing.lastPlayedAt = stat?.lastPlayedAt ?? existing.lastPlayedAt;
        }
        if (!existing.artworkUrl) {
          existing.artworkUrl = upgradeArtworkURL(t.thumbnailURL, t.id);
        }
      } else {
        map.set(key, {
          name,
          key,
          artworkUrl: upgradeArtworkURL(t.thumbnailURL, t.id),
          tracks: [t],
          totalPlays: stat?.playCount ?? 0,
          lastPlayedAt: stat?.lastPlayedAt ?? 0,
        });
      }
    };

    topStats.forEach((s) => ingest(s.track));
    likedTracks.forEach(ingest);
    offlineTracks.forEach((r) => ingest(r.track));
    history.forEach((h) => ingest(h.track));
    localPlaylists.forEach((pl) => pl.tracks.forEach(ingest));

    return Array.from(map.values());
  }, [topStats, likedTracks, offlineTracks, history, localPlaylists, statById]);

  const activeArtist = useMemo(
    () => (selectedArtistKey ? libraryArtists.find((a) => a.key === selectedArtistKey) || null : null),
    [libraryArtists, selectedArtistKey]
  );

  const filterQ = libraryFilter.trim().toLowerCase();

  const playlistPlayScore = (pl: LocalPlaylist) =>
    pl.tracks.reduce((sum, t) => sum + (statById.get(t.id)?.playCount ?? 0), 0);

  const sortedLocalPlaylists = useMemo(() => {
    const combined = [...smartPlaylists, ...localPlaylists].filter((pl) => {
      if (!filterQ) return true;
      return (
        pl.title.toLowerCase().includes(filterQ) ||
        pl.tracks.some((t) => t.title.toLowerCase().includes(filterQ) || t.artist.toLowerCase().includes(filterQ))
      );
    });
    combined.sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      if (sortMode === 'az') return a.title.localeCompare(b.title);
      if (sortMode === 'trackCount') return b.tracks.length - a.tracks.length;
      if (sortMode === 'mostPlayed') return playlistPlayScore(b) - playlistPlayScore(a);
      return (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt);
    });
    return combined;
  }, [smartPlaylists, localPlaylists, filterQ, sortMode, pinnedSet, statById]);

  const sortedRemotePlaylists = useMemo(() => {
    const arr = ytPlaylists.filter((col) => {
      if (!filterQ) return true;
      return col.title.toLowerCase().includes(filterQ) || col.subtitle.toLowerCase().includes(filterQ);
    });
    arr.sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      if (sortMode === 'az') return a.title.localeCompare(b.title);
      return 0;
    });
    return arr;
  }, [ytPlaylists, filterQ, sortMode, pinnedSet]);

  const filteredLikedTracks = useMemo(() => {
    const arr = likedTracks.filter((t) => {
      if (!filterQ) return true;
      return (
        t.title.toLowerCase().includes(filterQ) ||
        t.artist.toLowerCase().includes(filterQ) ||
        (t.album || '').toLowerCase().includes(filterQ)
      );
    });
    if (sortMode === 'az') arr.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortMode === 'mostPlayed') {
      arr.sort((a, b) => (statById.get(b.id)?.playCount ?? 0) - (statById.get(a.id)?.playCount ?? 0));
    } else if (sortMode === 'trackCount') {
      arr.sort((a, b) => (b.durationSeconds || 0) - (a.durationSeconds || 0));
    }
    return arr;
  }, [likedTracks, filterQ, sortMode, statById]);

  const filteredAlbums = useMemo(() => {
    const arr = ytAlbums.filter((col) => {
      if (!filterQ) return true;
      return col.title.toLowerCase().includes(filterQ) || col.subtitle.toLowerCase().includes(filterQ);
    });
    if (sortMode === 'az') arr.sort((a, b) => a.title.localeCompare(b.title));
    return arr;
  }, [ytAlbums, filterQ, sortMode]);

  const filteredArtists = useMemo(() => {
    const arr = libraryArtists.filter((a) => {
      if (!filterQ) return true;
      return (
        a.name.toLowerCase().includes(filterQ) ||
        a.tracks.some((t) => t.title.toLowerCase().includes(filterQ))
      );
    });
    arr.sort((a, b) => {
      if (sortMode === 'az') return a.name.localeCompare(b.name);
      if (sortMode === 'trackCount') return b.tracks.length - a.tracks.length || b.totalPlays - a.totalPlays;
      if (sortMode === 'newest') return b.lastPlayedAt - a.lastPlayedAt || b.totalPlays - a.totalPlays;
      return b.totalPlays - a.totalPlays || b.tracks.length - a.tracks.length;
    });
    return arr;
  }, [libraryArtists, filterQ, sortMode]);

  const filteredOfflineTracks = useMemo(() => {
    const arr = offlineTracks.filter((rec) => {
      if (!filterQ) return true;
      return (
        rec.track.title.toLowerCase().includes(filterQ) ||
        rec.track.artist.toLowerCase().includes(filterQ)
      );
    });
    if (sortMode === 'az') arr.sort((a, b) => a.track.title.localeCompare(b.track.title));
    else if (sortMode === 'mostPlayed') {
      arr.sort((a, b) => (statById.get(b.track.id)?.playCount ?? 0) - (statById.get(a.track.id)?.playCount ?? 0));
    } else if (sortMode === 'newest') {
      arr.sort((a, b) => b.downloadedAt - a.downloadedAt);
    } else if (sortMode === 'trackCount') {
      arr.sort((a, b) => b.fileSizeBytes - a.fileSizeBytes);
    }
    return arr;
  }, [offlineTracks, filterQ, sortMode, statById]);

  const suggestionPool = useMemo(() => {
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of [...likedTracks, ...recentlyPlayed, ...topTrackList]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
      if (out.length >= 24) break;
    }
    return out;
  }, [likedTracks, recentlyPlayed, topTrackList]);

  useEffect(() => {
    setIsRenaming(false);
    setConfirmDelete(false);
    setAddSongsDrawerOpen(false);
    setAddSongsQuery('');
    setAddSongsResults([]);
    setDragIndex(null);
    setDragOverIndex(null);
  }, [selectedPlaylistId]);

  // Clear selected artist whenever activeSegment changes or a playlist is selected
  useEffect(() => {
    setSelectedArtistKey(null);
  }, [activeSegment]);

  useEffect(() => {
    if (selectedPlaylistId) setSelectedArtistKey(null);
  }, [selectedPlaylistId]);

  // Escape key closes "+ Buat Playlist" modal cleanly
  useEffect(() => {
    if (!createModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCreateModalOpen(false);
        setNewTitle('');
        setSeedTracks([]);
        setCreateSearchQuery('');
        setCreateSearchResults([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createModalOpen]);

  // Live search inside "+ Buat Playlist" modal
  useEffect(() => {
    if (!createModalOpen) return;
    const q = createSearchQuery.trim();
    if (!q) {
      setCreateSearchResults([]);
      setIsSearchingCreate(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearchingCreate(true);
      try {
        if (window.auroraAPI) {
          const res = await window.auroraAPI.yt.search(q, 'songs');
          if (!cancelled) setCreateSearchResults(res.tracks.slice(0, 12));
        } else {
          const low = q.toLowerCase();
          if (!cancelled) {
            setCreateSearchResults(
              DEMO_TRACKS.filter(
                (t) => t.title.toLowerCase().includes(low) || t.artist.toLowerCase().includes(low)
              )
            );
          }
        }
      } catch {
        if (!cancelled) setCreateSearchResults([]);
      } finally {
        if (!cancelled) setIsSearchingCreate(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [createModalOpen, createSearchQuery]);

  // Live search inside "Tambah Lagu" drawer
  useEffect(() => {
    if (!addSongsDrawerOpen) return;
    const q = addSongsQuery.trim();
    if (!q) {
      setAddSongsResults([]);
      setIsSearchingAddSongs(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearchingAddSongs(true);
      try {
        if (window.auroraAPI) {
          const res = await window.auroraAPI.yt.search(q, 'songs');
          if (!cancelled) setAddSongsResults(res.tracks.slice(0, 16));
        } else {
          const low = q.toLowerCase();
          if (!cancelled) {
            setAddSongsResults(
              DEMO_TRACKS.filter(
                (t) => t.title.toLowerCase().includes(low) || t.artist.toLowerCase().includes(low)
              )
            );
          }
        }
      } catch {
        if (!cancelled) setAddSongsResults([]);
      } finally {
        if (!cancelled) setIsSearchingAddSongs(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addSongsDrawerOpen, addSongsQuery]);

  // Artist Library Detail Subview
  if (activeArtist) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={AURORA_SPRINGS.glass}
        className="px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-6 pb-12 max-w-[1320px]"
      >
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={() => setSelectedArtistKey(null)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-[13px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Pustaka</span>
        </TactileGlassButton>

        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-5">
          <div className="flex items-center gap-5 min-w-0">
            <div className="w-32 h-32 rounded-full overflow-hidden bg-[#121319] aurora-artwork-ring shrink-0 shadow-[0_14px_34px_rgba(0,0,0,0.45)] flex items-center justify-center">
              {activeArtist.artworkUrl ? (
                <img
                  src={activeArtist.artworkUrl}
                  alt={activeArtist.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-12 h-12 text-white/35" />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-[12.5px] font-semibold text-white/[0.62]">Artis di Pustaka</div>
              <h1 className="text-[28px] font-bold text-white truncate">{activeArtist.name}</h1>
              <div className="text-[13px] text-white/[0.62] font-mono-num">
                {activeArtist.tracks.length} lagu • {formatTotalDuration(activeArtist.tracks)}
                {activeArtist.totalPlays > 0 ? ` • ${activeArtist.totalPlays}× diputar` : ''}
              </div>
            </div>
          </div>

          {activeArtist.tracks.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={-1}
                onClick={() => onPlayTrack(activeArtist.tracks[0], activeArtist.tracks, 'library')}
                className="px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Putar Semua</span>
              </TactileGlassButton>
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={0}
                onClick={() => {
                  const shuffled = shuffleTracksForPlay(activeArtist.tracks);
                  if (shuffled[0]) onPlayTrack(shuffled[0], shuffled, 'library');
                }}
                className="px-4 py-2.5 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-white text-[13px] font-semibold inline-flex items-center gap-2"
              >
                <Shuffle className="w-4 h-4" />
                <span>Acak</span>
              </TactileGlassButton>
            </div>
          )}
        </div>

        <div className="space-y-0.5">
          {activeArtist.tracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}_${idx}`}
              track={track}
              index={idx}
              isCurrent={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              isLiked={likedIds.has(track.id)}
              isOffline={offlineIds.has(track.id)}
              isDownloading={downloadingIds.has(track.id)}
              onPlay={() => onPlayTrack(track, activeArtist.tracks, 'library')}
              onToggleLike={() => onToggleLike(track)}
              onDownload={() => onDownload(track)}
              onAddNext={() => onAddNext(track)}
              onAddToQueue={() => onAddToQueue(track)}
              localPlaylists={localPlaylists}
              onAddToPlaylist={(plId) => onAddToPlaylist(plId, track)}
              onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(track)}
              onOpenPoster={() => onOpenPoster(track)}
            />
          ))}
        </div>
      </motion.div>
    );
  }

  // Local / Smart Playlist Detail Subview
  if (activeLocal) {
    const isCustomEditable = !activeLocal.id.startsWith('smart_');
    const isPinned = pinnedSet.has(activeLocal.id);
    const isBatchActiveHere = Boolean(batchDownload?.active && batchDownload.playlistId === activeLocal.id);
    const pendingOfflineCount = activeLocal.tracks.filter((t) => !offlineIds.has(t.id)).length;
    const allTracksOffline = activeLocal.tracks.length > 0 && pendingOfflineCount === 0;
    const activeTrackIds = new Set(activeLocal.tracks.map((t) => t.id));
    const drawerList = addSongsQuery.trim() ? addSongsResults : suggestionPool;

    const commitRename = () => {
      const cleaned = renameDraft.trim();
      if (cleaned && cleaned !== activeLocal.title) {
        onRenamePlaylist(activeLocal.id, cleaned);
      }
      setIsRenaming(false);
    };

    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={AURORA_SPRINGS.glass}
        className="px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5 pb-12 max-w-[1320px]"
      >
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={() => onSelectPlaylistId(null)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-[13px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Pustaka</span>
        </TactileGlassButton>

        {/* Playlist Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-5">
          <div className="flex items-end gap-5 min-w-0 flex-1">
            <div className="w-36 h-36 rounded-[18px] overflow-hidden bg-[#121319] aurora-artwork-ring shrink-0 flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
              <PlaylistCollageCover
                tracks={activeLocal.tracks}
                title={activeLocal.title}
                iconClass="w-12 h-12 text-white/35"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[12.5px] font-semibold text-white/[0.62]">
                {isCustomEditable ? 'Playlist Kustom' : 'Playlist Pintar'}
              </div>

              {isRenaming ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename();
                  }}
                  className="flex items-center gap-2 max-w-md"
                >
                  <input
                    type="text"
                    autoFocus
                    aria-label="Ubah nama playlist"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setIsRenaming(false);
                    }}
                    className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#121319] border border-white/20 text-[18px] font-bold text-white outline-none"
                  />
                  <TactileBounceButton
                    type="submit"
                    className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0"
                    title="Simpan nama"
                    aria-label="Simpan nama"
                  >
                    <Check className="w-4 h-4" />
                  </TactileBounceButton>
                  <TactileBounceButton
                    type="button"
                    onClick={() => setIsRenaming(false)}
                    className="w-9 h-9 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-white/75 flex items-center justify-center shrink-0"
                    title="Batal"
                    aria-label="Batal"
                  >
                    <X className="w-4 h-4" />
                  </TactileBounceButton>
                </form>
              ) : (
                <div className="flex items-center gap-2.5 min-w-0">
                  <h1 className="text-[28px] font-bold text-white truncate">{activeLocal.title}</h1>
                  {isCustomEditable && (
                    <TactileBounceButton
                      onClick={() => {
                        setRenameDraft(activeLocal.title);
                        setIsRenaming(true);
                      }}
                      className="w-8 h-8 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-white/[0.68] hover:text-white flex items-center justify-center shrink-0 transition-colors"
                      title="Ubah Nama Playlist"
                      aria-label="Ubah Nama Playlist"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </TactileBounceButton>
                  )}
                </div>
              )}

              <div className="text-[13px] text-white/[0.62] font-mono-num">
                {activeLocal.tracks.length} lagu • {formatTotalDuration(activeLocal.tracks)}
                {activeLocal.tracks.length > 0 && pendingOfflineCount < activeLocal.tracks.length && (
                  <span className="text-[#4be3ac]">
                    {' '}
                    • {activeLocal.tracks.length - pendingOfflineCount} offline
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeLocal.tracks[0] && (
              <>
                <TactileGlassButton
                  pressedScale={0.94}
                  hoverLift={-1}
                  onClick={() => onPlayTrack(activeLocal.tracks[0], activeLocal.tracks, 'playlist')}
                  className="px-5 py-2 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Putar</span>
                </TactileGlassButton>
                <TactileGlassButton
                  pressedScale={0.94}
                  hoverLift={0}
                  onClick={() => {
                    const shuffled = shuffleTracksForPlay(activeLocal.tracks);
                    if (shuffled[0]) onPlayTrack(shuffled[0], shuffled, 'playlist');
                  }}
                  className="px-4 py-2 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Acak</span>
                </TactileGlassButton>
              </>
            )}

            <TactileBounceButton
              onClick={() => togglePinPlaylist(activeLocal.id)}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                isPinned
                  ? 'bg-[#4cc9f0]/15 text-[#4cc9f0]'
                  : 'bg-[#121319] hover:bg-[#1a1c24] text-white/[0.68] hover:text-white'
              }`}
              title={isPinned ? 'Lepas Sematan' : 'Sematkan Playlist'}
              aria-label={isPinned ? 'Lepas Sematan' : 'Sematkan Playlist'}
            >
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
            </TactileBounceButton>

            {isCustomEditable && (
              <TactileGlassButton
                pressedScale={0.95}
                hoverLift={0}
                onClick={() => setAddSongsDrawerOpen((v) => !v)}
                className={`px-3.5 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  addSongsDrawerOpen
                    ? 'bg-[#4cc9f0]/15 text-[#4cc9f0]'
                    : 'bg-[#121319] hover:bg-[#1a1c24] text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Lagu</span>
              </TactileGlassButton>
            )}

            {activeLocal.tracks.length > 0 &&
              (isBatchActiveHere && batchDownload ? (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#121319] ring-1 ring-[#4cc9f0]/40">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4cc9f0]" />
                  <span className="text-[12.5px] font-mono-num text-white/90">
                    Mengunduh {batchDownload.completed}/{batchDownload.total}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelBatchDownload}
                    className="ml-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-[#fa2d55]/25 text-[12px] font-semibold text-white/80 hover:text-[#fa2d55] transition-colors"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <TactileGlassButton
                  pressedScale={0.95}
                  hoverLift={0}
                  disabled={allTracksOffline || Boolean(batchDownload?.active)}
                  onClick={() => onBatchDownloadPlaylist(activeLocal.id, activeLocal.tracks)}
                  className={`px-3.5 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-55 ${
                    allTracksOffline
                      ? 'bg-[#4be3ac]/12 text-[#4be3ac]'
                      : 'bg-[#121319] hover:bg-[#1a1c24] text-white/90'
                  }`}
                >
                  {allTracksOffline ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {allTracksOffline
                      ? 'Tersimpan Offline'
                      : `Unduh Semua (${pendingOfflineCount})`}
                  </span>
                </TactileGlassButton>
              ))}

            {isCustomEditable &&
              (confirmDelete ? (
                <div className="inline-flex items-center gap-1.5">
                  <TactileGlassButton
                    pressedScale={0.94}
                    hoverLift={0}
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 rounded-full bg-[#121319] text-[12.5px] font-semibold text-white/80"
                  >
                    Batal
                  </TactileGlassButton>
                  <TactileGlassButton
                    pressedScale={0.94}
                    hoverLift={0}
                    onClick={() => {
                      onDeletePlaylist(activeLocal.id);
                      onSelectPlaylistId(null);
                    }}
                    className="px-3.5 py-2 rounded-full bg-[#fa2d55] text-[12.5px] font-semibold text-white"
                  >
                    Hapus
                  </TactileGlassButton>
                </div>
              ) : (
                <TactileBounceButton
                  onClick={() => setConfirmDelete(true)}
                  className="w-9 h-9 rounded-full bg-[#121319] hover:bg-[#fa2d55]/20 text-white/[0.68] hover:text-[#fa2d55] flex items-center justify-center transition-colors"
                  title="Hapus Playlist"
                  aria-label="Hapus Playlist"
                >
                  <Trash2 className="w-4 h-4" />
                </TactileBounceButton>
              ))}
          </div>
        </div>

        {/* Inline Quick-Search Add Songs Drawer */}
        <AnimatePresence>
          {isCustomEditable && addSongsDrawerOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={AURORA_SPRINGS.glass}
              className="rounded-[18px] bg-[#121319] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[14px] font-bold text-white">Tambah Lagu ke {activeLocal.title}</div>
                <button
                  type="button"
                  onClick={() => setAddSongsDrawerOpen(false)}
                  className="w-7 h-7 rounded-full hover:bg-white/10 text-white/[0.62] hover:text-white flex items-center justify-center"
                  aria-label="Tutup panel tambah lagu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-white/[0.58] absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={addSongsQuery}
                  onChange={(e) => setAddSongsQuery(e.target.value)}
                  placeholder="Cari lagu di YouTube Music untuk ditambahkan..."
                  aria-label="Cari lagu untuk ditambahkan ke playlist"
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-[#1a1c24] text-[13.5px] text-white placeholder:text-white/[0.52] outline-none focus:ring-1 focus:ring-white/25"
                />
              </div>

              <div className="max-h-[260px] overflow-y-auto space-y-1 pr-1">
                {isSearchingAddSongs ? (
                  <div className="py-6 text-center text-[13px] text-white/[0.62]">Mencari lagu...</div>
                ) : drawerList.length === 0 ? (
                  <div className="py-6 text-center text-[13px] text-white/[0.58]">
                    {addSongsQuery.trim()
                      ? 'Tidak ada lagu ditemukan.'
                      : 'Ketik judul lagu atau artis untuk mulai menambahkan.'}
                  </div>
                ) : (
                  drawerList.map((track) => {
                    const alreadyIn = activeTrackIds.has(track.id);
                    return (
                      <div
                        key={track.id}
                        className="flex items-center gap-3 px-2.5 py-1.5 rounded-[10px] hover:bg-white/[0.05] transition-colors"
                      >
                        <img
                          src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                          alt=""
                          className="w-10 h-10 rounded-[8px] object-cover bg-[#1a1c24] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold text-white truncate">{track.title}</div>
                          <div className="text-[12.5px] text-white/[0.62] truncate">{track.artist}</div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn}
                          onClick={() => onAddToPlaylist(activeLocal.id, track)}
                          className={`px-3 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                            alreadyIn
                              ? 'bg-[#4be3ac]/15 text-[#4be3ac]'
                              : 'bg-white text-black hover:bg-white/90'
                          }`}
                        >
                          {alreadyIn ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Ditambahkan</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>Tambah</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Track list with drag-and-drop & up/down reorder */}
        <div className="space-y-0.5">
          {activeLocal.tracks.length === 0 ? (
            <div className="text-[13.5px] text-white/[0.60] py-12 text-center space-y-3">
              <div>Belum ada lagu di playlist ini.</div>
              {isCustomEditable && (
                <TactileGlassButton
                  pressedScale={0.95}
                  hoverLift={0}
                  onClick={() => setAddSongsDrawerOpen(true)}
                  className="px-4 py-2 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Cari &amp; Tambah Lagu</span>
                </TactileGlassButton>
              )}
            </div>
          ) : (
            activeLocal.tracks.map((track, idx) => (
              <div
                key={track.id}
                draggable={isCustomEditable}
                onDragStart={() => {
                  if (isCustomEditable) setDragIndex(idx);
                }}
                onDragOver={(e) => {
                  if (!isCustomEditable) return;
                  e.preventDefault();
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  if (!isCustomEditable) return;
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== idx) {
                    onReorderPlaylistTrack(activeLocal.id, dragIndex, idx);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={
                  dragOverIndex === idx && dragIndex !== null && dragIndex !== idx
                    ? 'rounded-[12px] ring-1 ring-[#4cc9f0]/60'
                    : undefined
                }
              >
                <TrackRow
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isOffline={offlineIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  onPlay={() => onPlayTrack(track, activeLocal.tracks, 'playlist')}
                  onToggleLike={() => onToggleLike(track)}
                  onDownload={() => onDownload(track)}
                  onAddNext={() => onAddNext(track)}
                  onAddToQueue={() => onAddToQueue(track)}
                  localPlaylists={localPlaylists}
                  onAddToPlaylist={(plId) => onAddToPlaylist(plId, track)}
                  onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(track)}
                  onRemoveFromPlaylist={
                    isCustomEditable ? () => onRemoveTrackFromPlaylist(activeLocal.id, track.id) : undefined
                  }
                  onMoveUp={
                    isCustomEditable && activeLocal.tracks.length > 1
                      ? () => onReorderPlaylistTrack(activeLocal.id, idx, idx - 1)
                      : undefined
                  }
                  onMoveDown={
                    isCustomEditable && activeLocal.tracks.length > 1
                      ? () => onReorderPlaylistTrack(activeLocal.id, idx, idx + 1)
                      : undefined
                  }
                  canMoveUp={idx > 0}
                  canMoveDown={idx < activeLocal.tracks.length - 1}
                  onOpenPoster={() => onOpenPoster(track)}
                />
              </div>
            ))
          )}
        </div>
      </motion.div>
    );
  }

  const createModalPool = createSearchQuery.trim() ? createSearchResults : suggestionPool;
  const seedTrackIds = new Set(seedTracks.map((t) => t.id));

  const toggleSeedTrack = (track: Track) => {
    setSeedTracks((prev) =>
      prev.some((t) => t.id === track.id) ? prev.filter((t) => t.id !== track.id) : [...prev, track]
    );
  };

  const resetCreateModal = () => {
    setCreateModalOpen(false);
    setNewTitle('');
    setSeedTracks([]);
    setCreateSearchQuery('');
    setCreateSearchResults([]);
  };

  const quickHeroCards = [
    {
      id: 'hero_liked',
      title: 'Lagu Disukai',
      subtitle: `${likedTracks.length} lagu`,
      accent: 'text-[#fa2d55]',
      bgIcon: 'bg-[#fa2d55]/15',
      icon: <Heart className="w-5 h-5 text-[#fa2d55] fill-[#fa2d55]" />,
      tracks: likedTracks,
      onOpen: () => onChangeSegment('lagu'),
    },
    {
      id: 'hero_top',
      title: 'Sering Diputar',
      subtitle: `${topTrackList.length} lagu teratas`,
      accent: 'text-[#ff7038]',
      bgIcon: 'bg-[#ff7038]/15',
      icon: <Flame className="w-5 h-5 text-[#ff7038]" />,
      tracks: topTrackList,
      onOpen: () => onSelectPlaylistId('smart_monthly'),
    },
    {
      id: 'hero_recent',
      title: 'Baru Diputar',
      subtitle: `${recentlyPlayed.length} lagu terakhir`,
      accent: 'text-[#4cc9f0]',
      bgIcon: 'bg-[#4cc9f0]/15',
      icon: <Clock className="w-5 h-5 text-[#4cc9f0]" />,
      tracks: recentlyPlayed,
      onOpen: () => {
        if (recentlyPlayed[0]) onPlayTrack(recentlyPlayed[0], recentlyPlayed, 'library');
      },
    },
    {
      id: 'hero_offline',
      title: 'Koleksi Offline',
      subtitle: `${offlineTracks.length} lagu • ${formatBytes(totalOfflineBytes)}`,
      accent: 'text-[#4be3ac]',
      bgIcon: 'bg-[#4be3ac]/15',
      icon: <HardDrive className="w-5 h-5 text-[#4be3ac]" />,
      tracks: offlineTracks.map((r) => r.track),
      onOpen: () => onChangeSegment('diunduh'),
    },
  ];

  const renderLocalPlaylistCard = (pl: LocalPlaylist) => {
    const isPinned = pinnedSet.has(pl.id);
    return (
      <div key={pl.id} className="group text-left space-y-2 rounded-[14px]">
        <div className="relative aspect-square rounded-[14px] overflow-hidden bg-[#121319] aurora-artwork-ring">
          <button
            type="button"
            onClick={() => onSelectPlaylistId(pl.id)}
            aria-label={`Buka playlist ${pl.title}`}
            className="w-full h-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50"
          >
            <PlaylistCollageCover tracks={pl.tracks} title={pl.title} />
          </button>

          {/* Sibling Pin Toggle (no nested interactive elements) */}
          <button
            type="button"
            onClick={() => togglePinPlaylist(pl.id)}
            aria-label={isPinned ? 'Lepas sematan' : 'Sematkan playlist'}
            title={isPinned ? 'Lepas sematan' : 'Sematkan playlist'}
            className={`absolute left-2.5 top-2.5 z-10 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-all focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white/60 ${
              isPinned
                ? 'bg-black/70 text-[#4cc9f0] opacity-100'
                : 'bg-black/55 text-white/80 opacity-0 group-hover:opacity-100 hover:text-white'
            }`}
          >
            <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
          </button>

          {/* Sibling Hover/Focus Quick-Play */}
          {pl.tracks[0] && (
            <button
              type="button"
              onClick={() => onPlayTrack(pl.tracks[0], pl.tracks, 'playlist')}
              aria-label={`Putar ${pl.title}`}
              className="absolute right-2.5 bottom-2.5 z-10 w-10 h-10 rounded-full bg-white text-black shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 focus-visible:ring-2 focus-visible:ring-white transition-all duration-200 hover:scale-105"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onSelectPlaylistId(pl.id)}
          className="w-full text-left block focus:outline-none focus-visible:underline"
        >
          <div className="text-[14px] font-semibold text-white/[0.94] truncate">{pl.title}</div>
          <div className="text-[12.5px] text-white/[0.62] font-mono-num">
            {pl.tracks.length} lagu
          </div>
        </button>
      </div>
    );
  };

  const renderRemoteCollectionCard = (col: MusicCollectionItem, allowPin = false) => {
    const isPinned = pinnedSet.has(col.id);
    return (
      <div key={col.id} className="group text-left space-y-2 rounded-[14px]">
        <div className="relative w-full aspect-square rounded-[14px] overflow-hidden bg-[#121319] aurora-artwork-ring">
          <button
            type="button"
            onClick={() => onOpenCollection(col)}
            aria-label={`Buka ${col.title}`}
            className="w-full h-full block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50"
          >
            {col.thumbnailURL ? (
              <img
                src={upgradeArtworkURL(col.thumbnailURL)}
                alt={col.title}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Disc3 className="w-9 h-9 text-white/30" />
              </div>
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-white text-black shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </button>
          {allowPin && (
            <button
              type="button"
              onClick={() => togglePinPlaylist(col.id)}
              aria-label={isPinned ? 'Lepas sematan' : 'Sematkan playlist'}
              title={isPinned ? 'Lepas sematan' : 'Sematkan playlist'}
              className={`absolute left-2.5 top-2.5 z-10 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-all focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white/60 ${
                isPinned
                  ? 'bg-black/70 text-[#4cc9f0] opacity-100'
                  : 'bg-black/55 text-white/80 opacity-0 group-hover:opacity-100 hover:text-white'
              }`}
            >
              <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpenCollection(col)}
          className="w-full text-left block focus:outline-none focus-visible:underline"
        >
          <div className="text-[14px] font-semibold text-white/[0.94] truncate">{col.title}</div>
          <div className="text-[12.5px] text-white/[0.62] truncate">{col.subtitle}</div>
        </button>
      </div>
    );
  };

  return (
    <div className="px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5 pb-12 max-w-[1320px]">
      {/* Header + Impor Spotify + Buat Playlist */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-tight text-white leading-none">Pustaka</h1>
        <div className="flex items-center gap-2">
          <TactileGlassButton
            pressedScale={0.95}
            hoverLift={-1}
            onClick={onOpenSpotifyImport}
            className="px-3.5 py-2 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-[12.5px] font-semibold text-white/[0.92] inline-flex items-center gap-1.5 transition-colors"
          >
            <DownloadCloud className="w-3.5 h-3.5 text-white/[0.75]" />
            <span>Impor Spotify</span>
          </TactileGlassButton>
          <TactileGlassButton
            pressedScale={0.95}
            hoverLift={-1}
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2 rounded-full bg-white text-black hover:bg-white/90 text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Playlist</span>
          </TactileGlassButton>
        </div>
      </div>

      {/* 6 Flagship Segment Tabs */}
      <div className="flex items-center gap-6 border-b border-white/[0.07] overflow-x-auto">
        {SEGMENTS.map((s) => {
          const selected = activeSegment === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedArtistKey(null);
                onChangeSegment(s.id);
              }}
              className={`pb-2.5 text-[14px] relative shrink-0 transition-colors ${
                selected ? 'font-bold text-white' : 'font-medium text-white/[0.64] hover:text-white'
              }`}
            >
              {s.label}
              {selected && (
                <motion.span
                  layoutId="librarySegmentUnderline"
                  transition={AURORA_SPRINGS.navLens}
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-white"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Inline Search + Universal Sort + View Mode Toolbar (works on EVERY tab!) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex items-center flex-1 min-w-[220px] max-w-[380px]">
          <Search className="w-3.5 h-3.5 text-white/[0.58] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={libraryFilter}
            onChange={(e) => setLibraryFilter(e.target.value)}
            placeholder="Filter pustaka..."
            aria-label="Filter isi pustaka"
            className="w-full h-9 pl-9 pr-8 rounded-full bg-[#121319] hover:bg-[#1a1c24] focus:bg-[#1a1c24] text-[13px] text-white placeholder:text-white/[0.52] outline-none transition-colors"
          />
          {libraryFilter && (
            <button
              type="button"
              onClick={() => setLibraryFilter('')}
              aria-label="Bersihkan filter"
              className="absolute right-3 text-white/[0.58] hover:text-white text-sm leading-none"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Urutkan pustaka"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as LibrarySortMode)}
            className="h-9 px-3.5 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-[12.5px] font-semibold text-white outline-none cursor-pointer transition-colors"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#121319] text-white">
                Urut: {opt.label}
              </option>
            ))}
          </select>

          {activeSegment === 'playlist' && (
            <TactileBounceButton
              onClick={() => setIsGridView((g) => !g)}
              className="w-9 h-9 rounded-full bg-[#121319] hover:bg-[#1a1c24] text-white flex items-center justify-center transition-colors"
              title="Ubah Grid / Daftar"
              aria-label="Ubah Grid / Daftar"
            >
              {isGridView ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
            </TactileBounceButton>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${activeSegment}_${isGridView ? 'grid' : 'list'}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={AURORA_SPRINGS.glass}
          className="space-y-8"
        >
          {/* SEMUA: Unified Flagship Overview */}
          {activeSegment === 'semua' && (
            <>
              {/* 1) Quick-Access Pinned Hero Cards */}
              {!filterQ && (
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {quickHeroCards.map((card) => (
                    <div
                      key={card.id}
                      className="group relative flex items-center gap-2 pr-3 rounded-[16px] bg-[#121319] hover:bg-[#1a1c24] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={card.onOpen}
                        className="flex-1 min-w-0 flex items-center gap-3.5 p-3.5 text-left rounded-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                      >
                        <div className={`w-12 h-12 rounded-[12px] ${card.bgIcon} flex items-center justify-center shrink-0`}>
                          {card.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14.5px] font-bold text-white/[0.95] truncate">
                            {card.title}
                          </div>
                          <div className="text-[12.5px] text-white/[0.62] font-mono-num truncate">
                            {card.subtitle}
                          </div>
                        </div>
                      </button>
                      {card.tracks[0] && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(card.tracks[0], card.tracks, 'library')}
                          aria-label={`Putar ${card.title}`}
                          className="w-9 h-9 rounded-full bg-white text-black shadow-md flex items-center justify-center opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 focus-visible:opacity-100 focus-visible:scale-100 focus-visible:ring-2 focus-visible:ring-white transition-all shrink-0"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {/* 2) Pinned + Local + YT Playlists */}
              {(sortedLocalPlaylists.length > 0 || sortedRemotePlaylists.length > 0) && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[20px] font-bold text-white">Playlist</h2>
                    <button
                      type="button"
                      onClick={() => onChangeSegment('playlist')}
                      className="text-[12.5px] font-semibold text-white/[0.64] hover:text-white transition-colors"
                    >
                      Lihat semua
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {sortedLocalPlaylists.slice(0, 6).map(renderLocalPlaylistCard)}
                    {sortedRemotePlaylists.slice(0, 4).map((col) => renderRemoteCollectionCard(col, true))}
                  </div>
                </section>
              )}

              {/* 3) Circular Top Artists Rail */}
              {filteredArtists.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[20px] font-bold text-white">Artis Teratas</h2>
                    <button
                      type="button"
                      onClick={() => onChangeSegment('artis')}
                      className="text-[12.5px] font-semibold text-white/[0.64] hover:text-white transition-colors"
                    >
                      Lihat semua
                    </button>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-2">
                    {filteredArtists.slice(0, 10).map((artist) => (
                      <button
                        key={artist.key}
                        type="button"
                        onClick={() => setSelectedArtistKey(artist.key)}
                        className="group shrink-0 w-[132px] text-center space-y-2"
                      >
                        <div className="relative w-[132px] h-[132px] rounded-full overflow-hidden bg-[#121319] aurora-artwork-ring mx-auto flex items-center justify-center">
                          {artist.artworkUrl ? (
                            <img
                              src={artist.artworkUrl}
                              alt={artist.name}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                            />
                          ) : (
                            <User className="w-10 h-10 text-white/35" />
                          )}
                        </div>
                        <div>
                          <div className="text-[13.5px] font-semibold text-white/[0.94] truncate">
                            {artist.name}
                          </div>
                          <div className="text-[12px] text-white/[0.60] font-mono-num">
                            {artist.tracks.length} lagu
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* 4) Saved Albums */}
              {filteredAlbums.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[20px] font-bold text-white">Album Tersimpan</h2>
                    <button
                      type="button"
                      onClick={() => onChangeSegment('album')}
                      className="text-[12.5px] font-semibold text-white/[0.64] hover:text-white transition-colors"
                    >
                      Lihat semua
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {filteredAlbums.slice(0, 5).map((col) => renderRemoteCollectionCard(col, false))}
                  </div>
                </section>
              )}
            </>
          )}

          {/* PLAYLIST SEGMENT */}
          {activeSegment === 'playlist' &&
            (sortedLocalPlaylists.length === 0 && sortedRemotePlaylists.length === 0 ? (
              <div className="text-[13.5px] text-white/[0.60] py-12 text-center">
                Tidak ada playlist yang cocok dengan filter "{libraryFilter}".
              </div>
            ) : isGridView ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {sortedLocalPlaylists.map(renderLocalPlaylistCard)}
                {sortedRemotePlaylists.map((col) => renderRemoteCollectionCard(col, true))}
              </div>
            ) : (
              <div className="space-y-1">
                {sortedLocalPlaylists.map((pl) => {
                  const isPinned = pinnedSet.has(pl.id);
                  return (
                    <div
                      key={pl.id}
                      className="group w-full flex items-center gap-2 pr-2 rounded-[12px] hover:bg-[#1a1c24]/70 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPlaylistId(pl.id)}
                        className="flex-1 min-w-0 flex items-center gap-3 p-2 text-left rounded-[12px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                      >
                        <div className="w-12 h-12 rounded-[10px] bg-[#121319] aurora-artwork-ring flex items-center justify-center shrink-0 overflow-hidden">
                          <PlaylistCollageCover
                            tracks={pl.tracks}
                            title={pl.title}
                            iconClass="w-5 h-5 text-white/40"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14.5px] font-semibold text-white/[0.94] truncate">{pl.title}</div>
                          <div className="text-[12.5px] text-white/[0.62] font-mono-num">
                            {pl.tracks.length} lagu • {formatTotalDuration(pl.tracks)}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePinPlaylist(pl.id)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white/50 ${
                          isPinned
                            ? 'text-[#4cc9f0]'
                            : 'text-white/45 opacity-0 group-hover:opacity-100 hover:text-white'
                        }`}
                        aria-label={isPinned ? 'Lepas sematan' : 'Sematkan'}
                      >
                        <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  );
                })}
                {sortedRemotePlaylists.map((col) => (
                  <TactileGlassButton
                    key={col.id}
                    pressedScale={0.985}
                    hoverLift={0}
                    onClick={() => onOpenCollection(col)}
                    className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-[#1a1c24]/70 text-left transition-colors"
                  >
                    <img
                      src={upgradeArtworkURL(col.thumbnailURL)}
                      alt={col.title}
                      className="w-12 h-12 rounded-[10px] object-cover bg-[#121319] aurora-artwork-ring shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold text-white/[0.94] truncate">{col.title}</div>
                      <div className="text-[12.5px] text-white/[0.62] truncate">{col.subtitle}</div>
                    </div>
                  </TactileGlassButton>
                ))}
              </div>
            ))}

          {/* LAGU DISUKAI with Flagship Hero Bar */}
          {activeSegment === 'lagu' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[18px] bg-[#121319]">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-[14px] bg-[#fa2d55]/15 flex items-center justify-center shrink-0">
                    <Heart className="w-7 h-7 text-[#fa2d55] fill-[#fa2d55]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[20px] font-bold text-white truncate">Lagu Disukai</h2>
                    <div className="text-[13px] text-white/[0.64] font-mono-num">
                      {filteredLikedTracks.length} lagu • {formatTotalDuration(filteredLikedTracks)}
                    </div>
                  </div>
                </div>

                {filteredLikedTracks.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <TactileGlassButton
                      pressedScale={0.94}
                      hoverLift={-1}
                      onClick={() => onPlayTrack(filteredLikedTracks[0], filteredLikedTracks, 'library')}
                      className="px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Putar Semua</span>
                    </TactileGlassButton>
                    <TactileGlassButton
                      pressedScale={0.94}
                      hoverLift={0}
                      onClick={() => {
                        const shuffled = shuffleTracksForPlay(filteredLikedTracks);
                        if (shuffled[0]) onPlayTrack(shuffled[0], shuffled, 'library');
                      }}
                      className="px-4 py-2.5 rounded-full bg-[#1a1c24] hover:bg-[#232631] text-white text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Acak</span>
                    </TactileGlassButton>
                  </div>
                )}
              </div>

              <div className="space-y-0.5">
                {filteredLikedTracks.length === 0 ? (
                  <div className="text-[13.5px] text-white/[0.60] py-10 text-center">
                    {filterQ ? `Tidak ada lagu disukai yang cocok dengan "${libraryFilter}".` : 'Belum ada lagu disukai.'}
                  </div>
                ) : (
                  filteredLikedTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isCurrent={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isLiked={true}
                      isOffline={offlineIds.has(track.id)}
                      isDownloading={downloadingIds.has(track.id)}
                      onPlay={() => onPlayTrack(track, filteredLikedTracks, 'library')}
                      onToggleLike={() => onToggleLike(track)}
                      onDownload={() => onDownload(track)}
                      onAddNext={() => onAddNext(track)}
                      onAddToQueue={() => onAddToQueue(track)}
                      localPlaylists={localPlaylists}
                      onAddToPlaylist={(plId) => onAddToPlaylist(plId, track)}
                      onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(track)}
                      onOpenPoster={() => onOpenPoster(track)}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {/* ALBUM */}
          {activeSegment === 'album' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {filteredAlbums.map((col) => renderRemoteCollectionCard(col, false))}
              {filteredAlbums.length === 0 && (
                <div className="col-span-full text-[13.5px] text-white/[0.60] py-10 text-center">
                  {filterQ
                    ? `Tidak ada album yang cocok dengan "${libraryFilter}".`
                    : 'Masuk ke akun YouTube Music di menu Kamu untuk melihat album tersimpan.'}
                </div>
              )}
            </div>
          )}

          {/* ARTIS */}
          {activeSegment === 'artis' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
              {filteredArtists.map((artist) => (
                <button
                  key={artist.key}
                  type="button"
                  onClick={() => setSelectedArtistKey(artist.key)}
                  className="group text-center space-y-2.5 p-3 rounded-[16px] hover:bg-[#121319] transition-colors"
                >
                  <div className="relative aspect-square rounded-full overflow-hidden bg-[#121319] aurora-artwork-ring mx-auto flex items-center justify-center">
                    {artist.artworkUrl ? (
                      <img
                        src={artist.artworkUrl}
                        alt={artist.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    ) : (
                      <User className="w-10 h-10 text-white/35" />
                    )}
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold text-white/[0.94] truncate">
                      {artist.name}
                    </div>
                    <div className="text-[12.5px] text-white/[0.62] font-mono-num">
                      {artist.tracks.length} lagu
                      {artist.totalPlays > 0 ? ` • ${artist.totalPlays}×` : ''}
                    </div>
                  </div>
                </button>
              ))}
              {filteredArtists.length === 0 && (
                <div className="col-span-full text-[13.5px] text-white/[0.60] py-10 text-center">
                  {filterQ
                    ? `Tidak ada artis yang cocok dengan "${libraryFilter}".`
                    : 'Putar atau sukai lagu untuk mulai membangun daftar artis favoritmu.'}
                </div>
              )}
            </div>
          )}

          {/* DIUNDUH OFFLINE with Flagship Hero Bar & Storage Summary */}
          {activeSegment === 'diunduh' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[18px] bg-[#121319]">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-[14px] bg-[#4be3ac]/15 flex items-center justify-center shrink-0">
                    <HardDrive className="w-7 h-7 text-[#4be3ac]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[20px] font-bold text-white truncate">Koleksi Offline</h2>
                    <div className="text-[13px] text-white/[0.64] font-mono-num">
                      {filteredOfflineTracks.length} lagu •{' '}
                      {formatTotalDuration(filteredOfflineTracks.map((r) => r.track))} •{' '}
                      {formatBytes(totalOfflineBytes)}
                      {offlineStorageStats.maxCacheMB > 0
                        ? ` / ${offlineStorageStats.maxCacheMB} MB`
                        : ''}
                    </div>
                  </div>
                </div>

                {filteredOfflineTracks.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <TactileGlassButton
                      pressedScale={0.94}
                      hoverLift={-1}
                      onClick={() => {
                        const list = filteredOfflineTracks.map((r) => r.track);
                        onPlayTrack(list[0], list, 'library');
                      }}
                      className="px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Putar Semua</span>
                    </TactileGlassButton>
                    <TactileGlassButton
                      pressedScale={0.94}
                      hoverLift={0}
                      onClick={() => {
                        const shuffled = shuffleTracksForPlay(filteredOfflineTracks.map((r) => r.track));
                        if (shuffled[0]) onPlayTrack(shuffled[0], shuffled, 'library');
                      }}
                      className="px-4 py-2.5 rounded-full bg-[#1a1c24] hover:bg-[#232631] text-white text-[13px] font-semibold inline-flex items-center gap-2"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Acak</span>
                    </TactileGlassButton>
                  </div>
                )}
              </div>

              <div className="space-y-0.5">
                {filteredOfflineTracks.length === 0 ? (
                  <div className="text-[13.5px] text-white/[0.60] py-10 text-center">
                    {filterQ
                      ? `Tidak ada unduhan yang cocok dengan "${libraryFilter}".`
                      : 'Belum ada lagu yang diunduh untuk diputar offline.'}
                  </div>
                ) : (
                  filteredOfflineTracks.map((rec, idx) => (
                    <div key={rec.id} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <TrackRow
                          track={rec.track}
                          index={idx}
                          isCurrent={currentTrack?.id === rec.track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.has(rec.track.id)}
                          isOffline={true}
                          isDownloading={false}
                          onPlay={() =>
                            onPlayTrack(
                              rec.track,
                              filteredOfflineTracks.map((r) => r.track),
                              'library'
                            )
                          }
                          onToggleLike={() => onToggleLike(rec.track)}
                          onDownload={() => undefined}
                          onAddNext={() => onAddNext(rec.track)}
                          onAddToQueue={() => onAddToQueue(rec.track)}
                          localPlaylists={localPlaylists}
                          onAddToPlaylist={(plId) => onAddToPlaylist(plId, rec.track)}
                          onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(rec.track)}
                          onOpenPoster={() => onOpenPoster(rec.track)}
                        />
                      </div>
                      <TactileBounceButton
                        onClick={() => onRemoveOffline(rec.id)}
                        className="p-2 rounded-full hover:bg-white/[0.08] text-white/[0.58] hover:text-[#fa2d55] transition-colors"
                        title="Hapus unduhan"
                        aria-label="Hapus unduhan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </TactileBounceButton>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* "+ Buat Playlist" Obsidian Modal */}
      <AnimatePresence>
        {createModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-playlist-modal-title"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) resetCreateModal();
            }}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={AURORA_SPRINGS.glass}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTitle.trim()) return;
                onCreatePlaylist(newTitle.trim(), seedTracks);
                resetCreateModal();
              }}
              className="w-full max-w-[540px] rounded-[22px] bg-[#121319] border border-white/[0.09] shadow-[0_24px_64px_rgba(0,0,0,0.72)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 id="create-playlist-modal-title" className="text-[18px] font-bold text-white">
                  Buat Playlist Baru
                </h2>
                <button
                  type="button"
                  onClick={resetCreateModal}
                  className="w-8 h-8 rounded-full hover:bg-white/10 text-white/[0.64] hover:text-white flex items-center justify-center"
                  aria-label="Tutup modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-[14px] overflow-hidden bg-[#1a1c24] aurora-artwork-ring shrink-0 flex items-center justify-center">
                  <PlaylistCollageCover
                    tracks={seedTracks}
                    title={newTitle || 'Playlist'}
                    iconClass="w-8 h-8 text-white/35"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    autoFocus
                    aria-label="Nama playlist baru"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Nama playlist, misal Late Night Drive"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#1a1c24] text-[14px] text-white placeholder:text-white/[0.50] outline-none focus:ring-1 focus:ring-white/30"
                  />
                  <div className="text-[12px] text-white/[0.60]">
                    {seedTracks.length >= 4
                      ? `${seedTracks.length} lagu dipilih • Sampul kolase 4-album otomatis`
                      : `${seedTracks.length} lagu awal dipilih (opsional)`}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-white/[0.56] absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={createSearchQuery}
                    onChange={(e) => setCreateSearchQuery(e.target.value)}
                    placeholder="Cari lagu untuk langsung ditambahkan..."
                    className="w-full h-9 pl-9 pr-3.5 rounded-full bg-[#1a1c24] text-[13px] text-white placeholder:text-white/[0.50] outline-none focus:ring-1 focus:ring-white/25"
                  />
                </div>

                <div className="max-h-[210px] overflow-y-auto space-y-1 pr-1">
                  {isSearchingCreate ? (
                    <div className="py-5 text-center text-[12.5px] text-white/[0.60]">Mencari lagu...</div>
                  ) : createModalPool.length === 0 ? (
                    <div className="py-5 text-center text-[12.5px] text-white/[0.58]">
                      Ketik judul lagu di atas atau buat playlist kosong dulu.
                    </div>
                  ) : (
                    createModalPool.map((t) => {
                      const picked = seedTrackIds.has(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleSeedTrack(t)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[10px] text-left transition-colors ${
                            picked ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <img
                            src={upgradeArtworkURL(t.thumbnailURL, t.id)}
                            alt=""
                            className="w-9 h-9 rounded-[7px] object-cover bg-[#1a1c24] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold text-white truncate">{t.title}</div>
                            <div className="text-[12px] text-white/[0.60] truncate">{t.artist}</div>
                          </div>
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                              picked
                                ? 'bg-[#4be3ac] text-black'
                                : 'bg-white/[0.08] text-white/[0.65]'
                            }`}
                          >
                            {picked ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <TactileGlassButton
                  type="button"
                  pressedScale={0.95}
                  hoverLift={0}
                  onClick={resetCreateModal}
                  className="px-4 py-2 rounded-full bg-[#1a1c24] hover:bg-[#232631] text-[13px] font-semibold text-white/[0.85]"
                >
                  Batal
                </TactileGlassButton>
                <TactileGlassButton
                  type="submit"
                  pressedScale={0.95}
                  hoverLift={0}
                  disabled={!newTitle.trim()}
                  className="px-5 py-2 rounded-full bg-white text-black text-[13px] font-semibold disabled:opacity-40"
                >
                  Buat Playlist
                </TactileGlassButton>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
