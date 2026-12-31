import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { Download, Sparkles, X } from 'lucide-react';
import { auroraEngine, type AuroraPlayerSnapshot } from './core/audioEngine';
import {
  type AppUpdateInfo,
  type AppView,
  type CollectionDetail,
  type LibrarySegment,
  type MusicCollectionItem,
  type RightPanelTab,
  type Track,
} from './types/music';
import { TitleBar } from './components/TitleBar';
import { ControlCenterPopover } from './components/ControlCenterPopover';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { RightNowPlayingPanel } from './components/RightNowPlayingPanel';
import { HomeView } from './views/HomeView';
import { SearchView } from './views/SearchView';
import { LibraryView } from './views/LibraryView';
import { ProfileView } from './views/ProfileView';
import { AudioFXView } from './views/AudioFXView';
import { PosterStudioView } from './views/PosterStudioView';
import {
  FullscreenCinemaView,
  type FullPlayerCenterMode,
} from './views/FullscreenCinemaView';
import { SettingsView } from './views/SettingsView';
import { SpotifyImportModal } from './views/SpotifyImportModal';
import { DEMO_TRACKS } from './core/demoFallback';
import { AURORA_SPRINGS, AmbientMeshBackdrop } from './components/AuroraMotion';

const INITIAL_VIEW_SET = new Set<AppView>([
  'beranda',
  'cari',
  'pustaka',
  'kamu',
  'riwayat',
  'statistik',
  'poster',
  'audiofx',
  'settings',
]);

function readInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  const tab = params.get('tab');
  const initialView: AppView = v && INITIAL_VIEW_SET.has(v as AppView) ? (v as AppView) : 'beranda';
  const initialTab: FullPlayerCenterMode =
    tab === 'cover' || tab === 'lyrics' || tab === 'chords' || tab === 'queue' ? tab : 'cover';
  return {
    initialView,
    initialFullPlayer: v === 'player',
    initialRightPanel: v === 'lyrics',
    initialTab,
  };
}

