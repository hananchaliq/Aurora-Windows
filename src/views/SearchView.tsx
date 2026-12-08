import React, { useEffect, useState } from 'react';
import { Search, Disc3, Play } from 'lucide-react';
import {
  upgradeArtworkURL,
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
  onPlayTrack: (track: Track, list: Track[], source: 'search' | 'home') => void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
}

const FILTERS: Array<{ id: SearchFilter; label: string }> = [
  { id: 'songs', label: 'Lagu' },
  { id: 'playlists', label: 'Playlist' },
  { id: 'albums', label: 'Album' },
  { id: 'artists', label: 'Artis' },
];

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
  onPlayTrack,
  onOpenCollection,
  onToggleLike,
  onDownload,
  onAddNext,
  onOpenPoster,
}) => {
  const [scope, setScope] = useState<SearchScope>('youtube');
  const [filter, setFilter] = useState<SearchFilter>('songs');
  const [results, setResults] = useState<SearchResults>({ tracks: [], collections: [] });
  const [isSearching, setIsSearching] = useState(false);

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
    if (!trimmed || scope !== 'youtube') return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        if (window.auroraAPI) {
          const res = await window.auroraAPI.yt.search(trimmed, filter);
          if (!cancelled) setResults(res);
        } else {
          const q = trimmed.toLowerCase();
          if (!cancelled) {
            setResults({
              tracks: DEMO_TRACKS.filter(
                (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
              ),
              collections: DEMO_COLLECTIONS.filter((c) => c.title.toLowerCase().includes(q)),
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

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[1220px]">
      <h1 className="text-[30px] font-bold tracking-tight text-white leading-none">Cari</h1>

      {/* Exact Aurora iOS Search Capsule + Segmented YouTube | Perangkat toggle */}
      <div className="space-y-3 max-w-[680px]">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-white/50 absolute left-4 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Cari lagu, album, artis..."
            className="w-full h-11 pl-11 pr-10 rounded-full bg-[#18191e] border border-white/[0.08] text-[14px] text-white placeholder:text-white/45 outline-none focus:border-white/25"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="absolute right-3.5 text-white/45 hover:text-white text-base"
            >
              ×
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 p-1 rounded-full bg-[#18191e] border border-white/[0.06] max-w-[320px]">
          {(['youtube', 'perangkat'] as SearchScope[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
                scope === s ? 'bg-[#212229] text-white' : 'text-white/60 hover:text-white'
              }`}
            >
              {s === 'youtube' ? 'YouTube' : 'Perangkat'}
            </button>
          ))}
        </div>

        {scope === 'youtube' && query.trim() && (
          <div className="flex items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`aurora-press px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold ${
                  filter === f.id
                    ? 'bg-white text-black'
                    : 'bg-[#18191e] text-white/80 hover:bg-[#212229]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Exact Aurora iOS Idle State: "Terakhir diputar" + "Paling sering diputar" */}
      {!query.trim() ? (
        <div className="space-y-6 pt-2">
          {recentlyPlayed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[18px] font-bold text-white">Terakhir diputar</h2>
              <div className="flex gap-3.5 overflow-x-auto pb-1">
                {recentlyPlayed.slice(0, 10).map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onPlayTrack(track, recentlyPlayed, 'home')}
                    className="aurora-press shrink-0 w-[140px] text-left space-y-1.5"
                  >
                    <img
                      src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                      alt={track.title}
                      className="w-[140px] h-[140px] rounded-[12px] object-cover bg-[#18191e]"
                    />
                    <div className="text-[13px] font-semibold text-white truncate">{track.title}</div>
                    <div className="text-[11.5px] text-white/55 truncate">{track.artist}</div>
                  </button>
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
                      onPlayTrack(
                        stat.track,
                        topStats.map((s) => s.track),
                        'home'
                      )
                    }
                    onToggleLike={() => onToggleLike(stat.track)}
                    onDownload={() => onDownload(stat.track)}
                    onAddNext={() => onAddNext(stat.track)}
                    onOpenPoster={() => onOpenPoster(stat.track)}
                  />
                ))}
              </div>
            </section>
          )}

          {recentlyPlayed.length === 0 && topStats.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {['Tulus', 'Phonk Slowed', 'The Weeknd', 'Lofi Senja', 'Nadin Amizah', 'Acoustic'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onQueryChange(tag)}
                  className="aurora-press px-4 py-2 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[13px] text-white/85"
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : isSearching ? (
        <div className="text-[13px] text-white/55 py-10">Mencari di YouTube Music...</div>
      ) : (
        <div className="space-y-6">
          {results.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {results.collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => onOpenCollection(col)}
                  className="aurora-press group text-left space-y-2"
                >
                  <div className="relative aspect-square rounded-[14px] overflow-hidden bg-[#18191e]">
                    {col.thumbnailURL ? (
                      <img
                        src={upgradeArtworkURL(col.thumbnailURL)}
                        alt={col.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-8 h-8 text-white/25" />
                      </div>
                    )}
                    <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-black opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                  <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                </button>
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
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isOffline={offlineIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  onPlay={() => onPlayTrack(track, results.tracks, 'search')}
                  onToggleLike={() => onToggleLike(track)}
                  onDownload={() => onDownload(track)}
                  onAddNext={() => onAddNext(track)}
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
