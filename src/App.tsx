import React, { useEffect, useMemo, useState } from 'react';
import { auroraEngine, type AuroraPlayerSnapshot } from './core/audioEngine';
import {
  upgradeArtworkURL,
  type AppView,
  type CollectionDetail,
  type MusicCollectionItem,
  type RightPanelTab,
  type Track,
} from './types/music';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { LiquidGlassDock } from './components/LiquidGlassDock';
import { RightNowPlayingPanel } from './components/RightNowPlayingPanel';
import { FloatingLyricsCapsule } from './components/FloatingLyricsCapsule';
import { HomeView } from './views/HomeView';
import { SearchView } from './views/SearchView';
import { LibraryView } from './views/LibraryView';
import { ProfileView } from './views/ProfileView';
import { AudioFXView } from './views/AudioFXView';
import { LiquidGlassSettingsView } from './views/LiquidGlassSettingsView';
import { PosterStudioView } from './views/PosterStudioView';
import { FullscreenCinemaView } from './views/FullscreenCinemaView';
import { SettingsView } from './views/SettingsView';
import { SpotifyImportModal } from './views/SpotifyImportModal';
import { DEMO_TRACKS } from './core/demoFallback';

export const App: React.FC = () => {
  const [snap, setSnap] = useState<AuroraPlayerSnapshot>(() => auroraEngine.getSnapshot());
  const [activeView, setActiveView] = useState<AppView>('beranda');
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('lyrics');
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [spotifyModalOpen, setSpotifyModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocalPlaylistId, setSelectedLocalPlaylistId] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<CollectionDetail | null>(null);
  const [isLoadingCollection, setIsLoadingCollection] = useState(false);
  const [posterTargetTrack, setPosterTargetTrack] = useState<Track | null>(null);

  useEffect(() => auroraEngine.subscribe(setSnap), []);

  // Desktop keyboard shortcuts (reads live snapshot without re-subscribing every tick)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        tag === 'BUTTON' ||
        tag === 'A' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        auroraEngine.togglePlayPause();
      } else if (e.key === 'f' || e.key === 'F') {
        setCinemaOpen((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        auroraEngine.toggleMute();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        auroraEngine.commitSeek(auroraEngine.getSnapshot().currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        auroraEngine.commitSeek(Math.max(0, auroraEngine.getSnapshot().currentTime - 10));
      } else if (e.key === 'Escape') {
        setCinemaOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const likedIds = useMemo(() => new Set(snap.likedTracks.map((t) => t.id)), [snap.likedTracks]);
  const offlineIds = useMemo(() => new Set(snap.offlineTracks.map((r) => r.id)), [snap.offlineTracks]);
  const downloadingIds = useMemo(() => new Set(snap.downloadingIds), [snap.downloadingIds]);
  const smartInjectedIDs = useMemo(() => new Set(snap.smartInjectedTrackIDs), [snap.smartInjectedTrackIDs]);

  const handleOpenCollection = async (item: MusicCollectionItem) => {
    setActiveView('beranda');
    if (!window.auroraAPI) {
      setSelectedCollection({ item, tracks: DEMO_TRACKS });
      return;
    }
    setIsLoadingCollection(true);
    try {
      const detail = await window.auroraAPI.yt.getCollection(item.browseId, item);
      setSelectedCollection(detail);
    } catch {
      setSelectedCollection({ item, tracks: [] });
    } finally {
      setIsLoadingCollection(false);
    }
  };

  const handleOpenPoster = (track: Track) => {
    setPosterTargetTrack(track);
    setActiveView('poster');
  };

  const ambientArt = snap.currentTrack
    ? upgradeArtworkURL(snap.currentTrack.thumbnailURL, snap.currentTrack.id)
    : '';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#06070b] text-white overflow-hidden relative">
      {/* Subtle album-reactive ambient top atmosphere (safe <img> element, zero CSS url() injection) */}
      {ambientArt && (
        <img
          src={ambientArt}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 w-full h-[360px] object-cover opacity-20 blur-[90px] scale-110 transition-all duration-1000"
        />
      )}

      {/* Custom Frameless Title Bar */}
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
        onOpenSpotifyImport={() => setSpotifyModalOpen(true)}
        session={snap.session}
        onSignInClick={() => void auroraEngine.signInYouTubeMusic()}
        onOpenProfile={() => setActiveView('kamu')}
      />

      {/* Dynamic Island Floating Lyrics Capsule */}
      <FloatingLyricsCapsule
        visible={snap.floatingLyricsEnabled}
        track={snap.currentTrack}
        lyrics={snap.lyrics}
        currentTime={snap.currentTime}
        isPlaying={snap.isPlaying}
        onClose={() => auroraEngine.setFloatingLyricsEnabled(false)}
      />

      {/* 3-Column Desktop Shell */}
      <div className="flex-1 flex min-h-0 relative z-10">
        <Sidebar
          activeView={activeView}
          onSelectView={(v) => {
            setActiveView(v);
            if (v !== 'beranda') setSelectedCollection(null);
            if (v !== 'poster') setPosterTargetTrack(null);
          }}
          liquidGlass={snap.liquidGlass}
          streakDays={snap.streakDays}
          likedCount={snap.likedTracks.length}
          localPlaylists={snap.localPlaylists}
          onCreatePlaylist={() => {
            const pl = auroraEngine.createLocalPlaylist(`Mix Aurora #${snap.localPlaylists.length + 1}`);
            setSelectedLocalPlaylistId(pl.id);
            setActiveView('pustaka');
          }}
          onSelectLocalPlaylist={(id) => {
            setSelectedLocalPlaylistId(id);
            setActiveView('pustaka');
          }}
        />

        {/* Center Main Workspace */}
        <main className="flex-1 min-w-0 h-full overflow-y-auto">
          {activeView === 'beranda' && (
            <HomeView
              shelves={snap.homeShelves}
              isLoading={snap.isLoadingHome}
              streakDays={snap.streakDays}
              totalMinutes={snap.totalMinutesListened}
              currentTrack={snap.currentTrack}
              isPlaying={snap.isPlaying}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
              selectedCollection={selectedCollection}
              isLoadingCollection={isLoadingCollection}
              onRefresh={() => void auroraEngine.refreshHomeAndAccount()}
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
              likedTracks={snap.likedTracks}
              offlineTracks={snap.offlineTracks}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
              onPlayTrack={(track, list) => void auroraEngine.playTrack(track, list, 'search')}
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

          {activeView === 'kamu' && (
            <ProfileView
              session={snap.session}
              streakDays={snap.streakDays}
              totalMinutes={snap.totalMinutesListened}
              history={snap.history}
              ytHistory={snap.ytHistory}
              statsById={snap.statsById}
              currentTrack={snap.currentTrack}
              isPlaying={snap.isPlaying}
              likedIds={likedIds}
              offlineIds={offlineIds}
              downloadingIds={downloadingIds}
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
              floatingLyricsEnabled={snap.floatingLyricsEnabled}
              quality={snap.quality}
              onSelectEQPreset={(p) => auroraEngine.setEQPreset(p)}
              onChangeEQBand={(i, db) => auroraEngine.setEQBand(i, db)}
              onSelectMood={(m) => auroraEngine.setMoodPreset(m)}
              onChangeRate={(r) => auroraEngine.setPlaybackRate(r)}
              onChangePitchShift={(e) => auroraEngine.setPitchShiftWithSpeed(e)}
              onChangeCrossfade={(s) => auroraEngine.setCrossfadeSeconds(s)}
              onSetSleepTimer={(m) => auroraEngine.setSleepTimer(m)}
              onToggleSponsorBlock={(e) => auroraEngine.setSponsorBlockEnabled(e)}
              onToggleFloatingLyrics={(e) => auroraEngine.setFloatingLyricsEnabled(e)}
              onChangeQuality={(q) => auroraEngine.setQuality(q)}
            />
          )}

          {activeView === 'liquidglass' && (
            <LiquidGlassSettingsView
              config={snap.liquidGlass}
              onChange={(patch) => auroraEngine.updateLiquidGlass(patch)}
              onReset={() => auroraEngine.resetLiquidGlass()}
            />
          )}

          {activeView === 'poster' && (
            <PosterStudioView
              track={posterTargetTrack || snap.currentTrack}
              lyrics={snap.lyrics}
              currentTime={snap.currentTime}
            />
          )}

          {activeView === 'settings' && <SettingsView />}
        </main>

        {/* Right Dockable Now Playing Studio Panel */}
        {rightPanelOpen && (
          <RightNowPlayingPanel
            activeTab={rightPanelTab}
            onSelectTab={setRightPanelTab}
            onClose={() => setRightPanelOpen(false)}
            currentTrack={snap.currentTrack}
            isPlaying={snap.isPlaying}
            currentTime={snap.currentTime}
            duration={snap.duration}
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

      {/* Bottom Floating Liquid Glass Player Dock */}
      <LiquidGlassDock
        track={snap.currentTrack}
        isPlaying={snap.isPlaying}
        isLoadingStream={snap.isLoadingStream}
        playbackError={snap.playbackError}
        currentTime={snap.currentTime}
        duration={snap.duration}
        volume={snap.volume}
        isMuted={snap.isMuted}
        streamBadge={snap.streamBadge}
        shuffleMode={snap.shuffleMode}
        repeatMode={snap.repeatMode}
        isLiked={snap.currentTrack ? likedIds.has(snap.currentTrack.id) : false}
        isOffline={snap.currentTrack ? offlineIds.has(snap.currentTrack.id) : false}
        isDownloading={snap.currentTrack ? downloadingIds.has(snap.currentTrack.id) : false}
        floatingLyricsEnabled={snap.floatingLyricsEnabled}
        rightPanelOpen={rightPanelOpen}
        liquidGlass={snap.liquidGlass}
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
        }}
        onVolumeChange={(v) => auroraEngine.setVolume(v)}
        onToggleMute={() => auroraEngine.toggleMute()}
        onToggleFloatingLyrics={() => auroraEngine.setFloatingLyricsEnabled(!snap.floatingLyricsEnabled)}
        onToggleRightPanel={() => setRightPanelOpen((o) => !o)}
        onOpenCinema={() => setCinemaOpen(true)}
      />

      {/* Fullscreen Cinema Overlay */}
      {cinemaOpen && (
        <FullscreenCinemaView
          track={snap.currentTrack}
          lyrics={snap.lyrics}
          isPlaying={snap.isPlaying}
          currentTime={snap.currentTime}
          duration={snap.duration}
          isLiked={snap.currentTrack ? likedIds.has(snap.currentTrack.id) : false}
          shuffleMode={snap.shuffleMode}
          onClose={() => setCinemaOpen(false)}
          onTogglePlay={() => auroraEngine.togglePlayPause()}
          onPrev={() => void auroraEngine.previousTrack()}
          onNext={() => void auroraEngine.nextTrack()}
          onToggleLike={() => {
            if (snap.currentTrack) void auroraEngine.toggleLike(snap.currentTrack);
          }}
          onCycleShuffle={() => auroraEngine.cycleShuffleMode()}
          onSeekTo={(sec) => auroraEngine.commitSeek(sec)}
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
