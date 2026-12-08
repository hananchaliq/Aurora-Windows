import React, { useMemo, useState } from 'react';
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
      <div className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]">
        <button
          type="button"
          onClick={() => onSelectPlaylistId(null)}
          className="aurora-press inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Pustaka</span>
        </button>

        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-[12px] text-white/55">Playlist</div>
            <h1 className="text-[28px] font-bold text-white">{activeLocal.title}</h1>
            <div className="text-[13px] text-white/55 font-mono-num">{activeLocal.tracks.length} lagu</div>
          </div>
          <div className="flex items-center gap-2">
            {activeLocal.tracks[0] && (
              <button
                type="button"
                onClick={() => onPlayTrack(activeLocal.tracks[0], activeLocal.tracks, 'playlist')}
                className="aurora-press px-5 py-2 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Putar</span>
              </button>
            )}
            {isDeletable && (
              <button
                type="button"
                onClick={() => {
                  onDeletePlaylist(activeLocal.id);
                  onSelectPlaylistId(null);
                }}
                className="aurora-press w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#ff578a]/20 text-white/65 hover:text-[#ff578a] flex items-center justify-center"
                title="Hapus Playlist"
              >
                <Trash2 className="w-4 h-4" />
              </button>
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
                onOpenPoster={() => onOpenPoster(track)}
              />
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]">
      {/* Exact Aurora iOS Pustaka Header + Impor Spotify pill */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[30px] font-bold tracking-tight text-white leading-none">Pustaka</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSpotifyImport}
            className="aurora-press px-3.5 py-2 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12px] font-semibold text-white/90 inline-flex items-center gap-1.5"
          >
            <DownloadCloud className="w-3.5 h-3.5 text-white/75" />
            <span>Impor Spotify</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="aurora-press w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-white flex items-center justify-center"
            title="Buat Playlist Baru"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Exact Aurora iOS Underline Segment Tabs */}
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
                <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </div>

      {showCreateForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            onCreatePlaylist(newTitle.trim());
            setNewTitle('');
            setShowCreateForm(false);
          }}
          className="flex items-center gap-2 max-w-md"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nama playlist baru..."
            className="flex-1 h-9 px-3.5 rounded-full bg-[#18191e] border border-white/[0.08] text-[13px] text-white placeholder:text-white/40 outline-none"
          />
          <button
            type="submit"
            className="aurora-press h-9 px-4 rounded-full bg-white text-black text-[12.5px] font-semibold"
          >
            Buat
          </button>
        </form>
      )}

      {/* Exact Aurora iOS Sort & Count Toolbar */}
      {(segment === 'semua' || segment === 'playlist') && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSortAsc((a) => !a)}
            className="aurora-press px-3 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] text-[12px] font-semibold text-white inline-flex items-center gap-1.5"
          >
            <span>{sortAsc ? 'Urut A-Z' : 'Tanggal ditambahkan'}</span>
            {sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <div className="flex items-center gap-3">
            <span className="text-[12px] text-white/55 font-mono-num">
              {ytPlaylists.length + localPlaylists.length + 2} playlist
            </span>
            <button
              type="button"
              onClick={() => setIsGridView((g) => !g)}
              className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-white flex items-center justify-center"
              title="Ubah Grid / Daftar"
            >
              {isGridView ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* PLAYLISTS & SEMUA */}
      {(segment === 'semua' || segment === 'playlist') && (
        isGridView ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {allLocal.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onSelectPlaylistId(pl.id)}
                className="aurora-press text-left space-y-2"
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
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ListMusic className="w-10 h-10 text-white/30" />
                  )}
                </div>
                <div>
                  <div className="text-[13.5px] font-semibold text-white truncate">{pl.title}</div>
                  <div className="text-[12px] text-white/55 font-mono-num">{pl.tracks.length} lagu</div>
                </div>
              </button>
            ))}

            {sortedRemotePlaylists.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col)}
                className="aurora-press text-left space-y-2"
              >
                <img
                  src={upgradeArtworkURL(col.thumbnailURL)}
                  alt={col.title}
                  className="w-full aspect-square rounded-[14px] object-cover bg-[#18191e]"
                />
                <div>
                  <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                  <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-1">
            {allLocal.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onSelectPlaylistId(pl.id)}
                className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.04] text-left"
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
              </button>
            ))}
            {sortedRemotePlaylists.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col)}
                className="w-full flex items-center gap-3 p-2 rounded-[12px] hover:bg-white/[0.04] text-left"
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
              </button>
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
            <button
              key={col.id}
              type="button"
              onClick={() => onOpenCollection(col)}
              className="aurora-press text-left space-y-2"
            >
              <img
                src={upgradeArtworkURL(col.thumbnailURL)}
                alt={col.title}
                className="w-full aspect-square rounded-[14px] object-cover bg-[#18191e]"
              />
              <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
              <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
            </button>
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
                    onOpenPoster={() => onOpenPoster(rec.track)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveOffline(rec.id)}
                  className="p-2 rounded-full hover:bg-white/[0.08] text-white/45 hover:text-[#ff578a]"
                  title="Hapus unduhan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
