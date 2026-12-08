import React, { useState } from 'react';
import {
  Heart,
  HardDrive,
  ListMusic,
  Plus,
  Trash2,
  Play,
  DownloadCloud,
  Disc3,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type LocalPlaylist,
  type MusicCollectionItem,
  type OfflineTrackRecord,
  type Track,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';

interface LibraryViewProps {
  likedTracks: Track[];
  localPlaylists: LocalPlaylist[];
  ytPlaylists: MusicCollectionItem[];
  ytAlbums: MusicCollectionItem[];
  offlineTracks: OfflineTrackRecord[];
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

type LibTab = 'liked' | 'playlists' | 'offline' | 'ytmusic';

export const LibraryView: React.FC<LibraryViewProps> = ({
  likedTracks,
  localPlaylists,
  ytPlaylists,
  ytAlbums,
  offlineTracks,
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
  const [tab, setTab] = useState<LibTab>(selectedPlaylistId ? 'playlists' : 'liked');
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');

  const activeLocalPlaylist = localPlaylists.find((p) => p.id === selectedPlaylistId) || null;

  const totalOfflineMB = (
    offlineTracks.reduce((acc, r) => acc + r.fileSizeBytes, 0) /
    (1024 * 1024)
  ).toFixed(1);

  return (
    <div className="p-6 space-y-6 pb-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Pustaka Musik</h1>
          <p className="text-xs text-white/50 mt-0.5">
            {likedTracks.length} disukai • {localPlaylists.length + ytPlaylists.length} playlist •{' '}
            {offlineTracks.length} unduhan offline ({totalOfflineMB} MB)
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSpotifyImport}
          className="tactile-btn px-4 py-2 rounded-xl bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-300/30 text-emerald-200 text-xs font-semibold flex items-center gap-2"
        >
          <DownloadCloud className="w-4 h-4" />
          <span>Impor Playlist Spotify</span>
        </button>
      </div>

      {/* Library tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'liked' as LibTab, label: `Disukai (${likedTracks.length})`, icon: <Heart className="w-3.5 h-3.5" /> },
          { id: 'playlists' as LibTab, label: `Playlist Lokal (${localPlaylists.length})`, icon: <ListMusic className="w-3.5 h-3.5" /> },
          { id: 'ytmusic' as LibTab, label: `Sinkron YT Music (${ytPlaylists.length + ytAlbums.length})`, icon: <Disc3 className="w-3.5 h-3.5" /> },
          { id: 'offline' as LibTab, label: `Offline .m4a (${offlineTracks.length})`, icon: <HardDrive className="w-3.5 h-3.5" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (item.id !== 'playlists') onSelectPlaylistId(null);
            }}
            className={`tactile-btn shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
              tab === item.id
                ? 'bg-white text-[#080a10] border-white'
                : 'bg-white/[0.05] text-white/70 border-white/[0.08] hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* TAB: LIKED */}
      {tab === 'liked' && (
        <div className="space-y-3">
          {likedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(likedTracks[0], likedTracks, 'library')}
              className="tactile-btn px-4 py-2 rounded-full bg-white text-[#080a10] text-xs font-bold inline-flex items-center gap-2"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Putar Lagu Disukai</span>
            </button>
          )}
          <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2 space-y-0.5">
            {likedTracks.length === 0 ? (
              <div className="text-xs text-white/45 py-12 text-center">
                Belum ada lagu disukai. Klik ikon hati pada lagu mana saja!
              </div>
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
        </div>
      )}

      {/* TAB: LOCAL PLAYLISTS */}
      {tab === 'playlists' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlaylistTitle.trim()) return;
              onCreatePlaylist(newPlaylistTitle.trim());
              setNewPlaylistTitle('');
            }}
            className="flex items-center gap-2 max-w-md"
          >
            <input
              type="text"
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              placeholder="Nama playlist baru..."
              className="flex-1 h-9 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-cyan-300/45"
            />
            <button
              type="submit"
              className="tactile-btn h-9 px-3.5 rounded-xl bg-white text-[#080a10] text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat</span>
            </button>
          </form>

          {activeLocalPlaylist ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.05] border border-white/10">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPlaylistId(null)}
                    className="text-[11px] text-cyan-300 hover:underline mb-1"
                  >
                    ← Semua Playlist Lokal
                  </button>
                  <h2 className="text-xl font-bold text-white">{activeLocalPlaylist.title}</h2>
                  <p className="text-xs text-white/50">{activeLocalPlaylist.tracks.length} lagu</p>
                </div>
                <div className="flex items-center gap-2">
                  {activeLocalPlaylist.tracks[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrack(activeLocalPlaylist.tracks[0], activeLocalPlaylist.tracks, 'playlist')
                      }
                      className="tactile-btn px-4 py-2 rounded-full bg-white text-[#080a10] text-xs font-bold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Putar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePlaylist(activeLocalPlaylist.id);
                      onSelectPlaylistId(null);
                    }}
                    className="tactile-btn p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300"
                    title="Hapus Playlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2">
                {activeLocalPlaylist.tracks.map((track, idx) => (
                  <TrackRow
                    key={`${track.id}_${idx}`}
                    track={track}
                    index={idx}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(track.id)}
                    isOffline={offlineIds.has(track.id)}
                    isDownloading={downloadingIds.has(track.id)}
                    onPlay={() => onPlayTrack(track, activeLocalPlaylist.tracks, 'playlist')}
                    onToggleLike={() => onToggleLike(track)}
                    onDownload={() => onDownload(track)}
                    onAddNext={() => onAddNext(track)}
                    onOpenPoster={() => onOpenPoster(track)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {localPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => onSelectPlaylistId(pl.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSelectPlaylistId(pl.id);
                  }}
                  className="tactile-btn p-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{pl.title}</div>
                    <div className="text-xs text-white/50 font-mono-num">{pl.tracks.length} lagu</div>
                  </div>
                  <ListMusic className="w-5 h-5 text-cyan-300 shrink-0" />
                </div>
              ))}
              {localPlaylists.length === 0 && (
                <div className="col-span-full text-xs text-white/45 py-10 text-center">
                  Buat playlist baru atau impor langsung dari tautan Spotify!
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: YOUTUBE MUSIC SYNCED */}
      {tab === 'ytmusic' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {[...ytPlaylists, ...ytAlbums].map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => onOpenCollection(col)}
              className="tactile-btn text-left p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] space-y-2.5"
            >
              <img
                src={upgradeArtworkURL(col.thumbnailURL)}
                alt={col.title}
                className="w-full aspect-square rounded-xl object-cover bg-white/5"
              />
              <div className="text-xs font-bold text-white truncate">{col.title}</div>
              <div className="text-[11px] text-white/50 truncate">{col.subtitle}</div>
            </button>
          ))}
          {ytPlaylists.length + ytAlbums.length === 0 && (
            <div className="col-span-full text-xs text-white/45 py-10 text-center">
              Masuk dengan akun YouTube Music di bilah atas untuk menyinkronkan playlist & album Anda.
            </div>
          )}
        </div>
      )}

      {/* TAB: OFFLINE VAULT */}
      {tab === 'offline' && (
        <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2 space-y-1">
          {offlineTracks.length === 0 ? (
            <div className="text-xs text-white/45 py-12 text-center">
              Belum ada unduhan offline. Klik ikon unduh pada lagu apa pun untuk menyimpan .m4a berdurasi 1.0x akurat!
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
                  className="mr-2 p-2 rounded-lg hover:bg-rose-500/20 text-white/45 hover:text-rose-300"
                  title="Hapus file offline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
