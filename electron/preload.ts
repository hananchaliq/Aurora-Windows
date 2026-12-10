import { contextBridge, ipcRenderer } from 'electron';

const api = {
  version: '1.4.0',
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized') as Promise<boolean>,
    isFocused: () => ipcRenderer.invoke('window:isFocused') as Promise<boolean>,
    getVersion: () => ipcRenderer.invoke('window:getVersion') as Promise<string>,
    getCloseToTray: () => ipcRenderer.invoke('window:getCloseToTray') as Promise<boolean>,
    setCloseToTray: (enabled: boolean) =>
      ipcRenderer.invoke('window:setCloseToTray', Boolean(enabled)) as Promise<boolean>,
    onFocusChanged: (cb: (focused: boolean) => void) => {
      const listener = (_e: any, focused: boolean) => cb(Boolean(focused));
      ipcRenderer.on('window:focusChanged', listener);
      return () => ipcRenderer.removeListener('window:focusChanged', listener);
    },
    onMaximizeChanged: (cb: (maximized: boolean) => void) => {
      const listener = (_e: any, maximized: boolean) => cb(Boolean(maximized));
      ipcRenderer.on('window:maximizeChanged', listener);
      return () => ipcRenderer.removeListener('window:maximizeChanged', listener);
    },
  },
  auth: {
    getSummary: () => ipcRenderer.invoke('auth:summary'),
    signIn: () => ipcRenderer.invoke('auth:signIn'),
    signOut: () => ipcRenderer.invoke('auth:signOut'),
  },
  cloud: {
    pullVault: () => ipcRenderer.invoke('cloud:pullVault'),
    pushVault: (encodedBlob: string, knownPlaylistId?: string) =>
      ipcRenderer.invoke('cloud:pushVault', encodedBlob, knownPlaylistId),
  },
  yt: {
    getHome: () => ipcRenderer.invoke('yt:home'),
    search: (query: string, filter: string) => ipcRenderer.invoke('yt:search', query, filter),
    getCollection: (browseId: string, item: any) => ipcRenderer.invoke('yt:collection', browseId, item),
    getNext: (videoId: string, playlistId?: string) => ipcRenderer.invoke('yt:next', videoId, playlistId),
    getHistory: () => ipcRenderer.invoke('yt:history'),
    getLiked: () => ipcRenderer.invoke('yt:liked'),
    getPlaylists: () => ipcRenderer.invoke('yt:playlists'),
    getAlbums: () => ipcRenderer.invoke('yt:albums'),
    setLike: (videoId: string, like: boolean) => ipcRenderer.invoke('yt:setLike', videoId, like),
    resolveStream: (videoId: string, quality: string, forceRefresh?: boolean) =>
      ipcRenderer.invoke('yt:resolveStream', videoId, quality, Boolean(forceRefresh)),
    clearCache: () => ipcRenderer.invoke('yt:clearCache'),
  },
  lyrics: {
    fetch: (title: string, artist: string, duration: number) =>
      ipcRenderer.invoke('lyrics:fetch', title, artist, duration),
    translate: (lines: string[], lang: 'id' | 'en') => ipcRenderer.invoke('lyrics:translate', lines, lang),
    sponsorBlock: (videoId: string) => ipcRenderer.invoke('lyrics:sponsorBlock', videoId),
  },
  spotify: {
    preview: (url: string) => ipcRenderer.invoke('spotify:preview', url),
    match: (seeds: Array<{ title: string; artist: string }>) => ipcRenderer.invoke('spotify:match', seeds),
  },
  offline: {
    list: () => ipcRenderer.invoke('offline:list'),
    download: (track: any, quality: string) => ipcRenderer.invoke('offline:download', track, quality),
    remove: (trackId: string) => ipcRenderer.invoke('offline:remove', trackId),
    clearAll: () => ipcRenderer.invoke('offline:clearAll'),
  },
  sync: {
    getState: () => ipcRenderer.invoke('sync:state'),
    host: () => ipcRenderer.invoke('sync:host'),
    join: (hostAddress: string, roomCode: string) => ipcRenderer.invoke('sync:join', hostAddress, roomCode),
    leave: () => ipcRenderer.invoke('sync:leave'),
    broadcast: (track: any, currentTime: number, isPlaying: boolean) =>
      ipcRenderer.invoke('sync:broadcast', track, currentTime, isPlaying),
    onStateChanged: (cb: (state: any) => void) => {
      const listener = (_e: any, state: any) => cb(state);
      ipcRenderer.on('sync:stateChanged', listener);
      return () => ipcRenderer.removeListener('sync:stateChanged', listener);
    },
    onRemoteSync: (cb: (payload: any) => void) => {
      const listener = (_e: any, payload: any) => cb(payload);
      ipcRenderer.on('sync:remotePlayback', listener);
      return () => ipcRenderer.removeListener('sync:remotePlayback', listener);
    },
  },
  poster: {
    savePNG: (dataUrl: string, filename: string) => ipcRenderer.invoke('poster:savePNG', dataUrl, filename),
    exportMP4: (params: {
      pngDataUrl: string;
      trackId: string;
      trackTitle: string;
      clipStartSeconds: number;
      clipDurationSeconds: number;
      aspect?: '9x16' | '4x5' | '1x1';
    }) => ipcRenderer.invoke('poster:exportMP4', params),
    exportLiveMotionMP4: (params: {
      frames: string[];
      fps?: number;
      trackId?: string;
      trackTitle: string;
      clipStartSeconds?: number;
    }) => ipcRenderer.invoke('poster:exportLiveMotionMP4', params),
  },
  onMediaKey: (cb: (action: string) => void) => {
    const listener = (_e: any, action: string) => cb(action);
    ipcRenderer.on('media:key', listener);
    return () => ipcRenderer.removeListener('media:key', listener);
  },
};

contextBridge.exposeInMainWorld('auroraAPI', api);
