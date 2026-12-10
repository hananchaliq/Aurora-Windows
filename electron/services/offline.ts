import fs from 'fs';
import path from 'path';
import { resolveDownloadableMP4Stream } from './streamExtractor';
import { normalizeFragmentedMP4File } from './mp4Normalizer';

export type OfflineCacheLimitMB = 100 | 250 | 500 | 0;

export interface OfflineIndexEntry {
  id: string;
  track: any;
  localPath: string;
  fileSizeBytes: number;
  downloadedAt: number;
  lastAccessedAt?: number;
}

export interface OfflineStorageStats {
  usedBytes: number;
  trackCount: number;
  maxCacheMB: OfflineCacheLimitMB;
}

const VALID_LIMITS = new Set<number>([0, 100, 250, 500]);
const DEFAULT_MAX_CACHE_MB: OfflineCacheLimitMB = 250;

function normalizeCacheLimitMB(val: unknown): OfflineCacheLimitMB {
  const n = Number(val);
  if (Number.isFinite(n) && VALID_LIMITS.has(n)) {
    return n as OfflineCacheLimitMB;
  }
  return DEFAULT_MAX_CACHE_MB;
}

export class OfflineStorageService {
  private dir: string;
  private indexPath: string;
  private settingsPath: string;
  private records: OfflineIndexEntry[] = [];
  private maxCacheMB: OfflineCacheLimitMB = DEFAULT_MAX_CACHE_MB;
  private lastAccessPersistAt = 0;

  constructor(baseUserData: string) {
    this.dir = path.join(baseUserData, 'offline-audio');
    this.indexPath = path.join(this.dir, 'index.json');
    this.settingsPath = path.join(this.dir, 'settings.json');
    fs.mkdirSync(this.dir, { recursive: true });
    this.loadSettings();
    this.loadIndex();
  }

