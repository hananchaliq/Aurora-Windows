import fs from 'fs';
import path from 'path';

export interface AppUpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  changelog: string;
  downloadUrl: string;
  checkedAt: number;
}

interface PersistedUpdateCache {
  lastCheckedAt: number;
  result: AppUpdateCheckResult;
}

const RELEASES_API_URL = 'https://aurora.naan.my.id/api/releases';
const FALLBACK_DOWNLOAD_URL = 'https://aurora.naan.my.id/';
const UPDATE_CHECK_THROTTLE_MS = 24 * 60 * 60 * 1000; // 24 hours

function parseSemverParts(raw: string): [number, number, number] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0] || '';
  const parts = cleaned.split('.').map((p) => {
    const n = parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Compares two SemVer strings (`a` vs `b`).
 * Returns `1` if `a > b`, `-1` if `a < b`, `0` if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function isNewerVersion(remoteVersion: string, currentVersion: string): boolean {
  if (!remoteVersion || !currentVersion) return false;
  return compareSemver(remoteVersion, currentVersion) > 0;
}

/**
 * Strictly allows ONLY HTTPS URLs on the exact `aurora.naan.my.id` origin
 * or `/hananchaliq/Aurora-Windows/` on `github.com` (no non-default ports or embedded credentials).
 */
export function isTrustedReleaseUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port) return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'aurora.naan.my.id') return true;
    if (host === 'github.com' && parsed.pathname.startsWith('/hananchaliq/Aurora-Windows/')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function readUpdateCache(userDataDir: string): PersistedUpdateCache | null {
  try {
    const filePath = path.join(userDataDir, 'update-check-cache.json');
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<PersistedUpdateCache>;
    if (
      typeof parsed?.lastCheckedAt === 'number' &&
      parsed.result &&
      typeof parsed.result.latestVersion === 'string'
    ) {
      return parsed as PersistedUpdateCache;
    }
    return null;
  } catch {
    return null;
  }
}

function writeUpdateCache(userDataDir: string, cache: PersistedUpdateCache): void {
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    const filePath = path.join(userDataDir, 'update-check-cache.json');
    fs.writeFileSync(filePath, JSON.stringify(cache, null, 2), 'utf-8');
  } catch {
    // Non-fatal cache write failure
  }
}

export async function checkForAppUpdate(
  currentVersion: string,
  userDataDir: string,
  force = false
): Promise<AppUpdateCheckResult> {
  const now = Date.now();
  if (!force) {
    const cached = readUpdateCache(userDataDir);
    if (
      cached &&
      now - cached.lastCheckedAt < UPDATE_CHECK_THROTTLE_MS &&
      cached.result.currentVersion === currentVersion
    ) {
      return {
        ...cached.result,
        hasUpdate: isNewerVersion(cached.result.latestVersion, currentVersion),
      };
    }
  }

  const fallbackResult: AppUpdateCheckResult = {
    hasUpdate: false,
    currentVersion,
    latestVersion: currentVersion,
    changelog: '',
    downloadUrl: FALLBACK_DOWNLOAD_URL,
    checkedAt: now,
  };

  try {
    const res = await fetch(RELEASES_API_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': `AuroraMusic/${currentVersion} (Windows)`,
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return fallbackResult;

    const json = (await res.json()) as {
      platforms?: {
        windows?: {
          version?: string;
          downloadUrl?: string;
          url?: string;
          changelog?: string;
          notes?: string;
        };
      };
      windows?: {
        version?: string;
        downloadUrl?: string;
        url?: string;
        changelog?: string;
        notes?: string;
      };
    };

    const win = json?.platforms?.windows || json?.windows;
    const remoteVersion = typeof win?.version === 'string' ? win.version.trim().replace(/^v/i, '') : '';
    if (!remoteVersion) {
      writeUpdateCache(userDataDir, { lastCheckedAt: now, result: fallbackResult });
      return fallbackResult;
    }

    const rawUrl = String(win?.downloadUrl || win?.url || '').trim();
    const safeUrl = isTrustedReleaseUrl(rawUrl) ? rawUrl : FALLBACK_DOWNLOAD_URL;
    const changelog = String(win?.changelog || win?.notes || '').trim().slice(0, 600);

    const result: AppUpdateCheckResult = {
      hasUpdate: isNewerVersion(remoteVersion, currentVersion),
      currentVersion,
      latestVersion: remoteVersion,
      changelog,
      downloadUrl: safeUrl,
      checkedAt: now,
    };

    writeUpdateCache(userDataDir, { lastCheckedAt: now, result });
    return result;
  } catch {
    return fallbackResult;
  }
}
