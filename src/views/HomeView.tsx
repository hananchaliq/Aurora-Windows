import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Play, RefreshCw, ArrowLeft, Disc3 } from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type CollectionDetail,
  type HomeShelf,
  type LocalPlaylist,
  type MusicCollectionItem,
  type Track,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { StreakBannerCard } from '../components/StreakBannerCard';
import {
  AURORA_SPRINGS,
  LiveAudioVisualizerBars,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';

const MOOD_CHIPS = ['Podcasts', 'Feel good', 'Relax', 'Energize', 'Sad', 'Commute', 'Focus', 'Workout'];

interface HomeViewProps {
  shelves: HomeShelf[];
  isLoading: boolean;
  streakDays: number;
  listenedToday: boolean;
  recentlyPlayed: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  localPlaylists: LocalPlaylist[];
  selectedCollection: CollectionDetail | null;
  isLoadingCollection: boolean;
  onRefresh: () => void;
  onOpenStats: () => void;
  onOpenCollection: (item: MusicCollectionItem) => void;
  onCloseCollection: () => void;
  onPlayTrack: (track: Track, list: Track[], source: 'home' | 'playlist') => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
  onSearchMood: (mood: string) => void;
}

function greetingLabel(): string {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return 'Selamat pagi';
  if (h >= 11 && h < 15) return 'Selamat siang';
  if (h >= 15 && h < 19) return 'Selamat sore';
  return 'Selamat malam';
}

export const HomeView: React.FC<HomeViewProps> = ({
  shelves,
  isLoading,
  streakDays,
  listenedToday,
  recentlyPlayed,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  downloadingIds,
  localPlaylists,
  selectedCollection,
  isLoadingCollection,
  onRefresh,
  onOpenStats,
  onOpenCollection,
  onCloseCollection,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onAddNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenPoster,
  onSearchMood,
}) => {
  // Exact Aurora iOS Speed Dial priority: Recent -> Home feed tracks (6 items)
  const speedDialTracks = useMemo(() => {
    const combined: Track[] = [];
    const seen = new Set<string>();
    for (const t of [...recentlyPlayed, ...shelves.flatMap((s) => s.tracks)]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
      if (combined.length >= 6) break;
    }
    return combined;
  }, [recentlyPlayed, shelves]);

  const continueTracks = useMemo(() => {
    const source = recentlyPlayed.length > 0 ? recentlyPlayed : shelves.flatMap((s) => s.tracks);
    const seen = new Set<string>();
    return source
      .filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      })
      .slice(0, 10);
  }, [recentlyPlayed, shelves]);

  // Collection Detail view (exact Aurora iOS clean artwork header)
  if (selectedCollection) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={AURORA_SPRINGS.glass}
        className="px-7 py-6 space-y-6 pb-12 max-w-[1220px]"
      >
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={onCloseCollection}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Beranda</span>
        </TactileGlassButton>

        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <img
            src={upgradeArtworkURL(selectedCollection.item.thumbnailURL)}
            alt={selectedCollection.item.title}
            className="w-44 h-44 rounded-[16px] object-cover bg-[#18191e] shrink-0 shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
          />
          <div className="space-y-2 min-w-0">
            <div className="text-[12px] font-semibold text-white/60 capitalize">
              {selectedCollection.item.kind}
            </div>
            <h1 className="text-[30px] font-bold tracking-tight text-white leading-tight">
              {selectedCollection.item.title}
            </h1>
            <p className="text-[13px] text-white/65">
              {selectedCollection.description || selectedCollection.item.subtitle}
              {selectedCollection.year ? ` • ${selectedCollection.year}` : ''}
            </p>
            <div className="pt-2">
              <TactileGlassButton
                pressedScale={0.94}
                hoverLift={-1}
                disabled={selectedCollection.tracks.length === 0}
                onClick={() => {
                  if (selectedCollection.tracks[0]) {
                    onPlayTrack(selectedCollection.tracks[0], selectedCollection.tracks, 'playlist');
                  }
                }}
                className="px-5 py-2.5 rounded-full bg-white text-black font-semibold text-[13px] inline-flex items-center gap-2 disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Putar</span>
              </TactileGlassButton>
            </div>
          </div>
        </div>

        <div className="space-y-0.5 pt-2">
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

  return (
    <div className="px-7 py-6 space-y-6 pb-12 max-w-[1220px]">
      {/* Exact Aurora iOS Header: subtle "Beranda" + bold greeting */}
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[13px] font-semibold text-white/65">Beranda</div>
          <h1 className="text-[32px] font-bold tracking-tight text-white leading-none">
            {greetingLabel()}
          </h1>
        </div>

        <TactileBounceButton
          onClick={onRefresh}
          className="w-9 h-9 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-white/75 hover:text-white flex items-center justify-center transition-colors"
          title="Segarkan Beranda"
          aria-label="Segarkan Beranda"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#6bdcff]' : ''}`} />
        </TactileBounceButton>
      </div>

      {/* Exact Aurora iOS Compact Speed Dial Grid with TactileGlassButton + Live EQ */}
      {speedDialTracks.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          {speedDialTracks.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <TactileGlassButton
                key={track.id}
                pressedScale={0.96}
                hoverLift={-1.5}
                onClick={() => onPlayTrack(track, speedDialTracks, 'home')}
                className="group flex items-center gap-2.5 p-1.5 pr-3 rounded-[12px] bg-[#18191e] hover:bg-[#1f2027] text-left transition-colors"
                style={{
                  border: active
                    ? '1px solid rgba(107, 220, 255, 0.58)'
                    : '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <div className="relative w-12 h-12 rounded-[8px] overflow-hidden shrink-0 bg-[#101116]">
                  <img
                    src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                    alt={track.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                  />
                  {active && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.4} maxHeight={13} />
                    </div>
                  )}
                </div>
                <span
                  className={`text-[13px] font-semibold line-clamp-2 leading-snug flex-1 ${
                    active ? 'text-[#6bdcff]' : 'text-white'
                  }`}
                >
                  {track.title}
                </span>
              </TactileGlassButton>
            );
          })}
        </section>
      )}

      {/* Exact Aurora iOS Streak Banner Card */}
      <StreakBannerCard
        streakDays={streakDays}
        listenedToday={listenedToday}
        onClick={onOpenStats}
      />

      {/* Exact Aurora iOS Mood Chips Row */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {MOOD_CHIPS.map((chip) => (
          <TactileGlassButton
            key={chip}
            pressedScale={0.94}
            hoverLift={-1}
            onClick={() => onSearchMood(chip)}
            className="shrink-0 px-4 py-2 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[13px] font-medium text-white/90 transition-colors"
          >
            {chip}
          </TactileGlassButton>
        ))}
      </div>

      {/* Exact Aurora iOS "Lanjutkan" Horizontal Unboxed Square Cards with Spring White Play Badge */}
      {continueTracks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[20px] font-bold tracking-tight text-white">Lanjutkan</h2>
          <div className="flex gap-4 overflow-x-auto pb-2 pt-0.5">
            {continueTracks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <TactileGlassButton
                  key={track.id}
                  pressedScale={0.96}
                  hoverLift={-3}
                  showSpecularSheen={false}
                  onClick={() => onPlayTrack(track, continueTracks, 'home')}
                  className="group shrink-0 w-[162px] text-left space-y-2 rounded-[14px]"
                >
                  <div className="relative w-[162px] h-[162px] rounded-[14px] overflow-hidden bg-[#18191e] shadow-[0_10px_28px_rgba(0,0,0,0.4)]">
                    <img
                      src={upgradeArtworkURL(track.thumbnailURL, track.id)}
                      alt={track.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                    />
                    {active && (
                      <div className="absolute left-2.5 top-2.5 px-2 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/[0.12] flex items-center gap-1.5">
                        <LiveAudioVisualizerBars isPlaying={isPlaying} barWidth={2.2} maxHeight={11} />
                      </div>
                    )}
                    {/* Exact Aurora iOS white circular play badge in bottom-right corner */}
                    <div className="absolute right-2.5 bottom-2.5 w-10 h-10 rounded-full bg-white text-black shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div
                      className={`text-[13.5px] font-semibold truncate ${
                        active ? 'text-[#6bdcff]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-[12px] text-white/60 truncate">
                      {track.artist}
                      {track.durationSeconds > 0 ? ` • ${formatDuration(track.durationSeconds)}` : ''}
                    </div>
                  </div>
                </TactileGlassButton>
              );
            })}
          </div>
        </section>
      )}

      {isLoadingCollection && (
        <div className="text-[12.5px] text-white/60">Memuat playlist...</div>
      )}

      {/* Live YouTube Music Shelves — 100% UNBOXED artwork cards & clean track rows */}
      {shelves.map((shelf) => (
        <section key={shelf.id} className="space-y-3">
          <div>
            {shelf.subtitle && (
              <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                {shelf.subtitle}
              </div>
            )}
            <h2 className="text-[20px] font-bold tracking-tight text-white">{shelf.title}</h2>
          </div>

          {shelf.collections.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {shelf.collections.map((col) => (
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
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-9 h-9 text-white/25" />
                      </div>
                    )}
                    <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-black opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 shadow-md flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-[13.5px] font-semibold text-white truncate">{col.title}</div>
                    <div className="text-[12px] text-white/55 truncate">{col.subtitle}</div>
                  </div>
                </TactileGlassButton>
              ))}
            </div>
          )}

          {shelf.tracks.length > 0 && (
            <div className="space-y-0.5">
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
                  onAddToQueue={() => onAddToQueue(track)}
                  localPlaylists={localPlaylists}
                  onAddToPlaylist={(plId) => onAddToPlaylist(plId, track)}
                  onCreatePlaylistWithTrack={() => onCreatePlaylistWithTrack(track)}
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
