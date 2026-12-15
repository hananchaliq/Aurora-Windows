import { Innertube } from 'youtubei.js';
import {
  buildAllowedCookieHeader,
  INNERTUBE_PROFILES,
  innerTubePost,
  type YTMusicCookieSession,
} from './ytmusic';

export interface ResolvedAudioCandidate {
  url: string;
  mimeType: string;
  bitrate: number;
  userAgent: string;
  durationSeconds?: number;
  expiresAt: number;
  badge: string;
}

const streamCache = new Map<string, ResolvedAudioCandidate>();

async function verifyStreamReachable(url: string, userAgent: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': userAgent, Range: 'bytes=0-1023' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.status === 200 || res.status === 206;
  } catch {
    return false;
  }
}

export async function resolveAudioStream(
  videoId: string,
  quality: 'high' | 'balanced' | 'dataSaver' = 'high',
  forceRefresh = false,
  session?: YTMusicCookieSession | null
): Promise<ResolvedAudioCandidate> {
  const hasSession = Boolean(session && Object.keys(session.cookies || {}).length > 0);
  const key = `${videoId}_${quality}_${hasSession ? 'auth' : 'anon'}`;
  const cached = streamCache.get(key);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt - 180_000) {
    return cached;
  }

  const attempts = [
    ...(hasSession ? [{ profile: INNERTUBE_PROFILES.webRemix, refreshVisitor: false, useSession: true }] : []),
    { profile: INNERTUBE_PROFILES.visionOS01, refreshVisitor: false, useSession: hasSession },
    { profile: INNERTUBE_PROFILES.visionOS01, refreshVisitor: true, useSession: hasSession },
    { profile: INNERTUBE_PROFILES.visionOS102, refreshVisitor: false, useSession: hasSession },
    { profile: INNERTUBE_PROFILES.iosProducer, refreshVisitor: false, useSession: hasSession },
  ];

  let lastReason = 'Stream audio tidak tersedia.';

  for (const attempt of attempts) {
    try {
      const json: any = await innerTubePost(
        'player',
        { videoId, contentCheckOk: true, racyCheckOk: true },
        attempt.profile,
        attempt.useSession ? session : null,
        attempt.refreshVisitor
      );

      if (json?.playabilityStatus?.status && json.playabilityStatus.status !== 'OK') {
        lastReason = json.playabilityStatus.reason || json.playabilityStatus.status;
        continue;
      }

      const lengthSeconds = parseFloat(json?.videoDetails?.lengthSeconds || '0');
      const adaptive = (json?.streamingData?.adaptiveFormats || []) as any[];
      const formats = (json?.streamingData?.formats || []) as any[];

      // Prefer Chromium-native audio/webm Opus (251) or audio/mp4 AAC (140/139) with direct URL
      const audioCandidates = adaptive
        .filter((f) => typeof f.url === 'string' && typeof f.mimeType === 'string' && f.mimeType.startsWith('audio/'))
        .sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));

      let picked: any = null;
      if (audioCandidates.length > 0) {
        if (quality === 'dataSaver') {
          picked = audioCandidates[0];
        } else if (quality === 'balanced') {
          picked =
            audioCandidates.find((f) => f.itag === 140) ||
            audioCandidates.find((f) => (f.bitrate || 0) >= 96000) ||
            audioCandidates[audioCandidates.length - 1];
        } else {
          // Prefer Opus 251 or AAC 140 (highest bitrate)
          const mp4Best = audioCandidates.filter((f) => f.mimeType.startsWith('audio/mp4')).pop();
          const opusBest = audioCandidates.filter((f) => f.mimeType.includes('opus')).pop();
          picked = opusBest || mp4Best || audioCandidates[audioCandidates.length - 1];
        }
      } else {
        picked = formats.find((f) => typeof f.url === 'string' && (f.mimeType || '').includes('mp4')) || formats[0];
      }

      if (!picked?.url) continue;

      const ok = await verifyStreamReachable(picked.url, attempt.profile.userAgent);
      if (!ok) continue;

      const kbps = Math.max(48, Math.round((picked.bitrate || 128000) / 1000));
      const isOpus = String(picked.mimeType || '').includes('opus');
      const approxDur = picked.approxDurationMs ? parseFloat(picked.approxDurationMs) / 1000 : undefined;
      const result: ResolvedAudioCandidate = {
        url: picked.url,
        mimeType: picked.mimeType || 'audio/mp4',
        bitrate: picked.bitrate || 128000,
        userAgent: attempt.profile.userAgent,
        durationSeconds: lengthSeconds > 5 ? lengthSeconds : approxDur,
        expiresAt: Date.now() + 3 * 3600_000,
        badge: isOpus ? `OPUS ${kbps}K` : `AAC ${kbps}K`,
      };
      streamCache.set(key, result);
      return result;
    } catch (e: any) {
      lastReason = e?.message || lastReason;
    }
  }

  if (hasSession) {
    try {
      const cookieHeader = buildAllowedCookieHeader(session!.cookies);
      const yt = await Innertube.create({
        cookie: cookieHeader,
        retrieve_player: true,
        generate_session_locally: true,
      });
      const info = await yt.getBasicInfo(videoId);
      const format = info.chooseFormat({
        type: 'audio',
        quality: quality === 'dataSaver' ? 'worst' : 'best',
      });
      const decipheredUrl = await format.decipher(yt.session.player);
      if (decipheredUrl) {
        const ok = await verifyStreamReachable(decipheredUrl, INNERTUBE_PROFILES.webRemix.userAgent);
        if (ok) {
          const kbps = Math.max(48, Math.round((format.bitrate || 128000) / 1000));
          const isOpus = String(format.mime_type || '').includes('opus');
          const result: ResolvedAudioCandidate = {
            url: decipheredUrl,
            mimeType: format.mime_type || 'audio/mp4',
            bitrate: format.bitrate || 128000,
            userAgent: INNERTUBE_PROFILES.webRemix.userAgent,
            durationSeconds: info.basic_info?.duration || undefined,
            expiresAt: Date.now() + 3 * 3600_000,
            badge: isOpus ? `OPUS ${kbps}K` : `AAC ${kbps}K`,
          };
          streamCache.set(key, result);
          return result;
        }
      }
    } catch (e: any) {
      lastReason = e?.message || lastReason;
    }
  }

  if (/bot|login/i.test(lastReason) && !hasSession) {
    throw new Error('YouTube meminta login anti-bot. Masuk akun YouTube Music di menu Kamu lalu coba lagi.');
  }
  throw new Error(lastReason);
}

