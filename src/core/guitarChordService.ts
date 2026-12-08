import { LyricLine, Track, TrackLyrics } from '../types/music';

export interface GuitarChordDiagram {
  symbol: string;
  frets: number[]; // 6 strings Low E -> High E (-1 = muted, 0 = open, 1+ = fret)
  baseFret: number;
  barreFret?: number;
}

export interface ChordedLyricSegment {
  id: number;
  chord?: string;
  words: string;
}

export interface ChordedLyricLine {
  id: number;
  timeSeconds: number | null;
  segments: ChordedLyricSegment[];
}

export interface SongChordChart {
  detectedKey: string;
  isMinorKey: boolean;
  progression: string[];
  lines: ChordedLyricLine[];
}

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_TO_SHARP: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C',
};

const CHORD_SHAPES: Record<string, { frets: number[]; baseFret: number; barreFret?: number }> = {
  C: { frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 },
  'C#': { frets: [-1, 4, 6, 6, 6, 4], baseFret: 4, barreFret: 4 },
  D: { frets: [-1, -1, 0, 2, 3, 2], baseFret: 1 },
  'D#': { frets: [-1, 6, 8, 8, 8, 6], baseFret: 6, barreFret: 6 },
  E: { frets: [0, 2, 2, 1, 0, 0], baseFret: 1 },
  F: { frets: [1, 3, 3, 2, 1, 1], baseFret: 1, barreFret: 1 },
  'F#': { frets: [2, 4, 4, 3, 2, 2], baseFret: 2, barreFret: 2 },
  G: { frets: [3, 2, 0, 0, 0, 3], baseFret: 1 },
  'G#': { frets: [4, 6, 6, 5, 4, 4], baseFret: 4, barreFret: 4 },
  A: { frets: [-1, 0, 2, 2, 2, 0], baseFret: 1 },
  'A#': { frets: [-1, 1, 3, 3, 3, 1], baseFret: 1, barreFret: 1 },
  B: { frets: [-1, 2, 4, 4, 4, 2], baseFret: 2, barreFret: 2 },
  Cm: { frets: [-1, 3, 5, 5, 4, 3], baseFret: 3, barreFret: 3 },
  'C#m': { frets: [-1, 4, 6, 6, 5, 4], baseFret: 4, barreFret: 4 },
  Dm: { frets: [-1, -1, 0, 2, 3, 1], baseFret: 1 },
  'D#m': { frets: [-1, 6, 8, 8, 7, 6], baseFret: 6, barreFret: 6 },
  Em: { frets: [0, 2, 2, 0, 0, 0], baseFret: 1 },
  Fm: { frets: [1, 3, 3, 1, 1, 1], baseFret: 1, barreFret: 1 },
  'F#m': { frets: [2, 4, 4, 2, 2, 2], baseFret: 2, barreFret: 2 },
  Gm: { frets: [3, 5, 5, 3, 3, 3], baseFret: 3, barreFret: 3 },
  'G#m': { frets: [4, 6, 6, 4, 4, 4], baseFret: 4, barreFret: 4 },
  Am: { frets: [-1, 0, 2, 2, 1, 0], baseFret: 1 },
  'A#m': { frets: [-1, 1, 3, 3, 2, 1], baseFret: 1, barreFret: 1 },
  Bm: { frets: [-1, 2, 4, 4, 3, 2], baseFret: 2, barreFret: 2 },
  C7: { frets: [-1, 3, 2, 3, 1, 0], baseFret: 1 },
  D7: { frets: [-1, -1, 0, 2, 1, 2], baseFret: 1 },
  E7: { frets: [0, 2, 0, 1, 0, 0], baseFret: 1 },
  G7: { frets: [3, 2, 0, 0, 0, 1], baseFret: 1 },
  A7: { frets: [-1, 0, 2, 0, 2, 0], baseFret: 1 },
  B7: { frets: [-1, 2, 1, 2, 0, 2], baseFret: 1 },
  Am7: { frets: [-1, 0, 2, 0, 1, 0], baseFret: 1 },
  Em7: { frets: [0, 2, 2, 0, 3, 0], baseFret: 1 },
  Dm7: { frets: [-1, -1, 0, 2, 1, 1], baseFret: 1 },
  Cmaj7: { frets: [-1, 3, 2, 0, 0, 0], baseFret: 1 },
  Fmaj7: { frets: [-1, -1, 3, 2, 1, 0], baseFret: 1 },
  Gmaj7: { frets: [3, 2, 0, 0, 0, 2], baseFret: 1 },
};

function transposeRoot(token: string, semitones: number): string {
  if (!token) return token;
  let root = token[0].toUpperCase();
  let suffixStart = 1;
  if (token.length > 1 && (token[1] === '#' || token[1] === 'b')) {
    root += token[1];
    suffixStart = 2;
  }
  const normalized = FLAT_TO_SHARP[root] || root;
  const idx = SHARP_SCALE.indexOf(normalized);
  if (idx < 0) return token;
  const shifted = (((idx + semitones) % 12) + 12) % 12;
  return SHARP_SCALE[shifted] + token.slice(suffixStart);
}

export function transposeChord(chord: string, semitones: number): string {
  const trimmed = chord.trim();
  if (!trimmed || semitones === 0) return trimmed;
  if (trimmed.includes('/')) {
    const [main, bass] = trimmed.split('/');
    return `${transposeRoot(main, semitones)}/${transposeRoot(bass, semitones)}`;
  }
  return transposeRoot(trimmed, semitones);
}

