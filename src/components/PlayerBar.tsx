import React, { useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Sparkles,
  Repeat,
  Repeat1,
  Heart,
  Volume2,
  VolumeX,
  Maximize2,
  MessageSquareQuote,
  Sliders,
  Image as ImageIcon,
  Download,
  Check,
  Loader2,
  ListMusic,
  Users,
  RefreshCw,
} from 'lucide-react';
import {
  formatDuration,
  upgradeArtworkURL,
  type RepeatMode,
  type RightPanelTab,
  type ShuffleMode,
  type Track,
} from '../types/music';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  isLoadingStream: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOffline: boolean;
  isDownloading: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  onTogglePlay: () => void;
  onRetryStream: () => void;
  onPrev: () => void;
  onNext: () => void;
  onBeginSeek: (sec: number) => void;
  onCommitSeek: (sec: number) => void;
  onCycleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onDownloadOffline: () => void;
  onOpenPoster: () => void;
  onOpenAudioFX: () => void;
  onOpenPanelTab: (tab: RightPanelTab) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onOpenFullPlayer: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  isPlaying,
  isLoadingStream,
  playbackError,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffleMode,
  repeatMode,
  isLiked,
  isOffline,
  isDownloading,
  rightPanelOpen,
  rightPanelTab,
  onTogglePlay,
  onRetryStream,
  onPrev,
  onNext,
  onBeginSeek,
  onCommitSeek,
  onCycleShuffle,
  onCycleRepeat,
  onToggleLike,
  onDownloadOffline,
  onOpenPoster,
  onOpenAudioFX,
  onOpenPanelTab,
  onVolumeChange,
  onToggleMute,
  onOpenFullPlayer,
}) => {
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const isDraggingRef = useRef(false);
  const [hoverSeek, setHoverSeek] = useState<{ xPct: number; sec: number } | null>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const safeDuration = Math.max(1, duration || track?.durationSeconds || 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const remaining = Math.max(0, safeDuration - currentTime);

  const computeSeekFromClientX = (clientX: number): { xPct: number; sec: number } => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { xPct: 0, sec: 0 };
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { xPct: ratio * 100, sec: ratio * safeDuration };
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    setIsDraggingBar(true);
    const { sec } = computeSeekFromClientX(e.clientX);
    onBeginSeek(sec);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = computeSeekFromClientX(e.clientX);
    setHoverSeek(info);
    if (isDraggingRef.current) {
      onBeginSeek(info.sec);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    const { sec } = computeSeekFromClientX(e.clientX);
    onCommitSeek(sec);
  };

  const handleScrubCancel = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingBar(false);
    onCommitSeek(currentTime);
  };

  const art = track ? upgradeArtworkURL(track.thumbnailURL, track.id) : '';
  const shuffleTitle =
    shuffleMode === 'smart'
      ? 'Acak Pintar (Smart Shuffle)'
      : shuffleMode === 'standard'
        ? 'Acak Aktif'
        : 'Urut';

  return (
    <footer className="h-[80px] shrink-0 border-t border-white/[0.08] bg-[#0c0d12] px-4 flex items-center z-40">
      <div className="w-full grid grid-cols-[minmax(220px,1fr)_minmax(340px,1.55fr)_minmax(240px,1fr)] items-center gap-4">
        {/* LEFT: Track info (clean iOS style — artwork + title + artist + heart) */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            disabled={!track}
            onClick={onOpenFullPlayer}
            className="aurora-press relative w-12 h-12 rounded-[10px] overflow-hidden bg-[#18191e] border border-white/[0.08] shrink-0 group disabled:cursor-default"
            title="Buka Pemutar Penuh"
          >
            {art ? (
              <img src={art} alt={track?.title || 'Artwork'} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/30 text-sm">♪</div>
            )}
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenFullPlayer}
              className="block text-left text-[13.5px] font-semibold text-white hover:underline truncate max-w-full"
            >
              {track?.title || 'Belum ada lagu diputar'}
            </button>
            <div className="text-[12px] text-white/60 truncate">
              {track?.artist || 'Pilih lagu dari Beranda atau Cari'}
            </div>
            {playbackError && (
              <button
                type="button"
                onClick={onRetryStream}
                className="mt-0.5 text-[11px] text-[#6bdcff] hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                <span>Coba putar ulang</span>
              </button>
            )}
          </div>

          {track && (
            <button
              type="button"
              onClick={onToggleLike}
              className={`aurora-press w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                isLiked ? 'text-[#ff578a]' : 'text-white/55 hover:text-white'
              }`}
              title={isLiked ? 'Hapus dari Disukai' : 'Sukai Lagu'}
            >
              <Heart className={`w-[18px] h-[18px] ${isLiked ? 'fill-[#ff578a]' : ''}`} />
            </button>
          )}
        </div>

        {/* CENTER: Exact Aurora iOS transport + clean progress scrubber */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onCycleShuffle}
              title={shuffleTitle}
              className={`aurora-press relative w-8 h-8 rounded-full flex items-center justify-center ${
                shuffleMode === 'smart'
                  ? 'text-[#47ebad]'
                  : shuffleMode === 'standard'
                    ? 'text-[#6bdcff]'
                    : 'text-white/55 hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
              {shuffleMode === 'smart' && (
                <Sparkles className="w-2.5 h-2.5 absolute top-1 right-0.5 text-[#47ebad]" />
              )}
            </button>

            <button
              type="button"
              onClick={onPrev}
              className="aurora-press w-8 h-8 rounded-full text-white/85 hover:text-white flex items-center justify-center"
              title="Sebelumnya"
            >
              <SkipBack className="w-[18px] h-[18px] fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="aurora-press w-9 h-9 rounded-full bg-white text-black hover:bg-white/90 flex items-center justify-center"
              title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
            >
              {isLoadingStream ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              className="aurora-press w-8 h-8 rounded-full text-white/85 hover:text-white flex items-center justify-center"
              title="Berikutnya"
            >
              <SkipForward className="w-[18px] h-[18px] fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              title={`Ulangi: ${repeatMode === 'one' ? '1 Lagu' : repeatMode === 'all' ? 'Semua' : 'Mati'}`}
              className={`aurora-press w-8 h-8 rounded-full flex items-center justify-center ${
                repeatMode !== 'off' ? 'text-[#6bdcff]' : 'text-white/55 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="font-mono-num text-[11px] text-white/50 w-9 text-right">
              {formatDuration(currentTime)}
            </span>

            <div
              ref={scrubberRef}
              tabIndex={0}
              onPointerDown={handleScrubPointerDown}
              onPointerMove={handleScrubPointerMove}
              onPointerUp={handleScrubPointerUp}
              onPointerCancel={handleScrubCancel}
              onLostPointerCapture={handleScrubCancel}
              onPointerLeave={() => setHoverSeek(null)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(Math.min(safeDuration, currentTime + 5));
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  e.stopPropagation();
                  onCommitSeek(Math.max(0, currentTime - 5));
                }
              }}
              className="relative flex-1 h-4 flex items-center cursor-pointer group outline-none focus-visible:ring-1 focus-visible:ring-[#6bdcff] rounded-full"
              role="slider"
              aria-label="Progres pemutaran"
              aria-valuemin={0}
              aria-valuemax={Math.round(safeDuration)}
              aria-valuenow={Math.round(currentTime)}
            >
              {hoverSeek && (
                <div
                  style={{ left: `${hoverSeek.xPct}%` }}
                  className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-full bg-white text-black font-mono-num text-[10.5px] font-bold shadow-md pointer-events-none"
                >
                  {formatDuration(hoverSeek.sec)}
                </div>
              )}
              <div
                className={`w-full rounded-full bg-white/[0.18] overflow-hidden transition-all duration-150 ${
                  isDraggingBar ? 'h-[7px]' : 'h-[4px] group-hover:h-[6px]'
                }`}
              >
                <div
                  style={{ width: `${progressPct}%` }}
                  className={`h-full rounded-full ${
                    isPlaying
                      ? 'aurora-scrubber-fill-live shadow-[0_0_12px_rgba(107,220,255,0.55)]'
                      : 'bg-gradient-to-r from-white to-[#6bdcff]'
                  }`}
                />
              </div>
              <div
                style={{ left: `${progressPct}%` }}
                className={`absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_rgba(107,220,255,0.85)] transition-transform ${
                  isDraggingBar ? 'scale-[1.15]' : 'scale-0 group-hover:scale-100'
                }`}
              />
            </div>

            <span className="font-mono-num text-[11px] text-white/50 w-10">
              -{formatDuration(remaining)}
            </span>
          </div>
        </div>

        {/* RIGHT: Exact Aurora iOS utility controls + volume */}
        <div className="flex items-center justify-end gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onOpenPanelTab('lyrics')}
            className={`aurora-press w-8 h-8 rounded-lg flex items-center justify-center ${
              rightPanelOpen && rightPanelTab === 'lyrics'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Lirik & Chord"
          >
            <MessageSquareQuote className="w-[16px] h-[16px]" />
          </button>

          <button
            type="button"
            onClick={onOpenPoster}
            className="aurora-press w-8 h-8 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
            title="Poster & Story Lirik"
          >
            <ImageIcon className="w-[16px] h-[16px]" />
          </button>

          <button
            type="button"
            onClick={() => onOpenPanelTab('sync')}
            className={`aurora-press w-8 h-8 rounded-lg flex items-center justify-center ${
              rightPanelOpen && rightPanelTab === 'sync'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Dengar Bersama"
          >
            <Users className="w-[16px] h-[16px]" />
          </button>

          <button
            type="button"
            onClick={onOpenAudioFX}
            className="aurora-press w-8 h-8 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
            title="Ekualiser & Tempo / Pitch"
          >
            <Sliders className="w-[16px] h-[16px]" />
          </button>

          {track && (
            <button
              type="button"
              onClick={onDownloadOffline}
              disabled={isOffline || isDownloading}
              className={`aurora-press w-8 h-8 rounded-lg flex items-center justify-center ${
                isOffline ? 'text-[#47ebad]' : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
              title={isOffline ? 'Tersimpan Offline' : 'Unduh Offline'}
            >
              {isDownloading ? (
                <Loader2 className="w-[15px] h-[15px] animate-spin text-[#6bdcff]" />
              ) : isOffline ? (
                <Check className="w-[16px] h-[16px]" />
              ) : (
                <Download className="w-[16px] h-[16px]" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenPanelTab('queue')}
            className={`aurora-press w-8 h-8 rounded-lg flex items-center justify-center ${
              rightPanelOpen && rightPanelTab === 'queue'
                ? 'text-[#6bdcff] bg-white/[0.08]'
                : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Antrean"
          >
            <ListMusic className="w-[16px] h-[16px]" />
          </button>

          <div className="flex items-center gap-2 ml-1.5 mr-1 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              className="text-white/60 hover:text-white transition-colors shrink-0"
              title={isMuted ? 'Bunyikan' : 'Bisukan'}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="aurora-slider w-[76px] min-w-0 shrink-0"
              aria-label="Volume"
            />
          </div>

          <button
            type="button"
            disabled={!track}
            onClick={onOpenFullPlayer}
            className="aurora-press w-8 h-8 shrink-0 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] flex items-center justify-center disabled:opacity-40"
            title="Layar Penuh (F)"
          >
            <Maximize2 className="w-[15px] h-[15px]" />
          </button>
        </div>
      </div>
    </footer>
  );
};
