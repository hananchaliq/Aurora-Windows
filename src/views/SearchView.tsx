import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Disc3, Play } from 'lucide-react';
import {
  upgradeArtworkURL,
  type LocalPlaylist,
  type MusicCollectionItem,
  type OfflineTrackRecord,
  type SearchFilter,
  type SearchResults,
  type SearchScope,
  type Track,
  type TrackPlayStat,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { DEMO_COLLECTIONS, DEMO_TRACKS } from '../core/demoFallback';
import { AURORA_SPRINGS, TactileGlassButton } from '../components/AuroraMotion';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  recentlyPlayed: Track[];
  topStats: TrackPlayStat[];
  likedTracks: Track[];
  offlineTracks: OfflineTrackRecord[];
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  localPlaylists: LocalPlaylist[];
  onPlayTrack: (track: Track, list: Track[], source: 'search' | 'home') => Promise<void> | void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
}

const SOURCE_SCOPES: Array<{ id: SearchScope; label: string }> = [
  { id: 'semua', label: 'Semua' },
  { id: 'youtube', label: 'YT Music' },
  { id: 'spotify', label: 'Spotify' },
  { id: 'perangkat', label: 'Perangkat' },
];

const FILTERS: Array<{ id: SearchFilter; label: string }> = [
  { id: 'songs', label: 'Lagu' },
  { id: 'playlists', label: 'Playlist' },
  { id: 'albums', label: 'Album' },
  { id: 'artists', label: 'Artis' },
];