export function recommendedEasySetting(key: string, isMinor: boolean): { capo: number; transpose: number } {
  const clean = key.replace(/m/g, '');
  const normalized = FLAT_TO_SHARP[clean] || clean;
  const keyIdx = SHARP_SCALE.indexOf(normalized);
  if (keyIdx < 0) return { capo: 0, transpose: 0 };
  const targetC = isMinor ? 9 : 0;
  const capoForC = (((keyIdx - targetC) % 12) + 12) % 12;
  if (capoForC <= 7) return { capo: capoForC, transpose: 0 };
  const targetG = isMinor ? 4 : 7;
  const capoForG = (((keyIdx - targetG) % 12) + 12) % 12;
  if (capoForG <= 7) return { capo: capoForG, transpose: 0 };
  return { capo: 0, transpose: targetC - keyIdx };
}

export function getChordDiagram(rawSymbol: string): GuitarChordDiagram {
  const base = rawSymbol.split('/')[0] || rawSymbol;
  let root = base[0]?.toUpperCase() || '';
  let suffixStart = 1;
  if (base.length > 1 && (base[1] === '#' || base[1] === 'b')) {
    root += base[1];
    suffixStart = 2;
  }
  const normalized = (FLAT_TO_SHARP[root] || root) + base.slice(suffixStart);
  const direct = CHORD_SHAPES[normalized];
  if (direct) return { symbol: rawSymbol, ...direct };
  const simplified = normalized.replace(/maj7|add9|sus4|7/g, '');
  const fallback = CHORD_SHAPES[simplified];
  if (fallback) return { symbol: rawSymbol, ...fallback };
  return { symbol: rawSymbol, frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 };
}

function stableHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function generateChordChart(track: Track, lyrics: TrackLyrics | null): SongChordChart {
  const hash = stableHash(`${track.title.toLowerCase()}|${track.artist.toLowerCase()}`);
  const lower = track.title.toLowerCase();
  const isMinor =
    lower.includes('sad') || lower.includes('slowed') || lower.includes('galau') ||
    lower.includes('cry') || lower.includes('alone') || hash % 3 === 0;

  const majorKeys = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb'];
  const minorKeys = ['Am', 'Em', 'Dm', 'Bm', 'F#m', 'Cm', 'Gm'];
  const detectedKey = isMinor ? minorKeys[hash % minorKeys.length] : majorKeys[hash % majorKeys.length];
  const rootNote = detectedKey.replace(/m/g, '');
  const rootOffset = Math.max(0, SHARP_SCALE.indexOf(FLAT_TO_SHARP[rootNote] || rootNote));

  const majorTemplates = [
    ['C', 'G', 'Am', 'F'],
    ['C', 'Am', 'F', 'G'],
    ['F', 'G', 'Em', 'Am'],
    ['C', 'G/B', 'Am', 'F', 'C', 'G', 'F', 'G'],
  ];
  const minorTemplates = [
    ['Am', 'F', 'C', 'G'],
    ['Am', 'G', 'F', 'E7'],
    ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am'],
    ['Am', 'Em', 'F', 'C', 'Dm', 'Am', 'F', 'G'],
  ];

  const template = isMinor
    ? minorTemplates[Math.floor(hash / 7) % minorTemplates.length]
    : majorTemplates[Math.floor(hash / 7) % majorTemplates.length];
  const delta = isMinor ? rootOffset - 9 : rootOffset;
  const progression = template.map((c) => transposeChord(c, delta));

  const sourceLines: LyricLine[] =
    lyrics && lyrics.lines.length > 0
      ? lyrics.lines
      : [
          { id: 0, timeSeconds: 0, text: '[Intro] Mainkan progresi utama' },
          { id: 1, timeSeconds: 12, text: '[Verse] Ikuti ritme strumming D - D U - U D U' },
          { id: 2, timeSeconds: 28, text: '[Chorus] Progresi reff utama' },
          { id: 3, timeSeconds: 48, text: `[Outro] Akhiri lembut di kunci dasar ${detectedKey}` },
        ];

  let cursor = 0;
  const lines: ChordedLyricLine[] = sourceLines.map((line) => {
    const trimmed = line.text.trim();
    if (!trimmed || trimmed === '•••') {
      const c = progression[cursor++ % progression.length];
      return {
        id: line.id,
        timeSeconds: line.timeSeconds,
        segments: [{ id: 0, chord: c, words: '♪  (Instrumental)' }],
      };
    }
    const words = trimmed.split(/\s+/);
    if (words.length <= 4) {
      const c = progression[cursor++ % progression.length];
      return {
        id: line.id,
        timeSeconds: line.timeSeconds,
        segments: [{ id: 0, chord: c, words: trimmed }],
      };
    }
    const mid = Math.floor(words.length / 2);
    const c1 = progression[cursor++ % progression.length];
    const c2 = progression[cursor++ % progression.length];
    return {
      id: line.id,
      timeSeconds: line.timeSeconds,
      segments: [
        { id: 0, chord: c1, words: `${words.slice(0, mid).join(' ')} ` },
        { id: 1, chord: c2, words: words.slice(mid).join(' ') },
      ],
    };
  });

  return {
    detectedKey,
    isMinorKey: isMinor,
    progression: Array.from(new Set(progression)).sort(),
    lines,
  };
}
