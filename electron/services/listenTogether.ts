import os from 'os';
import { WebSocketServer, WebSocket } from 'ws';

export interface SyncTrackPayload {
  id: string;
  title: string;
  artist: string;
  durationSeconds: number;
  thumbnailURL?: string;
}

export interface SyncPlaybackPayload {
  type: 'sync';
  track?: SyncTrackPayload;
  currentTime: number;
  isPlaying: boolean;
  updatedAt: number;
}

function sanitizeSyncTrack(raw: unknown): SyncTrackPayload | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : '';
  const artist = typeof obj.artist === 'string' ? obj.artist.trim().slice(0, 120) : '';
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id) || !title) return undefined;
  const durationSeconds = Number.isFinite(Number(obj.durationSeconds))
    ? Math.max(0, Math.min(10800, Number(obj.durationSeconds)))
    : 0;
  const rawThumb = typeof obj.thumbnailURL === 'string' ? obj.thumbnailURL : undefined;
  const thumbnailURL = rawThumb && rawThumb.startsWith('https://') ? rawThumb : undefined;
  return { id, title, artist: artist || 'YouTube Music', durationSeconds, thumbnailURL };
}

function validateHostPort(input: string): string | null {
  const cleaned = input.trim().replace(/^ws:\/\//i, '');
  if (!/^[a-zA-Z0-9.-]+:\d{2,5}$/.test(cleaned)) return null;
  const port = Number(cleaned.split(':')[1]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return cleaned;
}

const VIRTUAL_ADAPTER_RE =
  /(vethernet|wsl|hyper-v|docker|virtualbox|vbox|vmware|zerotier|tailscale|vpn|loopback)/i;

function scoreLanAddress(address: string): number {
  if (address.startsWith('192.168.')) return 1;
  if (address.startsWith('10.')) return 2;
  const m172 = /^172\.(\d+)\./.exec(address);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return 3;
  }
  if (address.startsWith('169.254.')) return 9; // APIPA link-local
  return 4;
}

export function selectPreferredLocalIPv4(
  nets: NodeJS.Dict<os.NetworkInterfaceInfo[]>
): string {
  const physicalCandidates: Array<{ address: string; score: number }> = [];
  const fallbackCandidates: Array<{ address: string; score: number }> = [];

  for (const [ifaceName, entries] of Object.entries(nets)) {
    const isVirtual = VIRTUAL_ADAPTER_RE.test(ifaceName);
    for (const info of entries || []) {
      const isIPv4 = info.family === 'IPv4' || (info.family as unknown) === 4;
      if (!isIPv4 || info.internal || !info.address) continue;
      const candidate = { address: info.address, score: scoreLanAddress(info.address) };
      if (isVirtual) {
        fallbackCandidates.push(candidate);
      } else {
        physicalCandidates.push(candidate);
      }
    }
  }

  physicalCandidates.sort((a, b) => a.score - b.score);
  if (physicalCandidates.length > 0) return physicalCandidates[0].address;

  fallbackCandidates.sort((a, b) => a.score - b.score);
  if (fallbackCandidates.length > 0) return fallbackCandidates[0].address;

  return '127.0.0.1';
}

export class JoinRateLimiter {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly failures = new Map<string, number[]>();

  constructor(maxAttempts = 5, windowMs = 60_000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  private pruneIp(ip: string, now: number): number[] {
    const cutoff = now - this.windowMs;
    const recent = (this.failures.get(ip) || []).filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.failures.delete(ip);
    } else {
      this.failures.set(ip, recent);
    }
    return recent;
  }

  isBlocked(ip: string, now = Date.now()): boolean {
    return this.pruneIp(ip, now).length >= this.maxAttempts;
  }

  recordFailure(ip: string, now = Date.now()): boolean {
    const recent = this.pruneIp(ip, now);
    const updated = [...recent, now];
    this.failures.set(ip, updated);
    if (this.failures.size > 256) {
      const oldestKey = this.failures.keys().next().value;
      if (oldestKey && oldestKey !== ip) this.failures.delete(oldestKey);
    }
    return updated.length >= this.maxAttempts;
  }

  clearIp(ip: string): void {
    this.failures.delete(ip);
  }

  reset(): void {
    this.failures.clear();
  }
}

export class ListenTogetherService {
  private wss: WebSocketServer | null = null;
  private client: WebSocket | null = null;
  private authedPeers = new Set<WebSocket>();
  private joinRateLimiter = new JoinRateLimiter(5, 60_000);
  private lastBroadcastPayload: string | null = null;
  private state = {
    isActive: false,
    isHost: false,
    roomCode: '',
    hostAddress: '',
    peersCount: 0,
    statusMessage: 'Belum terhubung ke ruang Dengar Bersama',
  };
  private onStateChange: (s: typeof this.state) => void;
  private onRemoteSync: (payload: SyncPlaybackPayload) => void;

  constructor(
    onStateChange: (s: typeof ListenTogetherService.prototype.state) => void,
    onRemoteSync: (payload: SyncPlaybackPayload) => void
  ) {
    this.onStateChange = onStateChange;
    this.onRemoteSync = onRemoteSync;
  }

  getState() {
    return this.state;
  }

  private emit() {
    this.onStateChange({ ...this.state });
  }

  private localIPv4(): string {
    return selectPreferredLocalIPv4(os.networkInterfaces());
  }

  hostRoom(port = 41729) {
    this.leave();
    const code = `AUR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const ip = this.localIPv4();

    try {
      const server = new WebSocketServer({
        port,
        maxPayload: 32 * 1024,
        verifyClient: (info: { origin?: string }) => {
          // Reject browser cross-site WebSocket hijacking attempts
          const origin = info.origin;
          return !origin || origin === 'null' || origin.startsWith('file://');
        },
      });
      this.wss = server;

      server.on('error', (err) => {
        this.state = {
          isActive: false,
          isHost: false,
          roomCode: '',
          hostAddress: '',
          peersCount: 0,
          statusMessage: `Gagal membuka port host: ${err.message}`,
        };
        this.emit();
      });

      server.on('connection', (ws, req) => {
        const remoteIp = req?.socket?.remoteAddress || 'unknown';
        if (this.joinRateLimiter.isBlocked(remoteIp)) {
          ws.close(4029, 'Terlalu banyak percobaan gagal');
          return;
        }

        let authenticated = false;
        const authTimeout = setTimeout(() => {
          if (!authenticated) ws.close(4001, 'Auth timeout');
        }, 5000);

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(String(raw)) as Record<string, unknown>;
            if (!authenticated) {
              if (this.joinRateLimiter.isBlocked(remoteIp)) {
                ws.close(4029, 'Terlalu banyak percobaan gagal');
                return;
              }
              if (
                msg.type === 'join' &&
                typeof msg.roomCode === 'string' &&
                msg.roomCode.trim().toUpperCase() === this.state.roomCode
              ) {
                authenticated = true;
                this.joinRateLimiter.clearIp(remoteIp);
                clearTimeout(authTimeout);
                this.authedPeers.add(ws);
                this.state.peersCount = 1 + this.authedPeers.size;
                this.state.statusMessage = `Host aktif (${this.state.peersCount} pendengar terhubung)`;
                this.emit();
                if (this.lastBroadcastPayload && ws.readyState === WebSocket.OPEN) {
                  ws.send(this.lastBroadcastPayload);
                }
              } else {
                const blocked = this.joinRateLimiter.recordFailure(remoteIp);
                ws.close(blocked ? 4029 : 4003, blocked ? 'Terlalu banyak percobaan gagal' : 'Kode ruang salah');
              }
            }
          } catch {
            if (!authenticated) {
              const blocked = this.joinRateLimiter.recordFailure(remoteIp);
              ws.close(blocked ? 4029 : 4000, blocked ? 'Terlalu banyak percobaan gagal' : 'Invalid JSON');
            } else {
              ws.close(4000, 'Invalid JSON');
            }
          }
        });

        ws.on('close', () => {
          clearTimeout(authTimeout);
          if (this.authedPeers.delete(ws)) {
            this.state.peersCount = 1 + this.authedPeers.size;
            this.emit();
          }
        });
      });

      this.state = {
        isActive: true,
        isHost: true,
        roomCode: code,
        hostAddress: `${ip}:${port}`,
        peersCount: 1,
        statusMessage: 'Host aktif! Bagikan IP & kode ruang ke teman di jaringan Wi-Fi yang sama.',
      };
      this.emit();
    } catch (err) {
      this.state = {
        isActive: false,
        isHost: false,
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage: err instanceof Error ? err.message : 'Gagal membuat ruang host.',
      };
      this.emit();
    }

    return this.state;
  }

  joinRoom(hostAddress: string, roomCode: string) {
    this.leave();
    const validAddr = validateHostPort(hostAddress);
    const cleanedCode = String(roomCode || '').trim().toUpperCase();
    if (!validAddr || !/^AUR-[A-Z0-9]{4}$/.test(cleanedCode)) {
      this.state = {
        isActive: false,
        isHost: false,
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage: 'Format alamat (contoh 192.168.1.5:41729) atau kode ruang (AUR-XXXX) tidak valid.',
      };
      this.emit();
      return this.state;
    }

    try {
      const ws = new WebSocket(`ws://${validAddr}`);
      this.client = ws;

      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'join', roomCode: cleanedCode }));
        this.state = {
          isActive: true,
          isHost: false,
          roomCode: cleanedCode,
          hostAddress: validAddr,
          peersCount: 2,
          statusMessage: `Terhubung ke host ${validAddr} (${cleanedCode})`,
        };
        this.emit();
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw)) as Record<string, unknown>;
          if (msg.type === 'sync') {
            const currentTime = Number.isFinite(Number(msg.currentTime))
              ? Math.max(0, Number(msg.currentTime))
              : 0;
            this.onRemoteSync({
              type: 'sync',
              track: sanitizeSyncTrack(msg.track),
              currentTime,
              isPlaying: Boolean(msg.isPlaying),
              updatedAt: Number.isFinite(Number(msg.updatedAt)) ? Number(msg.updatedAt) : Date.now(),
            });
          }
        } catch {
          // ignore malformed frames
        }
      });

      ws.on('error', () => {
        this.state.statusMessage = 'Gagal terhubung ke host. Cek IP, kode ruang & Wi-Fi lokal yang sama.';
        this.emit();
      });

      ws.on('close', () => {
        if (this.client === ws) {
          this.state.isActive = false;
          this.state.peersCount = 0;
          if (!this.state.statusMessage.startsWith('Gagal')) {
            this.state.statusMessage = 'Koneksi ruang berakhir.';
          }
          this.emit();
        }
      });
    } catch {
      this.state.statusMessage = 'Alamat host tidak valid.';
      this.emit();
    }

    return this.state;
  }

  broadcast(track: unknown, currentTime: number, isPlaying: boolean) {
    if (!this.state.isActive || !this.state.isHost) return;
    const cleanTrack = sanitizeSyncTrack(track);
    if (!cleanTrack) return;
    const payload = JSON.stringify({
      type: 'sync',
      track: cleanTrack,
      currentTime: Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0,
      isPlaying: Boolean(isPlaying),
      updatedAt: Date.now(),
    });
    this.lastBroadcastPayload = payload;
    for (const p of this.authedPeers) {
      if (p.readyState === WebSocket.OPEN) p.send(payload);
    }
  }

  leave() {
    this.lastBroadcastPayload = null;
    this.joinRateLimiter.reset();
    for (const p of this.authedPeers) {
      try {
        p.close();
      } catch {
        // ignore
      }
    }
    this.authedPeers.clear();
    if (this.wss) {
      try {
        this.wss.close();
      } catch {
        // ignore
      }
      this.wss = null;
    }
    if (this.client) {
      try {
        this.client.close();
      } catch {
        // ignore
      }
      this.client = null;
    }
    this.state = {
      isActive: false,
      isHost: false,
      roomCode: '',
      hostAddress: '',
      peersCount: 0,
      statusMessage: 'Belum terhubung ke ruang Dengar Bersama',
    };
    this.emit();
    return this.state;
  }
}