function dedupeDualSourceTracks(ytTracks: Track[], spotifyTracks: Track[]): Track[] {
  const out: Track[] = [];
  const seenKeys = new Set<string>();
  const makeKey = (t: Track) =>
    `${t.title.toLowerCase().replace(/[^a-z0-9]+/g, '')}::${t.artist
      .toLowerCase()
      .split(/[,&]/)[0]
      .replace(/[^a-z0-9]+/g, '')}`;

  // Interleave YT Music and Spotify cleanly so both catalogs shine side-by-side
  const maxLen = Math.max(ytTracks.length, spotifyTracks.length);
  for (let i = 0; i < maxLen; i++) {
    const yt = ytTracks[i];
    if (yt) {
      const k = makeKey(yt);
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        out.push({ ...yt, source: 'youtube' });
      }
    }
    const sp = spotifyTracks[i];
    if (sp) {
      const k = makeKey(sp);
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        out.push({ ...sp, source: 'spotify' });
      }
    }
  }
  return out;
}

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  onQueryChange,
  currentTrack,
  isPlaying,
  recentlyPlayed,
  topStats,
  likedTracks,
  offlineTracks,
  likedIds,
  offlineIds,
  downloadingIds,
  localPlaylists,
  onPlayTrack,
  onOpenCollection,
  onToggleLike,
  onDownload,
  onAddNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenPoster,
}) => {
  const [scope, setScope] = useState<SearchScope>('semua');
  const [filter, setFilter] = useState<SearchFilter>('songs');
  const [results, setResults] = useState<SearchResults>({ tracks: [], collections: [] });
  const [isSearching, setIsSearching] = useState(false);
  const [resolvingTrackId, setResolvingTrackId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setIsSearching(false);
      setResults({ tracks: [], collections: [] });
      return;
    }

    if (scope !== 'perangkat') return;
    setIsSearching(false);
    const q = trimmed.toLowerCase();
    const pool = [...offlineTracks.map((r) => r.track), ...likedTracks, ...recentlyPlayed];
    const seen = new Set<string>();
    const matched = pool.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q);
    });
    setResults({ tracks: matched, collections: [] });
  }, [query, scope, likedTracks, offlineTracks, recentlyPlayed]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || scope === 'perangkat') return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const api = window.auroraAPI;
        if (!api) {
          const q = trimmed.toLowerCase();
          const demoMatched = DEMO_TRACKS.filter(
            (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
          );
          if (!cancelled) {
            setResults({
              tracks:
                scope === 'spotify'
                  ? demoMatched.map((t) => ({ ...t, source: 'spotify', spotifyId: t.id }))
                  : demoMatched,
              collections:
                scope === 'spotify'
                  ? []
                  : DEMO_COLLECTIONS.filter((c) => c.title.toLowerCase().includes(q)),
            });
          }
          return;
        }

        if (scope === 'youtube') {
          const res = await api.yt.search(trimmed, filter);
          if (!cancelled) setResults(res);
        } else if (scope === 'spotify') {
          const spTracks = await api.spotify.search(trimmed).catch(() => []);
          if (!cancelled) {
            setResults({
              tracks: Array.isArray(spTracks) ? spTracks : [],
              collections: [],
            });
          }
        } else {
          // Dual-source "Semua" mode: fetch YT Music + Spotify catalog in parallel
          const [ytRes, spRes] = await Promise.allSettled([
            api.yt.search(trimmed, filter),
            filter === 'songs' ? api.spotify.search(trimmed) : Promise.resolve([]),
          ]);
          const ytData: SearchResults =
            ytRes.status === 'fulfilled' && ytRes.value
              ? ytRes.value
              : { tracks: [], collections: [] };
          const spTracks: Track[] =
            spRes.status === 'fulfilled' && Array.isArray(spRes.value) ? spRes.value : [];

          if (!cancelled) {
            setResults({
              tracks:
                filter === 'songs'
                  ? dedupeDualSourceTracks(ytData.tracks, spTracks)
                  : ytData.tracks,
              collections: ytData.collections,
            });
          }
        }
      } catch {
        if (!cancelled) setResults({ tracks: [], collections: [] });
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, scope, filter]);

  const handlePlaySearchTrack = async (track: Track) => {
    if (track.source === 'spotify' && track.id.startsWith('sp_')) {
      setResolvingTrackId(track.id);
      try {
        await onPlayTrack(track, results.tracks, 'search');
      } finally {
        setResolvingTrackId((cur) => (cur === track.id ? null : cur));
      }
      return;
    }
    void onPlayTrack(track, results.tracks, 'search');
  };

  const searchingLabel =
    scope === 'spotify'
      ? 'Mencari di katalog Spotify...'
      : scope === 'semua'
        ? 'Mencari di YouTube Music & Spotify...'
        : 'Mencari di YouTube Music...';

  return (
    <div className="px-4 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5 pb-12 max-w-[1320px]">
      <h1 className="text-[30px] font-bold tracking-tight text-white leading-none">Cari</h1>

      {/* Search Capsule + Dual-Source Switcher Pill Bar (Semua | YT Music | Spotify | Perangkat) */}
      <div className="space-y-3 max-w-[680px]">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-white/50 absolute left-4 pointer-events-none" />
          <input
            type="text"
            aria-label="Cari lagu, album, atau artis"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Cari lagu, album, artis, atau tempel link Spotify..."
            className="w-full h-11 pl-11 pr-10 rounded-full bg-[#18191e] border border-white/[0.08] text-[14px] text-white placeholder:text-white/45 outline-none focus:border-white/25 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="absolute right-3.5 text-white/45 hover:text-white text-base"
              aria-label="Hapus pencarian"
            >
              ×
            </button>
          )}
        </div>

        <div className="inline-grid grid-cols-4 p-1 rounded-full bg-[#18191e] border border-white/[0.06] w-full max-w-[440px]">
          {SOURCE_SCOPES.map((s) => {
            const active = scope === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setScope(s.id)}
                className={`relative py-1.5 px-2 rounded-full text-[12.5px] font-semibold transition-colors ${
                  active
                    ? s.id === 'spotify'
                      ? 'text-[#1ed760]'
                      : 'text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="searchScopePill"
                    transition={AURORA_SPRINGS.navLens}
                    className={`absolute inset-0 rounded-full border ${
                      s.id === 'spotify'
                        ? 'bg-[#1DB954]/15 border-[#1DB954]/35'
                        : 'bg-[#252630] border-white/[0.08]'
                    }`}
                  />
                )}
                <span className="relative z-10">{s.label}</span>
              </button>
            );
          })}
        </div>

        {(scope === 'youtube' || scope === 'semua') && query.trim() && (
          <div className="flex items-center gap-2">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`relative px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                    active ? 'text-black' : 'bg-[#18191e] text-white/80 hover:bg-[#212229]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="searchFilterPill"
                      transition={AURORA_SPRINGS.navLens}
                      className="absolute inset-0 rounded-full bg-white"
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Idle State: "Terakhir diputar" + "Paling sering diputar" */}
      {!query.trim() ? (
        <div className="space-y-6 pt-2">
          {recentlyPlayed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[18px] font-bold text-white">Terakhir diputar</h2>
              <div className="flex gap-3.5 overflow-x-auto pb-1 pt-0.5">
                {recentlyPlayed.slice(0, 10).map((track) => (
                  <TactileGlassButton
                    key={track.id}
                    pressedScale={0.96}
                    hoverLift={-3}
                    showSpecularSheen={false}
                    onClick={() => void onPlayTrack(track, recentlyPlayed, 'home')}
                    className="group shrink-0 w-[140px] text-left space-y-1.5 rounded-[12px]"
                  >
                    <div className="w-[140px] h-[140px] rounded-[12px] overflow-hidden bg-[#18191e]">
                      <img
                        src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                        alt={track.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    </div>
                    <div className="text-[13px] font-semibold text-white truncate">{track.title}</div>
                    <div className="text-[11.5px] text-white/55 truncate">{track.artist}</div>
                  </TactileGlassButton>
                ))}
              </div>
            </section>
          )}

          {topStats.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-[18px] font-bold text-white">Paling sering diputar</h2>
              <div className="space-y-0.5">
                {topStats.slice(0, 10).map((stat, idx) => (
                  <TrackRow
                    key={stat.track.id}
                    track={stat.track}
                    index={idx}
                    isCurrent={currentTrack?.id === stat.track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.has(stat.track.id)}
                    isOffline={offlineIds.has(stat.track.id)}
                    isDownloading={downloadingIds.has(stat.track.id)}
                    onPlay={() =>
                      void onPlayTrack(
                        stat.track,
                        topStats.map((s) => s.track),
                        'home'
                      )
                    }
                    onToggleLike={() => onToggleLike(stat.track)}
                    onDownload={() => onDownload(stat.track)}
                    onAddNext={() => onAddNext(stat.track)}
                    onAddToQueue={() => onAddToQueue(stat.track)}
                    localPlaylists={localPlaylists}
                    onAddToPlaylist={(plId) => onAddToPlaylist(plId, stat.track)}
                    onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(stat.track)}
                    onOpenPoster={() => onOpenPoster(stat.track)}
                  />
                ))}
              </div>
            </section>
          )}

          {recentlyPlayed.length === 0 && topStats.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {['Tulus', 'Phonk Slowed', 'The Weeknd', 'Lofi Senja', 'Nadin Amizah', 'Acoustic'].map(
                (tag) => (
                  <TactileGlassButton
                    key={tag}
                    pressedScale={0.94}
                    hoverLift={-1}
                    onClick={() => onQueryChange(tag)}
                    className="px-4 py-2 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[13px] text-white/85 transition-colors"
                  >
                    {tag}
                  </TactileGlassButton>
                )
              )}
            </div>
          )}
        </div>
      ) : isSearching ? (
        <div className="text-[13px] text-white/55 py-10">{searchingLabel}</div>
      ) : (
        <div className="space-y-6">
          {results.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {results.collections.map((col) => (
                <TactileGlassButton
                  key={col.id}
                  pressedScale={0.96}
                  hoverLift={-3}
                  showSpecularSheen={false}
                  onClick={() => onOpenCollection(col)}
                  className="group text-left space-y-2 rounded-[14px]"
                >
                  <div className="relative aspect-square rounded-[14px] overflow-hidden bg-[#18191e]">
                    {col.thumbnailURL ? (
                      <img
                        src={upgradeArtworkURL(col.thumbnailURL)}
                        alt={col.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-8 h-8 text-white/25" />
                      </div>
                    )}
                    <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-black opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                  <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                </TactileGlassButton>
              ))}
            </div>
          )}

          {results.tracks.length > 0 ? (
            <div className="space-y-0.5">
              {results.tracks.map((track, idx) => (
                <TrackRow
                  key={`${track.id}_${idx}`}
                  track={track}
                  index={idx}
                  isCurrent={
                    currentTrack?.id === track.id ||
                    Boolean(
                      track.spotifyId &&
                        currentTrack?.spotifyId &&
                        currentTrack.spotifyId === track.spotifyId
                    )
                  }
                  isPlaying={isPlaying}
                  isResolving={resolvingTrackId === track.id}
                  sourceBadge={track.source === 'spotify' ? 'spotify' : undefined}
                  isLiked={likedIds.has(track.id)}
                  isOffline={offlineIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  onPlay={() => void handlePlaySearchTrack(track)}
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
          ) : (
            results.collections.length === 0 && (
              <div className="text-[13px] text-white/50 py-10 text-center">
                Tidak ada hasil untuk &ldquo;{query}&rdquo;
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
