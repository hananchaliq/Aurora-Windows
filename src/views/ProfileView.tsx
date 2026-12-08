import React, { useMemo } from 'react';
import {
  Flame,
  Clock,
  Music2,
  LogIn,
  LogOut,
  CheckCircle2,
  Trophy,
} from 'lucide-react';
import {
  upgradeArtworkURL,
  type PlayHistoryEntry,
  type Track,
  type TrackPlayStat,
  type YTMusicSessionSummary,
} from '../types/music';
import { TrackRow } from '../components/TrackRow';

interface ProfileViewProps {
  session: YTMusicSessionSummary;
  streakDays: number;
  totalMinutes: number;
  history: PlayHistoryEntry[];
  ytHistory: Track[];
  statsById: Record<string, TrackPlayStat>;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  onSignIn: () => void;
  onSignOut: () => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onDownload: (track: Track) => void;
  onAddNext: (track: Track) => void;
  onOpenPoster: (track: Track) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  session,
  streakDays,
  totalMinutes,
  history,
  ytHistory,
  statsById,
  currentTrack,
  isPlaying,
  likedIds,
  offlineIds,
  downloadingIds,
  onSignIn,
  onSignOut,
  onPlayTrack,
  onToggleLike,
  onDownload,
  onAddNext,
  onOpenPoster,
}) => {
  const topTracks = useMemo(() => {
    return Object.values(statsById)
      .sort((a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds)
      .slice(0, 6);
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
    return out.slice(0, 20);
  }, [history, ytHistory]);

  return (
    <div className="p-6 space-y-6 pb-32">
      {/* Account Sync Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-br from-cyan-400/12 via-indigo-500/10 to-white/[0.02] border border-white/[0.10] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-2xl font-extrabold text-cyan-200 overflow-hidden">
            {session.profile?.avatarURL ? (
              <img src={session.profile.avatarURL} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              (session.profile?.displayName?.[0] || 'A').toUpperCase()
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-white">
                {session.isSignedIn ? session.profile?.displayName || 'Akun YouTube Music' : 'Mode Tamu Aurora'}
              </h1>
              {session.isSignedIn && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-[10px] font-bold text-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  Tersinkron
                </span>
              )}
            </div>
            <p className="text-xs text-white/55 mt-1">
              {session.isSignedIn
                ? 'Riwayat YouTube Music, Lagu Disukai, dan Playlist tersinkron otomatis ke Smart Shuffle.'
                : 'Masuk dengan akun Google / YouTube Music untuk menyinkronkan riwayat lagu & Smart Shuffle personal.'}
            </p>
          </div>
        </div>

        {session.isSignedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            className="tactile-btn px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-rose-500/20 border border-white/10 text-xs font-semibold text-white flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Akun</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="tactile-btn px-4 py-2.5 rounded-xl bg-white text-[#080a10] text-xs font-bold flex items-center gap-2 shadow-lg"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk YouTube Music</span>
          </button>
        )}
      </div>

      {/* Recap KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/25 flex items-center justify-center">
            <Flame className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="text-2xl font-extrabold font-mono-num text-white">{streakDays}</div>
            <div className="text-xs text-white/50">Hari Berturut-turut</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-cyan-400/15 border border-cyan-300/25 flex items-center justify-center">
            <Clock className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <div className="text-2xl font-extrabold font-mono-num text-white">{totalMinutes}</div>
            <div className="text-xs text-white/50">Menit Didengarkan</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-400/15 border border-emerald-300/25 flex items-center justify-center">
            <Music2 className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <div className="text-2xl font-extrabold font-mono-num text-white">{combinedHistory.length}</div>
            <div className="text-xs text-white/50">Lagu di Riwayat Aktif</div>
          </div>
        </div>
      </div>

      {/* Top Tracks */}
      {topTracks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-300" />
            <span>Paling Sering Diputar (Rekap Kamu)</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {topTracks.map((stat, idx) => (
              <button
                key={stat.track.id}
                type="button"
                onClick={() => onPlayTrack(stat.track, topTracks.map((s) => s.track))}
                className="tactile-btn flex items-center gap-3 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-left"
              >
                <span className="font-mono-num text-xs font-bold text-cyan-300 w-5">#{idx + 1}</span>
                <img
                  src={upgradeArtworkURL(stat.track.thumbnailURL, stat.track.id)}
                  alt={stat.track.title}
                  className="w-11 h-11 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate">{stat.track.title}</div>
                  <div className="text-[11px] text-white/50 truncate">{stat.track.artist}</div>
                </div>
                <span className="font-mono-num text-[11px] text-white/60 shrink-0">{stat.playCount}×</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Combined Play History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">Riwayat Pemutaran & YouTube Music</h2>
        <div className="rounded-2xl bg-white/[0.025] border border-white/[0.06] p-2">
          {combinedHistory.length === 0 ? (
            <div className="text-xs text-white/45 py-10 text-center">
              Mulai putar lagu untuk mengisi riwayat & meningkatkan rekomendasi Smart Shuffle!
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
                onOpenPoster={() => onOpenPoster(track)}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
};
