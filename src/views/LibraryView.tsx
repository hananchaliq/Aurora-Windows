import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Play,
  DownloadCloud,
  Download,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  ListMusic,
  ArrowLeft,
  Pencil,
  Check,
  X,
  Search,
  Loader2,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type BatchDownloadState,
  type LocalPlaylist,
  type MusicCollectionItem,
  type OfflineTrackRecord,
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

type LibrarySegment = 'semua' | 'playlist' | 'lagu' | 'album' | 'diunduh';

interface LibraryViewProps {
  likedTracks: Track[];
  recentlyPlayed: Track[];
  localPlaylists: LocalPlaylist[];
  ytPlaylists: MusicCollectionItem[];
  ytAlbums: MusicCollectionItem[];
  offlineTracks: OfflineTrackRecord[];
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
  { id: 'diunduh', label: 'Diunduh' },
];

const PlaylistCollageCover: React.FC<{
  tracks: Track[];
  title: string;
  sizeClass?: string;
  iconClass?: string;
}> = ({ tracks, title, sizeClass = 'w-full h-full', iconClass = 'w-10 h-10 text-white/30' }) => {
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
        className={`${sizeClass} object-cover`}
      />
    );
  }
  return <ListMusic className={iconClass} />;
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  likedTracks,
  recentlyPlayed,
  localPlaylists,
  ytPlaylists,
  ytAlbums,
  offlineTracks,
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
  const [segment, setSegment] = useState<LibrarySegment>('playlist');
  const [isGridView, setIsGridView] = useState(true);
  const [sortAsc, setSortAsc] = useState(false);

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

  const topTrackList = useMemo(() => topStats.map((s) => s.track), [topStats]);
  const smartPlaylists = useMemo<LocalPlaylist[]>(
    () => [
      {
        id: 'smart_monthly',
        title: 'Terpopuler Bulanan',
        tracks: topTrackList.slice(0, 25),
        isSyncedWithYTMusic: false,
        createdAt: 0,
      },
      {
        id: 'smart_weekly',
        title: 'Terpopuler Mingguan',
        tracks: topTrackList.slice(0, 15),
        isSyncedWithYTMusic: false,
        createdAt: 0,
      },
    ],
    [topTrackList]
  );

  const allLocal = [...smartPlaylists, ...localPlaylists];
  const activeLocal = allLocal.find((p) => p.id === selectedPlaylistId) || null;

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

  // Live search inside "Tambah Lagu" drawer in Playlist Detail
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

  const sortedRemotePlaylists = useMemo(() => {
    const arr = [...ytPlaylists];
    if (sortAsc) arr.sort((a, b) => a.title.localeCompare(b.title));
    return arr;
  }, [ytPlaylists, sortAsc]);

  const sortedLocalPlaylists = useMemo(() => {
    const custom = [...localPlaylists];
    if (sortAsc) custom.sort((a, b) => a.title.localeCompare(b.title));
    return [...smartPlaylists, ...custom];
  }, [smartPlaylists, localPlaylists, sortAsc]);

  // Local / Smart Playlist Detail Subview
  if (activeLocal) {
    const isCustomEditable = !activeLocal.id.startsWith('smart_');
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
        className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]"
      >
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={() => onSelectPlaylistId(null)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Pustaka</span>
        </TactileGlassButton>

        {/* Playlist Header with 4-Album Auto-Collage Cover & Full Management Controls */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-5">
          <div className="flex items-end gap-5 min-w-0 flex-1">
            <div className="w-36 h-36 rounded-[18px] overflow-hidden bg-[#18191e] border border-white/[0.08] shrink-0 flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
              <PlaylistCollageCover
                tracks={activeLocal.tracks}
                title={activeLocal.title}
                iconClass="w-12 h-12 text-white/30"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[12px] font-semibold text-white/55">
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
                    className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#18191e] border border-white/20 text-[18px] font-bold text-white outline-none"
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
                    className="w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#212229] text-white/70 flex items-center justify-center shrink-0"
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
                      className="w-8 h-8 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-white/65 hover:text-white flex items-center justify-center shrink-0 transition-colors"
                      title="Ubah Nama Playlist"
                      aria-label="Ubah Nama Playlist"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </TactileBounceButton>
                  )}
                </div>
              )}

              <div className="text-[13px] text-white/55 font-mono-num">
                {activeLocal.tracks.length} lagu
                {activeLocal.tracks.length > 0 && pendingOfflineCount < activeLocal.tracks.length && (
                  <span className="text-[#47ebad]">
                    {' '}
                    • {activeLocal.tracks.length - pendingOfflineCount} offline
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeLocal.tracks[0] && (
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={-1}
                onClick={() => onPlayTrack(activeLocal.tracks[0], activeLocal.tracks, 'playlist')}
                className="px-5 py-2 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Putar</span>
              </TactileGlassButton>
            )}

            {isCustomEditable && (
              <TactileGlassButton
                pressedScale={0.95}
                hoverLift={0}
                onClick={() => setAddSongsDrawerOpen((v) => !v)}
                className={`px-3.5 py-2 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  addSongsDrawerOpen
                    ? 'bg-[#6bdcff]/15 border-[#6bdcff]/40 text-[#6bdcff]'
                    : 'bg-[#18191e] hover:bg-[#212229] border-white/[0.08] text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Lagu</span>
              </TactileGlassButton>
            )}

            {/* Batch Download Offline ("Unduh Semua") with live progress & cancel */}
            {activeLocal.tracks.length > 0 &&
              (isBatchActiveHere && batchDownload ? (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] border border-[#6bdcff]/35">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6bdcff]" />
                  <span className="text-[12px] font-mono-num text-white/90">
                    Mengunduh {batchDownload.completed}/{batchDownload.total}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelBatchDownload}
                    className="ml-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-[#ff578a]/25 text-[11px] font-semibold text-white/80 hover:text-[#ff578a] transition-colors"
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
                  className={`px-3.5 py-2 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-55 ${
                    allTracksOffline
                      ? 'bg-[#47ebad]/12 border-[#47ebad]/30 text-[#47ebad]'
                      : 'bg-[#18191e] hover:bg-[#212229] border-white/[0.08] text-white/90'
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
                    className="px-3 py-2 rounded-full bg-[#18191e] text-[12px] font-semibold text-white/75"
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
                    className="px-3.5 py-2 rounded-full bg-[#fa2d55] text-[12px] font-semibold text-white"
                  >
                    Hapus
                  </TactileGlassButton>
                </div>
              ) : (
                <TactileBounceButton
                  onClick={() => setConfirmDelete(true)}
                  className="w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#ff578a]/20 border border-white/[0.08] text-white/65 hover:text-[#ff578a] flex items-center justify-center transition-colors"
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
              className="rounded-[18px] bg-[#111218] border border-white/[0.09] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13.5px] font-bold text-white">Tambah Lagu ke {activeLocal.title}</div>
                <button
                  type="button"
                  onClick={() => setAddSongsDrawerOpen(false)}
                  className="w-7 h-7 rounded-full hover:bg-white/10 text-white/55 hover:text-white flex items-center justify-center"
                  aria-label="Tutup panel tambah lagu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-white/45 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={addSongsQuery}
                  onChange={(e) => setAddSongsQuery(e.target.value)}
                  placeholder="Cari lagu di YouTube Music untuk ditambahkan..."
                  aria-label="Cari lagu untuk ditambahkan ke playlist"
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-[#18191e] border border-white/[0.08] text-[13px] text-white placeholder:text-white/40 outline-none focus:border-white/25"
                />
              </div>

              <div className="max-h-[260px] overflow-y-auto space-y-1 pr-1">
                {isSearchingAddSongs ? (
                  <div className="py-6 text-center text-[12.5px] text-white/50">Mencari lagu...</div>
                ) : drawerList.length === 0 ? (
                  <div className="py-6 text-center text-[12.5px] text-white/45">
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
                          className="w-10 h-10 rounded-[8px] object-cover bg-[#18191e] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold text-white truncate">{track.title}</div>
                          <div className="text-[11.5px] text-white/55 truncate">{track.artist}</div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn}
                          onClick={() => onAddToPlaylist(activeLocal.id, track)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                            alreadyIn
                              ? 'bg-[#47ebad]/15 text-[#47ebad]'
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

        {/* Track list with drag-and-drop & up/down reorder for custom playlists */}
        <div className="space-y-0.5">
          {activeLocal.tracks.length === 0 ? (
            <div className="text-[13px] text-white/45 py-12 text-center space-y-3">
              <div>Belum ada lagu di playlist ini.</div>
              {isCustomEditable && (
                <TactileGlassButton
                  pressedScale={0.95}
                  hoverLift={0}
                  onClick={() => setAddSongsDrawerOpen(true)}
                  className="px-4 py-2 rounded-full bg-white text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Cari &amp; Tambah Lagu</span>
                </TactileGlassButton>
              )}
            </div>
          ) : (
            activeLocal.tracks.map((track, idx) => (
              <div
                key={`${track.id}_${idx}`}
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
                    ? 'rounded-[12px] ring-1 ring-[#6bdcff]/60'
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

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]">
      {/* Header + Impor Spotify + "+ Buat Playlist" pill */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[30px] font-bold tracking-tight text-white leading-none">Pustaka</h1>
        <div className="flex items-center gap-2">
          <TactileGlassButton
            pressedScale={0.95}
            hoverLift={-1}
            onClick={onOpenSpotifyImport}
            className="px-3.5 py-2 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12px] font-semibold text-white/90 inline-flex items-center gap-1.5 transition-colors"
          >
            <DownloadCloud className="w-3.5 h-3.5 text-white/75" />
            <span>Impor Spotify</span>
          </TactileGlassButton>
          <TactileGlassButton
            pressedScale={0.95}
            hoverLift={-1}
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2 rounded-full bg-white text-black hover:bg-white/90 text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Playlist</span>
          </TactileGlassButton>
        </div>
      </div>

      {/* Underline Segment Tabs */}
      <div className="flex items-center gap-6 border-b border-white/[0.07]">
        {SEGMENTS.map((s) => {
          const selected = segment === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSegment(s.id)}
              className={`pb-2.5 text-[14px] relative transition-colors ${
                selected ? 'font-bold text-white' : 'font-medium text-white/60 hover:text-white'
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

      {/* Sort & Count Toolbar */}
      {(segment === 'semua' || segment === 'playlist') && (
        <div className="flex items-center justify-between">
          <TactileGlassButton
            pressedScale={0.95}
            hoverLift={0}
            onClick={() => setSortAsc((a) => !a)}
            className="px-3 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <span>{sortAsc ? 'Urut A-Z' : 'Tanggal ditambahkan'}</span>
            {sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </TactileGlassButton>

          <div className="flex items-center gap-3">
            <span className="text-[12px] text-white/55 font-mono-num">
              {ytPlaylists.length + localPlaylists.length + 2} playlist
            </span>
            <TactileBounceButton
              onClick={() => setIsGridView((g) => !g)}
              className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-white flex items-center justify-center transition-colors"
              title="Ubah Grid / Daftar"
              aria-label="Ubah Grid / Daftar"
            >
              {isGridView ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
            </TactileBounceButton>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={`${segment}_${isGridView ? 'grid' : 'list'}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={AURORA_SPRINGS.glass}
        >
          {/* PLAYLISTS & SEMUA */}
          {(segment === 'semua' || segment === 'playlist') &&
            (isGridView ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {sortedLocalPlaylists.map((pl) => (
                  <TactileGlassButton
                    key={pl.id}
                    pressedScale={0.96}
                    hoverLift={-3}
                    showSpecularSheen={false}
                    onClick={() => onSelectPlaylistId(pl.id)}
                    className="group text-left space-y-2 rounded-[14px]"
                  >
                    <div className="aspect-square rounded-[14px] overflow-hidden bg-[#18191e] border border-white/[0.06] flex items-center justify-center">
                      <PlaylistCollageCover tracks={pl.tracks} title={pl.title} />
                    </div>
                    <div>
                      <div className="text-[13.5px] font-semibold text-white truncate">{pl.title}</div>
                      <div className="text-[12px] text-white/55 font-mono-num">{pl.tracks.length} lagu</div>
                    </div>
                  </TactileGlassButton>
                ))}

                {sortedRemotePlaylists.map((col) => (
                  <TactileGlassButton
                    key={col.id}
                    pressedScale={0.96}
                    hoverLift={-3}
                    showSpecularSheen={false}
                    onClick={() => onOpenCollection(col)}
                    className="group text-left space-y-2 rounded-[14px]"
                  >
                    <div className="w-full aspect-square rounded-[14px] overflow-hidden bg-[#18191e]">
                      <img
                        src={upgradeArtworkURL(col.thumbnailURL)}
                        alt={col.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    </div>
                    <div>
                      <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                      <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                    </div>
                  </TactileGlassButton>
                ))}
              </div>
            ) : (
              <div className="space-y-1">
                {sortedLocalPlaylists.map((pl) => (
                  <TactileGlassButton
                    key={pl.id}
                    pressedScale={0.985}
                    hoverLift={0}
                    onClick={() => onSelectPlaylistId(pl.id)}
                    className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.04] text-left transition-colors"
                  >
                    <div className="w-12 h-12 rounded-[10px] bg-[#18191e] flex items-center justify-center shrink-0 overflow-hidden">
                      <PlaylistCollageCover
                        tracks={pl.tracks}
                        title={pl.title}
                        iconClass="w-5 h-5 text-white/40"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-white truncate">{pl.title}</div>
                      <div className="text-[12px] text-white/55">{pl.tracks.length} lagu</div>
                    </div>
                  </TactileGlassButton>
                ))}
                {sortedRemotePlaylists.map((col) => (
                  <TactileGlassButton
                    key={col.id}
                    pressedScale={0.985}
                    hoverLift={0}
                    onClick={() => onOpenCollection(col)}
                    className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.04] text-left transition-colors"
                  >
                    <img
                      src={upgradeArtworkURL(col.thumbnailURL)}
                      alt={col.title}
                      className="w-12 h-12 rounded-[10px] object-cover bg-[#18191e] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-white truncate">{col.title}</div>
                      <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                    </div>
                  </TactileGlassButton>
                ))}
              </div>
            ))}

          {/* LAGU DISUKAI */}
          {segment === 'lagu' && (
            <div className="space-y-0.5">
              {likedTracks.length === 0 ? (
                <div className="text-[13px] text-white/50 py-10 text-center">Belum ada lagu disukai.</div>
              ) : (
                likedTracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={true}
                    isOffline={offlineIds.has(track.id)}
                    isDownloading={downloadingIds.has(track.id)}
                    onPlay={() => onPlayTrack(track, likedTracks, 'library')}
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
          )}

          {/* ALBUM */}
          {segment === 'album' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {ytAlbums.map((col) => (
                <TactileGlassButton
                  key={col.id}
                  pressedScale={0.96}
                  hoverLift={-3}
                  showSpecularSheen={false}
                  onClick={() => onOpenCollection(col)}
                  className="group text-left space-y-2 rounded-[14px]"
                >
                  <div className="w-full aspect-square rounded-[14px] overflow-hidden bg-[#18191e]">
                    <img
                      src={upgradeArtworkURL(col.thumbnailURL)}
                      alt={col.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                    />
                  </div>
                  <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                  <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                </TactileGlassButton>
              ))}
              {ytAlbums.length === 0 && (
                <div className="col-span-full text-[13px] text-white/50 py-10 text-center">
                  Masuk ke akun YouTube Music di menu Kamu untuk melihat album tersimpan.
                </div>
              )}
            </div>
          )}

          {/* DIUNDUH OFFLINE */}
          {segment === 'diunduh' && (
            <div className="space-y-0.5">
              {offlineTracks.length === 0 ? (
                <div className="text-[13px] text-white/50 py-10 text-center">
                  Belum ada lagu yang diunduh untuk diputar offline.
                </div>
              ) : (
                offlineTracks.map((rec, idx) => (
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
                            offlineTracks.map((r) => r.track),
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
                      className="p-2 rounded-full hover:bg-white/[0.08] text-white/45 hover:text-[#ff578a] transition-colors"
                      title="Hapus unduhan"
                      aria-label="Hapus unduhan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </TactileBounceButton>
                  </div>
                ))
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* "+ Buat Playlist" Obsidian Modal with Live 4-Album Auto-Collage Cover Preview */}
      <AnimatePresence>
        {createModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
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
              className="w-full max-w-[540px] rounded-[22px] bg-[#121319] border border-white/[0.1] shadow-[0_24px_64px_rgba(0,0,0,0.72)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-bold text-white">Buat Playlist Baru</h2>
                <button
                  type="button"
                  onClick={resetCreateModal}
                  className="w-8 h-8 rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center"
                  aria-label="Tutup modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-24 h-24 rounded-[14px] overflow-hidden bg-[#18191e] border border-white/[0.08] shrink-0 flex items-center justify-center">
                  <PlaylistCollageCover
                    tracks={seedTracks}
                    title={newTitle || 'Playlist'}
                    iconClass="w-8 h-8 text-white/30"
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
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#18191e] border border-white/[0.1] text-[14px] text-white placeholder:text-white/40 outline-none focus:border-white/30"
                  />
                  <div className="text-[11.5px] text-white/50">
                    {seedTracks.length >= 4
                      ? `${seedTracks.length} lagu dipilih • Sampul kolase 4-album otomatis`
                      : `${seedTracks.length} lagu awal dipilih (opsional)`}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-white/45 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={createSearchQuery}
                    onChange={(e) => setCreateSearchQuery(e.target.value)}
                    placeholder="Cari lagu untuk langsung ditambahkan..."
                    className="w-full h-9 pl-9 pr-3.5 rounded-full bg-[#18191e] border border-white/[0.08] text-[12.5px] text-white placeholder:text-white/40 outline-none focus:border-white/25"
                  />
                </div>

                <div className="max-h-[210px] overflow-y-auto space-y-1 pr-1">
                  {isSearchingCreate ? (
                    <div className="py-5 text-center text-[12px] text-white/45">Mencari lagu...</div>
                  ) : createModalPool.length === 0 ? (
                    <div className="py-5 text-center text-[12px] text-white/45">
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
                            className="w-9 h-9 rounded-[7px] object-cover bg-[#18191e] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] font-semibold text-white truncate">{t.title}</div>
                            <div className="text-[11px] text-white/50 truncate">{t.artist}</div>
                          </div>
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                              picked
                                ? 'bg-[#47ebad] text-black'
                                : 'bg-white/[0.08] text-white/60'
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
                  className="px-4 py-2 rounded-full bg-[#1c1d24] hover:bg-[#252630] text-[12.5px] font-semibold text-white/80"
                >
                  Batal
                </TactileGlassButton>
                <TactileGlassButton
                  type="submit"
                  pressedScale={0.95}
                  hoverLift={0}
                  disabled={!newTitle.trim()}
                  className="px-5 py-2 rounded-full bg-white text-black text-[12.5px] font-semibold disabled:opacity-40"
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
