import React, { useMemo } from 'react';
import {
  History,
  BarChart3,
  Sliders,
  Image as ImageIcon,
  Users,
  Settings,
  ChevronRight,
  UserCircle2,
  RefreshCw,
  LogOut,
  KeyRound,
  ArrowLeft,
  Cloud,
  CheckCircle2,
} from 'lucide-react';
import {
  type AppView,
  type CloudSyncState,
  type LocalPlaylist,
  type PlayHistoryEntry,
  type Track,
  type TrackPlayStat,
  type YTMusicSessionSummary,
} from '../types/music';
import { StreakBannerCard } from '../components/StreakBannerCard';
import { TrackRow } from '../components/TrackRow';
import {
  AuroraSpringSwitch,
  TactileBounceButton,
  TactileGlassButton,
} from '../components/AuroraMotion';

interface ProfileViewProps {
  mode: 'hub' | 'riwayat' | 'statistik';
  session: YTMusicSessionSummary;
  streakDays: number;
  listenedToday: boolean;
  totalMinutes: number;
  playbackRate: number;
  autoCloudSync: boolean;
  cloudSyncState: CloudSyncState;
  lastCloudSyncAt: number | null;
  history: PlayHistoryEntry[];
  ytHistory: Track[];
  statsById: Record<string, TrackPlayStat>;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  localPlaylists: LocalPlaylist[];
  onNavigate: (view: AppView) => void;
  onOpenSyncPanel: () => void;
  onToggleAutoCloudSync: (enabled: boolean) => void;
  onSyncCloudNow: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onCreatePlaylistWithTrack: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  mode,
  session,
  streakDays,
  listenedToday,
  totalMinutes,
  playbackRate,
  autoCloudSync,
  cloudSyncState,
  lastCloudSyncAt,
  history,
  ytHistory,
  statsById,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  downloadingIds,
  localPlaylists,
  onNavigate,
  onOpenSyncPanel,
  onToggleAutoCloudSync,
  onSyncCloudNow,
  onSignIn,
  onSignOut,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onAddNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenPoster,
}) => {
  const syncSubtitle = useMemo(() => {
    if (!session.isSignedIn) return 'Masuk untuk sinkronisasi 1 akun di Windows, iOS & Android';
    if (cloudSyncState === 'syncing') return 'Menyinkronkan streak, statistik & playlist lintas perangkat...';
    if (lastCloudSyncAt) {
      const hhmm = new Date(lastCloudSyncAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `Tersinkron di Windows, iOS & Android • ${hhmm}`;
    }
    return 'Sinkronisasi 3 perangkat aktif (Streak, Statistik & Playlist)';
  }, [session.isSignedIn, cloudSyncState, lastCloudSyncAt]);

  const topTracks = useMemo(() => {
    return Object.values(statsById)
      .sort((a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds)
      .slice(0, 12);
  }, [statsById]);

  const combinedHistory = useMemo(() => {
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of [...history.map((h) => h.track), ...ytHistory]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    return out.slice(0, 40);
  }, [history, ytHistory]);

  // Subview: Riwayat
  if (mode === 'riwayat') {
    return (
      <div className="px-7 py-6 space-y-5 pb-12 max-w-[960px] mx-auto">
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={() => onNavigate('kamu')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kamu</span>
        </TactileGlassButton>

        <h1 className="text-[28px] font-bold tracking-tight text-white">Riwayat</h1>

        <div className="space-y-0.5">
          {combinedHistory.length === 0 ? (
            <div className="text-[13px] text-white/50 py-10 text-center">
              Belum ada riwayat pemutaran.
            </div>
          ) : (
            combinedHistory.map((track, idx) => (
              <TrackRow
                key={`${track.id}_${idx}`}
                track={track}
                index={idx}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={likedIds.has(track.id)}
                isOffline={offlineIds.has(track.id)}
                isDownloading={downloadingIds.has(track.id)}
                onPlay={() => onPlayTrack(track, combinedHistory)}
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
      </div>
    );
  }

  // Subview: Statistik dan recap
  if (mode === 'statistik') {
    return (
      <div className="px-7 py-6 space-y-6 pb-12 max-w-[960px] mx-auto">
        <TactileGlassButton
          pressedScale={0.95}
          hoverLift={0}
          onClick={() => onNavigate('kamu')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-[12.5px] font-semibold text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kamu</span>
        </TactileGlassButton>

        <h1 className="text-[28px] font-bold tracking-tight text-white">Statistik dan recap</h1>

        <StreakBannerCard streakDays={streakDays} listenedToday={listenedToday} />

        {/* Clean single grouped metrics card */}
        <div className="rounded-[18px] ios-card grid grid-cols-3 divide-x divide-white/[0.08]">
          <div className="p-4">
            <div className="text-[24px] font-bold font-mono-num text-white">{totalMinutes}</div>
            <div className="text-[12px] text-white/55 mt-0.5">Menit didengarkan</div>
          </div>
          <div className="p-4">
            <div className="text-[24px] font-bold font-mono-num text-white">{combinedHistory.length}</div>
            <div className="text-[12px] text-white/55 mt-0.5">Lagu diputar</div>
          </div>
          <div className="p-4">
            <div className="text-[24px] font-bold font-mono-num text-white">{streakDays}</div>
            <div className="text-[12px] text-white/55 mt-0.5">Hari beruntun</div>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="text-[18px] font-bold text-white">Paling sering diputar</h2>
          {topTracks.length === 0 ? (
            <div className="text-[13px] text-white/50 py-8">Belum ada data pemutaran.</div>
          ) : (
            <div className="space-y-0.5">
              {topTracks.map((stat, idx) => (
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
                      topTracks.map((s) => s.track)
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
          )}
        </section>
      </div>
    );
  }

  // Main Hub — Exact 1:1 port of Aurora iOS ProfileHubView (03_kamu_loupe.png), balanced centered on desktop
  const hubRows: Array<{
    icon: React.ReactNode;
    title: string;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      icon: <History className="w-[18px] h-[18px]" />,
      title: 'Riwayat',
      badge: String(combinedHistory.length),
      onClick: () => onNavigate('riwayat'),
    },
    {
      icon: <BarChart3 className="w-[18px] h-[18px]" />,
      title: 'Statistik dan recap',
      badge: `${totalMinutes} mnt`,
      onClick: () => onNavigate('statistik'),
    },
    {
      icon: <Sliders className="w-[18px] h-[18px]" />,
      title: 'Ekualiser & Tempo / Pitch',
      badge: playbackRate === 1 ? 'Normal' : `${playbackRate.toFixed(2)}x`,
      onClick: () => onNavigate('audiofx'),
    },
    {
      icon: <ImageIcon className="w-[18px] h-[18px]" />,
      title: 'Poster 3D & Story Studio',
      badge: 'AI Depth + 12',
      onClick: () => onNavigate('poster'),
    },
    {
      icon: <Users className="w-[18px] h-[18px]" />,
      title: 'Dengar Bersama',
      badge: 'Wi-Fi LAN',
      onClick: onOpenSyncPanel,
    },
    {
      icon: <Settings className="w-[18px] h-[18px]" />,
      title: 'Pengaturan lengkap',
      onClick: () => onNavigate('settings'),
    },
  ];

  return (
    <div className="px-7 py-6 space-y-5 pb-12 max-w-[780px] mx-auto">
      {/* Exact Aurora iOS Kamu Header Row */}
      <div className="flex items-center justify-between">
        <h1 className="text-[30px] font-bold tracking-tight text-white leading-none">Kamu</h1>
        <TactileBounceButton
          onClick={() => onNavigate('settings')}
          className="w-10 h-10 rounded-full bg-[#18191e] hover:bg-[#212229] border border-white/[0.08] text-white flex items-center justify-center transition-colors"
          aria-label="Pengaturan"
        >
          <Settings className="w-[18px] h-[18px]" />
        </TactileBounceButton>
      </div>

      {/* Exact Aurora iOS Streak Banner */}
      <StreakBannerCard
        streakDays={streakDays}
        listenedToday={listenedToday}
        onClick={() => onNavigate('statistik')}
      />

      {/* Exact Aurora iOS Grouped Action Rows with TactileGlassButton specular feedback */}
      <div className="rounded-[18px] ios-card overflow-hidden">
        {hubRows.map((row, idx) => (
          <React.Fragment key={row.title}>
            <TactileGlassButton
              pressedScale={0.985}
              hoverLift={0}
              onClick={row.onClick}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-white/[0.04] text-left transition-colors"
            >
              <span className="w-7 flex items-center justify-center text-white/[0.88] shrink-0">
                {row.icon}
              </span>
              <span className="flex-1 text-[14.5px] font-medium text-white">{row.title}</span>
              {row.badge && (
                <span className="text-[12.5px] font-medium text-white/45 font-mono-num">
                  {row.badge}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
            </TactileGlassButton>
            {idx < hubRows.length - 1 && (
              <div className="h-px bg-white/[0.08] ml-[54px]" />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Exact Aurora iOS "YouTube Music" Account Sync Section */}
      <div className="space-y-2.5 pt-1">
        <div className="px-1 text-[12.5px] font-semibold text-white/65">YouTube Music</div>

        <div className="rounded-[18px] ios-card overflow-hidden">
          {/* Account Info */}
          <div className="flex items-center gap-3.5 px-4 py-3.5">
            {session.profile?.avatarURL ? (
              <img
                src={session.profile.avatarURL}
                alt=""
                className="w-11 h-11 rounded-full object-cover shrink-0 bg-[#212229]"
              />
            ) : (
              <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-white/85">
                <UserCircle2 className="w-9 h-9" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[14.5px] font-bold text-white truncate">
                {session.isSignedIn ? session.profile?.displayName || 'Akun YouTube Music' : 'Masuk YouTube Music'}
              </div>
              <div className="text-[12.5px] text-white/60 flex items-center gap-1.5">
                {cloudSyncState === 'synced' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4BE3AC] shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-[#4CC9F0] shrink-0" />
                )}
                <span className="truncate">{syncSubtitle}</span>
              </div>
            </div>
            {session.isSignedIn && (
              <TactileGlassButton
                pressedScale={0.95}
                hoverLift={0}
                disabled={cloudSyncState === 'syncing'}
                onClick={onSyncCloudNow}
                className="px-3 py-1.5 rounded-full bg-[#1e2028] hover:bg-white/[0.12] border border-white/[0.08] text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudSyncState === 'syncing' ? 'animate-spin text-[#4CC9F0]' : ''}`}
                />
                <span>{cloudSyncState === 'syncing' ? 'Menyinkron...' : 'Sinkronkan'}</span>
              </TactileGlassButton>
            )}
          </div>

          <div className="h-px bg-white/[0.08] ml-[54px]" />

          {/* Auto Sync Toggle — Authentic iOS Spring Switch */}
          <div className="flex items-center gap-3.5 px-4 py-3.5">
            <span className="w-7 flex items-center justify-center text-white/85 shrink-0">
              <RefreshCw className="w-[18px] h-[18px]" />
            </span>
            <span className="flex-1 text-[14.5px] font-medium text-white">
              Sinkronisasi 3 perangkat (Streak &amp; Pustaka)
            </span>
            <AuroraSpringSwitch
              checked={autoCloudSync}
              onChange={onToggleAutoCloudSync}
              ariaLabel="Sinkronisasi otomatis lintas perangkat"
            />
          </div>

          <div className="h-px bg-white/[0.08] ml-[54px]" />

          {/* Sign in / Sign out row */}
          {session.isSignedIn ? (
            <TactileGlassButton
              pressedScale={0.985}
              hoverLift={0}
              onClick={onSignOut}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-white/[0.04] text-left transition-colors"
            >
              <span className="w-7 flex items-center justify-center text-white/85 shrink-0">
                <LogOut className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 text-[14.5px] font-medium text-white">Keluar</span>
            </TactileGlassButton>
          ) : (
            <TactileGlassButton
              pressedScale={0.985}
              hoverLift={0}
              onClick={onSignIn}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-white/[0.04] text-left transition-colors"
            >
              <span className="w-7 flex items-center justify-center text-[#6bdcff] shrink-0">
                <KeyRound className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 text-[14.5px] font-bold text-[#6bdcff]">Masuk dengan Google</span>
              <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />
            </TactileGlassButton>
          )}
        </div>
      </div>
    </div>
  );
};
