import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { dialog } from 'electron';
import { resolveDownloadableMP4Stream } from './streamExtractor';
import { normalizeFragmentedMP4File } from './mp4Normalizer';
import { findFfmpegBinary, resolveUnpackedAsarPath } from './ffmpegResolver';

export { findFfmpegBinary, resolveUnpackedAsarPath };

const execFileAsync = promisify(execFile);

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
      const audioResp = await fetch(stream.url, {
        headers: { 'User-Agent': stream.userAgent },
        signal: AbortSignal.timeout(45_000),
      });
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
    const ffmpeg = findFfmpegBinary();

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
        const audioResp = await fetch(stream.url, {
          headers: { 'User-Agent': stream.userAgent },
          signal: AbortSignal.timeout(45_000),
        });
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

    const ffmpeg = findFfmpegBinary();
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

function buildApp1Segment(payload: Buffer): Buffer {
  const segLen = payload.length + 2;
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = 0xe1;
  header.writeUInt16BE(segLen, 2);
  return Buffer.concat([header, payload]);
}

/**
 * Injects Apple Live Photo MakerNote ContentIdentifier (tag 0x0011) + XMP metadata
 * into a JPEG buffer so the paired .jpg + .mov bundle links cleanly in mobile galleries.
 */
export function injectLivePhotoJpegMetadata(jpegBuf: Buffer, contentId: string): Buffer {
  if (jpegBuf.length < 4 || jpegBuf[0] !== 0xff || jpegBuf[1] !== 0xd8) {
    return jpegBuf;
  }
  const cleanId = String(contentId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || crypto.randomUUID().toUpperCase();
  const idBytes = Buffer.from(`${cleanId}\0`, 'ascii');

  // 1. Minimal Big-Endian TIFF/EXIF with Apple iOS MakerNote tag 0x0011 (AssetIdentifier)
  const makerHeader = Buffer.concat([
    Buffer.from('Apple iOS\0', 'ascii'),
    Buffer.from([0x00, 0x01]),
    Buffer.from('MM', 'ascii'),
  ]);
  const makerIfd = Buffer.alloc(2 + 12 + 4);
  makerIfd.writeUInt16BE(1, 0); // 1 entry
  makerIfd.writeUInt16BE(0x0011, 2); // Tag: ContentIdentifier
  makerIfd.writeUInt16BE(2, 4); // Type: ASCII
  makerIfd.writeUInt32BE(idBytes.length, 6);
  makerIfd.writeUInt32BE(makerHeader.length + makerIfd.length, 10); // Value offset relative to MakerNote start
  makerIfd.writeUInt32BE(0, 14); // Next IFD = 0
  const makerNote = Buffer.concat([makerHeader, makerIfd, idBytes]);

  // TIFF header (8) + IFD0 (18) + ExifIFD (18) = 44 bytes before MakerNote
  const tiffPrefix = Buffer.alloc(44);
  tiffPrefix.write('MM', 0, 2, 'ascii');
  tiffPrefix.writeUInt16BE(0x002a, 2);
  tiffPrefix.writeUInt32BE(8, 4); // IFD0 offset
  // IFD0 at 8
  tiffPrefix.writeUInt16BE(1, 8);
  tiffPrefix.writeUInt16BE(0x8769, 10); // ExifIFDPointer
  tiffPrefix.writeUInt16BE(4, 12); // LONG
  tiffPrefix.writeUInt32BE(1, 14);
  tiffPrefix.writeUInt32BE(26, 18); // ExifIFD offset
  tiffPrefix.writeUInt32BE(0, 22);
  // ExifIFD at 26
  tiffPrefix.writeUInt16BE(1, 26);
  tiffPrefix.writeUInt16BE(0x927c, 28); // MakerNote
  tiffPrefix.writeUInt16BE(7, 30); // UNDEFINED
  tiffPrefix.writeUInt32BE(makerNote.length, 32);
  tiffPrefix.writeUInt32BE(44, 36); // Offset to MakerNote from TIFF start
  tiffPrefix.writeUInt32BE(0, 40);

  const exifPayload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiffPrefix, makerNote]);
  const exifSegment = buildApp1Segment(exifPayload);

  // 2. XMP APP1 carrying matching ContentIdentifier + MotionPhoto attributes for iOS/Android tools
  const xmpXml =
    `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/">` +
    `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" ` +
    `xmlns:apple="http://ns.apple.com/quicktime/1.0/" ` +
    `xmlns:Camera="http://ns.google.com/photos/1.0/camera/" ` +
    `apple:ContentIdentifier="${cleanId}" ` +
    `Camera:MotionPhoto="1" Camera:MotionPhotoVersion="1" Camera:MotionPhotoPresentationTimestampUs="0"/>` +
    `</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  const xmpPayload = Buffer.concat([
    Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'ascii'),
    Buffer.from(xmpXml, 'utf8'),
  ]);
  const xmpSegment = buildApp1Segment(xmpPayload);

  return Buffer.concat([jpegBuf.subarray(0, 2), exifSegment, xmpSegment, jpegBuf.subarray(2)]);
}

/**
 * Exports an Apple/Android-compatible Live Photo bundle folder:
 *   Aurora_LivePhoto_<title>/
 *     Aurora_LivePhoto_<title>.jpg  (key still frame with matching ContentIdentifier metadata)
 *     Aurora_LivePhoto_<title>.mov  (QuickTime H.264/AAC clip with com.apple.quicktime.content.identifier)
 */
export async function exportLivePhotoBundle(params: {
  frames: string[];
  keyFrameDataUrl?: string;
  fps?: number;
  trackId?: string;
  trackTitle: string;
  clipStartSeconds?: number;
  offlineAudioPath?: string | null;
}): Promise<{
  saved: boolean;
  filePath?: string;
  jpgPath?: string;
  movPath?: string;
  contentId?: string;
  error?: string;
}> {
  let tmpDir = '';
  try {
    if (!Array.isArray(params.frames) || params.frames.length < 10 || params.frames.length > 240) {
      return { saved: false, error: 'Jumlah frame animasi Live Photo tidak valid.' };
    }
    const fps = Math.max(15, Math.min(30, Math.round(Number(params.fps) || 24)));
    const safeName =
      String(params.trackTitle || 'Aurora')
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 28) || 'Aurora';

    const dirRes = await dialog.showOpenDialog({
      title: 'Pilih Folder Tujuan Paket Live Photo (HP iOS & Android)',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (dirRes.canceled || !dirRes.filePaths?.[0]) return { saved: false };

    const parentDir = dirRes.filePaths[0];
    const baseName = `Aurora_LivePhoto_${safeName}`;
    let bundleDir = path.join(parentDir, baseName);
    if (fs.existsSync(bundleDir)) {
      bundleDir = path.join(parentDir, `${baseName}_${Date.now().toString().slice(-4)}`);
    }
    fs.mkdirSync(bundleDir, { recursive: true });

    const jpgPath = path.join(bundleDir, `${baseName}.jpg`);
    const movPath = path.join(bundleDir, `${baseName}.mov`);
    const contentId = crypto.randomUUID().toUpperCase();

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-livephoto-bundle-'));
    const isJpeg = params.frames[0].startsWith('data:image/jpeg;base64,');
    const ext = isJpeg ? 'jpg' : 'png';
    for (let i = 0; i < params.frames.length; i++) {
      const buf = validateFrameDataUrl(params.frames[i]);
      const frameFile = path.join(tmpDir, `frame_${String(i + 1).padStart(4, '0')}.${ext}`);
      fs.writeFileSync(frameFile, buf);
    }

    const ffmpeg = findFfmpegBinary();

    // 1. Write high-quality key frame JPEG with matching Apple/Android Live Photo ContentIdentifier
    const keySource = params.keyFrameDataUrl || params.frames[0];
    let rawJpgBuf: Buffer;
    if (keySource.startsWith('data:image/jpeg;base64,')) {
      rawJpgBuf = validateFrameDataUrl(keySource);
    } else {
      const keyPng = path.join(tmpDir, 'key_frame.png');
      const keyJpgTmp = path.join(tmpDir, 'key_frame.jpg');
      fs.writeFileSync(keyPng, validateFrameDataUrl(keySource));
      await execFileAsync(ffmpeg, ['-y', '-i', keyPng, '-q:v', '2', keyJpgTmp], { timeout: 30_000 });
      rawJpgBuf = fs.readFileSync(keyJpgTmp);
    }
    fs.writeFileSync(jpgPath, injectLivePhotoJpegMetadata(rawJpgBuf, contentId));

    // 2. Encode paired QuickTime .mov with matching com.apple.quicktime.content.identifier metadata
    const durSec = params.frames.length / fps;
    let audioSource =
      params.offlineAudioPath && fs.existsSync(params.offlineAudioPath)
        ? params.offlineAudioPath
        : '';

    const trackId = String(params.trackId || '').trim();
    if (!audioSource && /^[A-Za-z0-9_-]{6,20}$/.test(trackId)) {
      try {
        const stream = await resolveDownloadableMP4Stream(trackId, 'high');
        const audioResp = await fetch(stream.url, {
          headers: { 'User-Agent': stream.userAgent },
          signal: AbortSignal.timeout(45_000),
        });
        if (audioResp.ok) {
          const tmpAudio = path.join(tmpDir, 'audio.m4a');
          fs.writeFileSync(tmpAudio, Buffer.from(await audioResp.arrayBuffer()));
          normalizeFragmentedMP4File(tmpAudio);
          audioSource = tmpAudio;
        }
      } catch {
        // Export silent Live Photo .mov cleanly if audio fetch fails
      }
    }

    const movArgs: string[] = [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(tmpDir, `frame_%04d.${ext}`),
    ];

    if (audioSource) {
      const start = Math.max(0, Math.min(3600, Number(params.clipStartSeconds) || 0));
      const fadeOutStart = Math.max(0, durSec - 0.55);
      movArgs.push(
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
        '-profile:v',
        'high',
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
        '+faststart+use_metadata_tags',
        '-metadata',
        `com.apple.quicktime.content.identifier=${contentId}`,
        '-metadata',
        'com.apple.quicktime.still-image-time=0',
        '-metadata',
        'com.apple.quicktime.make=Aurora',
        '-metadata',
        'com.apple.quicktime.model=Aurora Live Photo 3D',
        '-f',
        'mov',
        movPath
      );
    } else {
      movArgs.push(
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-c:v',
        'libx264',
        '-profile:v',
        'high',
        '-preset',
        'veryfast',
        '-crf',
        '19',
        '-movflags',
        '+faststart+use_metadata_tags',
        '-metadata',
        `com.apple.quicktime.content.identifier=${contentId}`,
        '-metadata',
        'com.apple.quicktime.still-image-time=0',
        '-metadata',
        'com.apple.quicktime.make=Aurora',
        '-metadata',
        'com.apple.quicktime.model=Aurora Live Photo 3D',
        '-f',
        'mov',
        movPath
      );
    }

    await execFileAsync(ffmpeg, movArgs, { timeout: 120_000 });
    return {
      saved: true,
      filePath: bundleDir,
      jpgPath,
      movPath,
      contentId,
    };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'Gagal mengekspor paket Live Photo.',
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
