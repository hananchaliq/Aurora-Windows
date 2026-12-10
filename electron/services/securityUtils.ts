import fs from 'fs';
import path from 'path';

export const STREAM_TICKET_TTL_MS = 3.5 * 60 * 60 * 1000; // 3.5 hours

export interface WindowPrefs {
  closeToTray: boolean;
}

const DEFAULT_WINDOW_PREFS: WindowPrefs = {
  closeToTray: false,
};

const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(?::(\d{1,5}))?$/i;

/**
 * Returns the exact origin to reflect in `Access-Control-Allow-Origin`, or `null` when
 * the request origin must not receive a CORS allow header.
 * Never returns `*`.
 */
export function resolveAllowedCorsOrigin(origin?: string): string | null {
  if (!origin || typeof origin !== 'string') return null;
  const trimmed = origin.trim();
  if (!trimmed) return null;

  // Packaged Electron `file://` renderer pages send serialized opaque origin `"null"`
  // (or `file://...`) on cross-origin `<audio crossOrigin="anonymous">` requests.
  if (trimmed === 'null') return 'null';
  if (trimmed.startsWith('file://')) return trimmed;

  const localMatch = LOCALHOST_ORIGIN_RE.exec(trimmed);
  if (localMatch) {
    if (localMatch[2]) {
      const port = Number(localMatch[2]);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    }
    return trimmed;
  }

  return null;
}

export function isStreamTicketExpired(
  createdAt: number,
  now = Date.now(),
  ttlMs = STREAM_TICKET_TTL_MS
): boolean {
  return !Number.isFinite(createdAt) || now - createdAt > ttlMs;
}

export function evictExpiredStreamTickets<T extends { createdAt: number }>(
  tickets: Map<string, T>,
  onEvict?: (ticketId: string) => void,
  now = Date.now(),
  ttlMs = STREAM_TICKET_TTL_MS
): string[] {
  const evicted: string[] = [];
  for (const [ticketId, ticket] of tickets.entries()) {
    if (isStreamTicketExpired(ticket.createdAt, now, ttlMs)) {
      tickets.delete(ticketId);
      onEvict?.(ticketId);
      evicted.push(ticketId);
    }
  }
  return evicted;
}

export function loadWindowPrefs(userDataDir: string): WindowPrefs {
  try {
    const filePath = path.join(userDataDir, 'window-prefs.json');
    if (!fs.existsSync(filePath)) return { ...DEFAULT_WINDOW_PREFS };
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<WindowPrefs>;
    return {
      closeToTray: Boolean(parsed?.closeToTray),
    };
  } catch {
    return { ...DEFAULT_WINDOW_PREFS };
  }
}

export function saveWindowPrefs(userDataDir: string, prefs: WindowPrefs): void {
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    const filePath = path.join(userDataDir, 'window-prefs.json');
    const clean: WindowPrefs = { closeToTray: Boolean(prefs.closeToTray) };
    fs.writeFileSync(filePath, JSON.stringify(clean, null, 2), 'utf-8');
  } catch {
    // Non-fatal persistence failure
  }
}