export async function resolveDownloadableMP4Stream(
  videoId: string,
  quality: 'high' | 'balanced' | 'dataSaver' = 'high',
  session?: YTMusicCookieSession | null
): Promise<ResolvedAudioCandidate> {
  const hasSession = Boolean(session && Object.keys(session.cookies || {}).length > 0);
  const attempts = [
    ...(hasSession ? [{ profile: INNERTUBE_PROFILES.webRemix, refreshVisitor: false, useSession: true }] : []),
    { profile: INNERTUBE_PROFILES.visionOS01, refreshVisitor: false, useSession: hasSession },
    { profile: INNERTUBE_PROFILES.visionOS102, refreshVisitor: false, useSession: hasSession },
  ];
  for (const attempt of attempts) {
    try {
      const json: any = await innerTubePost(
        'player',
        { videoId, contentCheckOk: true, racyCheckOk: true },
        attempt.profile,
        attempt.useSession ? session : null,
        attempt.refreshVisitor
      );
      const adaptive = (json?.streamingData?.adaptiveFormats || []) as any[];
      const mp4s = adaptive
        .filter((f) => typeof f.url === 'string' && String(f.mimeType || '').startsWith('audio/mp4'))
        .sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));
      const picked = quality === 'dataSaver' ? mp4s[0] : mp4s[mp4s.length - 1];
      if (picked?.url) {
        return {
          url: picked.url,
          mimeType: picked.mimeType,
          bitrate: picked.bitrate || 128000,
          userAgent: attempt.profile.userAgent,
          durationSeconds: parseFloat(json?.videoDetails?.lengthSeconds || '0') || undefined,
          expiresAt: Date.now() + 3 * 3600_000,
          badge: 'M4A',
        };
      }
    } catch {
      // Fallback
    }
  }
  return resolveAudioStream(videoId, quality, false);
}

export function clearStreamCache() {
  streamCache.clear();
}
