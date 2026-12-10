import crypto from 'crypto';
import os from 'os';
import { WebSocketServer, WebSocket } from 'ws';

export const LISTEN_RELAY_API_URL = 'https://aurora.naan.my.id/api/listen';
export const LISTEN_SHARE_BASE_URL = 'https://aurora.naan.my.id/listen';

export type ListenRoomMode = 'internet' | 'lan';

export interface SyncTrackPayload {
  id: string;
  title: string;
  artist: string;
  durationSeconds: number;
  thumbnailURL?: string;
}

export interface SyncPlaybackPayload {
  type: 'sync';
  roomCode?: string;
  track?: SyncTrackPayload;
  positionSeconds: number;
  currentTime: number;
  isPlaying: boolean;
  updatedAtMs: number;
  updatedAt: number;
  serverNowMs?: number;
  clockOffsetMs?: number;
}

export interface ListenTogetherRoomState {
  isActive: boolean;
  isHost: boolean;
  mode: ListenRoomMode;
  roomCode: string;
  hostAddress: string;
  shareUrl?: string;
  hostName?: string;
  peersCount: number;
  clockOffsetMs?: number;
  statusMessage: string;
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

export function extractRoomCode(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/(?:room=|\/listen\/)(AUR-[A-Z0-9]{4,8})/i);
  if (urlMatch?.[1]) return urlMatch[1].toUpperCase();
  const bareMatch = trimmed.match(/\b(AUR-[A-Z0-9]{4,8})\b/i);
  if (bareMatch?.[1]) return bareMatch[1].toUpperCase();
  return null;
}

export function parseAuroraDeepLink(rawUrl: string): { action: 'listen'; roomCode: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!/^aurora-sync:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (host !== 'listen' && !pathname.startsWith('/listen')) return null;
    const roomParam =
      parsed.searchParams.get('room') ||
      parsed.pathname.replace(/^\/listen\/?/i, '').replace(/^\//, '');
    const roomCode = extractRoomCode(roomParam || '');
    if (!roomCode) return null;
    return { action: 'listen', roomCode };
  } catch {
    return null;
  }
}

