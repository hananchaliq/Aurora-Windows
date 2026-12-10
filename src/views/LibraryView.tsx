import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Play,
  DownloadCloud,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  ListMusic,
  ArrowLeft,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type LocalPlaylist,
  type MusicCollectionItem,
  type OfflineTrackRecord,
  type Track,
  type TrackPlayStat,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';
import {
  AURORA_SPRINGS,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';

type LibrarySegment = 'semua' | 'playlist' | 'lagu' | 'album' | 'diunduh';

interface LibraryViewProps {
  likedTracks: Track[];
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
  onPlayTrack: (track: Track, list: Track[], source: 'library' | 'playlist') => void;
  onCreatePlaylist: (title: string) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onOpenSpotifyImport: () => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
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

export const LibraryView: React.FC<LibraryViewProps> = ({
  likedTracks,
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
  onPlayTrack,
  onCreatePlaylist,
  onDeletePlaylist,
  onOpenCollection,
  onOpenSpotifyImport,
  onToggleLike,
  onDownload,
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
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');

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

  const sortedRemotePlaylists = useMemo(() => {
    const arr = [...ytPlaylists];
    if (sortAsc) arr.sort((a, b) => a.title.localeCompare(b.title));
    return arr;
  }, [ytPlaylists, sortAsc]);

  // Local / Smart Playlist Detail Subview
  if (activeLocal) {
    const isDeletable = !activeLocal.id.startsWith('smart_');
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

        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[12px] text-white/55">Playlist</div>
            <h1 className="text-[28px] font-bold text-white">{activeLocal.title}</h1>
            <div className="text-[13px] text-white/55 font-mono-num">{activeLocal.tracks.length} lagu</div>
          </div>
          <div className="flex items-center gap-2">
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
            {isDeletable && (
              <TactileBounceButton
                onClick={() => {
                  onDeletePlaylist(activeLocal.id);
                  onSelectPlaylistId(null);
                }}
                className="w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#ff578a]/20 text-white/65 hover:text-[#ff578a] flex items-center justify-center transition-colors"
                title="Hapus Playlist"
                aria-label="Hapus Playlist"
              >
                <Trash2 className="w-4 h-4" />
              </TactileBounceButton>
            )}
          </div>
        </div>

        <div className="space-y-0.5">
          {activeLocal.tracks.length === 0 ? (
            <div className="text-[13px] text-white/45 py-10 text-center">Belum ada lagu di playlist ini.</div>
          ) : (
            activeLocal.tracks.map((track, idx) => (
              <TrackRow
                key={`${track.id}_${idx}`}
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
                  isDeletable ? () => onRemoveTrackFromPlaylist(activeLocal.id, track.id) : undefined
                }
                onOpenPoster={() => onOpenPoster(track)}
              />
            ))
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]">
      {/* Exact Aurora iOS Pustaka Header + Impor Spotify pill */}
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
          <TactileBounceButton
            onClick={() => setShowCreateForm((v) => !v)}
            className="w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-white flex items-center justify-center transition-colors"
            title="Buat Playlist Baru"
            aria-label="Buat Playlist Baru"
          >
            <Plus className="w-4 h-4" />
          </TactileBounceButton>
        </div>
      </div>

      {/* Exact Aurora iOS Underline Segment Tabs with layoutId spring underline */}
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

      <AnimatePresence>
        {showCreateForm && (
          <motion.form
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={AURORA_SPRINGS.glass}
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              onCreatePlaylist(newTitle.trim());
              setNewTitle('');
              setShowCreateForm(false);
            }}
            className="flex items-center gap-2 max-w-md origin-top"
          >
            <input
              type="text"
              aria-label="Nama playlist baru"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nama playlist baru..."
              className="flex-1 h-9 px-3.5 rounded-full bg-[#18191e] border border-white/[0.08] text-[13px] text-white placeholder:text-white/40 outline-none"
            />
            <TactileGlassButton
              type="submit"
              pressedScale={0.94}
              hoverLift={0}
              className="h-9 px-4 rounded-full bg-white text-black text-[12.5px] font-semibold"
            >
              Buat
            </TactileGlassButton>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Exact Aurora iOS Sort & Count Toolbar */}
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
          {(segment === 'semua' || segment === 'playlist') && (
            isGridView ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {allLocal.map((pl) => (
                  <TactileGlassButton
                    key={pl.id}
                    pressedScale={0.96}
                    hoverLift={-3}
                    showSpecularSheen={false}
                    onClick={() => onSelectPlaylistId(pl.id)}
                    className="group text-left space-y-2 rounded-[14px]"
                  >
                    <div className="aspect-square rounded-[14px] overflow-hidden bg-[#18191e] border border-white/[0.06] flex items-center justify-center">
                      {pl.tracks.length >= 4 ? (
                        <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                          {pl.tracks.slice(0, 4).map((t, idx) => (
                            <img
                              key={`${t.id}_${idx}`}
                              src={upgradeArtworkURL(t.thumbnailURL, t.id)}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ))}
                        </div>
                      ) : pl.tracks[0]?.thumbnailURL ? (
                        <img
                          src={upgradeArtworkURL(pl.tracks[0].thumbnailURL, pl.tracks[0].id)}
                          alt={pl.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                        />
                      ) : (
                        <ListMusic className="w-10 h-10 text-white/30" />
                      )}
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
                {allLocal.map((pl) => (
                  <TactileGlassButton
                    key={pl.id}
                    pressedScale={0.985}
                    hoverLift={0}
                    onClick={() => onSelectPlaylistId(pl.id)}
                    className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.04] text-left transition-colors"
                  >
                    <div className="w-12 h-12 rounded-[10px] bg-[#18191e] flex items-center justify-center shrink-0 overflow-hidden">
                      {pl.tracks[0]?.thumbnailURL ? (
                        <img
                          src={upgradeArtworkURL(pl.tracks[0].thumbnailURL, pl.tracks[0].id)}
                          alt={pl.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ListMusic className="w-5 h-5 text-white/40" />
                      )}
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
            )
          )}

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
    </div>
  );
};
