import React, { useEffect, useState } from 'react';
import { Search, Sparkles, Disc3, Play } from 'lucide-react';
import {
  upgradeArtworkURL,
  type MusicCollectionItem,
  type OfflineTrackRecord,
  type SearchFilter,
  type SearchResults,
  type SearchScope,
  type Track,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { DEMO_COLLECTIONS, DEMO_TRACKS } from '../core/demoFallback';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedTracks: Track[];
  offlineTracks: OfflineTrackRecord[];
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayTrack: (track: Track, list: Track[], source: 'search') => void;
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
      setResults({ tracks: [], collections: [] });
      return;
    }

    if (scope === 'perangkat') {
      const q = trimmed.toLowerCase();
      const pool = [...offlineTracks.map((r) => r.track), ...likedTracks];
      const seen = new Set<string>();
      const matched = pool.filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q);
      });
      setResults({ tracks: matched, collections: [] });
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        if (window.auroraAPI) {
          const res = await window.auroraAPI.yt.search(trimmed, filter);
          setResults(res);
        } else {
          const q = trimmed.toLowerCase();
          setResults({
            tracks: DEMO_TRACKS.filter(
              (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
            ),
            collections: DEMO_COLLECTIONS.filter((c) => c.title.toLowerCase().includes(q)),
          });
        }
      } finally {
        setIsSearching(false);
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [query, scope, filter, likedTracks, offlineTracks]);

  const quickTags = ['Tulus', 'Phonk Slowed', 'The Weeknd', 'Lofi Senja', 'Nadin Amizah', 'Acoustic Guitar'];

  return (
    <div className="p-6 space-y-6 pb-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Pencarian</h1>
          <p className="text-xs text-white/50 mt-0.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
            <span>Aktifkan Acak / Acak Pintar untuk otomatis memutar lagu bernuansa & tema serupa!</span>
          </p>
        </div>

        {/* Scope switcher: YouTube Music vs Perangkat */}
        <div className="flex items-center p-1 rounded-xl bg-white/[0.06] border border-white/10">
          {(['youtube', 'perangkat'] as SearchScope[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                scope === s ? 'bg-white text-[#080a10]' : 'text-white/60 hover:text-white'
              }`}
            >
              {s === 'youtube' ? 'YouTube Music' : 'Perangkat'}
            </button>
          ))}
        </div>
      </div>

      {/* Inline search box + filter chips */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Ketik judul lagu, artis, atau genre..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/[0.06] border border-white/10 focus:border-cyan-300/45 text-sm text-white placeholder:text-white/35 outline-none"
          />
        </div>

        {scope === 'youtube' && (
          <div className="flex items-center gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`tactile-btn px-3 py-2 rounded-xl text-xs font-semibold border ${
                  filter === f.id
                    ? 'bg-cyan-400/20 text-cyan-200 border-cyan-300/35'
                    : 'bg-white/[0.05] text-white/65 border-white/[0.08] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Empty suggestions */}
      {!query.trim() ? (
        <div className="space-y-3 pt-4">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-white/40">
            Pencarian Populer
          </div>
          <div className="flex flex-wrap gap-2">
            {quickTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onQueryChange(tag)}
                className="tactile-btn px-4 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-semibold text-white/85"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      ) : isSearching ? (
        <div className="text-xs text-white/50 py-10">Mencari di YouTube Music...</div>
      ) : (
        <div className="space-y-6">
          {results.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {results.collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => onOpenCollection(col)}
                  className="tactile-btn group text-left p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] space-y-2.5"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-white/[0.06]">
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
                    <div className="absolute right-2 bottom-2 w-9 h-9 rounded-full bg-white text-[#080a10] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="text-xs font-bold text-white truncate">{col.title}</div>
                  <div className="text-[11px] text-white/50 truncate">{col.subtitle}</div>
                </button>
              ))}
            </div>
          )}

          {results.tracks.length > 0 ? (
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2 space-y-0.5">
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
              <div className="text-xs text-white/45 py-10 text-center">
                Tidak ada hasil untuk &ldquo;{query}&rdquo;.
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
