import { describe, it, expect } from 'vitest';
import {
  curateNextTracks,
  extractVibeTags,
  interleaveSmartRecommendations,
  smartShuffleQueue,
} from '../src/core/smartQueueCurator';
import {
  generateChordChart,
  getChordDiagram,
  recommendedEasySetting,
  transposeChord,
} from '../src/core/guitarChordService';
import { buildTrackLyrics, findActiveLyricIndex, parseLRC } from '../src/core/lrcParser';
import { evaluateLyricsCandidate, isInstrumentalTrackTitle } from '../electron/services/lyrics';
import {
  buildCloudSyncPayload,
  computeStreakFromDayKeys,
  decodeCloudSyncBlob,
  encodeCloudSyncBlob,
  mergeCloudSyncState,
} from '../src/core/cloudSync';
import { buildDefaultDepthPlacements } from '../src/core/depthPosterRenderer';
import { normalizeFragmentedMP4Buffer } from '../electron/services/mp4Normalizer';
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

describe('Aurora Windows v1.3.0 Core Engine Tests', () => {
  it('provides 12 Auralys audio effect templates including 8D Audio and Slowed + Reverb', () => {
    expect(AUDIO_EFFECT_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    const eightD = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === 'audio8d');
    const slowedRev = AUDIO_EFFECT_TEMPLATES.find((t) => t.id === 'slowedReverb');
    expect(eightD?.spatial8D).toBe(true);
    expect(slowedRev?.rate).toBeLessThan(0.9);
    expect(slowedRev?.reverbWet).toBeGreaterThan(0.4);
  });

  it('strictly rejects plain unsynced lyrics, wrong songs, and instrumentals while scaling verified slowed LRC', () => {
    // Plain lyrics must NEVER synthesize fake timestamps
    const plain = buildTrackLyrics(
      { plainLyrics: 'Baris satu\nBaris dua\nBaris tiga\nBaris empat', source: 'LRCLIB' },
      200
    );
    expect(plain).toBeNull();

    // Valid 4+ line synced LRC on confirmed slowed track scales cleanly
    const slowed = buildTrackLyrics(
      {
        syncedLrc: '[00:10.00]Satu\n[00:20.00]Dua\n[00:30.00]Tiga\n[00:40.00]Empat',
        lrcDurationSeconds: 180,
        source: 'LRCLIB Synced',
      },
      216
    );
    expect(slowed?.isSynced).toBe(true);
    expect(slowed?.lines[0]?.timeSeconds).toBeCloseTo(12.0, 1);

    // Anti-hallucination lyrics candidate checks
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

    // Wrong artist & song must be rejected
    expect(
      evaluateLyricsCandidate('Blinding Lights', 'The Weeknd', 200, {
        trackName: 'Blinding Shadows',
        artistName: 'Random Cover Band',
        duration: 200,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(false);

    // Exact match passes
    expect(
      evaluateLyricsCandidate('Blinding Lights', 'The Weeknd', 200, {
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        duration: 201,
        syncedLyrics: sampleSynced,
      }).valid
    ).toBe(true);
  });

  it('encodes, decodes, and conflict-free merges 3-device Aurora Sync Vault state identically', () => {
    const local = {
      activeDayKeys: ['2026-12-06', '2026-12-07'],
      totalSeconds: 1800,
      statsById: {
        a: { track: makeTrack('a', 'Song A', 'Artist A', 210), playCount: 4, totalSeconds: 800, lastPlayedAt: 1000 },
      },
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
      localPlaylists: [
        { id: 'pl2', title: 'Night Drive', tracks: [makeTrack('b', 'Song B', 'Artist B', 190)], isSyncedWithYTMusic: false, createdAt: 200 },
      ],
    });

    const blob = encodeCloudSyncBlob(remote);
    const decoded = decodeCloudSyncBlob(blob);
    expect(decoded).not.toBeNull();
    const merged = mergeCloudSyncState(local, decoded!);
    expect(computeStreakFromDayKeys(merged.activeDayKeys, '2026-12-08')).toBe(4);
    expect(merged.totalSeconds).toBe(2400);
    expect(merged.statsById['a']?.playCount).toBe(7);
    expect(merged.statsById['b']?.playCount).toBe(3);
    expect(merged.localPlaylists.length).toBe(2);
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
});
