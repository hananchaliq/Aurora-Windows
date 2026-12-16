import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Readable } from 'stream';
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import { YTMusicAuthService } from './services/auth';
import {
  fetchCollectionDetail,
  fetchHistory,
  fetchHomeShelves,
  fetchLibraryCollections,
  fetchLikedSongs,
  fetchNextUpTracks,
  readAuroraSyncVault,
  searchYTMusic,
  setLikeStatus,
  writeAuroraSyncVault,
} from './services/ytmusic';
import { clearStreamCache, clearStreamCacheForVideo, resolveAudioStream } from './services/streamExtractor';
import { fetchLyrics, fetchSponsorBlockSegments, translateLines } from './services/lyrics';
import { fetchSpotifyPreview, matchSpotifySeedsToYTMusic } from './services/spotifyImport';
import {
  clearSpotifyMatchCache,
  resolveSpotifyTrackToYTMusic,
  searchSpotifyCatalog,
} from './services/spotifyCatalog';
import { deflateRawBase64, inflateRawBase64 } from './services/cloudCodec';
import { OfflineStorageService } from './services/offline';
import { ListenTogetherService, parseAuroraDeepLink } from './services/listenTogether';
import { checkForAppUpdate, isTrustedReleaseUrl } from './services/updateChecker';
import {
  exportLivePhotoBundle,
  exportLivePosterMotionMP4,
  exportPosterVideoWithMusic,
  savePosterPNG,
} from './services/posterExport';
import {
  evictExpiredStreamTickets,
  isStreamTicketExpired,
  loadWindowPrefs,
  resolveAllowedCorsOrigin,
  saveWindowPrefs,
} from './services/securityUtils';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let proxyPort = 0;
let isQuitting = false;
let closeToTray = false;
let pendingDeepLinkRoom: string | null = null;
let rendererDeepLinkReady = false;
const proxySecret = crypto.randomBytes(24).toString('hex');

let authService: YTMusicAuthService;
let offlineService: OfflineStorageService;
let listenTogether: ListenTogetherService;

interface ProxyStreamTicket {
  videoId: string;
  url: string;
  userAgent: string;
  mimeType: string;
  createdAt: number;
}
interface CachedRamStream {
  buffer: Buffer;
  mimeType: string;
  createdAt: number;
}
const streamTickets = new Map<string, ProxyStreamTicket>();
const ramStreamCache = new Map<string, CachedRamStream>();
const ramStreamInFlight = new Map<string, AbortController>();
const ramStreamUncacheable = new Set<string>();
const MAX_RAM_STREAM_BYTES = 24 * 1024 * 1024;
const MAX_RAM_STREAM_ENTRIES = 3;
const MAX_CONCURRENT_PREFETCHES = 2;

function purgeTicketResources(ticketId: string): void {
  const inflight = ramStreamInFlight.get(ticketId);
  if (inflight) {
    inflight.abort();
    ramStreamInFlight.delete(ticketId);
  }
  ramStreamCache.delete(ticketId);
  ramStreamUncacheable.delete(ticketId);
}

