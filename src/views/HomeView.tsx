import React, { useEffect, useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Play, RefreshCw, ArrowLeft, Disc3 } from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type CollectionDetail,
  type HomeShelf,
  type LocalPlaylist,
  type MusicCollectionItem,
  type Track,
  type YTMusicSessionSummary,
} from '../types/music';
import { formatHomeGreeting, type GreetingPeriod } from '../core/greetingUtils';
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
  session: YTMusicSessionSummary;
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

/**
 * Telegram-style animated SVG time-of-day greeting emoji:
 * - Morning / Noon: glowing rotating sun
 * - Afternoon: drifting frosted cloud + warm sunset sun
 * - Night: gently swaying crescent moon + twinkling stars
 */
const TelegramGreetingEmoji: React.FC<{ period: GreetingPeriod }> = ({ period }) => {
  const prefersReduced = useReducedMotion();
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const sunGradId = `tgSun_${rawId}`;
  const haloGradId = `tgHalo_${rawId}`;
  const cloudGradId = `tgCloud_${rawId}`;
  const moonGradId = `tgMoon_${rawId}`;
  const animate = !prefersReduced;

  if (period === 'morning' || period === 'noon') {
    const isMorning = period === 'morning';
    return (
      <svg
        viewBox="0 0 44 44"
        className="w-9 h-9 shrink-0 overflow-visible select-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isMorning ? 'rgba(255,180,72,0.55)' : 'rgba(255,214,68,0.55)'} />
            <stop offset="100%" stopColor="rgba(255,180,72,0)" />
          </radialGradient>
          <radialGradient id={sunGradId} cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFFAD1" />
            <stop offset="52%" stopColor={isMorning ? '#FFC043' : '#FFD038'} />
            <stop offset="100%" stopColor={isMorning ? '#FF7B29' : '#FF9500'} />
          </radialGradient>
        </defs>

        <circle cx="22" cy="22" r="20" fill={`url(#${haloGradId})`} />

        <g className={animate ? 'aurora-sun-rays' : undefined}>
          {Array.from({ length: 8 }).map((_, i) => (
            <line
              key={i}
              x1="22"
              y1="4.5"
              x2="22"
              y2="9.2"
              stroke={isMorning ? '#FFB84D' : '#FFD65A'}
              strokeWidth="2.8"
              strokeLinecap="round"
              transform={`rotate(${i * 45} 22 22)`}
            />
          ))}
        </g>

        <g className={animate ? 'aurora-sun-core' : undefined}>
          <circle cx="22" cy="22" r="10.2" fill={`url(#${sunGradId})`} />
          <ellipse
            cx="18.6"
            cy="18.2"
            rx="3.4"
            ry="2.1"
            fill="rgba(255,255,255,0.48)"
            transform="rotate(-24 18.6 18.2)"
          />
        </g>
      </svg>
    );
  }

  if (period === 'afternoon') {
    return (
      <svg
        viewBox="0 0 44 44"
        className="w-9 h-9 shrink-0 overflow-visible select-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255,146,56,0.52)" />
            <stop offset="100%" stopColor="rgba(255,146,56,0)" />
          </radialGradient>
          <radialGradient id={sunGradId} cx="38%" cy="34%" r="68%">
            <stop offset="0%" stopColor="#FFF1B5" />
            <stop offset="55%" stopColor="#FFA93A" />
            <stop offset="100%" stopColor="#F96D24" />
          </radialGradient>
          <linearGradient id={cloudGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#E6EEFA" />
            <stop offset="100%" stopColor="#C8D7EC" />
          </linearGradient>
        </defs>

        <circle cx="27" cy="17" r="15" fill={`url(#${haloGradId})`} />

        <g className={animate ? 'aurora-sun-core' : undefined}>
          <circle cx="27.5" cy="17.5" r="8.8" fill={`url(#${sunGradId})`} />
          <circle cx="25" cy="14.6" r="2.2" fill="rgba(255,255,255,0.42)" />
        </g>

        <g className={animate ? 'aurora-cloud-drift' : undefined}>
          <path
            d="M12.2 33.2H31.8C35.2 33.2 37.8 30.8 37.8 27.6C37.8 24.7 35.6 22.3 32.7 22.0C31.7 17.8 27.9 14.8 23.4 14.8C18.5 14.8 14.4 18.4 13.8 23.1C10.5 23.4 8.0 25.8 8.0 28.8C8.0 31.3 9.9 33.2 12.2 33.2Z"
            fill={`url(#${cloudGradId})`}
          />
          <path
            d="M15.4 22.5C16.4 19.2 19.4 17.0 23.0 17.0C26.2 17.0 28.9 18.8 30.1 21.4"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>
      </svg>
    );
  }

  // Night: glossy swaying crescent moon + twinkling 4-point stars
  return (
    <svg
      viewBox="0 0 44 44"
      className="w-9 h-9 shrink-0 overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(123,110,246,0.36)" />
          <stop offset="55%" stopColor="rgba(255,214,94,0.16)" />
          <stop offset="100%" stopColor="rgba(123,110,246,0)" />
        </radialGradient>
        <linearGradient id={moonGradId} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#FFF8CC" />
          <stop offset="52%" stopColor="#FFD859" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      <circle cx="21" cy="22" r="19" fill={`url(#${haloGradId})`} />

      <g className={animate ? 'aurora-moon-sway' : undefined}>
        <path
          d="M27.6 29.8C20.9 29.8 15.6 24.4 15.6 17.8C15.6 14.3 17.1 11.1 19.6 8.9C13.3 9.7 8.5 15.1 8.5 21.6C8.5 28.7 14.2 34.4 21.3 34.4C26.4 34.4 30.9 31.4 32.9 27.0C31.3 28.8 29.5 29.8 27.6 29.8Z"
          fill={`url(#${moonGradId})`}
        />
        <circle cx="14.8" cy="22.8" r="1.4" fill="rgba(255,255,255,0.36)" />
      </g>

      {/* Twinkling 4-point Telegram stars */}
      <path
        className={animate ? 'aurora-star-twinkle' : undefined}
        style={{ '--star-dur': '2.1s', '--star-delay': '0s' } as React.CSSProperties}
        d="M31.5 7.5L32.6 10.6L35.7 11.7L32.6 12.8L31.5 15.9L30.4 12.8L27.3 11.7L30.4 10.6Z"
        fill="#FFF4B0"
      />
      <path
        className={animate ? 'aurora-star-twinkle' : undefined}
        style={{ '--star-dur': '2.6s', '--star-delay': '0.7s' } as React.CSSProperties}
        d="M36.5 17.2L37.2 19.1L39.1 19.8L37.2 20.5L36.5 22.4L35.8 20.5L33.9 19.8L35.8 19.1Z"
        fill="#7DE2FF"
      />
      <circle
        cx="25.8"
        cy="17.8"
        r="1.15"
        fill="#FFE680"
        className={animate ? 'aurora-star-twinkle' : undefined}
        style={{ '--star-dur': '1.9s', '--star-delay': '1.15s' } as React.CSSProperties}
      />
    </svg>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  session,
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
  const [clockMinute, setClockMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const id = window.setInterval(() => setClockMinute(Math.floor(Date.now() / 60_000)), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const greeting = useMemo(() => formatHomeGreeting(session, new Date(clockMinute * 60_000)), [session, clockMinute]);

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
      {/* Time-aware greeting with first name (when signed in) + animated Telegram-style SVG emoji */}
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-[13px] font-semibold text-white/65">Beranda</div>
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[32px] font-bold tracking-tight text-white leading-tight truncate">
              {greeting.text}
            </h1>
            <TelegramGreetingEmoji period={greeting.period} />
          </div>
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
