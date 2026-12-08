import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Readable } from 'stream';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, Tray } from 'electron';
import { YTMusicAuthService } from './services/auth';
import {
  fetchCollectionDetail,
  fetchHistory,
  fetchHomeShelves,
  fetchLibraryCollections,
  fetchLikedSongs,
  fetchNextUpTracks,
  searchYTMusic,
  setLikeStatus,
} from './services/ytmusic';
import { clearStreamCache, resolveAudioStream } from './services/streamExtractor';
import { fetchLyrics, fetchSponsorBlockSegments, translateLines } from './services/lyrics';
import { fetchSpotifyPreview, matchSpotifySeedsToYTMusic } from './services/spotifyImport';
import { OfflineStorageService } from './services/offline';
import { ListenTogetherService } from './services/listenTogether';
import { exportPosterVideoWithMusic, savePosterPNG } from './services/posterExport';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let proxyPort = 0;
const proxySecret = crypto.randomBytes(24).toString('hex');

let authService: YTMusicAuthService;
let offlineService: OfflineStorageService;
let listenTogether: ListenTogetherService;

interface ProxyStreamTicket {
  url: string;
  userAgent: string;
  mimeType: string;
  createdAt: number;
}
const streamTickets = new Map<string, ProxyStreamTicket>();

function parseHttpRange(rangeHeader: string, total: number): { start: number; end: number } | 'invalid' {
  if (total <= 0) return 'invalid';
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return 'invalid';
  const startRaw = match[1];
  const endRaw = match[2];
  if (!startRaw && !endRaw) return 'invalid';

  if (!startRaw && endRaw) {
    const suffix = parseInt(endRaw, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    const start = Math.max(0, total - suffix);
    return { start, end: total - 1 };
  }

  const start = parseInt(startRaw, 10);
  const end = endRaw ? Math.min(total - 1, parseInt(endRaw, 10)) : total - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || start > end) {
    return 'invalid';
  }
  return { start, end };
}

function setRestrictedCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse) {
  const origin = req.headers.origin;
  if (!origin || origin === 'null' || origin.startsWith('file://') || origin.startsWith('http://localhost:')) {
    res.setHeader('Access-Control-Allow-Origin', origin && origin !== 'null' ? origin : '*');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
}

function startLocalAudioProxy(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      setRestrictedCorsHeaders(req, res);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      let pathname = '/';
      try {
        pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      } catch {
        res.writeHead(400);
        res.end('Bad request');
        return;
      }

      const tokenPrefix = `/proxy/${proxySecret}/`;
      if (!pathname.startsWith(tokenPrefix)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const subPath = pathname.slice(tokenPrefix.length);

      // Serve offline normalized .m4a files with safe Range support
      if (subPath.startsWith('offline/')) {
        let trackId = '';
        try {
          trackId = decodeURIComponent(subPath.slice('offline/'.length));
        } catch {
          res.writeHead(400);
          res.end('Invalid ID');
          return;
        }
        const localPath = offlineService.getLocalPath(trackId);
        if (!localPath || !fs.existsSync(localPath)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const stat = fs.statSync(localPath);
        const total = stat.size;
        if (total <= 0) {
          res.writeHead(416, { 'Content-Range': 'bytes */0' });
          res.end();
          return;
        }
        const range = req.headers.range;
        if (range) {
          const parsed = parseHttpRange(String(range), total);
          if (parsed === 'invalid') {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            res.end();
            return;
          }
          res.writeHead(206, {
            'Content-Range': `bytes ${parsed.start}-${parsed.end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': parsed.end - parsed.start + 1,
            'Content-Type': 'audio/mp4',
          });
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          const stream = fs.createReadStream(localPath, { start: parsed.start, end: parsed.end });
          stream.on('error', () => res.destroy());
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        } else {
          res.writeHead(200, {
            'Content-Length': total,
            'Accept-Ranges': 'bytes',
            'Content-Type': 'audio/mp4',
          });
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          const stream = fs.createReadStream(localPath);
          stream.on('error', () => res.destroy());
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        }
        return;
      }

      // Proxy remote YouTube audio streams with exact User-Agent & clean abort on seek
      if (subPath.startsWith('stream/')) {
        let ticketId = '';
        try {
          ticketId = decodeURIComponent(subPath.slice('stream/'.length));
        } catch {
          res.writeHead(400);
          res.end('Invalid ticket');
          return;
        }
        const ticket = streamTickets.get(ticketId);
        if (!ticket) {
          res.writeHead(404);
          res.end('Stream ticket expired');
          return;
        }
        const ac = new AbortController();
        req.on('close', () => ac.abort());
        try {
          const upstreamHeaders: Record<string, string> = {
            'User-Agent': ticket.userAgent,
          };
          if (req.headers.range) {
            upstreamHeaders.Range = String(req.headers.range);
          }
          const upstream = await fetch(ticket.url, {
            method: req.method === 'HEAD' ? 'HEAD' : 'GET',
            headers: upstreamHeaders,
            signal: ac.signal,
          });
          const outHeaders: Record<string, string> = {
            'Content-Type': upstream.headers.get('content-type') || ticket.mimeType || 'audio/mp4',
            'Accept-Ranges': 'bytes',
          };
          const cl = upstream.headers.get('content-length');
          if (cl) outHeaders['Content-Length'] = cl;
          const cr = upstream.headers.get('content-range');
          if (cr) outHeaders['Content-Range'] = cr;

          res.writeHead(upstream.status, outHeaders);
          if (req.method === 'HEAD' || !upstream.body) {
            res.end();
            return;
          }
          const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
          nodeStream.on('error', () => res.destroy());
          req.on('close', () => nodeStream.destroy());
          nodeStream.pipe(res);
        } catch {
          if (!res.headersSent) {
            res.writeHead(502);
            res.end('Upstream proxy error');
          } else {
            res.destroy();
          }
        }
        return;
      }

      res.writeHead(404);
      res.end();
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        resolve(addr.port);
      } else {
        reject(new Error('Failed to bind local audio proxy'));
      }
    });
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#050508',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devUrl = !app.isPackaged ? process.env.VITE_DEV_SERVER_URL : undefined;
    if (targetUrl.startsWith('file://')) return;
    if (devUrl && targetUrl.startsWith(devUrl)) return;
    event.preventDefault();
  });

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  const img = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
  tray = new Tray(img);
  tray.setToolTip('Aurora Music v1.0.1');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Buka Aurora', click: () => mainWindow?.show() },
      { label: 'Putar / Jeda', click: () => mainWindow?.webContents.send('media:key', 'playPause') },
      { label: 'Lagu Berikutnya', click: () => mainWindow?.webContents.send('media:key', 'next') },
      { label: 'Lagu Sebelumnya', click: () => mainWindow?.webContents.send('media:key', 'previous') },
      { type: 'separator' },
      { label: 'Keluar', click: () => app.quit() },
    ])
  );
  tray.on('double-click', () => mainWindow?.show());
}

function registerIPC() {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);

  ipcMain.handle('auth:summary', () => authService.getSummary());
  ipcMain.handle('auth:signIn', () => authService.openLoginWindow(mainWindow));
  ipcMain.handle('auth:signOut', () => authService.signOut());

  ipcMain.handle('yt:home', () => fetchHomeShelves(authService.getSession()));
  ipcMain.handle('yt:search', (_e, q: string, filter: string) =>
    searchYTMusic(String(q || ''), String(filter || 'songs'), authService.getSession())
  );
  ipcMain.handle('yt:collection', (_e, browseId: string, item: any) =>
    fetchCollectionDetail(String(browseId || ''), item, authService.getSession())
  );
  // Unwrap upNext Track[] to match renderer contract cleanly!
  ipcMain.handle('yt:next', async (_e, videoId: string, playlistId?: string) => {
    const res = await fetchNextUpTracks(String(videoId || ''), playlistId, authService.getSession());
    return Array.isArray(res?.upNext) ? res.upNext : [];
  });
  ipcMain.handle('yt:history', () => fetchHistory(authService.getSession()));
  ipcMain.handle('yt:liked', () => fetchLikedSongs(authService.getSession()));
  ipcMain.handle('yt:playlists', () =>
    fetchLibraryCollections('FEmusic_liked_playlists', authService.getSession())
  );
  ipcMain.handle('yt:albums', () =>
    fetchLibraryCollections('FEmusic_liked_albums', authService.getSession())
  );
  ipcMain.handle('yt:setLike', (_e, videoId: string, like: boolean) =>
    setLikeStatus(String(videoId || ''), Boolean(like), authService.getSession())
  );
  ipcMain.handle('yt:clearCache', () => {
    clearStreamCache();
    streamTickets.clear();
    return true;
  });

  ipcMain.handle('yt:resolveStream', async (_e, videoId: string, quality: any, forceRefresh: boolean) => {
    const cleanId = String(videoId || '').trim();
    const offlinePath = offlineService.getLocalPath(cleanId);
    if (offlinePath && !forceRefresh) {
      return {
        streamUrl: `http://127.0.0.1:${proxyPort}/proxy/${proxySecret}/offline/${encodeURIComponent(cleanId)}`,
        directUrl: offlinePath,
        bitrate: 131000,
        badge: 'OFFLINE M4A',
        isOffline: true,
      };
    }
    const candidate = await resolveAudioStream(cleanId, quality || 'high', Boolean(forceRefresh));
    const ticketId = `${cleanId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    streamTickets.set(ticketId, {
      url: candidate.url,
      userAgent: candidate.userAgent,
      mimeType: candidate.mimeType,
      createdAt: Date.now(),
    });
    if (streamTickets.size > 40) {
      const oldest = streamTickets.keys().next().value;
      if (oldest) streamTickets.delete(oldest);
    }
    return {
      streamUrl: `http://127.0.0.1:${proxyPort}/proxy/${proxySecret}/stream/${encodeURIComponent(ticketId)}`,
      directUrl: candidate.url,
      durationSeconds: candidate.durationSeconds,
      bitrate: candidate.bitrate,
      badge: candidate.badge,
      isOffline: false,
    };
  });

  ipcMain.handle('lyrics:fetch', (_e, title: string, artist: string, dur: number) =>
    fetchLyrics(String(title || ''), String(artist || ''), Number(dur) || 0)
  );
  ipcMain.handle('lyrics:translate', (_e, lines: string[], lang: 'id' | 'en') =>
    translateLines(Array.isArray(lines) ? lines : [], lang === 'en' ? 'en' : 'id')
  );
  ipcMain.handle('lyrics:sponsorBlock', (_e, videoId: string) =>
    fetchSponsorBlockSegments(String(videoId || ''))
  );

  ipcMain.handle('spotify:preview', (_e, url: string) => fetchSpotifyPreview(String(url || '')));
  ipcMain.handle('spotify:match', (_e, seeds: any[]) =>
    matchSpotifySeedsToYTMusic(Array.isArray(seeds) ? seeds : [], authService.getSession())
  );

  ipcMain.handle('offline:list', () => offlineService.list());
  ipcMain.handle('offline:download', (_e, track: any, quality: any) =>
    offlineService.download(track, quality || 'high')
  );
  ipcMain.handle('offline:remove', (_e, trackId: string) => offlineService.remove(String(trackId || '')));
  ipcMain.handle('offline:clearAll', () => offlineService.clearAll());

  ipcMain.handle('sync:state', () => listenTogether.getState());
  ipcMain.handle('sync:host', () => listenTogether.hostRoom());
  ipcMain.handle('sync:join', (_e, addr: string, code: string) =>
    listenTogether.joinRoom(String(addr || ''), String(code || ''))
  );
  ipcMain.handle('sync:leave', () => listenTogether.leave());
  ipcMain.handle('sync:broadcast', (_e, track: any, currentTime: number, isPlaying: boolean) =>
    listenTogether.broadcast(track, Number(currentTime) || 0, Boolean(isPlaying))
  );

  ipcMain.handle('poster:savePNG', (_e, dataUrl: string, filename: string) =>
    savePosterPNG(dataUrl, filename)
  );
  ipcMain.handle('poster:exportMP4', (_e, params: any) =>
    exportPosterVideoWithMusic({
      pngDataUrl: params?.pngDataUrl,
      trackId: params?.trackId,
      trackTitle: params?.trackTitle,
      clipStartSeconds: params?.clipStartSeconds,
      clipDurationSeconds: params?.clipDurationSeconds,
      aspect: params?.aspect === '4x5' ? '4x5' : '9x16',
      offlineAudioPath: offlineService.getLocalPath(String(params?.trackId || '')),
    })
  );
}

app.whenReady().then(async () => {
  authService = new YTMusicAuthService(app.getPath('userData'));
  offlineService = new OfflineStorageService(app.getPath('userData'));
  listenTogether = new ListenTogetherService(
    (state) => mainWindow?.webContents.send('sync:stateChanged', state),
    (payload) => mainWindow?.webContents.send('sync:remotePlayback', payload)
  );
  proxyPort = await startLocalAudioProxy();
  registerIPC();
  createWindow();
  setupTray();

  globalShortcut.register('MediaPlayPause', () => mainWindow?.webContents.send('media:key', 'playPause'));
  globalShortcut.register('MediaNextTrack', () => mainWindow?.webContents.send('media:key', 'next'));
  globalShortcut.register('MediaPreviousTrack', () => mainWindow?.webContents.send('media:key', 'previous'));
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  listenTogether?.leave();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
