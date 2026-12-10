import fs from 'fs';
import path from 'path';

export function resolveUnpackedAsarPath(rawPath: string): string {
  return rawPath.replace(/app\.asar(?!\.unpacked)([\\/])/i, 'app.asar.unpacked$1');
}

export interface FindFfmpegDeps {
  getBundledPath?: () => string | null;
  existsSync?: (p: string) => boolean;
  envPath?: string;
  platform?: NodeJS.Platform;
}

export function findFfmpegBinary(deps?: FindFfmpegDeps): string {
  const exists = deps?.existsSync ?? fs.existsSync;
  const platform = deps?.platform ?? process.platform;
  const isWin = platform === 'win32';
  const binName = isWin ? 'ffmpeg.exe' : 'ffmpeg';

  // 1. Bundled ffmpeg-static binary (prefer app.asar.unpacked when packaged)
  let bundled: string | null = null;
  try {
    if (deps?.getBundledPath) {
      bundled = deps.getBundledPath();
    } else {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const loaded: unknown = require('ffmpeg-static');
      bundled = typeof loaded === 'string' && loaded.trim().length > 0 ? loaded.trim() : null;
    }
  } catch {
    bundled = null;
  }

  if (bundled) {
    const unpacked = resolveUnpackedAsarPath(bundled);
    if (exists(unpacked)) return unpacked;
    if (unpacked !== bundled && exists(bundled)) return bundled;
  }

  // 2. Clean fallback to PATH entries
  const rawEnvPath = deps?.envPath !== undefined ? deps.envPath : process.env.PATH || '';
  const delimiter = isWin ? ';' : ':';
  for (const rawDir of rawEnvPath.split(delimiter)) {
    const dir = rawDir.trim().replace(/^"|"$/g, '');
    if (!dir) continue;
    const candidate = isWin ? path.win32.join(dir, binName) : path.posix.join(dir, binName);
    if (exists(candidate)) return candidate;
  }

  // 3. Well-known Windows fallback directories
  const wellKnown = ['C:\\ffmpeg\\bin\\ffmpeg.exe', 'F:\\ffmpeg\\bin\\ffmpeg.exe'];
  for (const candidate of wellKnown) {
    if (exists(candidate)) return candidate;
  }

  // 4. Final command fallback
  return 'ffmpeg';
}
