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
import { findActiveLyricIndex, parseLRC } from '../src/core/lrcParser';
import { normalizeFragmentedMP4Buffer } from '../electron/services/mp4Normalizer';
import {
  DEFAULT_LIQUID_GLASS_CONFIG,
  formatDuration,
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

describe('Aurora Windows v1.0.1 Core Engine Tests', () => {
  it('matches exact Liquid Glass default optics from reference screenshot', () => {
    expect(DEFAULT_LIQUID_GLASS_CONFIG.refraction).toBe(13);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.chromatic).toBe(6);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.bezelWidth).toBe(20);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.barBlur).toBe(7);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.tintOpacity).toBe(38);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.saturation).toBe(220);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.loupePop).toBeCloseTo(1.06, 2);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.jelly).toBeCloseTo(0.7, 2);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.alwaysShowLens).toBe(false);
    expect(DEFAULT_LIQUID_GLASS_CONFIG.overLight).toBe(false);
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