export function computeNtpOffsetMs(reqStartMs: number, reqEndMs: number, serverNowMs: number): number {
  if (
    !Number.isFinite(reqStartMs) ||
    !Number.isFinite(reqEndMs) ||
    !Number.isFinite(serverNowMs) ||
    reqEndMs < reqStartMs
  ) {
    return 0;
  }
  return Math.round(serverNowMs - (reqStartMs + reqEndMs) / 2);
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
  if (address.startsWith('169.254.')) return 9;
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

interface RelayResponse {
  ok?: boolean;
  error?: string;
  roomCode?: string;
  hostToken?: string;
  serverNowMs?: number;
  state?: {
    roomCode?: string;
    hostName?: string;
    track?: unknown;
    positionSeconds?: number;
    currentTime?: number;
    isPlaying?: boolean;
    updatedAtMs?: number;
    updatedAt?: number;
    peersCount?: number;
  };
}

export class ListenTogetherService {
  private wss: WebSocketServer | null = null;
  private client: WebSocket | null = null;
  private authedPeers = new Set<WebSocket>();
  private joinRateLimiter = new JoinRateLimiter(5, 60_000);
  private lastBroadcastPayload: string | null = null;

  // Internet Relay state
  private hostToken: string | null = null;
  private guestId: string | null = null;
  private relayPollTimer: ReturnType<typeof setInterval> | null = null;
  private relayHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private ntpSamples: number[] = [];
  private clockOffsetMs = 0;
  private lastKnownTrack: SyncTrackPayload | undefined = undefined;
  private lastKnownPositionSec = 0;
  private lastKnownIsPlaying = false;
  private lastKnownPositionAtMs = 0;
  private relayPollInFlight = false;
  private relayFailureCount = 0;
  private sessionGeneration = 0;

  private state: ListenTogetherRoomState = {
    isActive: false,
    isHost: false,
    mode: 'internet',
    roomCode: '',
    hostAddress: '',
    peersCount: 0,
    statusMessage: 'Siap memulai Dengar Bersama lintas Android, iOS & Windows.',
  };

  private onStateChange: (s: ListenTogetherRoomState) => void;
  private onRemoteSync: (payload: SyncPlaybackPayload) => void;

  constructor(
    onStateChange: (s: ListenTogetherRoomState) => void,
    onRemoteSync: (payload: SyncPlaybackPayload) => void
  ) {
    this.onStateChange = onStateChange;
    this.onRemoteSync = onRemoteSync;
  }

  getState(): ListenTogetherRoomState {
    return { ...this.state };
  }

  private emit() {
    this.onStateChange({ ...this.state });
  }

  private localIPv4(): string {
    return selectPreferredLocalIPv4(os.networkInterfaces());
  }

  private recordNtpSample(reqStartMs: number, reqEndMs: number, serverNowMs?: number): number {
    if (!Number.isFinite(Number(serverNowMs))) return this.clockOffsetMs;
    const rtt = reqEndMs - reqStartMs;
    if (rtt > 2500 && this.ntpSamples.length > 0) {
      return this.clockOffsetMs;
    }
    const sample = computeNtpOffsetMs(reqStartMs, reqEndMs, Number(serverNowMs));
    this.ntpSamples = [...this.ntpSamples, sample].slice(-5);
    const sorted = [...this.ntpSamples].sort((a, b) => a - b);
    this.clockOffsetMs = sorted[Math.floor(sorted.length / 2)] ?? sample;
    return this.clockOffsetMs;
  }

  private clearRelayTimers() {
    if (this.relayPollTimer) {
      clearInterval(this.relayPollTimer);
      this.relayPollTimer = null;
    }
    if (this.relayHeartbeatTimer) {
      clearInterval(this.relayHeartbeatTimer);
      this.relayHeartbeatTimer = null;
    }
    this.relayPollInFlight = false;
    this.relayFailureCount = 0;
  }

  private async postRelay(body: Record<string, unknown>): Promise<{ data: RelayResponse; reqStart: number; reqEnd: number }> {
    const reqStart = Date.now();
    const res = await fetch(LISTEN_RELAY_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000),
    });
    const reqEnd = Date.now();
    const data = (await res.json().catch(() => ({}))) as RelayResponse;
    if (!res.ok && data.ok !== true) {
      throw new Error(data.error || `Server relay gagal (HTTP ${res.status})`);
    }
    return { data, reqStart, reqEnd };
  }

  /**
   * Mode 1 (Default): Creates a Cross-OS Internet Listen Together room on `https://aurora.naan.my.id/api/listen`.
   */
  async hostInternetRoom(hostName = 'Aurora Windows'): Promise<ListenTogetherRoomState> {
    this.leave();
    const gen = ++this.sessionGeneration;
    const cleanHostName = String(hostName || 'Aurora Windows').trim().slice(0, 40) || 'Aurora Windows';

    this.state = {
      isActive: false,
      isHost: true,
      mode: 'internet',
      roomCode: '',
      hostAddress: LISTEN_RELAY_API_URL,
      hostName: cleanHostName,
      peersCount: 0,
      statusMessage: 'Membuat ruang Dengar Bersama Lintas OS...',
    };
    this.emit();

    try {
      const { data, reqStart, reqEnd } = await this.postRelay({
        action: 'create',
        hostName: cleanHostName,
      });
      if (gen !== this.sessionGeneration) return this.getState();

      const roomCode = extractRoomCode(String(data.roomCode || data.state?.roomCode || ''));
      if (!data.ok || !roomCode) {
        throw new Error(data.error || 'Gagal mendapatkan kode ruang dari relay.');
      }

      const offset = this.recordNtpSample(reqStart, reqEnd, data.serverNowMs);
      this.hostToken = typeof data.hostToken === 'string' ? data.hostToken : null;
      const shareUrl = `${LISTEN_SHARE_BASE_URL}/${roomCode}`;

      this.state = {
        isActive: true,
        isHost: true,
        mode: 'internet',
        roomCode,
        hostAddress: shareUrl,
        shareUrl,
        hostName: data.state?.hostName || cleanHostName,
        peersCount: Math.max(1, Number(data.state?.peersCount) || 1),
        clockOffsetMs: offset,
        statusMessage: `Ruang Internet aktif! Bagikan kode ${roomCode} ke Android, iOS, atau Windows.`,
      };
      this.emit();

      // Heartbeat every 4s to keep room alive, refresh peersCount, and push live predicted playback position
      this.relayHeartbeatTimer = setInterval(() => {
        if (gen !== this.sessionGeneration || !this.state.isActive || !this.state.isHost) return;
        void this.sendInternetHeartbeat(gen);
      }, 4000);
    } catch (err) {
      if (gen !== this.sessionGeneration) return this.getState();
      this.state = {
        isActive: false,
        isHost: false,
        mode: 'internet',
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage:
          err instanceof Error
            ? `Gagal membuat ruang Internet: ${err.message}`
            : 'Gagal terhubung ke server relay Dengar Bersama.',
      };
      this.emit();
    }

    return this.getState();
  }

  private async sendInternetHeartbeat(gen: number): Promise<void> {
    if (!this.state.isActive || !this.state.isHost || !this.state.roomCode) return;
    try {
      const predictedPos = this.lastKnownIsPlaying
        ? this.lastKnownPositionSec + Math.max(0, (Date.now() - this.lastKnownPositionAtMs) / 1000)
        : this.lastKnownPositionSec;

      const { data, reqStart, reqEnd } = await this.postRelay({
        action: this.lastKnownTrack ? 'sync' : 'heartbeat',
        roomCode: this.state.roomCode,
        hostToken: this.hostToken || undefined,
        track: this.lastKnownTrack,
        positionSeconds: Number.isFinite(predictedPos) ? Math.max(0, predictedPos) : 0,
        isPlaying: this.lastKnownIsPlaying,
        hostName: this.state.hostName,
      });
      if (gen !== this.sessionGeneration || !this.state.isActive) return;

      const offset = this.recordNtpSample(reqStart, reqEnd, data.serverNowMs);
      const nextPeers = Math.max(1, Number(data.state?.peersCount) || this.state.peersCount);
      if (nextPeers !== this.state.peersCount || offset !== this.state.clockOffsetMs) {
        this.state = {
          ...this.state,
          peersCount: nextPeers,
          clockOffsetMs: offset,
          statusMessage: `Host Internet aktif (${nextPeers} pendengar terhubung)`,
        };
        this.emit();
      }
    } catch {
      // Non-fatal transient heartbeat miss
    }
  }

  /**
   * Mode 1 (Default): Joins a Cross-OS Internet Listen Together room by `AUR-XXXX`, share URL, or `aurora-sync://` link.
   */
  async joinInternetRoom(rawRoomInput: string): Promise<ListenTogetherRoomState> {
    this.leave();
    const gen = ++this.sessionGeneration;
    const roomCode = extractRoomCode(rawRoomInput);
    if (!roomCode) {
      this.state = {
        isActive: false,
        isHost: false,
        mode: 'internet',
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage: 'Kode ruang tidak valid. Gunakan format AUR-XXXX atau tautan aurora.naan.my.id/listen/AUR-XXXX.',
      };
      this.emit();
      return this.getState();
    }

    this.guestId = `win_${crypto.randomBytes(6).toString('hex')}`;
    const shareUrl = `${LISTEN_SHARE_BASE_URL}/${roomCode}`;
    this.state = {
      isActive: false,
      isHost: false,
      mode: 'internet',
      roomCode,
      hostAddress: shareUrl,
      shareUrl,
      peersCount: 0,
      statusMessage: `Menghubungkan ke ruang ${roomCode}...`,
    };
    this.emit();

    const ok = await this.pollInternetRoomOnce(roomCode, gen, true);
    if (!ok || gen !== this.sessionGeneration) {
      return this.getState();
    }

    this.relayPollTimer = setInterval(() => {
      if (gen !== this.sessionGeneration || !this.state.isActive || this.state.isHost) return;
      void this.pollInternetRoomOnce(roomCode, gen, false);
    }, 1500);

    return this.getState();
  }

  private async pollInternetRoomOnce(
    roomCode: string,
    gen: number,
    isInitial: boolean
  ): Promise<boolean> {
    if (this.relayPollInFlight) return true;
    this.relayPollInFlight = true;
    try {
      const params = new URLSearchParams({
        room: roomCode,
        guestId: this.guestId || 'win_guest',
      });
      const reqStart = Date.now();
      const res = await fetch(`${LISTEN_RELAY_API_URL}?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      const reqEnd = Date.now();
      if (gen !== this.sessionGeneration) return false;

      if (res.status === 404) {
        this.clearRelayTimers();
        this.state = {
          isActive: false,
          isHost: false,
          mode: 'internet',
          roomCode: '',
          hostAddress: '',
          peersCount: 0,
          statusMessage: `Ruang ${roomCode} tidak ditemukan atau sudah ditutup oleh host.`,
        };
        this.emit();
        return false;
      }

      const data = (await res.json().catch(() => ({}))) as RelayResponse;
      if (!res.ok || !data.ok || !data.state) {
        throw new Error(data.error || `Gagal menyinkronkan ruang (${res.status})`);
      }

      this.relayFailureCount = 0;
      const offset = this.recordNtpSample(reqStart, reqEnd, data.serverNowMs);
      const st = data.state;
      const peersCount = Math.max(1, Number(st.peersCount) || 2);
      const shareUrl = `${LISTEN_SHARE_BASE_URL}/${roomCode}`;
      const hostLabel = st.hostName ? ` • Host: ${st.hostName}` : '';

      const nextStatus = `Terhubung ke ruang ${roomCode}${hostLabel}`;
      if (
        isInitial ||
        !this.state.isActive ||
        this.state.peersCount !== peersCount ||
        this.state.clockOffsetMs !== offset ||
        this.state.hostName !== st.hostName
      ) {
        this.state = {
          isActive: true,
          isHost: false,
          mode: 'internet',
          roomCode,
          hostAddress: shareUrl,
          shareUrl,
          hostName: st.hostName,
          peersCount,
          clockOffsetMs: offset,
          statusMessage: nextStatus,
        };
        this.emit();
      }

      const posRaw = st.positionSeconds ?? st.currentTime;
      const positionSeconds = Number.isFinite(Number(posRaw)) ? Math.max(0, Number(posRaw)) : 0;
      const updRaw = st.updatedAtMs ?? st.updatedAt;
      const updatedAtMs = Number.isFinite(Number(updRaw))
        ? Number(updRaw)
        : Number(data.serverNowMs) || Date.now();

      this.onRemoteSync({
        type: 'sync',
        roomCode,
        track: sanitizeSyncTrack(st.track),
        positionSeconds,
        currentTime: positionSeconds,
        isPlaying: Boolean(st.isPlaying),
        updatedAtMs,
        updatedAt: updatedAtMs,
        serverNowMs: Number.isFinite(Number(data.serverNowMs)) ? Number(data.serverNowMs) : undefined,
        clockOffsetMs: offset,
      });
      return true;
    } catch (err) {
      if (gen !== this.sessionGeneration) return false;
      this.relayFailureCount += 1;
      if (isInitial || this.relayFailureCount >= 6) {
        this.clearRelayTimers();
        this.state = {
          isActive: false,
          isHost: false,
          mode: 'internet',
          roomCode: '',
          hostAddress: '',
          peersCount: 0,
          statusMessage:
            err instanceof Error
              ? `Koneksi ruang terputus: ${err.message}`
              : 'Gagal terhubung ke ruang Internet.',
        };
        this.emit();
        return false;
      }
      return true;
    } finally {
      this.relayPollInFlight = false;
    }
  }

  /**
   * Mode 2: Unified LAN WebSocket Host (`ws://<ip>:41729`) speaking identical JSON across Windows, Android & iOS.
   */
  hostRoom(port = 41729): ListenTogetherRoomState {
    this.leave();
    this.sessionGeneration += 1;
    const code = `AUR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const ip = this.localIPv4();

    try {
      const server = new WebSocketServer({
        port,
        maxPayload: 32 * 1024,
        verifyClient: (info: { origin?: string }) => {
          const origin = info.origin;
          return !origin || origin === 'null' || origin.startsWith('file://');
        },
      });
      this.wss = server;

      server.on('error', (err) => {
        this.state = {
          isActive: false,
          isHost: false,
          mode: 'lan',
          roomCode: '',
          hostAddress: '',
          peersCount: 0,
          statusMessage: `Gagal membuka port host LAN: ${err.message}`,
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
                this.state = {
                  ...this.state,
                  peersCount: 1 + this.authedPeers.size,
                  statusMessage: `Host LAN aktif (${1 + this.authedPeers.size} pendengar terhubung)`,
                };
                this.emit();
                if (this.lastBroadcastPayload && ws.readyState === WebSocket.OPEN) {
                  ws.send(this.lastBroadcastPayload);
                }
              } else {
                const blocked = this.joinRateLimiter.recordFailure(remoteIp);
                ws.close(
                  blocked ? 4029 : 4003,
                  blocked ? 'Terlalu banyak percobaan gagal' : 'Kode ruang salah'
                );
              }
            }
          } catch {
            if (!authenticated) {
              const blocked = this.joinRateLimiter.recordFailure(remoteIp);
              ws.close(
                blocked ? 4029 : 4000,
                blocked ? 'Terlalu banyak percobaan gagal' : 'Invalid JSON'
              );
            } else {
              ws.close(4000, 'Invalid JSON');
            }
          }
        });

        ws.on('close', () => {
          clearTimeout(authTimeout);
          if (this.authedPeers.delete(ws)) {
            this.state = {
              ...this.state,
              peersCount: 1 + this.authedPeers.size,
            };
            this.emit();
          }
        });
      });

      this.state = {
        isActive: true,
        isHost: true,
        mode: 'lan',
        roomCode: code,
        hostAddress: `${ip}:${port}`,
        peersCount: 1,
        statusMessage: 'Host LAN aktif! Bagikan IP & kode ruang ke teman di jaringan Wi-Fi yang sama.',
      };
      this.emit();
    } catch (err) {
      this.state = {
        isActive: false,
        isHost: false,
        mode: 'lan',
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage: err instanceof Error ? err.message : 'Gagal membuat ruang host LAN.',
      };
      this.emit();
    }

    return this.getState();
  }

  /**
   * Mode 2: Unified LAN WebSocket Guest (`ws://<ip>:41729`) accepting both `positionSeconds` & `currentTime`.
   */
  joinRoom(hostAddress: string, roomCode: string): ListenTogetherRoomState {
    this.leave();
    this.sessionGeneration += 1;
    const validAddr = validateHostPort(hostAddress);
    const cleanedCode = extractRoomCode(roomCode);
    if (!validAddr || !cleanedCode) {
      this.state = {
        isActive: false,
        isHost: false,
        mode: 'lan',
        roomCode: '',
        hostAddress: '',
        peersCount: 0,
        statusMessage:
          'Format alamat (contoh 192.168.1.5:41729) atau kode ruang (AUR-XXXX) tidak valid.',
      };
      this.emit();
      return this.getState();
    }

    try {
      const ws = new WebSocket(`ws://${validAddr}`);
      this.client = ws;

      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'join', roomCode: cleanedCode }));
        this.state = {
          isActive: true,
          isHost: false,
          mode: 'lan',
          roomCode: cleanedCode,
          hostAddress: validAddr,
          peersCount: 2,
          clockOffsetMs: 0,
          statusMessage: `Terhubung ke host LAN ${validAddr} (${cleanedCode})`,
        };
        this.emit();
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw)) as Record<string, unknown>;
          if (msg.type === 'sync') {
            const posRaw = msg.positionSeconds ?? msg.currentTime;
            const positionSeconds = Number.isFinite(Number(posRaw))
              ? Math.max(0, Number(posRaw))
              : 0;
            const updRaw = msg.updatedAtMs ?? msg.updatedAt;
            const updatedAtMs = Number.isFinite(Number(updRaw)) ? Number(updRaw) : Date.now();
            this.onRemoteSync({
              type: 'sync',
              roomCode: typeof msg.roomCode === 'string' ? msg.roomCode : cleanedCode,
              track: sanitizeSyncTrack(msg.track),
              positionSeconds,
              currentTime: positionSeconds,
              isPlaying: Boolean(msg.isPlaying),
              updatedAtMs,
              updatedAt: updatedAtMs,
              clockOffsetMs: 0,
            });
          }
        } catch {
          // ignore malformed frames
        }
      });

      ws.on('error', () => {
        this.state = {
          ...this.state,
          statusMessage:
            'Gagal terhubung ke host LAN. Cek IP, kode ruang & pastikan Wi-Fi yang sama.',
        };
        this.emit();
      });

      ws.on('close', () => {
        if (this.client === ws) {
          this.state = {
            ...this.state,
            isActive: false,
            peersCount: 0,
            statusMessage: this.state.statusMessage.startsWith('Gagal')
              ? this.state.statusMessage
              : 'Koneksi ruang LAN berakhir.',
          };
          this.emit();
        }
      });
    } catch {
      this.state = {
        ...this.state,
        statusMessage: 'Alamat host tidak valid.',
      };
      this.emit();
    }

    return this.getState();
  }

  broadcast(track: unknown, positionSeconds: number, isPlaying: boolean): void {
    if (!this.state.isActive || !this.state.isHost) return;
    const cleanTrack = sanitizeSyncTrack(track);
    if (!cleanTrack) return;

    const cleanPos = Number.isFinite(positionSeconds) ? Math.max(0, positionSeconds) : 0;
    const playing = Boolean(isPlaying);
    const now = Date.now();

    this.lastKnownTrack = cleanTrack;
    this.lastKnownPositionSec = cleanPos;
    this.lastKnownIsPlaying = playing;
    this.lastKnownPositionAtMs = now;

    if (this.state.mode === 'internet') {
      const gen = this.sessionGeneration;
      void this.postRelay({
        action: 'sync',
        roomCode: this.state.roomCode,
        hostToken: this.hostToken || undefined,
        track: cleanTrack,
        positionSeconds: cleanPos,
        isPlaying: playing,
        hostName: this.state.hostName,
      })
        .then(({ data, reqStart, reqEnd }) => {
          if (gen !== this.sessionGeneration || !this.state.isActive) return;
          const offset = this.recordNtpSample(reqStart, reqEnd, data.serverNowMs);
          const nextPeers = Math.max(1, Number(data.state?.peersCount) || this.state.peersCount);
          if (nextPeers !== this.state.peersCount || offset !== this.state.clockOffsetMs) {
            this.state = {
              ...this.state,
              peersCount: nextPeers,
              clockOffsetMs: offset,
              statusMessage: `Host Internet aktif (${nextPeers} pendengar terhubung)`,
            };
            this.emit();
          }
        })
        .catch(() => undefined);
      return;
    }

    // Unified LAN WebSocket wire JSON (identical across Windows, Android & iOS, with backward-compat aliases)
    const payload = JSON.stringify({
      type: 'sync',
      roomCode: this.state.roomCode,
      track: cleanTrack,
      positionSeconds: cleanPos,
      currentTime: cleanPos,
      isPlaying: playing,
      updatedAtMs: now,
      updatedAt: now,
    });
    this.lastBroadcastPayload = payload;
    for (const p of this.authedPeers) {
      if (p.readyState === WebSocket.OPEN) p.send(payload);
    }
  }

  leave(): ListenTogetherRoomState {
    const prevMode = this.state.mode;
    const prevRoom = this.state.roomCode;
    const prevHostToken = this.hostToken;
    const prevGuestId = this.guestId;
    const wasActive = this.state.isActive;

    this.sessionGeneration += 1;
    this.clearRelayTimers();
    this.hostToken = null;
    this.guestId = null;
    this.ntpSamples = [];
    this.clockOffsetMs = 0;
    this.lastKnownTrack = undefined;
    this.lastKnownPositionSec = 0;
    this.lastKnownIsPlaying = false;
    this.lastKnownPositionAtMs = 0;
    this.lastBroadcastPayload = null;
    this.joinRateLimiter.reset();

    if (wasActive && prevMode === 'internet' && prevRoom) {
      void this.postRelay({
        action: 'leave',
        roomCode: prevRoom,
        hostToken: prevHostToken || undefined,
        guestId: prevGuestId || undefined,
      }).catch(() => undefined);
    }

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
      mode: 'internet',
      roomCode: '',
      hostAddress: '',
      peersCount: 0,
      statusMessage: 'Siap memulai Dengar Bersama lintas Android, iOS & Windows.',
    };
    this.emit();
    return this.getState();
  }
}