function prefetchStreamToRam(ticketId: string, ticket: ProxyStreamTicket): void {
  if (
    ramStreamCache.has(ticketId) ||
    ramStreamInFlight.has(ticketId) ||
    ramStreamUncacheable.has(ticketId)
  ) {
    return;
  }
  if (ramStreamInFlight.size >= MAX_CONCURRENT_PREFETCHES) {
    const oldestKey = ramStreamInFlight.keys().next().value;
    if (oldestKey) {
      ramStreamInFlight.get(oldestKey)?.abort();
      ramStreamInFlight.delete(oldestKey);
    }
  }
  const ac = new AbortController();
  const timeout = setTimeout(() => ac.abort(), 25_000);
  ramStreamInFlight.set(ticketId, ac);
  void (async () => {
    try {
      const resp = await fetch(ticket.url, {
        headers: { 'User-Agent': ticket.userAgent },
        signal: ac.signal,
      });
      if (!resp.ok || !resp.body) return;
      const cl = Number(resp.headers.get('content-length') || '0');
      if (cl > MAX_RAM_STREAM_BYTES) {
        ramStreamUncacheable.add(ticketId);
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      const reader = resp.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > MAX_RAM_STREAM_BYTES) {
          ramStreamUncacheable.add(ticketId);
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          return;
        }
        chunks.push(Buffer.from(value));
      }
      if (total > 0 && !ac.signal.aborted && streamTickets.has(ticketId)) {
        ramStreamCache.delete(ticketId);
        ramStreamCache.set(ticketId, {
          buffer: Buffer.concat(chunks, total),
          mimeType: resp.headers.get('content-type') || ticket.mimeType || 'audio/mp4',
          createdAt: Date.now(),
        });
        while (ramStreamCache.size > MAX_RAM_STREAM_ENTRIES) {
          const oldest = ramStreamCache.keys().next().value;
          if (oldest) ramStreamCache.delete(oldest);
          else break;
        }
      }
    } catch {
      // Non-fatal; direct streaming proxy still handles playback
    } finally {
      clearTimeout(timeout);
      ramStreamInFlight.delete(ticketId);
    }
  })();
}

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
  const allowedOrigin = resolveAllowedCorsOrigin(req.headers.origin);
  res.setHeader('Vary', 'Origin');
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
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
        let total = 0;
        try {
          total = fs.statSync(localPath).size;
        } catch {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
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
          res.on('close', () => {
            if (!res.writableEnded) stream.destroy();
          });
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
          res.on('close', () => {
            if (!res.writableEnded) stream.destroy();
          });
          stream.pipe(res);
        }
        return;
      }

      // Proxy remote YouTube audio streams with instant RAM-buffer range seeking (<1ms zero-stutter scrub!)
      if (subPath.startsWith('stream/')) {
        let ticketId = '';
        try {
          ticketId = decodeURIComponent(subPath.slice('stream/'.length));
        } catch {
          res.writeHead(400);
          res.end('Invalid ticket');
          return;
        }
        evictExpiredStreamTickets(streamTickets, purgeTicketResources);
        const ticket = streamTickets.get(ticketId);
        if (!ticket || isStreamTicketExpired(ticket.createdAt)) {
          if (ticket) {
            streamTickets.delete(ticketId);
            purgeTicketResources(ticketId);
          }
          res.writeHead(404);
          res.end('Stream ticket expired');
          return;
        }

        // Fast path: serve directly from RAM buffer for instantaneous zero-stutter scrubbing (LRU touch)
        const cached = ramStreamCache.get(ticketId);
        if (cached && cached.buffer.length > 0) {
          ramStreamCache.delete(ticketId);
          ramStreamCache.set(ticketId, cached);
          const total = cached.buffer.length;
          const range = req.headers.range;
          if (range) {
            const parsed = parseHttpRange(String(range), total);
            if (parsed === 'invalid') {
              res.writeHead(416, { 'Content-Range': `bytes */${total}` });
              res.end();
              return;
            }
            const slice = cached.buffer.subarray(parsed.start, parsed.end + 1);
            res.writeHead(206, {
              'Content-Range': `bytes ${parsed.start}-${parsed.end}/${total}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': slice.length,
              'Content-Type': cached.mimeType,
            });
            if (req.method === 'HEAD') res.end();
            else res.end(slice);
          } else {
            res.writeHead(200, {
              'Content-Length': total,
              'Accept-Ranges': 'bytes',
              'Content-Type': cached.mimeType,
            });
            if (req.method === 'HEAD') res.end();
            else res.end(cached.buffer);
          }
          return;
        }

        // Warm the RAM cache in background on first request so all subsequent seeks are instant
        prefetchStreamToRam(ticketId, ticket);

        const ac = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) ac.abort();
        });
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
          if (upstream.status === 403 || upstream.status === 410) {
            streamTickets.delete(ticketId);
            purgeTicketResources(ticketId);
            clearStreamCacheForVideo(ticket.videoId);
          }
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
          res.on('close', () => {
            if (!res.writableEnded) nodeStream.destroy();
          });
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

  mainWindow.on('focus', () => {
    mainWindow?.webContents.send('window:focusChanged', true);
  });
  mainWindow.on('blur', () => {
    mainWindow?.webContents.send('window:focusChanged', false);
  });
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximizeChanged', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximizeChanged', false);
  });

  mainWindow.on('close', (e) => {
    if (closeToTray && !isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    rendererDeepLinkReady = false;
  });
}

function handleDeepLinkUrl(rawUrl: string): boolean {
  const parsed = parseAuroraDeepLink(rawUrl);
  if (!parsed) return false;
  restoreMainWindow();
  if (mainWindow && rendererDeepLinkReady && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('sync:deepLink', parsed);
  } else {
    pendingDeepLinkRoom = parsed.roomCode;
  }
  return true;
}

function handleDeepLinkFromArgv(argv: string[]): void {
  for (const arg of argv) {
    if (typeof arg === 'string' && /^aurora-sync:\/\//i.test(arg.trim())) {
      if (handleDeepLinkUrl(arg.trim())) break;
    }
  }
}

function restoreMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function setupTray() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  const img = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
  tray = new Tray(img);
  tray.setToolTip(`Aurora Music v${app.getVersion()}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Buka Aurora', click: () => restoreMainWindow() },
      { label: 'Putar / Jeda', click: () => mainWindow?.webContents.send('media:key', 'playPause') },
      { label: 'Lagu Berikutnya', click: () => mainWindow?.webContents.send('media:key', 'next') },
      { label: 'Lagu Sebelumnya', click: () => mainWindow?.webContents.send('media:key', 'previous') },
      { type: 'separator' },
      {
        label: 'Keluar',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('double-click', () => restoreMainWindow());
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
  ipcMain.handle('window:isFocused', () => mainWindow?.isFocused() ?? true);
  ipcMain.handle('window:getVersion', () => app.getVersion());
  ipcMain.handle('window:getCloseToTray', () => closeToTray);
  ipcMain.handle('window:setCloseToTray', (_e, enabled: boolean) => {
    closeToTray = Boolean(enabled);
    saveWindowPrefs(app.getPath('userData'), { closeToTray });
    return closeToTray;
  });

  ipcMain.handle('cloud:pullVault', () => readAuroraSyncVault(authService.getSession()));
  ipcMain.handle('cloud:pushVault', (_e, encodedBlob: string, knownPlaylistId?: string) =>
    writeAuroraSyncVault(
      String(encodedBlob || ''),
      knownPlaylistId ? String(knownPlaylistId) : undefined,
      authService.getSession()
    )
  );
  ipcMain.handle('cloud:deflateRaw', (_e, utf8Text: string) => deflateRawBase64(String(utf8Text || '')));
  ipcMain.handle('cloud:inflateRaw', (_e, b64Text: string) => inflateRawBase64(String(b64Text || '')));

  ipcMain.handle('app:checkUpdate', (_e, force?: boolean) =>
    checkForAppUpdate(app.getVersion(), app.getPath('userData'), Boolean(force))
  );
  ipcMain.handle('app:openExternalRelease', async (_e, rawUrl: string) => {
    const clean = String(rawUrl || '').trim();
    if (!isTrustedReleaseUrl(clean)) {
      return false;
    }
    await shell.openExternal(clean);
    return true;
  });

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
    clearSpotifyMatchCache();
    streamTickets.clear();
    for (const ac of ramStreamInFlight.values()) ac.abort();
    ramStreamInFlight.clear();
    ramStreamCache.clear();
    ramStreamUncacheable.clear();
    return true;
  });

  const isValidVideoId = (raw: unknown): string | null => {
    const clean = String(raw ?? '').trim();
    return /^[A-Za-z0-9_-]{6,20}$/.test(clean) ? clean : null;
  };

  ipcMain.handle('yt:resolveStream', async (_e, videoId: string, quality: any, forceRefresh: boolean) => {
    const cleanId = isValidVideoId(videoId);
    if (!cleanId) throw new Error('ID lagu tidak valid');
    evictExpiredStreamTickets(streamTickets, purgeTicketResources);
    const offlinePath = offlineService.getLocalPath(cleanId);
    if (offlinePath && !forceRefresh) {
      return {
        streamUrl: `http://127.0.0.1:${proxyPort}/proxy/${proxySecret}/offline/${encodeURIComponent(cleanId)}`,
        bitrate: 131000,
        badge: 'OFFLINE M4A',
        isOffline: true,
      };
    }
    const candidate = await resolveAudioStream(
      cleanId,
      quality || 'high',
      Boolean(forceRefresh),
      authService.getSession()
    );
    const ticketId = `${cleanId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    streamTickets.set(ticketId, {
      videoId: cleanId,
      url: candidate.url,
      userAgent: candidate.userAgent,
      mimeType: candidate.mimeType,
      createdAt: Date.now(),
    });
    while (streamTickets.size > 40) {
      const oldest = streamTickets.keys().next().value;
      if (oldest) {
        streamTickets.delete(oldest);
        purgeTicketResources(oldest);
      } else {
        break;
      }
    }
    return {
      streamUrl: `http://127.0.0.1:${proxyPort}/proxy/${proxySecret}/stream/${encodeURIComponent(ticketId)}`,
      durationSeconds: candidate.durationSeconds,
      bitrate: candidate.bitrate,
      badge: candidate.badge,
      isOffline: false,
    };
  });

  ipcMain.handle('lyrics:fetch', (_e, title: string, artist: string, dur: number, videoId?: string) => {
    const cleanVid = videoId ? isValidVideoId(videoId) ?? undefined : undefined;
    return fetchLyrics(
      String(title || ''),
      String(artist || ''),
      Number(dur) || 0,
      cleanVid,
      authService.getSession()
    );
  });
  ipcMain.handle('lyrics:translate', (_e, lines: string[], lang: 'id' | 'en') =>
    translateLines(Array.isArray(lines) ? lines : [], lang === 'en' ? 'en' : 'id')
  );
  ipcMain.handle('lyrics:sponsorBlock', (_e, videoId: string) => {
    const cleanId = isValidVideoId(videoId);
    if (!cleanId) return [];
    return fetchSponsorBlockSegments(cleanId);
  });

  ipcMain.handle('spotify:preview', (_e, url: string) => fetchSpotifyPreview(String(url || '')));
  ipcMain.handle('spotify:match', (_e, seeds: any[]) =>
    matchSpotifySeedsToYTMusic(Array.isArray(seeds) ? seeds : [], authService.getSession())
  );
  ipcMain.handle('spotify:search', (_e, query: string) => searchSpotifyCatalog(String(query || '')));
  ipcMain.handle('spotify:resolveTrack', (_e, track: any) =>
    resolveSpotifyTrackToYTMusic(
      {
        id: typeof track?.id === 'string' ? track.id : undefined,
        spotifyId: typeof track?.spotifyId === 'string' ? track.spotifyId : undefined,
        title: String(track?.title || ''),
        artist: String(track?.artist || ''),
        album: typeof track?.album === 'string' ? track.album : undefined,
        durationSeconds: Number(track?.durationSeconds) || 0,
        thumbnailURL: typeof track?.thumbnailURL === 'string' ? track.thumbnailURL : undefined,
        isExplicit: Boolean(track?.isExplicit),
      },
      authService.getSession()
    )
  );

  ipcMain.handle('offline:list', () => offlineService.list());
  ipcMain.handle('offline:storageStats', () => offlineService.getStorageStats());
  ipcMain.handle('offline:setCacheLimit', (_e, limitMB: number) =>
    offlineService.setMaxCacheMB(Number(limitMB))
  );
  ipcMain.handle('offline:download', (_e, track: any, quality: any) => {
    if (!track || typeof track !== 'object' || !isValidVideoId(track.id)) {
      throw new Error('Metadata lagu offline tidak valid');
    }
    return offlineService.download(track, quality || 'high');
  });
  ipcMain.handle('offline:remove', (_e, trackId: string) => offlineService.remove(String(trackId || '')));
  ipcMain.handle('offline:clearAll', () => offlineService.clearAll());

  ipcMain.handle('sync:state', () => listenTogether.getState());
  ipcMain.handle('sync:host', () => listenTogether.hostRoom());
  ipcMain.handle('sync:join', (_e, addr: string, code: string) =>
    listenTogether.joinRoom(String(addr || ''), String(code || ''))
  );
  ipcMain.handle('sync:hostInternet', (_e, hostName?: string) =>
    listenTogether.hostInternetRoom(hostName ? String(hostName) : undefined)
  );
  ipcMain.handle('sync:joinInternet', (_e, roomCodeOrUrl: string) =>
    listenTogether.joinInternetRoom(String(roomCodeOrUrl || ''))
  );
  ipcMain.handle('sync:leave', () => listenTogether.leave());
  ipcMain.handle('sync:consumePendingDeepLink', () => {
    rendererDeepLinkReady = true;
    if (!pendingDeepLinkRoom) return null;
    const roomCode = pendingDeepLinkRoom;
    pendingDeepLinkRoom = null;
    return { action: 'listen' as const, roomCode };
  });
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
      aspect: params?.aspect === '4x5' ? '4x5' : params?.aspect === '1x1' ? '1x1' : '9x16',
      offlineAudioPath: offlineService.getLocalPath(String(params?.trackId || '')),
    })
  );
  ipcMain.handle('poster:exportLiveMotionMP4', (_e, params: any) =>
    exportLivePosterMotionMP4({
      frames: Array.isArray(params?.frames) ? params.frames : [],
      fps: Number(params?.fps) || 24,
      trackId: params?.trackId,
      trackTitle: params?.trackTitle,
      clipStartSeconds: params?.clipStartSeconds,
      offlineAudioPath: params?.trackId
        ? offlineService.getLocalPath(String(params.trackId))
        : null,
    })
  );
  ipcMain.handle('poster:exportLivePhotoBundle', (_e, params: any) =>
    exportLivePhotoBundle({
      frames: Array.isArray(params?.frames) ? params.frames : [],
      keyFrameDataUrl: typeof params?.keyFrameDataUrl === 'string' ? params.keyFrameDataUrl : undefined,
      fps: Number(params?.fps) || 24,
      trackId: params?.trackId,
      trackTitle: params?.trackTitle,
      clipStartSeconds: params?.clipStartSeconds,
      offlineAudioPath: params?.trackId
        ? offlineService.getLocalPath(String(params.trackId))
        : null,
    })
  );
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  // Register custom deep-link protocol `aurora-sync://listen?room=AUR-XXXX`
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('aurora-sync', process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient('aurora-sync');
  }

  app.on('second-instance', (_event, commandLine) => {
    restoreMainWindow();
    handleDeepLinkFromArgv(commandLine);
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLinkUrl(url);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.whenReady().then(async () => {
    const userDataDir = app.getPath('userData');
    closeToTray = loadWindowPrefs(userDataDir).closeToTray;
    authService = new YTMusicAuthService(userDataDir);
    offlineService = new OfflineStorageService(userDataDir);
    listenTogether = new ListenTogetherService(
      (state) => mainWindow?.webContents.send('sync:stateChanged', state),
      (payload) => mainWindow?.webContents.send('sync:remotePlayback', payload)
    );
    proxyPort = await startLocalAudioProxy();
    registerIPC();
    handleDeepLinkFromArgv(process.argv);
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
}
