import fs from 'fs';
import path from 'path';
import { resolveDownloadableMP4Stream } from './streamExtractor';
import { normalizeFragmentedMP4File } from './mp4Normalizer';

export interface OfflineIndexEntry {
  id: string;
  track: any;
  localPath: string;
  fileSizeBytes: number;
  downloadedAt: number;
}

export class OfflineStorageService {
  private dir: string;
  private indexPath: string;
  private records: OfflineIndexEntry[] = [];

  constructor(baseUserData: string) {
    this.dir = path.join(baseUserData, 'offline-audio');
    this.indexPath = path.join(this.dir, 'index.json');
    fs.mkdirSync(this.dir, { recursive: true });
    this.loadIndex();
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
    return this.records;
  }

  getLocalPath(trackId: string): string | null {
    const rec = this.records.find((r) => r.id === trackId);
    if (rec && fs.existsSync(rec.localPath)) return rec.localPath;
    return null;
  }

  async download(track: any, quality: 'high' | 'balanced' | 'dataSaver' = 'high'): Promise<OfflineIndexEntry> {
    const rawId = typeof track?.id === 'string' ? track.id.trim() : '';
    const safeId = rawId.replace(/[^A-Za-z0-9_-]/g, '');
    if (safeId.length < 6 || safeId.length > 32) {
      throw new Error('ID lagu tidak valid untuk unduhan offline.');
    }
    const existing = this.records.find((r) => r.id === rawId);
    if (existing && fs.existsSync(existing.localPath)) return existing;

    const stream = await resolveDownloadableMP4Stream(rawId, quality);
    const res = await fetch(stream.url, {
      headers: { 'User-Agent': stream.userAgent },
    });
    if (!res.ok) throw new Error(`Unduhan gagal (HTTP ${res.status})`);

    const dest = path.join(this.dir, `${safeId}.m4a`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    normalizeFragmentedMP4File(dest);

    const stats = fs.statSync(dest);
    const entry: OfflineIndexEntry = {
      id: track.id,
      track,
      localPath: dest,
      fileSizeBytes: stats.size,
      downloadedAt: Date.now(),
    };
    this.records = [entry, ...this.records.filter((r) => r.id !== track.id)];
    this.saveIndex();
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
    return this.records;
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