export const App: React.FC = () => {
  const initialParams = useMemo(() => readInitialUrlParams(), []);
  const [snap, setSnap] = useState<AuroraPlayerSnapshot>(() => auroraEngine.getSnapshot());
  const [activeView, setActiveView] = useState<AppView>(initialParams.initialView);
  // Closed by default so Beranda / Cari / Pustaka / Kamu breathe cleanly without an empty black panel!
  const [rightPanelOpen, setRightPanelOpen] = useState(initialParams.initialRightPanel);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('lyrics');
  const [fullPlayerOpen, setFullPlayerOpen] = useState(initialParams.initialFullPlayer);
  const [fullPlayerInitialTab, setFullPlayerInitialTab] = useState<FullPlayerCenterMode>(initialParams.initialTab);
  const [spotifyModalOpen, setSpotifyModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [librarySegment, setLibrarySegment] = useState<LibrarySegment>('semua');
  const [selectedLocalPlaylistId, setSelectedLocalPlaylistId] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<CollectionDetail | null>(null);
  const [collectionOriginView, setCollectionOriginView] = useState<AppView>('beranda');
  const [isLoadingCollection, setIsLoadingCollection] = useState(false);
  const [posterTargetTrack, setPosterTargetTrack] = useState<Track | null>(null);
  const [shuffleToast, setShuffleToast] = useState<string | null>(null);
  const [appUpdate, setAppUpdate] = useState<AppUpdateInfo | null>(null);
  const [windowWidth, setWindowWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1360
  );
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string>(() => {
    try {
      return localStorage.getItem('aurora.win.dismissedUpdateVersion.v1') || '';
    } catch {
      return '';
    }
  });
  const collectionReqGenRef = useRef(0);
  const shuffleToastTimerRef = useRef<number | null>(null);

  useEffect(() => auroraEngine.subscribe(setSnap), []);

  // Responsive window size listener for fluid iOS 27 adaptive layout
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Always-up-to-date check on startup + every 30 min + aurora-sync:// deep links
  useEffect(() => {
    const api = window.auroraAPI;
    if (!api) return;

    let cancelled = false;
    const runUpdateCheck = (force: boolean) => {
      if (!api.app?.checkUpdate) return;
      void api.app
        .checkUpdate(force)
        .then((info) => {
          if (!cancelled && info) setAppUpdate(info);
        })
        .catch(() => undefined);
    };

    runUpdateCheck(true);
    const updateTimer = window.setInterval(() => runUpdateCheck(true), 30 * 60 * 1000);

    const handleDeepLinkPayload = (payload: { action: 'listen'; roomCode: string } | null) => {
      if (payload?.action === 'listen' && payload.roomCode) {
        setRightPanelTab('sync');
        setRightPanelOpen(true);
        void auroraEngine.joinInternetListenRoom(payload.roomCode);
      }
    };

    const unsubDeepLink = api.sync?.onDeepLink?.((payload) => {
      handleDeepLinkPayload(payload);
    });

    if (api.sync?.consumePendingDeepLink) {
      void api.sync
        .consumePendingDeepLink()
        .then((pending) => {
          if (!cancelled) handleDeepLinkPayload(pending);
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
      window.clearInterval(updateTimer);
      unsubDeepLink?.();
    };
  }, []);

  const handleCheckUpdateManual = useCallback(async () => {
    const api = window.auroraAPI;
    if (!api?.app?.checkUpdate) return;
    try {
      const info = await api.app.checkUpdate(true);
      setAppUpdate(info);
      if (info.hasUpdate) {
        setDismissedUpdateVersion('');
        try {
          localStorage.removeItem('aurora.win.dismissedUpdateVersion.v1');
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const handleDismissUpdateBanner = useCallback((version: string) => {
    setDismissedUpdateVersion(version);
    try {
      localStorage.setItem('aurora.win.dismissedUpdateVersion.v1', version);
    } catch {
      // ignore
    }
  }, []);

  const handleOpenUpdateDownload = useCallback((url: string) => {
    void window.auroraAPI?.app?.openExternalRelease(url);
  }, []);

  useEffect(() => {
    return () => {
      if (shuffleToastTimerRef.current !== null) {
        window.clearTimeout(shuffleToastTimerRef.current);
      }
    };
  }, []);

  const handleCycleShuffleWithToast = useCallback(() => {
    auroraEngine.cycleShuffleMode();
    const nextMode = auroraEngine.getSnapshot().shuffleMode;
    const msg =
      nextMode === 'smart'
        ? 'Acak Pintar • Rekomendasi Senada'
        : nextMode === 'standard'
          ? 'Acak Aktif'
          : 'Urut Normal';
    setShuffleToast(msg);
    if (shuffleToastTimerRef.current !== null) {
      window.clearTimeout(shuffleToastTimerRef.current);
    }
    shuffleToastTimerRef.current = window.setTimeout(() => setShuffleToast(null), 2200);
  }, []);

  // Initial query params are read synchronously via readInitialUrlParams() above.

  const handleOpenPanelTab = useCallback(
    (tab: RightPanelTab) => {
      if (rightPanelOpen && rightPanelTab === tab) {
        setRightPanelOpen(false);
      } else {
        setRightPanelTab(tab);
        setRightPanelOpen(true);
      }
    },
    [rightPanelOpen, rightPanelTab]
  );

  // Full YouTube Music Desktop keyboard shortcuts (Windows-native)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (spotifyModalOpen) {
          setSpotifyModalOpen(false);
        } else if (fullPlayerOpen) {
          setFullPlayerOpen(false);
        }
        return;
      }
      if (spotifyModalOpen) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        (e.code === 'Space' && (tag === 'BUTTON' || tag === 'A'))
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      const snapshot = auroraEngine.getSnapshot();

      // YouTube Music: Shift + N (Next) / Shift + P (Previous)
      if (e.shiftKey && key === 'n') {
        if (e.repeat) return;
        e.preventDefault();
        void auroraEngine.nextTrack();
        return;
      }
      if (e.shiftKey && key === 'p') {
        if (e.repeat) return;
        e.preventDefault();
        void auroraEngine.previousTrack();
        return;
      }
      if (e.shiftKey && key !== '+') return;

      if (e.code === 'Space' || key === 'k' || e.key === ';') {
        if (e.repeat) return;
        e.preventDefault();
        auroraEngine.togglePlayPause();
      } else if (key === 'j' || e.key === 'ArrowLeft') {
        if (!snapshot.currentTrack) return;
        e.preventDefault();
        auroraEngine.commitSeek(Math.max(0, snapshot.currentTime - 10));
      } else if (key === 'l' || e.key === 'ArrowRight') {
        if (!snapshot.currentTrack) return;
        e.preventDefault();
        auroraEngine.commitSeek(snapshot.currentTime + 10);
      } else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        auroraEngine.setVolume(Math.min(1, snapshot.volume + 0.05));
      } else if (e.key === 'ArrowDown' || e.key === '-') {
        e.preventDefault();
        auroraEngine.setVolume(Math.max(0, snapshot.volume - 0.05));
      } else if (key === 'm') {
        if (e.repeat) return;
        auroraEngine.toggleMute();
      } else if (key === 's') {
        if (e.repeat) return;
        handleCycleShuffleWithToast();
      } else if (key === 'r') {
        if (e.repeat) return;
        auroraEngine.cycleRepeatMode();
      } else if (key === 'f') {
        if (e.repeat) return;
        if (snapshot.currentTrack) {
          setFullPlayerOpen((prev) => !prev);
        }
      } else if (key === 'q') {
        if (e.repeat || fullPlayerOpen) return;
        handleOpenPanelTab('queue');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spotifyModalOpen, fullPlayerOpen, handleCycleShuffleWithToast, handleOpenPanelTab]);

  const likedIds = useMemo(() => new Set(snap.likedTracks.map((t) => t.id)), [snap.likedTracks]);
  const offlineIds = useMemo(() => new Set(snap.offlineTracks.map((r) => r.id)), [snap.offlineTracks]);
  const downloadingIds = useMemo(() => new Set(snap.downloadingIds), [snap.downloadingIds]);

  const recentlyPlayed = useMemo(() => snap.history.map((h) => h.track), [snap.history]);
  const topStats = useMemo(
    () =>
      Object.values(snap.statsById).sort(
        (a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds
      ),
    [snap.statsById]
  );

  const handleOpenCollection = async (item: MusicCollectionItem) => {
    setCollectionOriginView(activeView);
    if (!window.auroraAPI) {
      setSelectedCollection({ item, tracks: DEMO_TRACKS });
      return;
    }
    const gen = ++collectionReqGenRef.current;
    setIsLoadingCollection(true);
    try {
      const detail = await window.auroraAPI.yt.getCollection(item.browseId, item);
      if (gen === collectionReqGenRef.current) setSelectedCollection(detail);
    } catch {
      if (gen === collectionReqGenRef.current) setSelectedCollection({ item, tracks: [] });
    } finally {
      if (gen === collectionReqGenRef.current) setIsLoadingCollection(false);
    }
  };

  const collectionBackLabel =
    collectionOriginView === 'pustaka'
      ? 'Pustaka'
      : collectionOriginView === 'cari'
        ? 'Cari'
        : 'Beranda';

  const clearSelectedCollection = useCallback(() => {
    collectionReqGenRef.current += 1;
    setIsLoadingCollection(false);
    setSelectedCollection(null);
  }, []);

  const handleOpenPoster = (track: Track) => {
    clearSelectedCollection();
    setPosterTargetTrack(track);
    setActiveView('poster');
  };

  const compactSidebar = windowWidth < 1040;
  const rightPanelOverlay = windowWidth < 1180;

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen bg-[#08090c] text-white overflow-hidden relative">
        {/* Living iOS 27 Ambient Artwork Aura refracted behind all Liquid Glass surfaces */}
        <div className="absolute inset-0 pointer-events-none opacity-45">
          <AmbientMeshBackdrop
            artworkUrl={snap.currentTrack?.thumbnailURL || ''}
            isPlaying={snap.isPlaying}
          />
        </div>

        {/* Main Desktop Shell with exact iOS fullScreenCover background depth scaling */}
        <motion.div
          aria-hidden={fullPlayerOpen || spotifyModalOpen}
          animate={{
            scale: fullPlayerOpen ? 0.965 : 1,
            borderRadius: fullPlayerOpen ? 16 : 0,
            opacity: fullPlayerOpen ? 0.52 : 1,
          }}
          transition={AURORA_SPRINGS.glass}
          className="relative z-10 h-full w-full flex flex-col bg-transparent overflow-hidden origin-center"
        >
          <TitleBar
            activeView={activeView}
            searchQuery={searchQuery}
            onSearchChange={(q) => {
              setSearchQuery(q);
              if (q.trim() && (activeView !== 'cari' || selectedCollection !== null)) {
                clearSelectedCollection();
                setActiveView('cari');
              }
            }}
            onSearchSubmit={(q) => {
              clearSelectedCollection();
              setSearchQuery(q);
              setActiveView('cari');
            }}
            session={snap.session}
            onOpenProfile={() => {
              clearSelectedCollection();
              setActiveView('kamu');
            }}
            rightAccessory={
              <ControlCenterPopover
                spatial8DEnabled={snap.spatial8DEnabled}
                autoplayEnabled={snap.autoplayEnabled}
                sponsorBlockEnabled={snap.sponsorBlockEnabled}
                sleepTimerRemainingSeconds={snap.sleepTimerRemainingSeconds}
                quality={snap.quality}
                effectTemplate={snap.effectTemplate}
                onToggleSpatial8D={(e) => auroraEngine.setSpatial8D(e)}
                onToggleAutoplay={(e) => auroraEngine.setAutoplayEnabled(e)}
                onToggleSponsorBlock={(e) => auroraEngine.setSponsorBlockEnabled(e)}
                onSetSleepTimer={(m) => auroraEngine.setSleepTimer(m)}
                onChangeQuality={(q) => auroraEngine.setQuality(q)}
                onSelectEffectTemplate={(id) => auroraEngine.applyAudioEffectTemplate(id)}
                onOpenAudioFX={() => {
                  clearSelectedCollection();
                  setActiveView('audiofx');
                }}
                onOpenSettings={() => {
                  clearSelectedCollection();
                  setActiveView('settings');
                }}
              />
            }
          />

          <div className="relative flex-1 flex min-h-0">
            <Sidebar
              activeView={activeView}
              librarySegment={librarySegment}
              selectedLocalPlaylistId={selectedLocalPlaylistId}
              compact={compactSidebar}
              onSelectView={(v) => {
                clearSelectedCollection();
                setActiveView(v);
                if (v === 'pustaka') {
                  setSelectedLocalPlaylistId(null);
                  setLibrarySegment('semua');
                }
                if (v !== 'poster') setPosterTargetTrack(null);
              }}
              onOpenLibraryTab={(seg) => {
                clearSelectedCollection();
                setSelectedLocalPlaylistId(null);
                setLibrarySegment(seg);
                setActiveView('pustaka');
              }}
              likedCount={snap.likedTracks.length}
              offlineCount={snap.offlineTracks.length}
              historyCount={snap.history.length}
              localPlaylists={snap.localPlaylists}
              onCreatePlaylist={() => {
                clearSelectedCollection();
                const pl = auroraEngine.createLocalPlaylist(`Playlist #${snap.localPlaylists.length + 1}`);
                setSelectedLocalPlaylistId(pl.id);
                setActiveView('pustaka');
              }}
              onSelectLocalPlaylist={(id) => {
                clearSelectedCollection();
                setSelectedLocalPlaylistId(id);
                setActiveView('pustaka');
              }}
            />

            <main className="flex-1 min-w-0 h-full overflow-y-auto bg-transparent">
              {/* Sleek dismissible iOS 27 Liquid Glass In-App Update Banner -> directs to official web */}
              <AnimatePresence>
                {appUpdate?.hasUpdate && dismissedUpdateVersion !== appUpdate.latestVersion && (
                  <motion.div
                    initial={{ opacity: 0, y: -12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.98 }}
                    transition={AURORA_SPRINGS.glass}
                    className="mx-4 sm:mx-7 mt-4 px-4 py-3 rounded-[18px] ios27-glass-elevated border border-[#6bdcff]/35 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#6bdcff]/18 border border-[#6bdcff]/35 text-[#6bdcff] flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-white flex items-center gap-2 flex-wrap">
                          <span>Aurora v{appUpdate.latestVersion} tersedia</span>
                          <span className="text-[10.5px] font-mono-num px-2 py-0.5 rounded-full bg-[#6bdcff]/18 text-[#6bdcff]">
                            MSI Update
                          </span>
                        </div>
                        {appUpdate.changelog && (
                          <div className="text-[12px] text-white/65 truncate mt-0.5">
                            {appUpdate.changelog}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenUpdateDownload(appUpdate.downloadUrl)}
                        className="px-3.5 py-1.5 rounded-full bg-white text-black hover:bg-white/90 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Buka Web &amp; Unduh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissUpdateBanner(appUpdate.latestVersion)}
                        className="w-7 h-7 rounded-full hover:bg-white/10 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                        aria-label="Tutup banner pembaruan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedCollection ? `collection_${selectedCollection.item.id}` : activeView}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={AURORA_SPRINGS.glass}
                  className="min-h-full"
                >
                  {(activeView === 'beranda' || selectedCollection !== null) && (
                    <HomeView
                      session={snap.session}
                      shelves={snap.homeShelves}
                      isLoading={snap.isLoadingHome}
                      streakDays={snap.streakDays}
                      listenedToday={snap.listenedToday}
                      recentlyPlayed={recentlyPlayed}
                      currentTrack={snap.currentTrack}
                      isPlaying={snap.isPlaying}
                      likedIds={likedIds}
                      offlineIds={offlineIds}
                      downloadingIds={downloadingIds}
                      localPlaylists={snap.localPlaylists}
                      selectedCollection={selectedCollection}
                      collectionBackLabel={collectionBackLabel}
                      isLoadingCollection={isLoadingCollection}
                      onRefresh={() => void auroraEngine.refreshHomeAndAccount()}
                      onOpenStats={() => {
                        clearSelectedCollection();
                        setActiveView('statistik');
                      }}
                      onOpenCollection={(item) => void handleOpenCollection(item)}
                      onCloseCollection={() => {
                        clearSelectedCollection();
                        setActiveView(collectionOriginView);
                      }}
                      onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
                      onToggleLike={(t) => void auroraEngine.toggleLike(t)}
                      onDownload={(t) => void auroraEngine.downloadOffline(t)}
                      onAddNext={(t) => auroraEngine.playNextInQueue(t)}
                      onAddToQueue={(t) => auroraEngine.addToQueue(t)}
                      onAddToPlaylist={(plId, t) => auroraEngine.addTrackToLocalPlaylist(plId, t)}
                      onCreatePlaylistWithTrack={(t) => {
                        const pl = auroraEngine.createLocalPlaylist(
                          `Playlist #${snap.localPlaylists.length + 1}`,
                          [t]
                        );
                        setSelectedLocalPlaylistId(pl.id);
                      }}
                      onOpenPoster={handleOpenPoster}
                      onSearchMood={(mood) => {
                        clearSelectedCollection();
                        setSearchQuery(mood);
                        setActiveView('cari');
                      }}
                    />
                  )}

                  {!selectedCollection && activeView === 'cari' && (
                    <SearchView
                      query={searchQuery}
                      onQueryChange={setSearchQuery}
                      currentTrack={snap.currentTrack}
                      isPlaying={snap.isPlaying}
                      recentlyPlayed={recentlyPlayed}
                      topStats={topStats}
                      likedTracks={snap.likedTracks}
                      offlineTracks={snap.offlineTracks}
                      likedIds={likedIds}
                      offlineIds={offlineIds}
                      downloadingIds={downloadingIds}
                      localPlaylists={snap.localPlaylists}
                      onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
                      onOpenCollection={(item) => void handleOpenCollection(item)}
                      onToggleLike={(t) => void auroraEngine.toggleLike(t)}
                      onDownload={(t) => void auroraEngine.downloadOffline(t)}
                      onAddNext={(t) => auroraEngine.playNextInQueue(t)}
                      onAddToQueue={(t) => auroraEngine.addToQueue(t)}
                      onAddToPlaylist={(plId, t) => auroraEngine.addTrackToLocalPlaylist(plId, t)}
                      onCreatePlaylistWithTrack={(t) => {
                        const pl = auroraEngine.createLocalPlaylist(
                          `Playlist #${snap.localPlaylists.length + 1}`,
                          [t]
                        );
                        setSelectedLocalPlaylistId(pl.id);
                      }}
                      onOpenPoster={handleOpenPoster}
                    />
                  )}

                  {!selectedCollection && activeView === 'pustaka' && (
                    <LibraryView
                      activeSegment={librarySegment}
                      onChangeSegment={setLibrarySegment}
                      likedTracks={snap.likedTracks}
                      recentlyPlayed={recentlyPlayed}
                      history={snap.history}
                      localPlaylists={snap.localPlaylists}
                      ytPlaylists={snap.ytPlaylists}
                      ytAlbums={snap.ytAlbums}
                      offlineTracks={snap.offlineTracks}
                      offlineStorageStats={snap.offlineStorageStats}
                      topStats={topStats}
                      selectedPlaylistId={selectedLocalPlaylistId}
                      onSelectPlaylistId={setSelectedLocalPlaylistId}
                      currentTrack={snap.currentTrack}
                      isPlaying={snap.isPlaying}
                      likedIds={likedIds}
                      offlineIds={offlineIds}
                      downloadingIds={downloadingIds}
                      batchDownload={snap.batchDownload}
                      onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
                      onCreatePlaylist={(title, tracks) => {
                        const pl = auroraEngine.createLocalPlaylist(title, tracks || []);
                        setSelectedLocalPlaylistId(pl.id);
                      }}
                      onRenamePlaylist={(id, newTitle) => auroraEngine.renameLocalPlaylist(id, newTitle)}
                      onReorderPlaylistTrack={(id, fromIdx, toIdx) =>
                        auroraEngine.reorderLocalPlaylistTracks(id, fromIdx, toIdx)
                      }
                      onDeletePlaylist={(id) => auroraEngine.deleteLocalPlaylist(id)}
                      onOpenCollection={(item) => void handleOpenCollection(item)}
                      onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
                      onToggleLike={(t) => void auroraEngine.toggleLike(t)}
                      onDownload={(t) => void auroraEngine.downloadOffline(t)}
                      onBatchDownloadPlaylist={(plId, tracks) =>
                        void auroraEngine.startBatchDownloadOffline(plId, tracks)
                      }
                      onCancelBatchDownload={() => auroraEngine.cancelBatchDownloadOffline()}
                      onRemoveOffline={(id) => void auroraEngine.removeOffline(id)}
                      onAddNext={(t) => auroraEngine.playNextInQueue(t)}
                      onAddToQueue={(t) => auroraEngine.addToQueue(t)}
                      onAddToPlaylist={(plId, t) => auroraEngine.addTrackToLocalPlaylist(plId, t)}
                      onCreatePlaylistWithTrack={(t) => {
                        const pl = auroraEngine.createLocalPlaylist(
                          `Playlist #${snap.localPlaylists.length + 1}`,
                          [t]
                        );
                        setSelectedLocalPlaylistId(pl.id);
                      }}
                      onRemoveTrackFromPlaylist={(plId, trackId) =>
                        auroraEngine.removeTrackFromLocalPlaylist(plId, trackId)
                      }
                      onOpenPoster={handleOpenPoster}
                    />
                  )}

                  {!selectedCollection && (activeView === 'kamu' || activeView === 'riwayat' || activeView === 'statistik') && (
                    <ProfileView
                      mode={activeView === 'kamu' ? 'hub' : activeView}
                      session={snap.session}
                      streakDays={snap.streakDays}
                      listenedToday={snap.listenedToday}
                      totalMinutes={snap.totalMinutesListened}
                      playbackRate={snap.playbackRate}
                      autoCloudSync={snap.autoCloudSync}
                      cloudSyncState={snap.cloudSyncState}
                      lastCloudSyncAt={snap.lastCloudSyncAt}
                      history={snap.history}
                      ytHistory={snap.ytHistory}
                      statsById={snap.statsById}
                      currentTrack={snap.currentTrack}
                      isPlaying={snap.isPlaying}
                      likedIds={likedIds}
                      offlineIds={offlineIds}
                      downloadingIds={downloadingIds}
                      localPlaylists={snap.localPlaylists}
                      onNavigate={setActiveView}
                      onOpenSyncPanel={() => handleOpenPanelTab('sync')}
                      onToggleAutoCloudSync={(en) => auroraEngine.setAutoCloudSync(en)}
                      onSyncCloudNow={() => void auroraEngine.syncCloudAccountNow()}
                      onSignIn={() => void auroraEngine.signInYouTubeMusic()}
                      onSignOut={() => void auroraEngine.signOutYouTubeMusic()}
                      onPlayTrack={(track, list) => void auroraEngine.playTrack(track, list, 'home')}
                      onToggleLike={(t) => void auroraEngine.toggleLike(t)}
                      onDownload={(t) => void auroraEngine.downloadOffline(t)}
                      onAddNext={(t) => auroraEngine.playNextInQueue(t)}
                      onAddToQueue={(t) => auroraEngine.addToQueue(t)}
                      onAddToPlaylist={(plId, t) => auroraEngine.addTrackToLocalPlaylist(plId, t)}
                      onCreatePlaylistWithTrack={(t) => {
                        const pl = auroraEngine.createLocalPlaylist(
                          `Playlist #${snap.localPlaylists.length + 1}`,
                          [t]
                        );
                        setSelectedLocalPlaylistId(pl.id);
                      }}
                      onOpenPoster={handleOpenPoster}
                    />
                  )}

                  {!selectedCollection && activeView === 'audiofx' && (
                    <AudioFXView
                      effectTemplate={snap.effectTemplate}
                      spatial8DEnabled={snap.spatial8DEnabled}
                      reverbWet={snap.reverbWet}
                      toneFilterMode={snap.toneFilterMode}
                      eqPreset={snap.eqPreset}
                      eqBands={snap.eqBands}
                      moodPreset={snap.moodPreset}
                      playbackRate={snap.playbackRate}
                      pitchShiftWithSpeed={snap.pitchShiftWithSpeed}
                      crossfadeSeconds={snap.crossfadeSeconds}
                      sleepTimerRemainingSeconds={snap.sleepTimerRemainingSeconds}
                      sponsorBlockEnabled={snap.sponsorBlockEnabled}
                      quality={snap.quality}
                      onBack={() => setActiveView('kamu')}
                      onSelectEffectTemplate={(id) => auroraEngine.applyAudioEffectTemplate(id)}
                      onToggleSpatial8D={(e) => auroraEngine.setSpatial8D(e)}
                      onChangeReverbWet={(w) => auroraEngine.setReverbWet(w)}
                      onChangeToneFilter={(m) => auroraEngine.setToneFilterMode(m)}
                      onSelectEQPreset={(p) => auroraEngine.setEQPreset(p)}
                      onChangeEQBand={(i, db) => auroraEngine.setEQBand(i, db)}
                      onSelectMood={(m) => auroraEngine.setMoodPreset(m)}
                      onChangeRate={(r) => auroraEngine.setPlaybackRate(r)}
                      onChangePitchShift={(e) => auroraEngine.setPitchShiftWithSpeed(e)}
                      onChangeCrossfade={(s) => auroraEngine.setCrossfadeSeconds(s)}
                      onSetSleepTimer={(m) => auroraEngine.setSleepTimer(m)}
                      onToggleSponsorBlock={(e) => auroraEngine.setSponsorBlockEnabled(e)}
                      onChangeQuality={(q) => auroraEngine.setQuality(q)}
                    />
                  )}

                  {!selectedCollection && activeView === 'poster' && (
                    <PosterStudioView
                      track={posterTargetTrack || snap.currentTrack}
                      availableTracks={[
                        ...snap.queue,
                        ...snap.likedTracks,
                        ...recentlyPlayed,
                        ...snap.homeShelves.flatMap((s) => s.tracks),
                      ]}
                      lyrics={snap.lyrics}
                      currentTime={snap.currentTime}
                      onBack={() => {
                        setPosterTargetTrack(null);
                        setActiveView('kamu');
                      }}
                    />
                  )}

                  {!selectedCollection && activeView === 'settings' && (
                    <SettingsView
                      quality={snap.quality}
                      crossfadeSeconds={snap.crossfadeSeconds}
                      sponsorBlockEnabled={snap.sponsorBlockEnabled}
                      autoplayEnabled={snap.autoplayEnabled}
                      audioOutputDeviceId={snap.audioOutputDeviceId}
                      offlineTracks={snap.offlineTracks}
                      offlineStorageStats={snap.offlineStorageStats}
                      appUpdate={appUpdate}
                      onBack={() => setActiveView('kamu')}
                      onChangeQuality={(q) => auroraEngine.setQuality(q)}
                      onChangeCrossfade={(s) => auroraEngine.setCrossfadeSeconds(s)}
                      onToggleSponsorBlock={(e) => auroraEngine.setSponsorBlockEnabled(e)}
                      onToggleAutoplay={(e) => auroraEngine.setAutoplayEnabled(e)}
                      onChangeAudioOutputDevice={(id) => auroraEngine.setAudioOutputDevice(id)}
                      onChangeOfflineCacheLimit={(mb) => auroraEngine.setOfflineCacheLimit(mb)}
                      onClearAllOffline={() => auroraEngine.clearAllOffline()}
                      onCheckUpdateManual={handleCheckUpdateManual}
                      onOpenUpdateDownload={handleOpenUpdateDownload}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Right Side Panel — genuine Framer Motion spring slide IN and OUT */}
            <AnimatePresence>
              {rightPanelOpen && (
                <RightNowPlayingPanel
                  activeTab={rightPanelTab}
                  isOverlay={rightPanelOverlay}
                  onSelectTab={setRightPanelTab}
                  onClose={() => setRightPanelOpen(false)}
                  currentTrack={snap.currentTrack}
                  isPlaying={snap.isPlaying}
                  currentTime={snap.currentTime}
                  playbackRate={snap.playbackRate}
                  lyrics={snap.lyrics}
                  isLoadingLyrics={snap.isLoadingLyrics}
                  lyricsTimingOffsetSeconds={snap.lyricsTimingOffsetSeconds}
                  translateLang={snap.translateLang}
                  translatedLines={snap.translatedLines}
                  isTranslatingLyrics={snap.isTranslatingLyrics}
                  onTranslateChange={(lang) => void auroraEngine.setLyricsTranslation(lang)}
                  onNudgeLyricsOffset={(delta) => auroraEngine.nudgeLyricsTimingOffset(delta)}
                  onResetLyricsOffset={() => auroraEngine.setLyricsTimingOffset(0)}
                  onSeekTo={(sec) => auroraEngine.seekAndPlay(sec)}
                  queue={snap.queue}
                  currentIndex={snap.currentIndex}
                  onJumpToQueue={(idx) => void auroraEngine.jumpToQueueIndex(idx)}
                  onRemoveFromQueue={(idx) => auroraEngine.removeFromQueueAt(idx)}
                  onReorderQueue={(fromIdx, toIdx) => auroraEngine.reorderQueueItem(fromIdx, toIdx)}
                  onClearUpNext={() => auroraEngine.clearUpNext()}
                  listenRoom={snap.listenRoom}
                  onHostInternetRoom={() => void auroraEngine.hostInternetListenRoom()}
                  onJoinInternetRoom={(input) => void auroraEngine.joinInternetListenRoom(input)}
                  onHostRoom={() => void auroraEngine.hostListenRoom()}
                  onJoinRoom={(host, code) => void auroraEngine.joinListenRoom(host, code)}
                  onLeaveRoom={() => void auroraEngine.leaveListenRoom()}
                />
              )}
            </AnimatePresence>
          </div>

          <PlayerBar
            track={snap.currentTrack}
            isPlaying={snap.isPlaying}
            isLoadingStream={snap.isLoadingStream}
            playbackError={snap.playbackError}
            currentTime={snap.currentTime}
            duration={snap.duration}
            volume={snap.volume}
            isMuted={snap.isMuted}
            shuffleMode={snap.shuffleMode}
            repeatMode={snap.repeatMode}
            isLiked={snap.currentTrack ? likedIds.has(snap.currentTrack.id) : false}
            isOffline={snap.currentTrack ? offlineIds.has(snap.currentTrack.id) : false}
            isDownloading={snap.currentTrack ? downloadingIds.has(snap.currentTrack.id) : false}
            rightPanelOpen={rightPanelOpen}
            rightPanelTab={rightPanelTab}
            onTogglePlay={() => auroraEngine.togglePlayPause()}
            onRetryStream={() => auroraEngine.retryCurrentStream()}
            onPrev={() => void auroraEngine.previousTrack()}
            onNext={() => void auroraEngine.nextTrack()}
            onBeginSeek={(sec) => auroraEngine.beginSeek(sec)}
            onCommitSeek={(sec) => auroraEngine.commitSeek(sec)}
            onCycleShuffle={handleCycleShuffleWithToast}
            onCycleRepeat={() => auroraEngine.cycleRepeatMode()}
            onToggleLike={() => {
              if (snap.currentTrack) void auroraEngine.toggleLike(snap.currentTrack);
            }}
            onDownloadOffline={() => {
              if (snap.currentTrack) void auroraEngine.downloadOffline(snap.currentTrack);
            }}
            onOpenPoster={() => {
              if (snap.currentTrack) handleOpenPoster(snap.currentTrack);
              else {
                clearSelectedCollection();
                setActiveView('poster');
              }
            }}
            onOpenAudioFX={() => {
              clearSelectedCollection();
              setActiveView('audiofx');
            }}
            onOpenPanelTab={handleOpenPanelTab}
            onVolumeChange={(v) => auroraEngine.setVolume(v)}
            onToggleMute={() => auroraEngine.toggleMute()}
            onOpenFullPlayer={() => {
              if (snap.currentTrack) {
                setFullPlayerInitialTab('cover');
                setFullPlayerOpen(true);
              }
            }}
          />
        </motion.div>

        {/* Exact Aurora-iOS Full Player Overlay with spring slide UP and DOWN */}
        <AnimatePresence>
          {fullPlayerOpen && snap.currentTrack && (
            <FullscreenCinemaView
              track={snap.currentTrack}
              lyrics={snap.lyrics}
              isLoadingLyrics={snap.isLoadingLyrics}
              lyricsTimingOffsetSeconds={snap.lyricsTimingOffsetSeconds}
              translateLang={snap.translateLang}
              translatedLines={snap.translatedLines}
              isTranslatingLyrics={snap.isTranslatingLyrics}
              isPlaying={snap.isPlaying}
              currentTime={snap.currentTime}
              duration={snap.duration}
              streamBadge={snap.streamBadge}
              playbackRate={snap.playbackRate}
              effectTemplate={snap.effectTemplate}
              shuffleToast={shuffleToast}
              initialMode={fullPlayerInitialTab}
              isLiked={likedIds.has(snap.currentTrack.id)}
              isOffline={offlineIds.has(snap.currentTrack.id)}
              isDownloading={downloadingIds.has(snap.currentTrack.id)}
              shuffleMode={snap.shuffleMode}
              repeatMode={snap.repeatMode}
              queue={snap.queue}
              currentIndex={snap.currentIndex}
              onJumpToQueue={(idx) => void auroraEngine.jumpToQueueIndex(idx)}
              onRemoveFromQueue={(idx) => auroraEngine.removeFromQueueAt(idx)}
              onReorderQueue={(fromIdx, toIdx) => auroraEngine.reorderQueueItem(fromIdx, toIdx)}
              onClearUpNext={() => auroraEngine.clearUpNext()}
              onNudgeLyricsOffset={(delta) => auroraEngine.nudgeLyricsTimingOffset(delta)}
              onResetLyricsOffset={() => auroraEngine.setLyricsTimingOffset(0)}
              onClose={() => setFullPlayerOpen(false)}
              onTogglePlay={() => auroraEngine.togglePlayPause()}
              onPrev={() => void auroraEngine.previousTrack()}
              onNext={() => void auroraEngine.nextTrack()}
              onToggleLike={() => {
                if (snap.currentTrack) void auroraEngine.toggleLike(snap.currentTrack);
              }}
              onCycleShuffle={handleCycleShuffleWithToast}
              onCycleRepeat={() => auroraEngine.cycleRepeatMode()}
              onBeginSeek={(sec) => auroraEngine.beginSeek(sec)}
              onSeekTo={(sec) => auroraEngine.commitSeek(sec)}
              onSeekAndPlay={(sec) => auroraEngine.seekAndPlay(sec)}
              onTranslateChange={(lang) => void auroraEngine.setLyricsTranslation(lang)}
              onDownloadOffline={() => {
                if (snap.currentTrack) void auroraEngine.downloadOffline(snap.currentTrack);
              }}
              onOpenPoster={() => {
                if (snap.currentTrack) handleOpenPoster(snap.currentTrack);
                else {
                  clearSelectedCollection();
                  setActiveView('poster');
                }
              }}
              onOpenAudioFX={() => {
                clearSelectedCollection();
                setActiveView('audiofx');
              }}
              onOpenQueue={() => {
                setRightPanelTab('queue');
                setRightPanelOpen(true);
              }}
              onOpenSync={() => {
                setRightPanelTab('sync');
                setRightPanelOpen(true);
              }}
            />
          )}
        </AnimatePresence>

        {/* Spotify Importer Modal */}
        <SpotifyImportModal
          open={spotifyModalOpen}
          onClose={() => setSpotifyModalOpen(false)}
          onImported={(title, tracks) => {
            clearSelectedCollection();
            const pl = auroraEngine.createLocalPlaylist(title, tracks);
            setSelectedLocalPlaylistId(pl.id);
            setActiveView('pustaka');
          }}
        />
      </div>
    </MotionConfig>
  );
};
