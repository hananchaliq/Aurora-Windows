import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';
import {
  analyzeTrackTheme,
  curateNextTracks,
  extractVibeTags,
  interleaveSmartRecommendations,
  smartShuffleQueue,
  themeCompatibility,
} from '../src/core/smartQueueCurator';
import {
  generateChordChart,
  getChordDiagram,
  recommendedEasySetting,
  transposeChord,
} from '../src/core/guitarChordService';
import { buildTrackLyrics, findActiveLyricIndex, parseLRC } from '../src/core/lrcParser';
import {
  cleanArtistForLyrics,
  evaluateLyricsCandidate,
  evaluateRelaxedLyricsCandidate,
  isInstrumentalTrackTitle,
} from '../electron/services/lyrics';
import {
  AURORA_SYNC_V1_PREFIX,
  AURORA_SYNC_V2_PREFIX,
  applyPlaylistDeletionTombstones,
  buildCloudSyncPayload,
  computeStreakFromDayKeys,
  decodeCloudSyncBlob,
  decodeCloudSyncBlobSync,
  encodeCloudSyncBlob,
  encodeCloudSyncBlobSync,
  encodeLegacyCloudSyncV1Blob,
  mergeCloudSyncState,
} from '../src/core/cloudSync';
import {
  computeNtpClockOffsetMs,
  computeSyncDriftCorrection,
  extractRoomCodeFromInput,
  parseAuroraDeepLink as parseRendererDeepLink,
  predictTargetPositionSeconds,
  smoothClockOffsetMs,
} from '../src/core/listenSyncMath';
import { deflateRawBase64, inflateRawBase64 } from '../electron/services/cloudCodec';
import { scoreYTCandidateForSpotifyTrack } from '../electron/services/spotifyCatalog';
import {
  compareSemver,
  isNewerVersion,
  isTrustedReleaseUrl,
} from '../electron/services/updateChecker';
import { OfflineStorageService } from '../electron/services/offline';
import {
  buildDefaultDepthPlacements,
  computeLivingParallaxMotion,
} from '../src/core/depthPosterRenderer';
import { refineCutoutAlphaMatte } from '../src/core/subjectSegmentation';
import {
  computeAudioEnergyFromBuffers,
  smoothAudioEnergyFrame,
  ZERO_AUDIO_ENERGY,
} from '../src/core/audioEnergy';
import {
  extractFirstName,
  formatHomeGreeting,
  getGreetingSlot,
} from '../src/core/greetingUtils';
import { formatIndonesianLockscreenDateTime } from '../src/core/legacyPosterRenderer';
import { buildMediaPositionState } from '../src/core/mediaSessionUtils';
import { normalizeFragmentedMP4Buffer } from '../electron/services/mp4Normalizer';
import { findFfmpegBinary, resolveUnpackedAsarPath } from '../electron/services/ffmpegResolver';
import { injectLivePhotoJpegMetadata } from '../electron/services/posterExport';
import {
  STREAM_TICKET_TTL_MS,
  evictExpiredStreamTickets,
  loadWindowPrefs,
  resolveAllowedCorsOrigin,
  saveWindowPrefs,
} from '../electron/services/securityUtils';
import {
  buildAllowedCookieHeader,
  extractYTMusicLyricsFromBrowse,
  extractYTMusicLyricsPayloadFromBrowse,
  filterAllowedYTMusicCookies,
  INNERTUBE_PROFILES,
  innerTubePost,
} from '../electron/services/ytmusic';
import {
  clearStreamCache,
  clearStreamCacheForVideo,
  buildDownloadAttemptPlan,
  buildStreamAttemptPlan,
  parseStreamExpiryMs,
  resolveAudioStream,
} from '../electron/services/streamExtractor';
import {
  JoinRateLimiter,
  parseAuroraDeepLink,
  selectPreferredLocalIPv4,
} from '../electron/services/listenTogether';
import {
  AUDIO_EFFECT_TEMPLATES,
  EQ_PRESETS,
  MOOD_PRESETS,
  formatDuration,
  upgradeArtworkURL,
  type Track,
} from '../src/types/music';

function makeTrack(
  id: string,
  title: string,
  artist: string,
  durationSeconds = 200,
  playCountEstimate?: number
): Track {
  return { id, title, artist, durationSeconds, playCountEstimate };
}

function buildMinimalMP4(timescale: number, durationTicks: number, includeMvex: boolean): Buffer {
  const mvhd = Buffer.alloc(8 + 32);
  mvhd.writeUInt32BE(mvhd.length, 0);
  mvhd.write('mvhd', 4, 4, 'ascii');
  mvhd[8] = 0; // version 0
  mvhd.writeUInt32BE(timescale, 8 + 12);
  mvhd.writeUInt32BE(durationTicks, 8 + 16);

  const mvex = includeMvex ? Buffer.alloc(16) : Buffer.alloc(0);
  if (includeMvex) {
    mvex.writeUInt32BE(mvex.length, 0);
    mvex.write('mvex', 4, 4, 'ascii');
  }

  const moov = Buffer.alloc(8 + mvhd.length + mvex.length);
  moov.writeUInt32BE(moov.length, 0);
  moov.write('moov', 4, 4, 'ascii');
  mvhd.copy(moov, 8);
  if (includeMvex) mvex.copy(moov, 8 + mvhd.length);
  return moov;
}