  private loadSettings() {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const raw = JSON.parse(fs.readFileSync(this.settingsPath, 'utf-8')) as {
          maxCacheMB?: unknown;
        };
        this.maxCacheMB = normalizeCacheLimitMB(raw?.maxCacheMB);
      }
    } catch {
      this.maxCacheMB = DEFAULT_MAX_CACHE_MB;
    }
  }

  private saveSettings() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(
      this.settingsPath,
      JSON.stringify({ maxCacheMB: this.maxCacheMB }, null, 2),
      'utf-8'
    );
  }

  private loadIndex() {
    try {
      if (fs.existsSync(this.indexPath)) {
        const raw = JSON.parse(fs.readFileSync(this.indexPath, 'utf-8'));
        if (Array.isArray(raw)) {
          this.records = raw.filter((r) => r?.localPath && fs.existsSync(r.localPath));
        }
      }
    } catch {
      this.records = [];
    }
  }

  private saveIndex() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.indexPath, JSON.stringify(this.records, null, 2), 'utf-8');
  }

  list(): OfflineIndexEntry[] {
    return [...this.records];
  }

  getStorageStats(): OfflineStorageStats {
    const usedBytes = this.records.reduce(
      (sum, r) => sum + (Number.isFinite(r.fileSizeBytes) && r.fileSizeBytes > 0 ? r.fileSizeBytes : 0),
      0
    );
    return {
      usedBytes,
      trackCount: this.records.length,
      maxCacheMB: this.maxCacheMB,
    };
  }

  setMaxCacheMB(limitMB: number): OfflineStorageStats & {
    prunedCount: number;
    records: OfflineIndexEntry[];
  } {
    this.maxCacheMB = normalizeCacheLimitMB(limitMB);
    this.saveSettings();
    const prunedCount = this.pruneToLimit();
    return {
      ...this.getStorageStats(),
      prunedCount,
      records: this.list(),
    };
  }

  /**
   * LRU eviction when total offline cache bytes exceed `maxCacheMB`.
   * Never evicts `protectedTrackId` (the track that was just downloaded).
   */
  pruneToLimit(protectedTrackId?: string): number {
    if (this.maxCacheMB <= 0) return 0;
    const maxBytes = this.maxCacheMB * 1024 * 1024;
    let totalBytes = this.records.reduce((sum, r) => sum + (Number(r.fileSizeBytes) || 0), 0);
    if (totalBytes <= maxBytes) return 0;

    // Sort candidates oldest-accessed first (LRU)
    const evictOrder = [...this.records]
      .filter((r) => r.id !== protectedTrackId)
      .sort(
        (a, b) =>
          (a.lastAccessedAt ?? a.downloadedAt ?? 0) - (b.lastAccessedAt ?? b.downloadedAt ?? 0)
      );

    const evictedIds = new Set<string>();
    for (const candidate of evictOrder) {
      if (totalBytes <= maxBytes) break;
      if (candidate.localPath && fs.existsSync(candidate.localPath)) {
        try {
          fs.unlinkSync(candidate.localPath);
        } catch {
          // ignore unlink error
        }
      }
      evictedIds.add(candidate.id);
      totalBytes -= Number(candidate.fileSizeBytes) || 0;
    }

    if (evictedIds.size > 0) {
      this.records = this.records.filter((r) => !evictedIds.has(r.id));
      this.saveIndex();
    }
    return evictedIds.size;
  }

  getLocalPath(trackId: string): string | null {
    const idx = this.records.findIndex((r) => r.id === trackId);
    if (idx < 0) return null;
    const rec = this.records[idx];
    if (rec && fs.existsSync(rec.localPath)) {
      const now = Date.now();
      this.records = this.records.map((entry, i) =>
        i === idx ? { ...entry, lastAccessedAt: now } : entry
      );
      if (now - this.lastAccessPersistAt > 15_000) {
        this.lastAccessPersistAt = now;
        this.saveIndex();
      }
      return rec.localPath;
    }
    return null;
  }

  async download(track: any, quality: 'high' | 'balanced' | 'dataSaver' = 'high'): Promise<OfflineIndexEntry> {
    const rawId = typeof track?.id === 'string' ? track.id.trim() : '';
    const safeId = rawId.replace(/[^A-Za-z0-9_-]/g, '');
    if (safeId.length < 6 || safeId.length > 32) {
      throw new Error('ID lagu tidak valid untuk unduhan offline.');
    }
    const existing = this.records.find((r) => r.id === rawId);
    if (existing && fs.existsSync(existing.localPath)) {
      const touched: OfflineIndexEntry = { ...existing, lastAccessedAt: Date.now() };
      this.records = [touched, ...this.records.filter((r) => r.id !== rawId)];
      this.saveIndex();
      return touched;
    }

    const stream = await resolveDownloadableMP4Stream(rawId, quality);
    const res = await fetch(stream.url, {
      headers: { 'User-Agent': stream.userAgent },
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`Unduhan gagal (HTTP ${res.status})`);

    const dest = path.join(this.dir, `${safeId}.m4a`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    normalizeFragmentedMP4File(dest);

    const stats = fs.statSync(dest);
    const now = Date.now();
    const entry: OfflineIndexEntry = {
      id: track.id,
      track,
      localPath: dest,
      fileSizeBytes: stats.size,
      downloadedAt: now,
      lastAccessedAt: now,
    };
    this.records = [entry, ...this.records.filter((r) => r.id !== track.id)];
    this.saveIndex();
    this.pruneToLimit(track.id);
    return entry;
  }

  remove(trackId: string): OfflineIndexEntry[] {
    const existing = this.records.find((r) => r.id === trackId);
    if (existing && fs.existsSync(existing.localPath)) {
      try {
        fs.unlinkSync(existing.localPath);
      } catch {
        // ignore
      }
    }
    this.records = this.records.filter((r) => r.id !== trackId);
    this.saveIndex();
    return this.list();
  }

  clearAll(): OfflineIndexEntry[] {
    for (const r of this.records) {
      if (fs.existsSync(r.localPath)) {
        try {
          fs.unlinkSync(r.localPath);
        } catch {
          // ignore
        }
      }
    }
    this.records = [];
    this.saveIndex();
    return [];
  }
}
