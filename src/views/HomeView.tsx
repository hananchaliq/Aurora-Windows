import React, { useMemo, useState } from 'react';
import {
  Play,
  Flame,
  RefreshCw,
  ArrowLeft,
  Disc3,
  Sparkles,
  Heart,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type CollectionDetail,
  type HomeShelf,
  type MusicCollectionItem,
  type Track,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';

const MOOD_CHIPS = ['Semua', 'Feel good', 'Relax', 'Sad', 'Phonk', 'Focus', 'Commute'];

interface HomeViewProps {
  shelves: HomeShelf[];
  isLoading: boolean;
  streakDays: number;
  totalMinutes: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  selectedCollection: CollectionDetail | null;
  isLoadingCollection: boolean;
  onRefresh: () => void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onCloseCollection: () => void;
  onPlayTrack: (track: Track, list: Track[], source: 'home' | 'playlist') => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
  onSearchMood: (mood: string) => void;
}

function greetingLabel(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export const HomeView: React.FC<HomeViewProps> = ({
  shelves,
  isLoading,
  streakDays,
  totalMinutes,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  downloadingIds,
  selectedCollection,
  isLoadingCollection,
  onRefresh,
  onOpenCollection,
  onCloseCollection,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onAddNext,
  onOpenPoster,
  onSearchMood,
}) => {
  const [selectedMood, setSelectedMood] = useState('Semua');

  const quickPickTracks = useMemo(() => {
    const all = shelves.flatMap((s) => s.tracks);
    const seen = new Set<string>();
    return all
      .filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      })
      .slice(0, 6);
  }, [shelves]);

  // Collection detail subview
  if (selectedCollection) {
    return (
      <div className="p-6 space-y-6 pb-32">
        <button
          type="button"
          onClick={onCloseCollection}
          className="tactile-btn inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white/85"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Beranda</span>
        </button>

        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 rounded-3xl bg-gradient-to-br from-white/[0.07] via-white/[0.03] to-transparent border border-white/[0.10]">
          <img
            src={upgradeArtworkURL(selectedCollection.item.thumbnailURL)}
            alt={selectedCollection.item.title}
            className="w-44 h-44 rounded-2xl object-cover shadow-2xl border border-white/15 shrink-0"
          />
          <div className="space-y-2.5 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
              {selectedCollection.item.kind}
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              {selectedCollection.item.title}
            </h1>
            <p className="text-sm text-white/60">
              {selectedCollection.description || selectedCollection.item.subtitle}
              {selectedCollection.year ? ` • ${selectedCollection.year}` : ''}
            </p>
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                disabled={selectedCollection.tracks.length === 0}
                onClick={() => {
                  if (selectedCollection.tracks[0]) {
                    onPlayTrack(selectedCollection.tracks[0], selectedCollection.tracks, 'playlist');
                  }
                }}
                className="tactile-btn px-5 py-2.5 rounded-full bg-white text-[#080a10] font-bold text-xs flex items-center gap-2 shadow-lg disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Putar Semua ({selectedCollection.tracks.length})</span>
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          {selectedCollection.tracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}_${idx}`}
              track={track}
              index={idx}
              isCurrent={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              isLiked={likedIds.has(track.id)}
              isOffline={offlineIds.has(track.id)}
              isDownloading={downloadingIds.has(track.id)}
              onPlay={() => onPlayTrack(track, selectedCollection.tracks, 'playlist')}
              onToggleLike={() => onToggleLike(track)}
              onDownload={() => onDownload(track)}
              onAddNext={() => onAddNext(track)}
              onOpenPoster={() => onOpenPoster(track)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-7 pb-32">
      {/* Header + Greeting + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">{greetingLabel()}</h1>
          <p className="text-xs text-white/50 mt-1">
            YouTube Music Ad-Free • Spotify Smart Shuffle • Liquid Glass Desktop
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-amber-400/10 border border-amber-300/20">
            <Flame className="w-4 h-4 text-amber-300" />
            <span className="text-xs font-bold text-white font-mono-num">{streakDays} hari</span>
            <span className="text-[11px] text-white/50">• {totalMinutes} mnt</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="tactile-btn h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white/85 flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyan-300' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Mood Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {MOOD_CHIPS.map((chip) => {
          const active = selectedMood === chip;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setSelectedMood(chip);
                if (chip !== 'Semua') onSearchMood(`${chip} music`);
              }}
              className={`tactile-btn shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                active
                  ? 'bg-white text-[#080a10] border-white'
                  : 'bg-white/[0.05] text-white/75 border-white/[0.09] hover:bg-white/[0.11] hover:text-white'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>

      {/* Spotify Desktop 3x2 Quick Picks Grid */}
      {quickPickTracks.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {quickPickTracks.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => onPlayTrack(track, quickPickTracks, 'home')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onPlayTrack(track, quickPickTracks, 'home');
                }}
                className={`tactile-btn group flex items-center gap-3 pr-3 rounded-2xl overflow-hidden border cursor-pointer ${
                  active
                    ? 'bg-white/[0.12] border-cyan-300/35 shadow-lg'
                    : 'bg-white/[0.045] hover:bg-white/[0.09] border-white/[0.08]'
                }`}
              >
                <img
                  src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                  alt={track.title}
                  className="w-16 h-16 object-cover shrink-0"
                />
                <div className="min-w-0 flex-1 py-2">
                  <div className={`text-[13px] font-bold truncate ${active ? 'text-cyan-200' : 'text-white'}`}>
                    {track.title}
                  </div>
                  <div className="text-[11px] text-white/50 truncate mt-0.5">{track.artist}</div>
                </div>
                <div className="w-9 h-9 rounded-full bg-white text-[#080a10] opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all flex items-center justify-center shadow-lg shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {isLoadingCollection && (
        <div className="text-xs text-cyan-200 animate-pulse">Memuat detail playlist / album...</div>
      )}

      {/* Dynamic YouTube Music Shelves */}
      {shelves.map((shelf) => (
        <section key={shelf.id} className="space-y-3.5">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                <span>{shelf.title}</span>
                {shelf.layout === 'quickPicksTracks' && (
                  <Sparkles className="w-4 h-4 text-cyan-300/80" />
                )}
              </h2>
              {shelf.subtitle && <p className="text-xs text-white/45 mt-0.5">{shelf.subtitle}</p>}
            </div>
          </div>

          {shelf.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {shelf.collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => onOpenCollection(col)}
                  className="tactile-btn group text-left p-3 rounded-2xl bg-white/[0.035] hover:bg-white/[0.08] border border-white/[0.07] hover:border-white/[0.14] space-y-3"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-white/[0.06]">
                    {col.thumbnailURL ? (
                      <img
                        src={upgradeArtworkURL(col.thumbnailURL)}
                        alt={col.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-10 h-10 text-white/25" />
                      </div>
                    )}
                    <div className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-white text-[#080a10] opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[13px] font-bold text-white truncate">{col.title}</div>
                    <div className="text-[11px] text-white/50 truncate mt-0.5">{col.subtitle}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {shelf.tracks.length > 0 && (
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2 space-y-0.5">
              {shelf.tracks.slice(0, 8).map((track, idx) => (
                <TrackRow
                  key={`${shelf.id}_${track.id}`}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.has(track.id)}
                  isOffline={offlineIds.has(track.id)}
                  isDownloading={downloadingIds.has(track.id)}
                  onPlay={() => onPlayTrack(track, shelf.tracks, 'home')}
                  onToggleLike={() => onToggleLike(track)}
                  onDownload={() => onDownload(track)}
                  onAddNext={() => onAddNext(track)}
                  onOpenPoster={() => onOpenPoster(track)}
                />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
};
