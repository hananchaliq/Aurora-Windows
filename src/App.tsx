import React, { useEffect, useMemo, useRef, useState } from 'react';
import { auroraEngine, type AuroraPlayerSnapshot } from './core/audioEngine';
import {
  type AppView,
  type CollectionDetail,
  type MusicCollectionItem,
  type RightPanelTab,
  type Track,
} from './types/music';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { RightNowPlayingPanel } from './components/RightNowPlayingPanel';
import { HomeView } from './views/HomeView';
import { SearchView } from './views/SearchView';
import { LibraryView } from './views/LibraryView';
import { ProfileView } from './views/ProfileView';
import { AudioFXView } from './views/AudioFXView';
import { PosterStudioView } from './views/PosterStudioView';
import { FullscreenCinemaView } from './views/FullscreenCinemaView';
import { SettingsView } from './views/SettingsView';
import { SpotifyImportModal } from './views/SpotifyImportModal';
import { DEMO_TRACKS } from './core/demoFallback';

export const App: React.FC = () => {
  const [snap, setSnap] = useState<AuroraPlayerSnapshot>(() => auroraEngine.getSnapshot());
  const [activeView, setActiveView] = useState<AppView>('beranda');
  // Closed by default so Beranda / Cari / Pustaka / Kamu breathe cleanly without an empty black panel!
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('lyrics');
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [spotifyModalOpen, setSpotifyModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocalPlaylistId, setSelectedLocalPlaylistId] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<CollectionDetail | null>(null);
  const [isLoadingCollection, setIsLoadingCollection] = useState(false);
  const [posterTargetTrack, setPosterTargetTrack] = useState<Track | null>(null);
  const collectionReqGenRef = useRef(0);

  useEffect(() => auroraEngine.subscribe(setSnap), []);

  // Support hash route preview triggers for automated screenshot capture (?view=beranda|cari|pustaka|kamu|player|poster|audiofx|settings)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    if (!v) return;
    if (v === 'player') {
      setFullPlayerOpen(true);
    } else if (v === 'lyrics') {
      setRightPanelOpen(true);
      setRightPanelTab('lyrics');
    } else if (
      v === 'beranda' ||
      v === 'cari' ||
      v === 'pustaka' ||
      v === 'kamu' ||
      v === 'riwayat' ||
      v === 'statistik' ||
      v === 'poster' ||
      v === 'audiofx' ||
      v === 'settings'
    ) {
      setActiveView(v);
    }
  }, []);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        setSpotifyModalOpen(false);
        setFullPlayerOpen(false);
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

      if (e.code === 'Space') {
        e.preventDefault();
        auroraEngine.togglePlayPause();
      } else if (e.key === 'f' || e.key === 'F') {
        if (auroraEngine.getSnapshot().currentTrack) {
          setFullPlayerOpen((prev) => !prev);
        }
      } else if (e.key === 'm' || e.key === 'M') {
        auroraEngine.toggleMute();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        auroraEngine.commitSeek(auroraEngine.getSnapshot().currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        auroraEngine.commitSeek(Math.max(0, auroraEngine.getSnapshot().currentTime - 10));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spotifyModalOpen]);

  const likedIds = useMemo(() => new Set(snap.likedTracks.map((t) => t.id)), [snap.likedTracks]);
  const offlineIds = useMemo(() => new Set(snap.offlineTracks.map((r) => r.id)), [snap.offlineTracks]);
  const downloadingIds = useMemo(() => new Set(snap.downloadingIds), [snap.downloadingIds]);
  const smartInjectedIDs = useMemo(() => new Set(snap.smartInjectedTrackIDs), [snap.smartInjectedTrackIDs]);

  const recentlyPlayed = useMemo(() => snap.history.map((h) => h.track), [snap.history]);
  const topStats = useMemo(
    () =>
      Object.values(snap.statsById).sort(
        (a, b) => b.playCount - a.playCount || b.totalSeconds - a.totalSeconds
      ),
    [snap.statsById]
  );

  const handleOpenCollection = async (item: MusicCollectionItem) => {
    setActiveView('beranda');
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

  const handleOpenPoster = (track: Track) => {
    setPosterTargetTrack(track);
    setActiveView('poster');
  };

  const handleOpenPanelTab = (tab: RightPanelTab) => {
    if (rightPanelOpen && rightPanelTab === tab) {
      setRightPanelOpen(false);
    } else {
      setRightPanelTab(tab);
      setRightPanelOpen(true);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#050508] text-white overflow-hidden">
      {/* Clean Solid TitleBar */}
      <TitleBar
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim() && activeView !== 'cari') setActiveView('cari');
        }}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          setActiveView('cari');
        }}
        session={snap.session}
        onOpenProfile={() => setActiveView('kamu')}
      />

      {/* Clean Desktop Workspace */}
      <div className="flex-1 flex min-h-0">
        <Sidebar
          activeView={activeView}
          onSelectView={(v) => {
            setActiveView(v);
            setSelectedCollection(null);
            if (v === 'pustaka') setSelectedLocalPlaylistId(null);
            if (v !== 'poster') setPosterTargetTrack(null);
          }}
          likedCount={snap.likedTracks.length}
          localPlaylists={snap.localPlaylists}
          onCreatePlaylist={() => {
            const pl = auroraEngine.createLocalPlaylist(`Playlist #${snap.localPlaylists.length + 1}`);
            setSelectedLocalPlaylistId(pl.id);
            setActiveView('pustaka');
          }}
          onSelectLocalPlaylist={(id) => {
            setSelectedLocalPlaylistId(id);
            setActiveView('pustaka');
          }}
        />

        <main className="flex-1 min-w-0 h-full overflow-y-auto bg-[#050508]">
          {activeView === 'beranda' && (
            <HomeView
              shelves={snap.homeShelves}
              isLoading={snap.isLoadingHome}
              streakDays={snap.streakDays}
              listenedToday={snap.totalMinutesListened > 0 || snap.history.length > 0}
              recentlyPlayed={recentlyPlayed}
              currentTrack={snap.currentTrack}
              isPlaying={snap.isPlaying}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
              selectedCollection={selectedCollection}
              isLoadingCollection={isLoadingCollection}
              onRefresh={() => void auroraEngine.refreshHomeAndAccount()}
              onOpenStats={() => setActiveView('statistik')}
              onOpenCollection={(item) => void handleOpenCollection(item)}
              onCloseCollection={() => setSelectedCollection(null)}
              onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
              onToggleLike={(t) => void auroraEngine.toggleLike(t)}
              onDownload={(t) => void auroraEngine.downloadOffline(t)}
              onAddNext={(t) => auroraEngine.playNextInQueue(t)}
              onOpenPoster={handleOpenPoster}
              onSearchMood={(mood) => {
                setSearchQuery(mood);
                setActiveView('cari');
              }}
            />
          )}

          {activeView === 'cari' && (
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
              onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
              onOpenCollection={(item) => void handleOpenCollection(item)}
              onToggleLike={(t) => void auroraEngine.toggleLike(t)}
              onDownload={(t) => void auroraEngine.downloadOffline(t)}
              onAddNext={(t) => auroraEngine.playNextInQueue(t)}
              onOpenPoster={handleOpenPoster}
            />
          )}

          {activeView === 'pustaka' && (
            <LibraryView
              likedTracks={snap.likedTracks}
              localPlaylists={snap.localPlaylists}
              ytPlaylists={snap.ytPlaylists}
              ytAlbums={snap.ytAlbums}
              offlineTracks={snap.offlineTracks}
              topStats={topStats}
              selectedPlaylistId={selectedLocalPlaylistId}
              onSelectPlaylistId={setSelectedLocalPlaylistId}
              currentTrack={snap.currentTrack}
              isPlaying={snap.isPlaying}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
              onPlayTrack={(track, list, src) => void auroraEngine.playTrack(track, list, src)}
              onCreatePlaylist={(title) => {
                const pl = auroraEngine.createLocalPlaylist(title);
                setSelectedLocalPlaylistId(pl.id);
              }}
              onDeletePlaylist={(id) => auroraEngine.deleteLocalPlaylist(id)}
              onOpenCollection={(item) => void handleOpenCollection(item)}
              onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
              onToggleLike={(t) => void auroraEngine.toggleLike(t)}
              onDownload={(t) => void auroraEngine.downloadOffline(t)}
              onRemoveOffline={(id) => void auroraEngine.removeOffline(id)}
              onAddNext={(t) => auroraEngine.playNextInQueue(t)}
              onOpenPoster={handleOpenPoster}
            />
          )}

          {(activeView === 'kamu' || activeView === 'riwayat' || activeView === 'statistik') && (
            <ProfileView
              mode={activeView === 'kamu' ? 'hub' : activeView}
              session={snap.session}
              streakDays={snap.streakDays}
              listenedToday={snap.totalMinutesListened > 0 || snap.history.length > 0}
              totalMinutes={snap.totalMinutesListened}
              playbackRate={snap.playbackRate}
              history={snap.history}
              ytHistory={snap.ytHistory}
              statsById={snap.statsById}
              currentTrack={snap.currentTrack}
              isPlaying={snap.isPlaying}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
              onNavigate={setActiveView}
              onOpenSyncPanel={() => handleOpenPanelTab('sync')}
              onSignIn={() => void auroraEngine.signInYouTubeMusic()}
              onSignOut={() => void auroraEngine.signOutYouTubeMusic()}
              onPlayTrack={(track, list) => void auroraEngine.playTrack(track, list, 'home')}
              onToggleLike={(t) => void auroraEngine.toggleLike(t)}
              onDownload={(t) => void auroraEngine.downloadOffline(t)}
              onAddNext={(t) => auroraEngine.playNextInQueue(t)}
              onOpenPoster={handleOpenPoster}
            />
          )}

          {activeView === 'audiofx' && (
            <AudioFXView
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

          {activeView === 'poster' && (
            <PosterStudioView
              track={posterTargetTrack || snap.currentTrack}
              lyrics={snap.lyrics}
              currentTime={snap.currentTime}
              onBack={() => {
                setPosterTargetTrack(null);
                setActiveView('kamu');
              }}
            />
          )}

          {activeView === 'settings' && <SettingsView onBack={() => setActiveView('kamu')} />}
        </main>

        {/* Right Side Panel (opens cleanly on demand for Lirik / Chord / Antrean / Dengar Bersama) */}
        {rightPanelOpen && (
          <RightNowPlayingPanel
            activeTab={rightPanelTab}
            onSelectTab={setRightPanelTab}
            onClose={() => setRightPanelOpen(false)}
            currentTrack={snap.currentTrack}
            currentTime={snap.currentTime}
            lyrics={snap.lyrics}
            isLoadingLyrics={snap.isLoadingLyrics}
            translateLang={snap.translateLang}
            translatedLines={snap.translatedLines}
            isTranslatingLyrics={snap.isTranslatingLyrics}
            onTranslateChange={(lang) => void auroraEngine.setLyricsTranslation(lang)}
            onSeekTo={(sec) => auroraEngine.commitSeek(sec)}
            queue={snap.queue}
            currentIndex={snap.currentIndex}
            smartInjectedIDs={smartInjectedIDs}
            onJumpToQueue={(idx) => void auroraEngine.jumpToQueueIndex(idx)}
            onRemoveFromQueue={(idx) => auroraEngine.removeFromQueueAt(idx)}
            listenRoom={snap.listenRoom}
            onHostRoom={() => void auroraEngine.hostListenRoom()}
            onJoinRoom={(host, code) => void auroraEngine.joinListenRoom(host, code)}
            onLeaveRoom={() => void auroraEngine.leaveListenRoom()}
          />
        )}
      </div>

      {/* Solid Native Desktop Player Bar (Zero fake Liquid Glass!) */}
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
        onCycleShuffle={() => auroraEngine.cycleShuffleMode()}
        onCycleRepeat={() => auroraEngine.cycleRepeatMode()}
        onToggleLike={() => {
          if (snap.currentTrack) void auroraEngine.toggleLike(snap.currentTrack);
        }}
        onDownloadOffline={() => {
          if (snap.currentTrack) void auroraEngine.downloadOffline(snap.currentTrack);
        }}
        onOpenPoster={() => {
          if (snap.currentTrack) handleOpenPoster(snap.currentTrack);
          else setActiveView('poster');
        }}
        onOpenAudioFX={() => setActiveView('audiofx')}
        onOpenPanelTab={handleOpenPanelTab}
        onVolumeChange={(v) => auroraEngine.setVolume(v)}
        onToggleMute={() => auroraEngine.toggleMute()}
        onOpenFullPlayer={() => {
          if (snap.currentTrack) setFullPlayerOpen(true);
        }}
      />

      {/* Exact Aurora iOS Full Player Overlay */}
      {fullPlayerOpen && (
        <FullscreenCinemaView
          track={snap.currentTrack}
          lyrics={snap.lyrics}
          translateLang={snap.translateLang}
          translatedLines={snap.translatedLines}
          isTranslatingLyrics={snap.isTranslatingLyrics}
          isPlaying={snap.isPlaying}
          currentTime={snap.currentTime}
          duration={snap.duration}
          streamBadge={snap.streamBadge}
          isLiked={snap.currentTrack ? likedIds.has(snap.currentTrack.id) : false}
          isOffline={snap.currentTrack ? offlineIds.has(snap.currentTrack.id) : false}
          isDownloading={snap.currentTrack ? downloadingIds.has(snap.currentTrack.id) : false}
          shuffleMode={snap.shuffleMode}
          repeatMode={snap.repeatMode}
          onClose={() => setFullPlayerOpen(false)}
          onTogglePlay={() => auroraEngine.togglePlayPause()}
          onPrev={() => void auroraEngine.previousTrack()}
          onNext={() => void auroraEngine.nextTrack()}
          onToggleLike={() => {
            if (snap.currentTrack) void auroraEngine.toggleLike(snap.currentTrack);
          }}
          onCycleShuffle={() => auroraEngine.cycleShuffleMode()}
          onCycleRepeat={() => auroraEngine.cycleRepeatMode()}
          onBeginSeek={(sec) => auroraEngine.beginSeek(sec)}
          onSeekTo={(sec) => auroraEngine.commitSeek(sec)}
          onTranslateChange={(lang) => void auroraEngine.setLyricsTranslation(lang)}
          onDownloadOffline={() => {
            if (snap.currentTrack) void auroraEngine.downloadOffline(snap.currentTrack);
          }}
          onOpenPoster={() => {
            if (snap.currentTrack) handleOpenPoster(snap.currentTrack);
            else setActiveView('poster');
          }}
          onOpenAudioFX={() => setActiveView('audiofx')}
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

      {/* Spotify Importer Modal */}
      <SpotifyImportModal
        open={spotifyModalOpen}
        onClose={() => setSpotifyModalOpen(false)}
        onImported={(title, tracks) => {
          const pl = auroraEngine.createLocalPlaylist(title, tracks);
          setSelectedLocalPlaylistId(pl.id);
          setActiveView('pustaka');
        }}
      />
    </div>
  );
};