describe('Aurora Windows v1.6.0 Core Engine Tests', () => {
  it('provides 12 Auralys audio effect templates including 8D Audio and Slowed + Reverb', () => {
    expect(AUDIO_EFFECT_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    const eightD = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === 'audio8d');
    const slowedRev = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === 'slowedReverb');
    expect(eightD?.spatial8D).toBe(true);
    expect(slowedRev?.rate).toBeLessThan(0.9);
    expect(slowedRev?.reverbWet).toBeGreaterThan(0.4);
  });

  it('supports 3-tier lyrics (synced + honest unsynced YT Music fallback without fake timestamps) while rejecting instrumentals', () => {
    // Plain lyrics must NEVER synthesize fake timestamps — returned honestly with isSynced: false & timeSeconds: null
    const plain = buildTrackLyrics(
      { plainLyrics: 'Baris satu\nBaris dua\nBaris tiga\nBaris empat', source: 'Lirik YT Music' },
      200
    );
    expect(plain).not.toBeNull();
    expect(plain?.isSynced).toBe(false);
    expect(plain?.source).toBe('Lirik YT Music');
    expect(plain?.lines.length).toBe(4);
    expect(plain?.lines.every((l) => l.timeSeconds === null)).toBe(true);

    // Valid 4+ line synced LRC on confirmed slowed track scales cleanly
    const slowed = buildTrackLyrics(
      {
        syncedLrc: '[00:10.00]Satu\n[00:20.00]Dua\n[00:30.00]Tiga\n[00:40.00]Empat',
        lrcDurationSeconds: 180,
        source: 'LRCLIB Synced',
      },
      216,
      'Lagu Contoh (Slowed)'
    );
    expect(slowed?.isSynced).toBe(true);
    expect(slowed?.lines[0]?.timeSeconds).toBeCloseTo(12.0, 1);

    // Anti-hallucination lyrics candidate checks (Tier 1 strict)
    const sampleSynced = '[00:10.00]Line 1\n[00:15.00]Line 2\n[00:20.00]Line 3\n[00:25.00]Line 4';
    expect(isInstrumentalTrackTitle('bye (instrumental slowed)')).toBe(true);
    expect(
      evaluateLyricsCandidate('bye (instrumental slowed)', 'Altare', 205, {
        trackName: 'Bye',
        artistName: 'Altare',
        duration: 205,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(false);

    // Wrong artist & song must be rejected in both strict and relaxed tiers
    expect(
      evaluateLyricsCandidate('Blinding Lights', 'The Weeknd', 200, {
        trackName: 'Blinding Shadows',
        artistName: 'Random Cover Band',
        duration: 200,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(false);
    expect(
      evaluateRelaxedLyricsCandidate('bye (instrumental slowed)', 'Altare', 205, {
        trackName: 'Bye',
        artistName: 'Altare',
        duration: 205,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(false);

    // Tier 2 relaxed fuzzy match accepts looser duration & YouTube lyric-channel uploader names
    const relaxedHit = evaluateRelaxedLyricsCandidate('The Weeknd - Blinding Lights (Lyrics)', 'Chill Vibes Lyrics', 222, {
      trackName: 'Blinding Lights',
      artistName: 'The Weeknd',
      duration: 200,
      syncedLyrics: sampleSynced,
    });
    expect(relaxedHit.valid).toBe(true);
    expect(relaxedHit.hasSynced).toBe(true);

    // Tier 3 YouTube Music native lyrics parser extracts clean plain lyrics and rejects unavailable notices
    const ytBrowse = {
      contents: {
        sectionListRenderer: {
          contents: [
            {
              musicDescriptionShelfRenderer: {
                description: {
                  runs: [{ text: 'First verse line\nSecond verse line\nThird chorus line\nFourth line\nSource: LyricFind' }],
                },
              },
            },
          ],
        },
      },
    };
    const extracted = extractYTMusicLyricsFromBrowse(ytBrowse);
    expect(extracted).toBe('First verse line\nSecond verse line\nThird chorus line\nFourth line');
    expect(
      extractYTMusicLyricsFromBrowse({
        contents: {
          musicDescriptionShelfRenderer: {
            description: { runs: [{ text: 'Lirik tidak tersedia' }] },
          },
        },
      })
    ).toBeNull();

    // Exact match passes strict Tier 1
    expect(
      evaluateLyricsCandidate('Blinding Lights', 'The Weeknd', 200, {
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        duration: 201,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(true);
  });

  it('encodes, decodes, and conflict-free merges 3-device Aurora Sync Vault V2 state identically', async () => {
    const local = {
      activeDayKeys: ['2026-12-06', '2026-12-07'],
      totalSeconds: 1800,
      statsById: {
        a: { track: makeTrack('a', 'Song A', 'Artist A', 210), playCount: 4, totalSeconds: 800, lastPlayedAt: 1000 },
      },
      history: [
        { id: 'a_1', track: makeTrack('a', 'Song A', 'Artist A', 210), playedAt: 1_700_000_120_000, listenedSeconds: 120 },
      ],
      localPlaylists: [
        { id: 'pl1', title: 'Chill', tracks: [makeTrack('a', 'Song A', 'Artist A', 210)], isSyncedWithYTMusic: false, createdAt: 100 },
      ],
    };
    const remote = buildCloudSyncPayload({
      activeDayKeys: ['2026-12-05', '2026-12-07', '2026-12-08'],
      totalSeconds: 2400,
      statsById: {
        a: { track: makeTrack('a', 'Song A', 'Artist A', 210), playCount: 7, totalSeconds: 1100, lastPlayedAt: 2000 },
        b: { track: makeTrack('b', 'Song B', 'Artist B', 190), playCount: 3, totalSeconds: 500, lastPlayedAt: 2100 },
      },
      history: [
        // Same track & same minute bucket -> should deduplicate keeping higher listenedSeconds
        { id: 'a_r', track: makeTrack('a', 'Song A', 'Artist A', 210), playedAt: 1_700_000_135_000, listenedSeconds: 185 },
        // Distinct play on another device -> preserved & sorted newest-first
        { id: 'b_r', track: makeTrack('b', 'Song B', 'Artist B', 190), playedAt: 1_700_000_300_000, listenedSeconds: 190 },
      ],
      localPlaylists: [
        { id: 'pl2', title: 'Night Drive', tracks: [makeTrack('b', 'Song B', 'Artist B', 190)], isSyncedWithYTMusic: false, createdAt: 200 },
      ],
    });

    const blob = await encodeCloudSyncBlob(remote);
    expect(blob.startsWith(AURORA_SYNC_V2_PREFIX)).toBe(true);
    const decoded = await decodeCloudSyncBlob(blob);
    expect(decoded).not.toBeNull();
    expect(decoded?.v).toBe(2);

    // Cross-OS wire compatibility: Node zlib raw-deflate (matching Kotlin nowrap=true & Apple .zlib) decodes Web Stream output cleanly!
    const syncCodec = { deflateRawBase64, inflateRawBase64 };
    const decodedViaZlib = decodeCloudSyncBlobSync(blob, syncCodec);
    expect(decodedViaZlib?.activeDayKeys).toEqual(remote.activeDayKeys);
    expect(decodedViaZlib?.history.length).toBe(2);

    // And zlib-encoded blob decodes cleanly via async renderer decoder!
    const zlibEncoded = encodeCloudSyncBlobSync(remote, syncCodec);
    const decodedFromZlib = await decodeCloudSyncBlob(zlibEncoded);
    expect(decodedFromZlib?.totalSeconds).toBe(2400);

    const merged = mergeCloudSyncState(local, decoded!);
    expect(computeStreakFromDayKeys(merged.activeDayKeys, '2026-12-08')).toBe(4);
    expect(merged.totalSeconds).toBe(2400);
    expect(merged.statsById['a']?.playCount).toBe(7);
    expect(merged.statsById['b']?.playCount).toBe(3);
    expect(merged.localPlaylists.length).toBe(2);
    // History deduplicated by (trackId, minuteBucket) & sorted descending
    expect(merged.history.length).toBe(2);
    expect(merged.history[0]?.track.id).toBe('b');
    expect(merged.history[1]?.track.id).toBe('a');
    expect(merged.history[1]?.listenedSeconds).toBe(185);
  });

  it('builds 3D Depth Collage placements cleanly for 1 to 5 songs', () => {
    const five = [
      makeTrack('1', 'Song 1', 'A'),
      makeTrack('2', 'Song 2', 'B'),
      makeTrack('3', 'Song 3', 'C'),
      makeTrack('4', 'Song 4', 'D'),
      makeTrack('5', 'Song 5', 'E'),
    ];
    for (let n = 1; n <= 5; n++) {
      const placements = buildDefaultDepthPlacements(five.slice(0, n), 'viralFloat');
      expect(placements.length).toBe(n);
    }
  });

  it('upgrades artwork URLs cleanly and provides complete EQ & Mood presets', () => {
    expect(
      upgradeArtworkURL('https://lh3.googleusercontent.com/abc=w120-h120-l90-rj', 'x')
    ).toBe('https://lh3.googleusercontent.com/abc=w800-h800-l90-rj');
    expect(upgradeArtworkURL(undefined, '4NRXx6U8ABQ')).toBe(
      'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg'
    );
    expect(Object.keys(EQ_PRESETS).length).toBeGreaterThanOrEqual(8);
    expect(MOOD_PRESETS.slowed.rate).toBeLessThan(1.0);
    expect(MOOD_PRESETS.nightcore.rate).toBeGreaterThan(1.0);
  });

  it('prioritizes YouTube Music history and filters unpopular obscure tracks', () => {
    const seed = makeTrack('seed', 'YAD (Slowed Down)', 'Vanna Rainelle', 198, 90_000_000);
    const historyHit = makeTrack('hist1', 'circus (super slowed)', 'Altare', 220, 55_000_000);
    const obscure = makeTrack('low1', 'Random Reupload', 'Unknown', 200, 1200);
    const popular = makeTrack('pop1', 'KISS IT BETTER (Slowed)', 'LIBERTO', 210, 40_000_000);

    const curated = curateNextTracks(
      {
        seed,
        radioCandidates: [obscure, popular, historyHit],
        ytMusicHistory: [historyHit],
        likedTrackIDs: new Set(),
        localRecent: [],
        recentlyPlayedSessionIDs: new Set(),
        allowJitter: false,
      },
      10
    );

    expect(curated[0]?.id).toBe('hist1');
    expect(curated.some((t) => t.id === 'low1')).toBe(false);
    expect(curated.some((t) => t.id === 'pop1')).toBe(true);
  });

  it('enforces Spotify Smart Shuffle interleaving with tracked injected IDs', () => {
    const base = [
      makeTrack('a', 'Song A', 'Artist 1'),
      makeTrack('b', 'Song B', 'Artist 2'),
      makeTrack('c', 'Song C', 'Artist 3'),
      makeTrack('d', 'Song D', 'Artist 4'),
    ];
    const recs = [
      makeTrack('rec1', 'Smart Vibe 1', 'Artist 5', 210, 50_000_000),
      makeTrack('rec2', 'Smart Vibe 2', 'Artist 6', 210, 50_000_000),
    ];

    const res = interleaveSmartRecommendations(base, recs, 2);
    expect(res.tracks.length).toBe(6);
    expect(res.tracks[2]?.id).toBe('rec1');
    expect(res.tracks[5]?.id).toBe('rec2');
    expect(res.injectedIDs.has('rec1')).toBe(true);
    expect(res.injectedIDs.has('rec2')).toBe(true);
  });

  it('keeps active seed track first during smartShuffleQueue', () => {
    const t1 = makeTrack('1', 'Track 1', 'A');
    const t2 = makeTrack('2', 'Track 2', 'B');
    const t3 = makeTrack('3', 'Track 3', 'C');
    const res = smartShuffleQueue([t1, t2, t3], t2, [t3], new Set(), new Set());
    expect(res[0]?.id).toBe('2');
    expect(res.length).toBe(3);
  });

  it('extracts slowed/phonk vibe tags accurately', () => {
    const tags = extractVibeTags('YALA (Super Slowed) Brazilian Phonk');
    expect(tags.has('slowed')).toBe(true);
    expect(tags.has('super slowed')).toBe(true);
    expect(tags.has('phonk')).toBe(true);
  });

  it('zeroes fragmented MP4 (with mvex) mvhd duration to prevent 2x duration bug, while leaving progressive MP4 untouched', () => {
    const fragmented = buildMinimalMP4(1000, 400_000, true);
    const patched = normalizeFragmentedMP4Buffer(fragmented);
    expect(patched.didPatch).toBe(true);
    expect(patched.buffer.readUInt32BE(8 + 8 + 16)).toBe(0);

    const progressive = buildMinimalMP4(1000, 200_000, false);
    const untouched = normalizeFragmentedMP4Buffer(progressive);
    expect(untouched.didPatch).toBe(false);
    expect(untouched.buffer.readUInt32BE(8 + 8 + 16)).toBe(200_000);
  });

  it('parses synced LRC timestamps and finds active line accurately', () => {
    const lines = parseLRC('[00:05.00]Baris satu\n[00:12.50]Baris dua\n[00:25.00]Baris tiga');
    expect(lines.length).toBe(3);
    expect(findActiveLyricIndex(lines, 13.0)).toBe(1);
    expect(findActiveLyricIndex(lines, 30.0)).toBe(2);
  });

  it('transposes guitar chords, computes easy capo, and resolves 6-string fretboard diagrams', () => {
    expect(transposeChord('C', 2)).toBe('D');
    expect(transposeChord('Am', 3)).toBe('Cm');
    expect(transposeChord('G', -2)).toBe('F');

    const easy = recommendedEasySetting('D', false);
    expect(easy.capo).toBe(2);

    const d = getChordDiagram('Em');
    expect(d.frets.length).toBe(6);

    const chart = generateChordChart(makeTrack('x', 'Teh Hijau', 'Tulus', 240), null);
    expect(chart.lines.length).toBeGreaterThan(0);
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(247)).toBe('4:07');
    expect(formatDuration(0)).toBe('0:00');
  });

  it('resolves bundled ffmpeg-static from app.asar.unpacked first and falls back cleanly', () => {
    expect(
      resolveUnpackedAsarPath('C:\\Program Files\\Aurora\\resources\\app.asar\\node_modules\\ffmpeg-static\\ffmpeg.exe')
    ).toBe('C:\\Program Files\\Aurora\\resources\\app.asar.unpacked\\node_modules\\ffmpeg-static\\ffmpeg.exe');

    expect(
      resolveUnpackedAsarPath('C:\\Aurora\\resources\\app.asar.unpacked\\node_modules\\ffmpeg-static\\ffmpeg.exe')
    ).toBe('C:\\Aurora\\resources\\app.asar.unpacked\\node_modules\\ffmpeg-static\\ffmpeg.exe');

    const unpackedPath = 'C:\\Aurora\\resources\\app.asar.unpacked\\node_modules\\ffmpeg-static\\ffmpeg.exe';
    expect(
      findFfmpegBinary({
        getBundledPath: () => 'C:\\Aurora\\resources\\app.asar\\node_modules\\ffmpeg-static\\ffmpeg.exe',
        existsSync: (p) => p === unpackedPath,
        envPath: 'C:\\Tools',
        platform: 'win32',
      })
    ).toBe(unpackedPath);

    // Fallback to PATH when bundled binary is unavailable
    expect(
      findFfmpegBinary({
        getBundledPath: () => null,
        existsSync: (p) => p === 'D:\\Bin\\ffmpeg.exe',
        envPath: 'C:\\Windows;D:\\Bin',
        platform: 'win32',
      })
    ).toBe('D:\\Bin\\ffmpeg.exe');

    // Fallback to well-known directories, then command name
    expect(
      findFfmpegBinary({
        getBundledPath: () => null,
        existsSync: (p) => p === 'C:\\ffmpeg\\bin\\ffmpeg.exe',
        envPath: '',
        platform: 'win32',
      })
    ).toBe('C:\\ffmpeg\\bin\\ffmpeg.exe');

    expect(
      findFfmpegBinary({
        getBundledPath: () => null,
        existsSync: () => false,
        envPath: '',
        platform: 'win32',
      })
    ).toBe('ffmpeg');
  });

  it('enforces strict local proxy CORS allowlist and 3.5h stream ticket TTL eviction', () => {
    expect(resolveAllowedCorsOrigin(undefined)).toBeNull();
    expect(resolveAllowedCorsOrigin('')).toBeNull();
    expect(resolveAllowedCorsOrigin('https://evil.example')).toBeNull();
    expect(resolveAllowedCorsOrigin('http://localhost.evil.example')).toBeNull();
    expect(resolveAllowedCorsOrigin('http://127.0.0.1:99999')).toBeNull();
    expect(resolveAllowedCorsOrigin('file://')).toBe('file://');
    expect(resolveAllowedCorsOrigin('file:///C:/app/index.html')).toBe('file:///C:/app/index.html');
    expect(resolveAllowedCorsOrigin('null')).toBe('null');
    expect(resolveAllowedCorsOrigin('http://localhost:5179')).toBe('http://localhost:5179');
    expect(resolveAllowedCorsOrigin('http://127.0.0.1:41729')).toBe('http://127.0.0.1:41729');

    const now = 1_700_000_000_000;
    const tickets = new Map<string, { createdAt: number }>([
      ['expired_1', { createdAt: now - STREAM_TICKET_TTL_MS - 1000 }],
      ['fresh_1', { createdAt: now - 60_000 }],
    ]);
    const cleaned: string[] = [];
    const evicted = evictExpiredStreamTickets(tickets, (id) => cleaned.push(id), now);
    expect(evicted).toEqual(['expired_1']);
    expect(cleaned).toEqual(['expired_1']);
    expect(tickets.has('expired_1')).toBe(false);
    expect(tickets.has('fresh_1')).toBe(true);
  });

  it('persists Close-to-Tray preference cleanly in window-prefs.json', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-prefs-test-'));
    try {
      expect(loadWindowPrefs(tmp).closeToTray).toBe(false);
      saveWindowPrefs(tmp, { closeToTray: true });
      expect(loadWindowPrefs(tmp).closeToTray).toBe(true);
      saveWindowPrefs(tmp, { closeToTray: false });
      expect(loadWindowPrefs(tmp).closeToTray).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('forwards only allowlisted YouTube Music auth cookies and strips unrelated Google cookies', () => {
    const rawCookies: Record<string, string> = {
      SAPISID: 'sapi_token_123',
      '__Secure-3PAPISID': 'sec_3p_456',
      LOGIN_INFO: 'login_789',
      NID: 'google_ads_cookie',
      AEC: 'tracking_cookie',
      _ga: 'analytics_id',
      YSC: 'valid_ysc',
      PREF: 'bad\r\ninjection',
    };
    const filtered = filterAllowedYTMusicCookies(rawCookies);
    expect(filtered.SAPISID).toBe('sapi_token_123');
    expect(filtered['__Secure-3PAPISID']).toBe('sec_3p_456');
    expect(filtered.LOGIN_INFO).toBe('login_789');
    expect(filtered.YSC).toBe('valid_ysc');
    expect(filtered.NID).toBeUndefined();
    expect(filtered.AEC).toBeUndefined();
    expect(filtered._ga).toBeUndefined();
    expect(filtered.PREF).toBeUndefined();

    const header = buildAllowedCookieHeader(rawCookies);
    expect(header).toContain('SAPISID=sapi_token_123');
    expect(header).not.toContain('NID=');
    expect(header).not.toContain('_ga=');
  });

  it('skips virtual adapters in Listen Together LAN IP detection and rate-limits join brute force', () => {
    const mockNets: NodeJS.Dict<os.NetworkInterfaceInfo[]> = {
      'vEthernet (WSL)': [
        { address: '172.24.0.1', netmask: '255.255.240.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: '172.24.0.1/20' },
      ],
      Tailscale: [
        { address: '100.64.12.8', netmask: '255.255.255.255', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: '100.64.12.8/32' },
      ],
      'Docker Desktop': [
        { address: '192.168.65.1', netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: '192.168.65.1/24' },
      ],
      'Wi-Fi': [
        { address: '192.168.1.42', netmask: '255.255.255.0', family: 'IPv4', mac: 'aa:bb:cc:dd:ee:ff', internal: false, cidr: '192.168.1.42/24' },
      ],
    };
    expect(selectPreferredLocalIPv4(mockNets)).toBe('192.168.1.42');

    const limiter = new JoinRateLimiter(5, 60_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) {
      expect(limiter.recordFailure('192.168.1.99', t0 + i * 1000)).toBe(false);
      expect(limiter.isBlocked('192.168.1.99', t0 + i * 1000)).toBe(false);
    }
    // 5th failure within 60s blocks the IP
    expect(limiter.recordFailure('192.168.1.99', t0 + 4000)).toBe(true);
    expect(limiter.isBlocked('192.168.1.99', t0 + 5000)).toBe(true);
    // Different IP remains unaffected
    expect(limiter.isBlocked('192.168.1.50', t0 + 5000)).toBe(false);
    // Window expires cleanly after 60s
    expect(limiter.isBlocked('192.168.1.99', t0 + 65_000)).toBe(false);
  });

  it('guards MediaSession position state invariants and formats real Indonesian lockscreen date/time', () => {
    expect(buildMediaPositionState(12, 0, 1)).toBeNull();
    expect(buildMediaPositionState(12, Number.NaN, 1)).toBeNull();
    expect(buildMediaPositionState(12, 200, 0)).toBeNull();
    expect(buildMediaPositionState(250, 200, 1.0)).toEqual({
      duration: 200,
      playbackRate: 1.0,
      position: 200,
    });
    expect(buildMediaPositionState(-5, 180, 0.87)).toEqual({
      duration: 180,
      playbackRate: 0.87,
      position: 0,
    });

    const sampleDate = new Date(2026, 7, 17, 9, 5); // Senin, 17 Agustus 2026 09:05
    expect(formatIndonesianLockscreenDateTime(sampleDate)).toEqual({
      dateLabel: 'Senin, 17 Agustus',
      timeLabel: '09:05',
    });
  });

  it('prevents removed playlist tracks and deleted playlists from resurrecting during cloud sync merge (local + remote tombstones)', async () => {
    const trackA = makeTrack('trackA', 'Lagu A', 'Artis A', 200);
    const trackB = makeTrack('trackB', 'Lagu B', 'Artis B', 210);
    const trackC = makeTrack('trackC', 'Lagu C', 'Artis C', 195);

    // Older remote vault still has trackB inside pl1 AND still has deleted playlist pl_del,
    // while remote also carries a remote tombstone deleting pl_remote_del!
    const olderRemote = buildCloudSyncPayload({
      activeDayKeys: ['2026-12-09'],
      totalSeconds: 600,
      statsById: {},
      localPlaylists: [
        { id: 'pl1', title: 'Focus Mix', tracks: [trackA, trackB, trackC], isSyncedWithYTMusic: true, createdAt: 100 },
        { id: 'pl_del', title: 'Old Playlist', tracks: [trackB], isSyncedWithYTMusic: true, createdAt: 90 },
      ],
      deletedPlaylistIds: ['pl_remote_del'],
      removedPlaylistTracks: { pl1: ['trackC_removed_elsewhere'] },
    });
    const decodedRemote = await decodeCloudSyncBlob(await encodeCloudSyncBlob(olderRemote));
    expect(decodedRemote).not.toBeNull();

    // Local state after user removed trackB from pl1 and deleted pl_del (while still holding pl_remote_del before sync)
    const localAfterRemoval = {
      activeDayKeys: ['2026-12-09'],
      totalSeconds: 600,
      statsById: {},
      localPlaylists: [
        { id: 'pl1', title: 'Focus Mix', tracks: [trackA], isSyncedWithYTMusic: true, createdAt: 100 },
        { id: 'pl_remote_del', title: 'Deleted On Phone', tracks: [trackA], isSyncedWithYTMusic: true, createdAt: 80 },
      ],
    };

    const tombstones = {
      deletedPlaylistIds: new Set(['pl_del']),
      removedPlaylistTracks: new Map([['pl1', new Set(['trackB'])]]),
    };

    const sanitized = applyPlaylistDeletionTombstones(decodedRemote!, tombstones);
    const merged = mergeCloudSyncState(localAfterRemoval, sanitized, tombstones);

    // Both locally deleted pl_del AND remotely deleted pl_remote_del must NOT exist
    expect(merged.localPlaylists.some((p) => p.id === 'pl_del')).toBe(false);
    expect(merged.localPlaylists.some((p) => p.id === 'pl_remote_del')).toBe(false);
    expect(merged.deletedPlaylistIds).toContain('pl_del');
    expect(merged.deletedPlaylistIds).toContain('pl_remote_del');

    // pl1 keeps trackA and merges non-removed remote trackC, while trackB stays removed
    const pl1 = merged.localPlaylists.find((p) => p.id === 'pl1');
    expect(pl1?.tracks.map((t) => t.id)).toEqual(['trackA', 'trackC']);
    expect(pl1?.tracks.some((t) => t.id === 'trackB')).toBe(false);

    // Wire format uses AURORA_SYNC_V2: raw deflate + Base64
    const nextBlob = await encodeCloudSyncBlob(buildCloudSyncPayload(merged));
    expect(nextBlob.startsWith(AURORA_SYNC_V2_PREFIX)).toBe(true);
    const decodedNext = await decodeCloudSyncBlob(nextBlob);
    expect(decodedNext?.playlists.map((p) => p.id)).toEqual(['pl1']);
    expect(decodedNext?.playlists[0]?.tracks.map((t) => t.id)).toEqual(['trackA', 'trackC']);
    expect(decodedNext?.deletedPlaylistIds).toContain('pl_del');
    expect(decodedNext?.removedPlaylistTracks['pl1']).toContain('trackB');
  });

  it('decodes legacy AURORA_SYNC_V1 blobs seamlessly and computes exact streak 0 when empty or broken', async () => {
    // Exact streak accuracy: empty or broken streak MUST return 0, never fake 1
    expect(computeStreakFromDayKeys([], '2026-12-10')).toBe(0);
    expect(computeStreakFromDayKeys(['2026-12-07', '2026-12-08'], '2026-12-10')).toBe(0);
    // Yesterday active keeps streak alive
    expect(computeStreakFromDayKeys(['2026-12-08', '2026-12-09'], '2026-12-10')).toBe(2);
    // Today active counts consecutive days
    expect(computeStreakFromDayKeys(['2026-12-08', '2026-12-09', '2026-12-10'], '2026-12-10')).toBe(3);

    const legacyV1 = encodeLegacyCloudSyncV1Blob({
      v: 1,
      updatedAt: 1_700_000_000_000,
      activeDayKeys: ['2026-12-09', '2026-12-10'],
      totalSeconds: 920,
      topTracks: [
        { id: 'abc12345', t: 'Legacy Song', a: 'Artist', c: 5, s: 920, lp: 1_700_000_000_000 },
      ],
      playlists: [
        { id: 'pl_v1', title: 'V1 Mix', createdAt: 500, tracks: [{ id: 'abc12345', t: 'Legacy Song', a: 'Artist' }] },
      ],
    });
    expect(legacyV1.startsWith(AURORA_SYNC_V1_PREFIX)).toBe(true);

    const decoded = await decodeCloudSyncBlob(legacyV1);
    expect(decoded).not.toBeNull();
    expect(decoded?.v).toBe(2);
    expect(decoded?.totalSeconds).toBe(920);
    expect(decoded?.activeDayKeys).toEqual(['2026-12-09', '2026-12-10']);
    expect(decoded?.playlists[0]?.title).toBe('V1 Mix');
    expect(decoded?.history).toEqual([]);
    expect(decoded?.deletedPlaylistIds).toEqual([]);
  });

  it('computes Listen Together NTP clock offset, target position prediction, micro speed-nudge, and aurora-sync deep links', () => {
    // NTP offset: server clock is +150ms ahead of local clock midpoint
    const offset = computeNtpClockOffsetMs(1000, 1100, 1200);
    expect(offset).toBe(150);

    const smoothed = smoothClockOffsetMs([140, 150, 9000], 155, 5);
    expect(smoothed.offsetMs).toBe(155);

    // Predicted position when playing: positionSeconds + (nowMs + offsetMs - updatedAtMs)/1000
    const predicted = predictTargetPositionSeconds({
      positionSeconds: 40.0,
      isPlaying: true,
      updatedAtMs: 10_000,
      nowMs: 12_000,
      clockOffsetMs: 500,
      durationSeconds: 200,
    });
    expect(predicted).toBeCloseTo(42.5, 3);

    // Paused room stays pinned at exact host positionSeconds
    expect(
      predictTargetPositionSeconds({
        positionSeconds: 40.0,
        isPlaying: false,
        updatedAtMs: 10_000,
        nowMs: 15_000,
        clockOffsetMs: 500,
      })
    ).toBe(40.0);

    // Drift < 0.20s -> aligned, restores 1.0x user rate
    const aligned = computeSyncDriftCorrection(50.10, 50.00, 1.0);
    expect(aligned.action).toBe('aligned');
    expect(aligned.nudgeFactor).toBe(1.0);
    expect(aligned.effectiveRate).toBe(1.0);

    // Drift +0.65s (behind host) -> micro speed-up within (1.0, 1.015]
    const behind = computeSyncDriftCorrection(50.65, 50.00, 1.0);
    expect(behind.action).toBe('nudge');
    expect(behind.nudgeFactor).toBeGreaterThan(1.0);
    expect(behind.nudgeFactor).toBeLessThanOrEqual(1.015);

    // Drift -0.90s (ahead of host) -> micro slow-down within [0.985, 1.0)
    const ahead = computeSyncDriftCorrection(49.10, 50.00, 1.0);
    expect(ahead.action).toBe('nudge');
    expect(ahead.nudgeFactor).toBeLessThan(1.0);
    expect(ahead.nudgeFactor).toBeGreaterThanOrEqual(0.985);

    // |Drift| > 1.50s -> hard seek and restore base playbackRate
    const hardSeek = computeSyncDriftCorrection(52.20, 50.00, 1.0);
    expect(hardSeek.action).toBe('seek');
    expect(hardSeek.nudgeFactor).toBe(1.0);
    expect(hardSeek.effectiveRate).toBe(1.0);

    // Custom protocol deep link & share URL parsing
    expect(parseAuroraDeepLink('aurora-sync://listen?room=AUR-7K9P')).toEqual({
      action: 'listen',
      roomCode: 'AUR-7K9P',
    });
    expect(parseRendererDeepLink('aurora-sync://listen?room=aur-4821')).toEqual({
      action: 'listen',
      roomCode: 'AUR-4821',
    });
    expect(parseAuroraDeepLink('aurora-sync://evil?room=AUR-1234')).toBeNull();
    expect(extractRoomCodeFromInput('https://aurora.naan.my.id/listen/AUR-9X2A')).toBe('AUR-9X2A');
    expect(extractRoomCodeFromInput('aur-1122')).toBe('AUR-1122');
  });

  it('compares SemVer accurately for In-App Auto-Update and strictly validates trusted release URLs', () => {
    expect(compareSemver('1.5.1', '1.5.0')).toBe(1);
    expect(compareSemver('1.10.0', '1.5.9')).toBe(1);
    expect(compareSemver('v1.5.0', '1.5.0')).toBe(0);
    expect(compareSemver('1.4.9', '1.5.0')).toBe(-1);

    expect(isNewerVersion('1.5.1', '1.5.0')).toBe(true);
    expect(isNewerVersion('2.0.0', '1.5.0')).toBe(true);
    expect(isNewerVersion('1.5.0', '1.5.0')).toBe(false);
    expect(isNewerVersion('1.4.0', '1.5.0')).toBe(false);

    // Strict allowlist: ONLY exact https://aurora.naan.my.id/ and https://github.com/hananchaliq/Aurora-Windows/
    expect(isTrustedReleaseUrl('https://github.com/hananchaliq/Aurora-Windows/releases/latest')).toBe(true);
    expect(isTrustedReleaseUrl('https://aurora.naan.my.id/downloads/Aurora-Windows-1.5.1.exe')).toBe(true);
    expect(isTrustedReleaseUrl('https://github.com/attacker/malware/releases/latest')).toBe(false);
    expect(isTrustedReleaseUrl('https://aurora.naan.my.id:8443/downloads/a.exe')).toBe(false);
    expect(isTrustedReleaseUrl('https://github.com:4433/hananchaliq/Aurora-Windows/releases')).toBe(false);
    expect(isTrustedReleaseUrl('http://aurora.naan.my.id/downloads/a.exe')).toBe(false);
    expect(isTrustedReleaseUrl('https://evil.example/github.com/release')).toBe(false);
    expect(isTrustedReleaseUrl('https://github.com.evil.example/release')).toBe(false);
    expect(isTrustedReleaseUrl('https://user:pass@github.com/hananchaliq/Aurora-Windows/release')).toBe(false);
    expect(isTrustedReleaseUrl('javascript:alert(1)')).toBe(false);
  });

  it('scores Spotify-to-YTMusic track matches cleanly and prunes offline cache via LRU limit', () => {
    const studioScore = scoreYTCandidateForSpotifyTrack(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSeconds: 200 },
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSeconds: 201 }
    );
    const liveRemixScore = scoreYTCandidateForSpotifyTrack(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSeconds: 200 },
      { title: 'Blinding Lights (Live Remix Cover)', artist: 'Random Band', durationSeconds: 245 }
    );
    expect(studioScore).toBeGreaterThan(0.9);
    expect(studioScore).toBeGreaterThan(liveRemixScore + 0.4);

    // OfflineStorageService LRU pruning verification with real temp files
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-offline-lru-'));
    try {
      const offlineDir = path.join(tmp, 'offline-audio');
      fs.mkdirSync(offlineDir, { recursive: true });
      const fileOld = path.join(offlineDir, 'oldTrack01.m4a');
      const fileNew = path.join(offlineDir, 'newTrack02.m4a');
      // 60 MB virtual index sizes (tiny actual disk files for fast test!)
      fs.writeFileSync(fileOld, Buffer.alloc(16));
      fs.writeFileSync(fileNew, Buffer.alloc(16));
      fs.writeFileSync(
        path.join(offlineDir, 'index.json'),
        JSON.stringify([
          {
            id: 'oldTrack01',
            track: makeTrack('oldTrack01', 'Old Song', 'A'),
            localPath: fileOld,
            fileSizeBytes: 60 * 1024 * 1024,
            downloadedAt: 1000,
            lastAccessedAt: 1000,
          },
          {
            id: 'newTrack02',
            track: makeTrack('newTrack02', 'New Song', 'B'),
            localPath: fileNew,
            fileSizeBytes: 60 * 1024 * 1024,
            downloadedAt: 2000,
            lastAccessedAt: 5000,
          },
        ])
      );

      const svc = new OfflineStorageService(tmp);
      expect(svc.getStorageStats().maxCacheMB).toBe(250);
      expect(svc.list().length).toBe(2);

      // Lower limit to 100 MB -> total 120 MB exceeds cap -> evicts least-recently-used oldTrack01
      const res = svc.setMaxCacheMB(100);
      expect(res.prunedCount).toBe(1);
      expect(res.trackCount).toBe(1);
      expect(res.records[0]?.id).toBe('newTrack02');
      expect(fs.existsSync(fileOld)).toBe(false);
      expect(fs.existsSync(fileNew)).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('preserves interior transparent holes & held objects while decontaminating edge halos in AI cutout alpha matte', () => {
    const w = 9;
    const h = 9;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
      const i = (y * w + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = a;
    };

    // Build solid dark-jacket subject ring around a 3x3 interior arm-gap hole (x=3..5, y=3..5)
    for (let y = 1; y <= 7; y++) {
      for (let x = 1; x <= 7; x++) {
        const inHole = x >= 3 && x <= 5 && y >= 3 && y <= 5;
        if (inHole) {
          // Faint background haze inside arm gap
          setPx(x, y, 220, 235, 255, 18);
        } else {
          setPx(x, y, 24, 30, 42, 248);
        }
      }
    }
    // Semi-transparent white sky halo pixel on outer shoulder edge (x=0, y=4)
    setPx(0, 4, 240, 245, 255, 140);

    const refined = refineCutoutAlphaMatte(rgba, w, h);

    // Interior arm-gap hole stays 100% transparent (never dilated shut)
    expect(refined[(4 * w + 4) * 4 + 3]).toBe(0);
    expect(refined[(3 * w + 3) * 4 + 3]).toBe(0);

    // Solid subject / held object stays 100% opaque
    expect(refined[(2 * w + 2) * 4 + 3]).toBe(255);
    expect(refined[(6 * w + 6) * 4 + 3]).toBe(255);

    // Edge halo pixel RGB is pulled toward nearby dark subject (away from 240+ sky bleed)
    expect(refined[(4 * w + 0) * 4]).toBeLessThan(180);
  });

  it('computes cyclic living 3D parallax and injects Apple/Android Live Photo JPEG metadata cleanly', () => {
    const rest = computeLivingParallaxMotion(0, false, 1080, 1920);
    expect(rest.bgScale).toBe(1);
    expect(rest.fgScale).toBe(1);
    expect(rest.fgTx).toBe(0);
    expect(rest.fgTy).toBe(0);
    expect(rest.fgRotDeg).toBe(0);

    const p0 = computeLivingParallaxMotion(0, true, 1080, 1920);
    const p1 = computeLivingParallaxMotion(1, true, 1080, 1920);
    expect(p0.bgScale).toBeCloseTo(1.024, 4);
    // Seamless cyclic loop at phase 0 == phase 1
    expect(p0.fgScale).toBeCloseTo(p1.fgScale, 5);
    expect(p0.fgTx).toBeCloseTo(p1.fgTx, 5);
    expect(p0.fgTy).toBeCloseTo(p1.fgTy, 5);
    expect(p0.fgRotDeg).toBeCloseTo(p1.fgRotDeg, 5);
    // Background moves opposite to foreground (true depth counter-parallax)
    expect(Math.sign(p0.bgTx)).toBe(-Math.sign(p0.fgTx));
    expect(Math.sign(p0.bgTy)).toBe(-Math.sign(p0.fgTy));

    // Live Photo JPEG metadata injection preserves SOI + body and embeds ContentIdentifier
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x11, 0x22, 0xff, 0xd9]);
    const uuid = '12345678-ABCD-4EF0-9123-456789ABCDEF';
    const tagged = injectLivePhotoJpegMetadata(fakeJpeg, uuid);
    expect(tagged[0]).toBe(0xff);
    expect(tagged[1]).toBe(0xd8);
    expect(tagged[tagged.length - 2]).toBe(0xff);
    expect(tagged[tagged.length - 1]).toBe(0xd9);
    expect(tagged.toString('ascii')).toContain(uuid);
    expect(tagged.toString('utf8')).toContain('apple:ContentIdentifier');
  });

  it('computes real beat-reactive bass/RMS energy and asymmetric envelope smoothing', () => {
    const silentFreq = new Uint8Array(128);
    const silentTime = new Uint8Array(256).fill(128);
    const silent = computeAudioEnergyFromBuffers(silentFreq, silentTime);
    expect(silent.isLiveSignal).toBe(false);
    expect(silent.bass).toBe(0);
    expect(silent.rms).toBe(0);

    const kickFreq = new Uint8Array(128);
    for (let i = 0; i < 6; i++) kickFreq[i] = 230;
    for (let i = 6; i < 40; i++) kickFreq[i] = 120;
    const kickTime = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      kickTime[i] = Math.round(128 + Math.sin((i / 256) * Math.PI * 8) * 90);
    }
    const loud = computeAudioEnergyFromBuffers(kickFreq, kickTime);
    expect(loud.isLiveSignal).toBe(true);
    expect(loud.bass).toBeGreaterThan(0.7);
    expect(loud.rms).toBeGreaterThan(0.5);
    expect(loud.beat).toBeGreaterThan(0.65);
    expect(loud.bars.length).toBe(4);

    // Attack rises faster than release decays
    const attack = smoothAudioEnergyFrame(ZERO_AUDIO_ENERGY, loud);
    const release = smoothAudioEnergyFrame(loud, ZERO_AUDIO_ENERGY);
    expect(attack.bass / loud.bass).toBeGreaterThan(0.5);
    expect((loud.bass - release.bass) / loud.bass).toBeLessThan(0.25);
  });

  it('formats time-aware Home greetings cleanly for signed-in users and guests', () => {
    expect(getGreetingSlot(7)).toEqual({ label: 'Selamat Pagi', period: 'morning' });
    expect(getGreetingSlot(12)).toEqual({ label: 'Selamat Siang', period: 'noon' });
    expect(getGreetingSlot(17)).toEqual({ label: 'Selamat Sore', period: 'afternoon' });
    expect(getGreetingSlot(22)).toEqual({ label: 'Selamat Malam', period: 'night' });
    expect(getGreetingSlot(2)).toEqual({ label: 'Selamat Malam', period: 'night' });

    const nightDate = new Date(2026, 11, 10, 21, 30);
    expect(
      formatHomeGreeting(
        { isSignedIn: true, profile: { displayName: 'Hanan Fadhilah' } },
        nightDate
      )
    ).toEqual({
      text: 'Selamat Malam, Hanan',
      label: 'Selamat Malam',
      firstName: 'Hanan',
      period: 'night',
    });

    // Guests or generic fallback labels show greeting without trailing comma
    expect(formatHomeGreeting({ isSignedIn: false }, nightDate).text).toBe('Selamat Malam');
    expect(
      extractFirstName({ isSignedIn: true, profile: { displayName: 'Akun YouTube Music' } })
    ).toBeNull();
    expect(
      extractFirstName({ isSignedIn: true, profile: { displayName: '   ' } })
    ).toBeNull();
  });

  it('keeps native Apple InnerTube clients anonymous even when user is signed in (prevents HTTP 400)', () => {
    const anonPlan = buildStreamAttemptPlan(false);
    const authPlan = buildStreamAttemptPlan(true);
    const dlAuthPlan = buildDownloadAttemptPlan(true);

    expect(anonPlan.length).toBeGreaterThanOrEqual(4);
    expect(anonPlan[0].profile.clientName).toBe('VISIONOS');
    expect(anonPlan.every((a) => !a.useSession)).toBe(true);
    expect(anonPlan.some((a) => a.profile.clientName === 'WEB_REMIX')).toBe(false);

    // Signed-in plan MUST try anonymous VISIONOS / IOS_PRODUCER first and NEVER attach web cookies to them
    expect(authPlan[0].profile.clientName).toBe('VISIONOS');
    expect(authPlan[0].useSession).toBe(false);
    for (const step of authPlan) {
      if (step.profile.clientName !== 'WEB_REMIX') {
        expect(step.useSession).toBe(false);
      }
    }
    const lastAuth = authPlan[authPlan.length - 1];
    expect(lastAuth.profile.clientName).toBe('WEB_REMIX');
    expect(lastAuth.useSession).toBe(true);

    // Download attempt plan shares the exact same safety invariant
    expect(dlAuthPlan[0].profile.clientName).toBe('VISIONOS');
    expect(dlAuthPlan[0].useSession).toBe(false);
    expect(dlAuthPlan.filter((a) => a.useSession).every((a) => a.profile.clientName === 'WEB_REMIX')).toBe(true);
  });

  it('parses stream URL expire timestamps cleanly and caps cache TTL safely', () => {
    const now = 1_700_000_000_000;
    const oneHourLaterSec = Math.floor((now + 3600_000) / 1000);
    const tenHoursLaterSec = Math.floor((now + 10 * 3600_000) / 1000);

    expect(
      parseStreamExpiryMs(`https://rr1---sn.googlevideo.com/videoplayback?expire=${oneHourLaterSec}`, now)
    ).toBe(oneHourLaterSec * 1000);
    // Capped to 3h max even if query param is 10h away
    expect(
      parseStreamExpiryMs(`https://rr1---sn.googlevideo.com/videoplayback?expire=${tenHoursLaterSec}`, now)
    ).toBe(now + 3 * 3600_000);
    // Invalid / missing / already-expired falls back cleanly
    const alreadyExpiredSec = Math.floor((now - 60_000) / 1000);
    expect(
      parseStreamExpiryMs(`https://rr1---sn.googlevideo.com/videoplayback?expire=${alreadyExpiredSec}`, now)
    ).toBe(now + 3 * 3600_000);
    expect(parseStreamExpiryMs('https://rr1---sn.googlevideo.com/videoplayback', now)).toBe(
      now + 3 * 3600_000
    );
    expect(parseStreamExpiryMs('not-a-url', now)).toBe(now + 3 * 3600_000);
  });

  it('strips web auth headers on native Apple clients in innerTubePost while preserving them on WEB_REMIX', async () => {
    const fakeSession = {
      cookies: { SAPISID: 'test_sapisid_value', SID: 'test_sid_value' },
      updatedAt: Date.now(),
    };
    const capturedHeaders: Array<{ client: string; cookie: string | undefined; auth: string | undefined }> = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('sw.js_data') || url.includes('/watch?v=')) {
        return new Response('{"VISITOR_DATA":"Cg1234567890abcdefgh"}', { status: 200 });
      }
      const body = JSON.parse(String(init?.body || '{}'));
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedHeaders.push({
        client: String(body?.context?.client?.clientName || ''),
        cookie: headers.Cookie,
        auth: headers.Authorization,
      });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    try {
      await innerTubePost('player', { videoId: 'tAcnQYvPl1s' }, INNERTUBE_PROFILES.visionOS01, fakeSession);
      await innerTubePost('player', { videoId: 'tAcnQYvPl1s' }, INNERTUBE_PROFILES.webRemix, fakeSession);

      expect(capturedHeaders[0]).toEqual({
        client: 'VISIONOS',
        cookie: undefined,
        auth: undefined,
      });
      expect(capturedHeaders[1].client).toBe('WEB_REMIX');
      expect(capturedHeaders[1].cookie).toContain('SAPISID=test_sapisid_value');
      expect(capturedHeaders[1].auth).toMatch(/^SAPISIDHASH \d+_[a-f0-9]{40}$/);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('resolves playable audio stream when signed in without sending cookies to VISIONOS and supports per-video cache eviction', async () => {
    clearStreamCache();
    const fakeSession = {
      cookies: { SAPISID: 'test_sapisid_value', SID: 'test_sid_value' },
      updatedAt: Date.now(),
    };
    const seenPlayerCalls: Array<{ clientName: string; hasCookie: boolean; hasAuth: boolean }> = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('sw.js_data') || url.includes('/watch?v=')) {
        return new Response('{"VISITOR_DATA":"Cg1234567890abcdefgh"}', { status: 200 });
      }
      if (url.includes('/youtubei/v1/player')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const headers = (init?.headers || {}) as Record<string, string>;
        seenPlayerCalls.push({
          clientName: String(body?.context?.client?.clientName || ''),
          hasCookie: Boolean(headers.Cookie),
          hasAuth: Boolean(headers.Authorization),
        });
        return new Response(
          JSON.stringify({
            playabilityStatus: { status: 'OK' },
            videoDetails: { lengthSeconds: '112' },
            streamingData: {
              adaptiveFormats: [
                {
                  itag: 251,
                  url: 'https://rr1---sn.googlevideo.com/videoplayback?itag=251&expire=1999999999',
                  mimeType: 'audio/webm; codecs="opus"',
                  bitrate: 134000,
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('googlevideo.com/videoplayback')) {
        return new Response(new Uint8Array([1, 2, 3, 4]), { status: 206 });
      }
      return new Response('not found', { status: 404 });
    });

    try {
      const resolved = await resolveAudioStream('tAcnQYvPl1s', 'high', true, fakeSession);
      expect(resolved.badge).toBe('OPUS 134K');
      expect(resolved.userAgent).toBe(INNERTUBE_PROFILES.visionOS01.userAgent);
      expect(seenPlayerCalls.length).toBe(1);
      expect(seenPlayerCalls[0]).toEqual({
        clientName: 'VISIONOS',
        hasCookie: false,
        hasAuth: false,
      });

      // Second call uses cache without hitting player endpoint again
      await resolveAudioStream('tAcnQYvPl1s', 'high', false, fakeSession);
      expect(seenPlayerCalls.length).toBe(1);

      // Per-video cache eviction forces fresh resolution on next call
      clearStreamCacheForVideo('tAcnQYvPl1s');
      await resolveAudioStream('tAcnQYvPl1s', 'high', false, fakeSession);
      expect(seenPlayerCalls.length).toBe(2);
    } finally {
      fetchMock.mockRestore();
      clearStreamCache();
    }
  });

  it('bounds AuroraAudioEngine auto-retry to 1x on media error without infinite loop on play events', async () => {
    const prevWindow = (globalThis as any).window;
    const prevAudio = (globalThis as any).Audio;
    const prevLocalStorage = (globalThis as any).localStorage;

    const listeners = new Map<string, Set<() => void>>();
    let srcAttr: string | null = null;
    const fakeAudio = {
      crossOrigin: '',
      preload: 'auto',
      volume: 1,
      playbackRate: 1,
      currentTime: 0,
      duration: 120,
      readyState: 0,
      paused: true,
      get src() {
        return srcAttr ?? '';
      },
      set src(v: string) {
        srcAttr = v;
      },
      getAttribute(name: string) {
        return name === 'src' ? srcAttr : null;
      },
      removeAttribute(name: string) {
        if (name === 'src') srcAttr = null;
      },
      load() {},
      pause() {
        this.paused = true;
      },
      play: vi.fn(async function (this: any) {
        this.paused = false;
        // HTML5 spec queues 'play' immediately when paused->false BEFORE audio buffers!
        for (const fn of listeners.get('play') || []) fn();
      }),
      addEventListener(type: string, fn: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        listeners.get(type)?.delete(fn);
      },
    };
    const fire = (type: string) => {
      for (const fn of listeners.get(type) || []) fn();
    };

    const resolveStream = vi.fn(async (_id: string, _q: string, force: boolean) => ({
      streamUrl: `http://127.0.0.1:43210/proxy/sec/stream/${force ? 'fresh' : 'initial'}`,
      durationSeconds: 120,
      bitrate: 134000,
      badge: 'OPUS 134K',
      isOffline: false,
    }));
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    (globalThis as any).Audio = function MockAudio() {
      return fakeAudio;
    };
    (globalThis as any).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      auroraAPI: {
        onMediaKey: () => () => {},
        yt: {
          resolveStream,
          getNext: vi.fn(async () => []),
        },
        lyrics: {
          fetch: vi.fn(async () => null),
          sponsorBlock: vi.fn(async () => []),
        },
        sync: {
          onStateChanged: () => () => {},
          onRemoteSync: () => () => {},
          broadcast: vi.fn(async () => {}),
        },
      },
    };

    let engine: { playTrack: (...a: any[]) => Promise<void>; getSnapshot: () => any; dispose: () => void } | null = null;
    try {
      vi.resetModules();
      const { AuroraAudioEngine } = await import('../src/core/audioEngine');
      engine = new AuroraAudioEngine();
      const track = makeTrack('tAcnQYvPl1s', 'MONTAGEM ELDER', 'dj Samir', 112);
      await engine.playTrack(track, [track], 'search');
      expect(resolveStream).toHaveBeenCalledTimes(1);
      expect(engine.getSnapshot().playbackError).toBeNull();

      // 1) Spurious error while src is cleared MUST be ignored
      fakeAudio.removeAttribute('src');
      fire('error');
      expect(resolveStream).toHaveBeenCalledTimes(1);
      expect(engine.getSnapshot().playbackError).toBeNull();

      // 2) First real media error triggers exactly 1 silent force-refresh retry
      fakeAudio.src = 'http://127.0.0.1:43210/proxy/sec/stream/initial';
      fire('error');
      await new Promise((r) => setTimeout(r, 20));
      expect(resolveStream).toHaveBeenCalledTimes(2);
      expect(resolveStream).toHaveBeenLastCalledWith('tAcnQYvPl1s', 'high', true);

      // 3) Second media error AFTER 'play' fired (without 'playing') MUST NOT retry again (no infinite loop!)
      fire('error');
      await new Promise((r) => setTimeout(r, 20));
      expect(resolveStream).toHaveBeenCalledTimes(2);
      expect(engine.getSnapshot().playbackError).toBeTruthy();

      // 4) Once real playback resumes ('playing' event), retry budget resets cleanly
      fire('playing');
      fire('error');
      await new Promise((r) => setTimeout(r, 20));
      expect(resolveStream).toHaveBeenCalledTimes(3);
    } finally {
      engine?.dispose();
      (globalThis as any).window = prevWindow;
      (globalThis as any).Audio = prevAudio;
      (globalThis as any).localStorage = prevLocalStorage;
    }
  });

  it('rejects off-theme history/liked tracks in theme-aware Smart Shuffle while keeping on-theme history and spacing artists', () => {
    const seed = makeTrack('seed_galau', 'Satu Bulan (Akustik)', 'Bernadya', 210, 80_000_000);
    const matchingRadio = makeTrack('rad_1', 'Sial', 'Mahalini', 235, 110_000_000);
    const matchingHistory = makeTrack('hist_galau', 'Hati-Hati di Jalan', 'Tulus', 240, 150_000_000);
    const offThemeMetal = makeTrack('hist_metal', 'Psychosocial (Heavy Metal)', 'Slipknot', 280, 200_000_000);
    const offThemeKoplo = makeTrack('hist_koplo', 'Rungkad (Dangdut Koplo)', 'Happy Asmara', 240, 120_000_000);

    // Opposite energy + disjoint clusters produce low compatibility (< 0.45)
    const seedProfile = analyzeTrackTheme(seed);
    const metalProfile = analyzeTrackTheme(offThemeMetal);
    const koploProfile = analyzeTrackTheme(offThemeKoplo);
    const galauProfile = analyzeTrackTheme(matchingHistory);
    expect(themeCompatibility(seedProfile, galauProfile)).toBeGreaterThanOrEqual(0.6);
    expect(themeCompatibility(seedProfile, metalProfile)).toBeLessThan(0.35);
    expect(themeCompatibility(seedProfile, koploProfile)).toBeLessThan(0.35);

    const curated = curateNextTracks(
      {
        seed,
        radioCandidates: [matchingRadio],
        ytMusicHistory: [offThemeMetal, offThemeKoplo, matchingHistory],
        likedTrackIDs: new Set(['hist_metal', 'hist_koplo', 'hist_galau']),
        localRecent: [offThemeKoplo],
        recentlyPlayedSessionIDs: new Set(),
        allowJitter: false,
      },
      10
    );

    // Off-theme history & liked songs MUST NEVER hijack a calm galau ballad queue!
    expect(curated.some((t) => t.id === 'hist_metal')).toBe(false);
    expect(curated.some((t) => t.id === 'hist_koplo')).toBe(false);
    expect(curated.some((t) => t.id === 'rad_1')).toBe(true);
    expect(curated.some((t) => t.id === 'hist_galau')).toBe(true);

    // smartShuffleQueue enforces artist-spacing interleave pass (no consecutive same primary artist when avoidable)
    const playlist = [
      makeTrack('s0', 'Intro Ballad', 'Artist A'),
      makeTrack('s1', 'Song A1', 'Artist A'),
      makeTrack('s2', 'Song A2', 'Artist A'),
      makeTrack('s3', 'Song A3', 'Artist A'),
      makeTrack('s4', 'Song B1', 'Artist B'),
      makeTrack('s5', 'Song C1', 'Artist C'),
      makeTrack('s6', 'Song D1', 'Artist D'),
    ];
    const shuffled = smartShuffleQueue(playlist, playlist[0], [], new Set(), new Set(), undefined, false);
    expect(shuffled[0]?.id).toBe('s0');
    expect(shuffled.length).toBe(playlist.length);
    for (let i = 1; i < shuffled.length; i++) {
      expect(shuffled[i].artist).not.toBe(shuffled[i - 1].artist);
    }
  });

  it('parses LRC [offset:], colon fractions, ELRC <mm:ss.xx> words, skips MV scaling, preserves & bands, and extracts synced YT timedLyricsData', () => {
    // 1) [offset:+500] shifts timestamps 0.5s earlier, [mm:ss:xx] colon fractions & ELRC <mm:ss.xx> tags
    const elrc = [
      '[offset:+500]',
      '[00:10.50]<00:10.50>Hello <00:11.00>world <00:11.50>tonight',
      '[00:14:50]Second line with colon fraction',
      '[00:16.00]',
      '[00:18.00]Short blank before this must NOT create filler',
      '[00:22.00]',
      '[00:28.50]After real 6.5s gap breather appears',
      '[00:35.00]',
    ].join('\n');

    const lines = parseLRC(elrc);
    expect(lines[0]?.timeSeconds).toBeCloseTo(10.0, 2);
    expect(lines[0]?.text).toBe('Hello world tonight');
    expect(lines[0]?.text).not.toContain('<');
    expect(lines[0]?.words?.length).toBe(3);
    expect(lines[0]?.words?.[1]?.timeSeconds).toBeCloseTo(10.5, 2);

    expect(lines[1]?.timeSeconds).toBeCloseTo(14.0, 2);
    // Short 2s blank at 00:16.00 -> NOT emitted; 6.5s blank at 00:22.00 -> emitted as '•••'; trailing 00:35.00 -> NOT emitted
    expect(lines.filter((l) => l.text === '•••').length).toBe(1);
    expect(lines[lines.length - 1]?.text).toBe('After real 6.5s gap breather appears');

    // Binary search findActiveLyricIndex with unified 0.15 * playbackRate lead & user calibration offset
    expect(findActiveLyricIndex(lines, 9.9, 1.0, 0)).toBe(0);
    expect(findActiveLyricIndex(lines, 13.5, 1.0, 0.4)).toBe(1);

    // 2) CRITICAL: Normal Music Video with longer duration (intro/outro) MUST NOT linearly stretch studio lyrics!
    const mvLyrics = buildTrackLyrics(
      {
        syncedLrc: '[00:10.00]Satu\n[00:20.00]Dua\n[00:30.00]Tiga\n[00:40.00]Empat',
        lrcDurationSeconds: 180,
        source: 'LRCLIB Synced',
      },
      230,
      'Blinding Lights (Official Music Video)'
    );
    expect(mvLyrics?.isSynced).toBe(true);
    expect(mvLyrics?.lines[0]?.timeSeconds).toBeCloseTo(10.0, 2);
    expect(mvLyrics?.lines[3]?.timeSeconds).toBeCloseTo(40.0, 2);

    // 3) Preserves '&' band names and cleans VEVO/Official/Topic/Records + Tier 1 dash-title split
    expect(cleanArtistForLyrics('Simon & Garfunkel - Topic')).toBe('Simon & Garfunkel');
    expect(cleanArtistForLyrics('Above & Beyond Official')).toBe('Above & Beyond');
    expect(cleanArtistForLyrics('TheWeekndVEVO')).toBe('TheWeekndVEVO');
    expect(cleanArtistForLyrics('The Weeknd VEVO')).toBe('The Weeknd');
    expect(
      evaluateLyricsCandidate('The Weeknd - Blinding Lights (Official Audio)', 'Random Uploader', 200, {
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        duration: 201,
        syncedLyrics: '[00:10.00]A\n[00:20.00]B\n[00:30.00]C\n[00:40.00]D',
      }).valid
    ).toBe(true);

    // 4) YT Music timedLyricsData with cueRange.startTimeMilliseconds extracts as synced LRC (isSynced === true)
    const ytTimedBrowse = {
      contents: {
        timedLyricsRenderer: {
          timedLyricsData: [
            { lyricLine: 'First synced line', cueRange: { startTimeMilliseconds: '12340' } },
            { lyricLine: 'Second synced line', cueRange: { startTimeMilliseconds: '16500' } },
            { lyricLine: 'Third synced line', cueRange: { startTimeMilliseconds: '21000' } },
            { lyricLine: 'Fourth synced line', cueRange: { startTimeMilliseconds: '25800' } },
          ],
        },
      },
    };
    const ytLrc = extractYTMusicLyricsFromBrowse(ytTimedBrowse);
    expect(ytLrc).toContain('[00:12.34]First synced line');
    const ytPayload = extractYTMusicLyricsPayloadFromBrowse(ytTimedBrowse);
    expect(ytPayload?.syncedLrc).toBeTruthy();
    const builtYt = buildTrackLyrics(ytPayload, 200, 'Some Song');
    expect(builtYt?.isSynced).toBe(true);
    expect(builtYt?.lines[0]?.timeSeconds).toBeCloseTo(12.34, 2);
  });

  it('handles AuroraAudioEngine smooth pause/resume fades, idempotent MediaSession, shuffle/queue invariants, and normal-playlist autoplay hydration', async () => {
    const prevWindow = (globalThis as any).window;
    const prevAudio = (globalThis as any).Audio;
    const prevLocalStorage = (globalThis as any).localStorage;
    const prevNavigator = (globalThis as any).navigator;

    const listeners = new Map<string, Set<() => void>>();
    const mediaHandlers = new Map<string, (...args: any[]) => void>();
    let srcAttr: string | null = null;
    const volumeHistory: number[] = [];

    const fakeAudio: any = {
      crossOrigin: '',
      preload: 'auto',
      _volume: 0.85,
      get volume() {
        return this._volume;
      },
      set volume(v: number) {
        this._volume = v;
        volumeHistory.push(v);
      },
      playbackRate: 1,
      currentTime: 0,
      duration: 200,
      readyState: 4,
      paused: true,
      get src() {
        return srcAttr ?? '';
      },
      set src(v: string) {
        srcAttr = v;
      },
      getAttribute(name: string) {
        return name === 'src' ? srcAttr : null;
      },
      removeAttribute(name: string) {
        if (name === 'src') srcAttr = null;
      },
      load() {},
      pause: vi.fn(function (this: any) {
        this.paused = true;
        for (const fn of listeners.get('pause') || []) fn();
      }),
      play: vi.fn(async function (this: any) {
        this.paused = false;
        for (const fn of listeners.get('play') || []) fn();
        for (const fn of listeners.get('playing') || []) fn();
      }),
      addEventListener(type: string, fn: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        listeners.get(type)?.delete(fn);
      },
    };

    const radioNextTrack = makeTrack('radio_auto_1', 'Satu Bulan (Akustik)', 'Bernadya', 210, 80_000_000);
    const resolveStream = vi.fn(async (id: string) => ({
      streamUrl: `http://127.0.0.1:43210/proxy/sec/stream/${id}`,
      durationSeconds: 200,
      bitrate: 134000,
      badge: 'OPUS 134K',
      isOffline: false,
      expiresAt: Date.now() + 3600_000,
    }));
    const getNext = vi.fn(async () => [radioNextTrack]);

    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    (globalThis as any).Audio = function MockAudio() {
      return fakeAudio;
    };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        mediaSession: {
          playbackState: 'none',
          setActionHandler: (action: string, handler: (...args: any[]) => void) => {
            mediaHandlers.set(action, handler);
          },
          setPositionState: () => {},
        },
      },
    });
    (globalThis as any).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      auroraAPI: {
        onMediaKey: () => () => {},
        yt: { resolveStream, getNext },
        lyrics: { fetch: vi.fn(async () => null), sponsorBlock: vi.fn(async () => []) },
        sync: {
          onStateChanged: () => () => {},
          onRemoteSync: () => () => {},
          broadcast: vi.fn(async () => {}),
        },
      },
    };

    let engine: any = null;
    try {
      vi.resetModules();
      const { AuroraAudioEngine } = await import('../src/core/audioEngine');
      engine = new AuroraAudioEngine();

      const t1 = makeTrack('p1', 'Sial', 'Mahalini', 210, 90_000_000);
      const t2 = makeTrack('p2', 'Hati-Hati di Jalan', 'Tulus', 220, 120_000_000);
      const t3 = makeTrack('p3', 'Komang', 'Raim Laode', 215, 100_000_000);
      const t4 = makeTrack('p4', 'Tak Segampang Itu', 'Anggi Marito', 225, 95_000_000);

      // 1) Play normal 4-track playlist (wait for initial 180ms fade-in to reach full volume)
      await engine.playTrack(t1, [t1, t2, t3, t4], 'playlist');
      await new Promise((r) => setTimeout(r, 210));
      expect(engine.getSnapshot().queue.map((t: Track) => t.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
      expect(engine.getSnapshot().isPlaying).toBe(true);
      expect(fakeAudio.volume).toBeGreaterThan(0.75);

      // 2) Smooth pause ramps volume down before pausing, and mid-fade play cancels pause!
      volumeHistory.length = 0;
      const pauseCallsBefore = fakeAudio.pause.mock.calls.length;
      engine.smoothPause(100);
      expect(engine.getSnapshot().isPlaying).toBe(false);
      // Mid-fade resume cancels the scheduled pause immediately and ramps back up!
      await new Promise((r) => setTimeout(r, 35));
      expect(volumeHistory.some((v) => v < 0.8)).toBe(true);
      await engine.smoothResume(60);
      await new Promise((r) => setTimeout(r, 100));
      expect(fakeAudio.pause.mock.calls.length).toBe(pauseCallsBefore);
      expect(fakeAudio.paused).toBe(false);
      expect(engine.getSnapshot().isPlaying).toBe(true);
      expect(fakeAudio.volume).toBeGreaterThan(0.75);

      // Full smooth pause completes fade-out and actually pauses audio
      engine.smoothPause(60);
      await new Promise((r) => setTimeout(r, 110));
      expect(fakeAudio.paused).toBe(true);

      // 3) Idempotent MediaSession 'pause' and 'play' (never toggle!)
      const pauseHandler = mediaHandlers.get('pause');
      const playHandler = mediaHandlers.get('play');
      expect(pauseHandler).toBeTruthy();
      expect(playHandler).toBeTruthy();
      pauseHandler!(); // Already paused -> MUST stay paused, NOT toggle to play!
      await new Promise((r) => setTimeout(r, 20));
      expect(fakeAudio.paused).toBe(true);

      playHandler!(); // Resumes cleanly
      await new Promise((r) => setTimeout(r, 30));
      expect(fakeAudio.paused).toBe(false);
      playHandler!(); // Already playing -> MUST stay playing, NOT toggle to pause!
      await new Promise((r) => setTimeout(r, 30));
      expect(fakeAudio.paused).toBe(false);

      // 4) playNextInQueue & removeFromQueueAt deduplicate & sync originalPlaylistOrder
      engine.playNextInQueue(t4);
      expect(engine.getSnapshot().queue.map((t: Track) => t.id)).toEqual(['p1', 'p4', 'p2', 'p3']);
      engine.removeFromQueueAt(2); // removes p2
      expect(engine.getSnapshot().queue.map((t: Track) => t.id)).toEqual(['p1', 'p4', 'p3']);

      // 5) cycleShuffleMode preserves currentTrack index invariant across off -> standard -> smart -> off
      engine.cycleShuffleMode(); // -> standard
      expect(engine.getSnapshot().shuffleMode).toBe('standard');
      let snap = engine.getSnapshot();
      expect(snap.queue[snap.currentIndex]?.id).toBe(snap.currentTrack?.id);

      engine.cycleShuffleMode(); // -> smart
      expect(engine.getSnapshot().shuffleMode).toBe('smart');
      await new Promise((r) => setTimeout(r, 20));

      engine.cycleShuffleMode(); // -> off (restores original order cleanly without removed p2!)
      snap = engine.getSnapshot();
      expect(snap.shuffleMode).toBe('off');
      expect(snap.queue[snap.currentIndex]?.id).toBe(snap.currentTrack?.id);
      expect(snap.queue.some((t: Track) => t.id === 'p2')).toBe(false);

      // 6) previousTrack checks live audio.currentTime > 3.5 to restart instead of skipping
      await engine.jumpToQueueIndex(1); // now on p4
      fakeAudio.currentTime = 12;
      await engine.previousTrack();
      expect(engine.getSnapshot().currentTrack?.id).toBe('p4');
      expect(fakeAudio.currentTime).toBe(0);

      // 7) CRITICAL BUG FIX: Normal playlist (>2 tracks) reaching end with shuffleMode:'off' & autoplayEnabled:true
      //    MUST hydrate & append curated radio tracks and play the next curated track!
      await engine.playTrack(t1, [t1, t2, t3], 'playlist');
      await engine.jumpToQueueIndex(2); // last track t3
      expect(engine.getSnapshot().currentIndex).toBe(2);
      await engine.nextTrack(true, false);
      const afterEnd = engine.getSnapshot();
      expect(afterEnd.queue.length).toBeGreaterThan(3);
      expect(afterEnd.currentTrack?.id).toBe('radio_auto_1');
      expect(afterEnd.currentIndex).toBe(3);

      // 8) reorderQueueItem & clearUpNext
      engine.addToQueue(t4);
      engine.addToQueue(makeTrack('p5', 'Extra Song', 'Extra Artist', 200));
      const beforeReorder = engine.getSnapshot().queue.map((t: Track) => t.id);
      const curIdx = engine.getSnapshot().currentIndex;
      engine.reorderQueueItem(curIdx + 1, curIdx + 2);
      const afterReorder = engine.getSnapshot().queue.map((t: Track) => t.id);
      expect(afterReorder[curIdx + 1]).toBe(beforeReorder[curIdx + 2]);
      engine.clearUpNext();
      expect(engine.getSnapshot().queue.length).toBe(curIdx + 1);

      // 9) M6: turning shuffle OFF while playing a smart-injected track preserves Back history
      //    (currently playing radio_auto_1 at index 3 after [p1, p2, p3])
      engine.cycleShuffleMode(); // -> standard
      engine.cycleShuffleMode(); // -> smart
      await new Promise((r) => setTimeout(r, 20));
      engine.cycleShuffleMode(); // -> off
      const restoredSmart = engine.getSnapshot();
      expect(restoredSmart.shuffleMode).toBe('off');
      expect(restoredSmart.currentTrack?.id).toBe('radio_auto_1');
      expect(restoredSmart.currentIndex).toBe(3);
      expect(restoredSmart.queue.slice(0, 3).map((t: Track) => t.id)).toEqual(['p1', 'p2', 'p3']);
      expect(restoredSmart.queue[restoredSmart.currentIndex]?.id).toBe('radio_auto_1');

      // 10) HIGH-1: 'ended' under repeatMode === 'one' restarts via smoothResume and restores full volume
      engine.cycleRepeatMode(); // off -> all
      engine.cycleRepeatMode(); // all -> one
      expect(engine.getSnapshot().repeatMode).toBe('one');
      fakeAudio.paused = true;
      fakeAudio.volume = 0.001;
      for (const fn of listeners.get('ended') || []) fn();
      await new Promise((r) => setTimeout(r, 170));
      expect(fakeAudio.paused).toBe(false);
      expect(fakeAudio.volume).toBeGreaterThan(0.75);

      // 11) LOW-18: setSleepTimer guards NaN / Infinity / non-positive cleanly
      engine.setSleepTimer(Number.NaN);
      expect(engine.getSnapshot().sleepTimerRemainingSeconds).toBeNull();
      engine.setSleepTimer(Number.POSITIVE_INFINITY);
      expect(engine.getSnapshot().sleepTimerRemainingSeconds).toBeNull();
    } finally {
      engine?.dispose();
      (globalThis as any).window = prevWindow;
      (globalThis as any).Audio = prevAudio;
      (globalThis as any).localStorage = prevLocalStorage;
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: prevNavigator,
      });
    }
  });

  it('enforces strict sparse-metadata theme gating (M7), excludes 8D/Reverb from speed scaling (M8), and rejects null/duplicate YT timedLyricsData (M1)', () => {
    // M7: Two generic English tracks without cluster/vibe signals MUST NOT pass the off-radio theme gate
    const genericSeed = makeTrack('gen_seed', 'Midnight Drive Home', 'Lisa & Friends', 210, 5_000_000);
    const unrelatedHistory = makeTrack('gen_hist', 'Morning Crush Walk', 'Ran Away Band', 205, 8_000_000);
    const radioMatch = makeTrack('gen_rad', 'Radio Matched Song', 'Radio Artist', 200, 10_000_000);

    // Noisy tokens ('drive', 'lisa', 'crush', 'ran') must NOT misclassify generic English songs
    expect(analyzeTrackTheme(genericSeed).clusters.size).toBe(0);
    expect(analyzeTrackTheme(unrelatedHistory).clusters.size).toBe(0);
    expect(themeCompatibility(analyzeTrackTheme(genericSeed), analyzeTrackTheme(unrelatedHistory))).toBeLessThan(0.45);

    const curated = curateNextTracks(
      {
        seed: genericSeed,
        radioCandidates: [radioMatch],
        ytMusicHistory: [unrelatedHistory],
        likedTrackIDs: new Set(['gen_hist']),
        localRecent: [unrelatedHistory],
        recentlyPlayedSessionIDs: new Set(),
        allowJitter: false,
      },
      10
    );
    expect(curated.some((t) => t.id === 'gen_hist')).toBe(false);
    expect(curated.some((t) => t.id === 'gen_rad')).toBe(true);

    // M8: Standalone 8D / Reverb titles must NOT scale LRC timestamps linearly; genuine Slowed still scales
    const sampleLrc = '[00:10.00]Line 1\n[00:20.00]Line 2\n[00:30.00]Line 3\n[00:40.00]Line 4';
    const eightD = buildTrackLyrics(
      { syncedLrc: sampleLrc, lrcDurationSeconds: 180, source: 'LRCLIB Synced' },
      230,
      'Blinding Lights (8D Audio Reverb)'
    );
    expect(eightD?.lines[0]?.timeSeconds).toBeCloseTo(10.0, 2);
    expect(eightD?.lines[3]?.timeSeconds).toBeCloseTo(40.0, 2);

    const slowed = buildTrackLyrics(
      { syncedLrc: sampleLrc, lrcDurationSeconds: 180, source: 'LRCLIB Synced' },
      225,
      'Blinding Lights (Super Slowed + Reverb)'
    );
    expect(slowed?.lines[0]?.timeSeconds).toBeCloseTo(12.5, 2);
    expect(slowed?.lines[3]?.timeSeconds).toBeCloseTo(50.0, 2);

    // M1: null / empty startTimeMilliseconds must NOT coerce to [00:00.00], and duplicate timedLyricsData stops after first array
    const nullTimedBrowse = {
      contents: {
        timedLyricsRenderer: {
          timedLyricsData: [
            { lyricLine: 'Null start line one', cueRange: { startTimeMilliseconds: null } },
            { lyricLine: 'Empty start line two', cueRange: { startTimeMilliseconds: '' } },
            { lyricLine: 'Whitespace start line three', cueRange: { startTimeMilliseconds: '   ' } },
            { lyricLine: 'Missing cue line four' },
          ],
        },
      },
    };
    const nullPayload = extractYTMusicLyricsPayloadFromBrowse(nullTimedBrowse);
    expect(nullPayload?.syncedLrc).toBeUndefined();
    expect(nullPayload?.plainLyrics).toContain('Null start line one');

    const dupTimedBrowse = {
      first: {
        timedLyricsData: [
          { lyricLine: 'Alpha line', cueRange: { startTimeMilliseconds: '5000' } },
          { lyricLine: 'Beta line', cueRange: { startTimeMilliseconds: '9000' } },
          { lyricLine: 'Gamma line', cueRange: { startTimeMilliseconds: '13000' } },
          { lyricLine: 'Delta line', cueRange: { startTimeMilliseconds: '17000' } },
        ],
      },
      second: {
        timedLyricsData: [
          { lyricLine: 'Alpha line', cueRange: { startTimeMilliseconds: '5000' } },
          { lyricLine: 'Beta line', cueRange: { startTimeMilliseconds: '9000' } },
          { lyricLine: 'Gamma line', cueRange: { startTimeMilliseconds: '13000' } },
          { lyricLine: 'Delta line', cueRange: { startTimeMilliseconds: '17000' } },
        ],
      },
    };
    const dupLrc = extractYTMusicLyricsFromBrowse(dupTimedBrowse);
    expect(dupLrc?.split('\n').length).toBe(4);
  });

  it('prevents auto-play when paused while resolving a stream (HIGH-2) and prevents stale 0s lyrics from overwriting real-duration lyrics (HIGH-5)', async () => {
    const prevWindow = (globalThis as any).window;
    const prevAudio = (globalThis as any).Audio;
    const prevLocalStorage = (globalThis as any).localStorage;

    const listeners = new Map<string, Set<() => void>>();
    let srcAttr: string | null = null;
    const fakeAudio: any = {
      crossOrigin: '',
      preload: 'auto',
      volume: 0.85,
      playbackRate: 1,
      currentTime: 0,
      duration: 0,
      readyState: 4,
      paused: true,
      get src() {
        return srcAttr ?? '';
      },
      set src(v: string) {
        srcAttr = v;
      },
      getAttribute: (name: string) => (name === 'src' ? srcAttr : null),
      removeAttribute: (name: string) => {
        if (name === 'src') srcAttr = null;
      },
      load() {},
      pause: vi.fn(function (this: any) {
        this.paused = true;
        for (const fn of listeners.get('pause') || []) fn();
      }),
      play: vi.fn(async function (this: any) {
        this.paused = false;
        for (const fn of listeners.get('play') || []) fn();
        for (const fn of listeners.get('playing') || []) fn();
      }),
      addEventListener(type: string, fn: () => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        listeners.get(type)?.delete(fn);
      },
    };

    let releaseStream!: (val: any) => void;
    const resolveStream = vi.fn(
      () =>
        new Promise((res) => {
          releaseStream = res;
        })
    );

    let releaseSlowZeroDurLyrics!: (val: any) => void;
    let lyricsCallCount = 0;
    const fetchLyricsMock = vi.fn((_title: string, _artist: string, dur: number) => {
      lyricsCallCount += 1;
      if (lyricsCallCount === 1 && dur <= 15) {
        return new Promise((res) => {
          releaseSlowZeroDurLyrics = res;
        });
      }
      return Promise.resolve({
        syncedLrc: '[00:05.00]Fresh synced 1\n[00:10.00]Fresh synced 2\n[00:15.00]Fresh synced 3\n[00:20.00]Fresh synced 4',
        lrcDurationSeconds: 205,
        source: 'LRCLIB Synced',
      });
    });

    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
    (globalThis as any).Audio = function MockAudio() {
      return fakeAudio;
    };
    (globalThis as any).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      auroraAPI: {
        onMediaKey: () => () => {},
        yt: { resolveStream, getNext: vi.fn(async () => []) },
        lyrics: {
          fetch: fetchLyricsMock,
          sponsorBlock: vi.fn(async () => [{ startSeconds: 1, endSeconds: 8, category: 'music_offtopic' }]),
        },
        sync: {
          onStateChanged: () => () => {},
          onRemoteSync: () => () => {},
          broadcast: vi.fn(async () => {}),
        },
      },
    };

    let engine: any = null;
    try {
      vi.resetModules();
      const { AuroraAudioEngine } = await import('../src/core/audioEngine');
      engine = new AuroraAudioEngine();

      // Track starts with durationSeconds === 0 so initial lyrics fetch runs with 0s
      const track = makeTrack('raceTrack01', 'Race Song', 'Race Artist', 0);
      const playPromise = engine.playTrack(track, [track], 'search');

      // Pause while stream is STILL resolving (HIGH-2)
      expect(engine.getSnapshot().isLoadingStream).toBe(true);
      engine.smoothPause();

      // Now resolve stream with real duration 205s -> triggers real-duration lyrics refetch (HIGH-5)
      releaseStream({
        streamUrl: 'http://127.0.0.1:43210/proxy/sec/stream/raceTrack01',
        durationSeconds: 205,
        bitrate: 134000,
        badge: 'OPUS 134K',
        isOffline: false,
      });
      await playPromise;
      await new Promise((r) => setTimeout(r, 20));

      // HIGH-2 verified: audio.play() was NOT called because user paused during loading!
      expect(fakeAudio.play).not.toHaveBeenCalled();
      expect(engine.getSnapshot().isPlaying).toBe(false);

      // HIGH-5 verified: fast real-duration synced lyrics arrived...
      expect(engine.getSnapshot().lyrics?.isSynced).toBe(true);
      expect(engine.getSnapshot().lyrics?.lines[0]?.text).toBe('Fresh synced 1');

      // ...now slow stale 0s-duration plain lyrics finally resolves -> MUST be ignored!
      releaseSlowZeroDurLyrics({
        plainLyrics: 'Stale plain 1\nStale plain 2\nStale plain 3\nStale plain 4',
        source: 'Stale Plain',
      });
      await new Promise((r) => setTimeout(r, 20));
      expect(engine.getSnapshot().lyrics?.isSynced).toBe(true);
      expect(engine.getSnapshot().lyrics?.lines[0]?.text).toBe('Fresh synced 1');
    } finally {
      engine?.dispose();
      (globalThis as any).window = prevWindow;
      (globalThis as any).Audio = prevAudio;
      (globalThis as any).localStorage = prevLocalStorage;
    }
  });
});
