import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { dialog } from 'electron';
import { resolveDownloadableMP4Stream } from './streamExtractor';
import { normalizeFragmentedMP4File } from './mp4Normalizer';

const execFileAsync = promisify(execFile);

function findFfmpegPath(): string {
  const candidates = [
    'F:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'ffmpeg',
  ];
  for (const c of candidates) {
    if (c === 'ffmpeg' || fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

function validatePngDataUrl(dataUrl: unknown): Buffer {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('Data poster PNG tidak valid.');
  }
  const base64 = dataUrl.slice('data:image/png;base64,'.length);
  const buf = Buffer.from(base64, 'base64');
  if (buf.length < 16 || buf.length > 25 * 1024 * 1024) {
    throw new Error('Ukuran gambar poster PNG di luar batas wajar.');
  }
  return buf;
}

export async function savePosterPNG(
  pngDataUrl: string,
  defaultFilename: string
): Promise<{ saved: boolean; filePath?: string; error?: string }> {
  try {
    const pngBuffer = validatePngDataUrl(pngDataUrl);
    const cleaned = String(defaultFilename || 'Aurora_Poster')
      .replace(/\.png$/i, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .slice(0, 48) || 'Aurora_Poster';

    const res = await dialog.showSaveDialog({
      title: 'Simpan Poster HD Aurora',
      defaultPath: `${cleaned}.png`,
      filters: [{ name: 'PNG Image', extensions: ['png'] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, pngBuffer);
    return { saved: true, filePath: res.filePath };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan poster PNG.',
    };
  }
}

export async function exportPosterVideoWithMusic(params: {
  pngDataUrl: string;
  trackId: string;
  trackTitle: string;
  clipStartSeconds: number;
  clipDurationSeconds: number;
  aspect?: '9x16' | '4x5' | '1x1';
  offlineAudioPath?: string | null;
}): Promise<{ saved: boolean; filePath?: string; error?: string }> {
  let tmpDir = '';
  try {
    const pngBuffer = validatePngDataUrl(params.pngDataUrl);
    const trackId = String(params.trackId || '').trim();
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(trackId)) {
      return { saved: false, error: 'ID lagu tidak valid untuk ekspor video.' };
    }

    const safeName =
      String(params.trackTitle || 'Aurora_Poster')
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .slice(0, 28) || 'Aurora_Poster';

    const saveRes = await dialog.showSaveDialog({
      title: 'Simpan Video Poster + Musik (MP4)',
      defaultPath: `Aurora_${safeName}.mp4`,
      filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) return { saved: false };

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-poster-'));
    const imgPath = path.join(tmpDir, 'poster.png');
    const tmpAudioPath = path.join(tmpDir, 'audio.m4a');
    fs.writeFileSync(imgPath, pngBuffer);

    let audioSource =
      params.offlineAudioPath && fs.existsSync(params.offlineAudioPath)
        ? params.offlineAudioPath
        : '';

    if (!audioSource) {
      const stream = await resolveDownloadableMP4Stream(trackId, 'high');
      const audioResp = await fetch(stream.url, { headers: { 'User-Agent': stream.userAgent } });
      if (!audioResp.ok) throw new Error('Gagal mengunduh potongan audio untuk video.');
      fs.writeFileSync(tmpAudioPath, Buffer.from(await audioResp.arrayBuffer()));
      normalizeFragmentedMP4File(tmpAudioPath);
      audioSource = tmpAudioPath;
    }

    const rawDur = Number(params.clipDurationSeconds);
    const dur = Number.isFinite(rawDur) ? Math.max(6, Math.min(15, Math.round(rawDur))) : 12;
    const rawStart = Number(params.clipStartSeconds);
    const start = Number.isFinite(rawStart) ? Math.max(0, Math.min(3600, rawStart)) : 0;
    const fadeOutStart = Math.max(0, dur - 0.8);
    const targetSize =
      params.aspect === '1x1' ? '1080x1080' : params.aspect === '4x5' ? '1080x1350' : '1080x1920';
    const ffmpeg = findFfmpegPath();

    // Single still image -> zoompan produces exactly dur * 30 frames (NO -loop 1 multiplier bug!)
    const totalFrames = Math.round(dur * 30);
    const vf = `scale=trunc(iw/2)*2:trunc(ih/2)*2,zoompan=z='1+0.04*sin(PI*on/${totalFrames})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${targetSize}:fps=30,format=yuv420p`;
    const af = `afade=t=in:st=0:d=0.45,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.75`;

    await execFileAsync(
      ffmpeg,
      [
        '-y',
        '-i', imgPath,
        '-ss', String(start),
        '-t', String(dur),
        '-i', audioSource,
        '-vf', vf,
        '-af', af,
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '20',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        '-movflags', '+faststart',
        saveRes.filePath,
      ],
      { timeout: 120_000 }
    );

    return { saved: true, filePath: saveRes.filePath };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'Gagal mengekspor video MP4.',
    };
  } finally {
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  }
}

function validateFrameDataUrl(dataUrl: unknown): Buffer {
  if (typeof dataUrl !== 'string') throw new Error('Frame Live Photo tidak valid.');
  const prefix = dataUrl.startsWith('data:image/jpeg;base64,')
    ? 'data:image/jpeg;base64,'
    : dataUrl.startsWith('data:image/png;base64,')
      ? 'data:image/png;base64,'
      : '';
  if (!prefix) throw new Error('Format frame Live Photo harus JPEG atau PNG.');
  const buf = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  if (buf.length < 16 || buf.length > 12 * 1024 * 1024) {
    throw new Error('Ukuran frame Live Photo di luar batas.');
  }
  return buf;
}

/**
 * Exports a genuine 30fps animated Live Photo Motion MP4 rendered from live 3D Depth Collage frames
 * (cards gently floating behind the AI foreground cutout + twinkling specular corner glints + optional music clip).
 */
export async function exportLivePosterMotionMP4(params: {
  frames: string[];
  fps?: number;
  trackId?: string;
  trackTitle: string;
  clipStartSeconds?: number;
  offlineAudioPath?: string | null;
}): Promise<{ saved: boolean; filePath?: string; error?: string }> {
  let tmpDir = '';
  try {
    if (!Array.isArray(params.frames) || params.frames.length < 10 || params.frames.length > 240) {
      return { saved: false, error: 'Jumlah frame animasi Live Photo tidak valid.' };
    }
    const fps = Math.max(15, Math.min(30, Math.round(Number(params.fps) || 24)));
    const safeName =
      String(params.trackTitle || 'Aurora_LivePhoto')
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .slice(0, 28) || 'Aurora_LivePhoto';

    const saveRes = await dialog.showSaveDialog({
      title: 'Simpan Live Photo Motion (MP4)',
      defaultPath: `Aurora_Live_${safeName}.mp4`,
      filters: [{ name: 'MP4 Live Motion Video', extensions: ['mp4'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) return { saved: false };

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-live-poster-'));
    const isJpeg = params.frames[0].startsWith('data:image/jpeg;base64,');
    const ext = isJpeg ? 'jpg' : 'png';
    for (let i = 0; i < params.frames.length; i++) {
      const buf = validateFrameDataUrl(params.frames[i]);
      const frameFile = path.join(tmpDir, `frame_${String(i + 1).padStart(4, '0')}.${ext}`);
      fs.writeFileSync(frameFile, buf);
    }

    const durSec = params.frames.length / fps;
    let audioSource =
      params.offlineAudioPath && fs.existsSync(params.offlineAudioPath)
        ? params.offlineAudioPath
        : '';

    const trackId = String(params.trackId || '').trim();
    if (!audioSource && /^[A-Za-z0-9_-]{6,20}$/.test(trackId)) {
      try {
        const stream = await resolveDownloadableMP4Stream(trackId, 'high');
        const audioResp = await fetch(stream.url, { headers: { 'User-Agent': stream.userAgent } });
        if (audioResp.ok) {
          const tmpAudio = path.join(tmpDir, 'audio.m4a');
          fs.writeFileSync(tmpAudio, Buffer.from(await audioResp.arrayBuffer()));
          normalizeFragmentedMP4File(tmpAudio);
          audioSource = tmpAudio;
        }
      } catch {
        // Export silent Live Motion cleanly if audio fetch fails
      }
    }

    const ffmpeg = findFfmpegPath();
    const args: string[] = [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(tmpDir, `frame_%04d.${ext}`),
    ];

    if (audioSource) {
      const start = Math.max(0, Math.min(3600, Number(params.clipStartSeconds) || 0));
      const fadeOutStart = Math.max(0, durSec - 0.55);
      args.push(
        '-ss',
        String(start),
        '-t',
        durSec.toFixed(2),
        '-i',
        audioSource,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-af',
        `afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=0.5`,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '19',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        saveRes.filePath
      );
    } else {
      args.push(
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '19',
        '-movflags',
        '+faststart',
        saveRes.filePath
      );
    }

    await execFileAsync(ffmpeg, args, { timeout: 120_000 });
    return { saved: true, filePath: saveRes.filePath };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'Gagal mengekspor Live Photo Motion.',
    };
  } finally {
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    }
  }
}
