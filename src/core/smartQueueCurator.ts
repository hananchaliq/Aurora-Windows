import { Track } from '../types/music';

const MINIMUM_POPULAR_PLAY_COUNT = 80_000;
const MIN_MUSIC_DURATION = 45;
const MAX_MUSIC_DURATION = 660;

export type ThemeCluster =
  | 'phonk_funk'
  | 'slowed_ambient'
  | 'galau_ballad'
  | 'indie_chill'
  | 'pop_indo'
  | 'dangdut_koplo'
  | 'hiphop_rap'
  | 'rnb_soul'
  | 'rock_metal'
  | 'edm_club'
  | 'kpop'
  | 'jpop_anime'
  | 'latin_reggaeton'
  | 'instrumental_ost';

export type TrackLanguage =
  | 'indonesian'
  | 'english'
  | 'korean'
  | 'japanese'
  | 'portuguese_brazil'
  | 'spanish_latin'
  | 'other';

export type EnergyTier = 'calm' | 'mid' | 'high';

export interface TrackThemeProfile {
  clusters: Set<ThemeCluster>;
  language: TrackLanguage;
  energy: EnergyTier;
  vibeTags: Set<string>;
  artists: Set<string>;
}

const VIBE_KEYWORDS = [
  'slowed', 'sped up', 'reverb', 'super slowed', 'ultra slowed',
  'phonk', 'brazilian', 'funk', 'remix', 'mashup', 'acoustic', 'akustik',
  'lofi', 'lo-fi', 'live', 'indie', 'galau', 'chill', 'nightcore', 'synthwave',
  'ballad', 'sad', 'senja', 'rock', 'metal', 'jazz', 'rnb', 'r&b',
  'hip hop', 'rap', 'trap', 'edm', 'house', 'kpop', 'jpop', 'anime',
  'ost', 'dangdut', 'koplo', 'dj', 'jedag', 'piano', 'orchestra', 'instrumental',
  'montagem', 'automotivo', 'reggaeton', 'drill', 'ambient',
];

const CLUSTER_KEYWORDS: Record<ThemeCluster, string[]> = {
  phonk_funk: [
    'phonk', 'montagem', 'automotivo', 'brazilian funk', 'funk carioca', 'mandelao',
    'drift phonk', 'krushfunk', 'sigilkore', 'jedag', 'jedug', 'kordhell', 'interworld',
    'dvrst', 'playaphonk', 'ghostface playa', 'sxmpra', 'dj samir', 'mc livinho', 'mc kevin',
    'mc hariel', 'mc ryan sp', 'brazilian', 'brazillian', 'slava funk', 'bibi fogosa', 'mtg', 'baile',
  ],
  slowed_ambient: [
    'slowed', 'super slowed', 'ultra slowed', 'reverb', 'daycore', 'ambient', 'dreamy',
    'ethereal', 'atmospheric', 'night drive', 'altare', 'vanna rainelle', 'liberto',
    'pastel ghost', 'cigarettes after sex', 'beach house', 'crystal castles', 'sidewalks and skeletons',
  ],
  galau_ballad: [
    'galau', 'sedih', 'patah hati', 'rindu', 'luka', 'kecewa', 'menangis', 'merelakan',
    'kehilangan', 'tak sanggup', 'kenangan', 'ballad', 'sad', 'heartbreak', 'acoustic', 'akustik',
    'bernadya', 'mahalini', 'lyodra', 'fabio asher', 'budi doremi', 'virgoun', 'judika',
    'andmesh', 'rizky febian', 'tiara andini', 'ziva magnolya', 'keisya levronka',
    'mahen', 'nabila taqiyyah', 'salma salsabil', 'tulus', 'ade govinda', 'juicy luicy',
    'adele', 'sam smith', 'lewis capaldi', 'olivia rodrigo', 'billie eilish', 'conan gray',
  ],
  indie_chill: [
    'indie', 'senja', 'lofi', 'lo-fi', 'chill', 'santai', 'folk', 'bedroom pop',
    'hindia', 'feast', 'fourtwnty', 'payung teduh', 'pamungkas', 'nadin amizah',
    'kunto aji', 'reality club', 'hivi', 'banda neira', 'danilla', 'feby putri',
    'fiersa besari', 'sal priadi', 'dere', 'idgitaf', 'efek rumah kaca', 'barasuara',
    'rex orange county', 'clairo', 'mac demarco', 'boy pablo', 'laufey', 'men i trust',
    'beabadoobee', 'tv girl', 'mitski', 'phoebe bridgers',
  ],
  pop_indo: [
    'pop indo', 'cinta', 'sayang', 'hati', 'selamanya', 'bahagia', 'bersama', 'kasih',
    'noah', 'peterpan', 'dewa 19', 'sheila on 7', 'ungu', 'wali', 'armada', 'd masiv',
    'geisha', 'nidji', 'rossa', 'afgan', 'raisa', 'isyana', 'maliq', 'yura yunita',
    'vierratale', 'vierra', 'kahitna', 'glenn fredly', 'chrisye', 'last child',
    'seventeen', 'st12', 'kangen band', 'padi', 'naff', 'kerispatih', 'sammy simorangkir',
    'yovie', 'nino', 'gigi', 'slank', 'letto', 'ada band',
  ],
  dangdut_koplo: [
    'dangdut', 'koplo', 'campursari', 'ambyar', 'goyang', 'orkes', 'om adella', 'pallapa',
    'denny caknan', 'happy asmara', 'via vallen', 'nella kharisma', 'ndx aka', 'guyon waton',
    'gilga sahid', 'gildcoustic', 'didi kempot', 'yeni inka', 'difarina indra',
    'rhoma irama', 'ayu ting ting', 'siti badriah', 'lesti', 'ndarboy genk', 'aftershine',
    'masdddho', 'tiara koplo', 'rungkad', 'kartonyono', 'los dol', 'satru', 'cundamani',
  ],
  hiphop_rap: [
    'hip hop', 'hip-hop', 'hiphop', 'rap', 'trap', 'drill', 'freestyle', 'cypher', 'boom bap',
    'kendrick lamar', 'drake', 'travis scott', 'kanye west', 'eminem', 'playboi carti',
    'future', 'metro boomin', '21 savage', 'lil uzi', 'lil baby', 'j cole', 'j. cole',
    'snoop dogg', '2pac', 'tupac', 'notorious', 'rich brian', 'ramengvrl', 'saykoji',
    'central cee', 'juice wrld', 'xxxtentacion', 'post malone', 'tyler the creator',
    'asap rocky', 'a$ap rocky', 'nicki minaj', 'cardi b', 'megan thee stallion',
  ],
  rnb_soul: [
    'rnb', 'r&b', 'soul', 'neo-soul', 'groove', 'smooth', 'sza', 'frank ocean',
    'the weeknd', 'bruno mars', 'daniel caesar', 'brent faiyaz', 'giveon', 'khalid',
    'usher', 'alicia keys', 'beyonce', 'summer walker', 'kehlani', 'joji', 'keshi',
    'niki', 'stephanie poetri', 'kali uchis', 'steve lacy', 'anderson paak', 'doja cat',
  ],
  rock_metal: [
    'rock', 'metal', 'punk', 'grunge', 'alternative', 'metalcore', 'hardcore', 'emo',
    'linkin park', 'nirvana', 'queen', 'metallica', 'arctic monkeys', 'radiohead',
    'green day', 'my chemical romance', 'slipknot', 'avenged sevenfold', 'bring me the horizon',
    'paramore', 'coldplay', 'muse', 'foo fighters', 'oasis', 'guns n roses', 'bon jovi',
    'blink 182', 'one ok rock', 'boomerang', 'jamrud', 'kotak', 'deftones', 'system of a down',
    'iron maiden', 'ac/dc', 'red hot chili peppers', 'the 1975', 'the neighbourhood',
  ],
  edm_club: [
    'edm', 'house', 'techno', 'trance', 'dubstep', 'drum and bass', 'dnb', 'club', 'rave',
    'remix', 'mashup', 'hardstyle', 'eurobeat', 'nightcore', 'sped up', 'speed up',
    'synthwave', 'martin garrix', 'calvin harris', 'alan walker', 'marshmello', 'avicii',
    'david guetta', 'tiesto', 'skrillex', 'kygo', 'zedd', 'illenium', 'chainsmokers',
    'fred again', 'alok', 'weird genius', 'dipha barus', 'daft punk', 'deadmau5',
  ],
  kpop: [
    'kpop', 'k-pop', 'bts', 'blackpink', 'twice', 'newjeans', 'aespa', 'ive',
    'le sserafim', 'stray kids', 'exo', 'nct', 'enhypen', 'tomorrow x together', 'txt',
    'itzy', 'red velvet', 'bigbang', 'iu', 'jung kook', 'jungkook', 'jimin', 'jennie',
    'jisoo', 'babymonster', 'illit', 'riize', 'gidle', '(g)i-dle', 'day6', 'taeyeon',
    'bibi', 'got7', 'ateez', 'treasure', 'seventeen', 'kiss of life', 'katseye',
  ],
  jpop_anime: [
    'jpop', 'j-pop', 'anime', 'opening', 'ending', 'vocaloid', 'hatsune miku',
    'yoasobi', 'ado', 'kenshi yonezu', 'official hige dandism', 'king gnu', 'radwimps',
    'aimer', 'mrs green apple', 'vaundy', 'fujii kaze', 'imase', 'creepy nuts',
    'yuuri', 'back number', 'yorushika', 'zutomayo', 'suisei', 'hololive', 'atarashii gakko',
    'kessoku band', 'spyair', 'bump of chicken', 'hikaru utada',
  ],
  latin_reggaeton: [
    'latin', 'reggaeton', 'bachata', 'salsa', 'cumbia', 'corrido', 'perreo',
    'bad bunny', 'daddy yankee', 'j balvin', 'maluma', 'karol g', 'shakira',
    'peso pluma', 'feid', 'rauw alejandro', 'ozuna', 'anuel', 'rosalia', 'bizarrap',
    'quevedo', 'myke towers', 'nicky jam', 'becky g',
  ],
  instrumental_ost: [
    'instrumental', 'ost', 'soundtrack', 'score', 'piano', 'orchestra', 'orchestral',
    'classical', 'violin', 'cello', 'cinematic', 'bgm', 'karaoke', 'no vocals',
    'hans zimmer', 'joe hisaishi', 'yiruma', 'ludovico einaudi', 'chopin', 'mozart',
    'beethoven', 'studio ghibli', 'max richter', 'ryuichi sakamoto',
  ],
};

// Related cluster affinities (symmetric soft links between adjacent genres/moods)
const CLUSTER_AFFINITY: Array<[ThemeCluster, ThemeCluster, number]> = [
  ['galau_ballad', 'pop_indo', 0.62],
  ['galau_ballad', 'indie_chill', 0.58],
  ['pop_indo', 'indie_chill', 0.52],
  ['slowed_ambient', 'phonk_funk', 0.45],
  ['slowed_ambient', 'indie_chill', 0.55],
  ['slowed_ambient', 'rnb_soul', 0.55],
  ['phonk_funk', 'edm_club', 0.56],
  ['phonk_funk', 'hiphop_rap', 0.48],
  ['hiphop_rap', 'rnb_soul', 0.56],
  ['edm_club', 'latin_reggaeton', 0.36],
  ['pop_indo', 'rnb_soul', 0.38],
  ['indie_chill', 'rnb_soul', 0.44],
  ['indie_chill', 'rock_metal', 0.36],
  ['kpop', 'jpop_anime', 0.34],
  ['slowed_ambient', 'instrumental_ost', 0.48],
  ['galau_ballad', 'rnb_soul', 0.42],
];

const INDONESIAN_HINTS = [
  'cinta', 'hati', 'rindu', 'kamu', 'aku', 'kita', 'senja', 'luka', 'galau', 'sayang',
  'pergilah', 'pergi', 'selalu', 'bersama', 'kenangan', 'tangis', 'malam', 'bintang',
  'tak', 'tidak', 'untukmu', 'tentang', 'tanpa', 'hanya', 'dengan', 'dalam', 'jiwa',
  'koplo', 'dangdut', 'ambyar', 'rungkad', 'satru', 'akustik',
];

const PORTUGUESE_HINTS = [
  'montagem', 'automotivo', 'funk', 'brazilian', 'baile', 'mandelao', 'voce', 'você',
  'coracao', 'coração', 'nao', 'não', 'favela', 'sequencia', 'batida', 'novinha', 'fogo',
];

const SPANISH_HINTS = [
  'reggaeton', 'corazon', 'corazón', 'amor', 'noche', 'vida', 'baila', 'contigo',
  'siempre', 'quiero', 'perreo', 'soltera', 'verano', 'ella', 'tuyo',
];

const CALM_CLUSTERS = new Set<ThemeCluster>([
  'slowed_ambient',
  'galau_ballad',
  'indie_chill',
  'instrumental_ost',
]);

const HIGH_ENERGY_CLUSTERS = new Set<ThemeCluster>([
  'phonk_funk',
  'edm_club',
  'dangdut_koplo',
  'rock_metal',
  'latin_reggaeton',
]);

function normalizedArtists(raw: string): Set<string> {
  const parts = raw
    .toLowerCase()
    .replace(/ feat\. /g, ',')
    .replace(/ ft\. /g, ',')
    .replace(/ x /g, ',')
    .split(/[,&•·]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s !== 'youtube music');
  return new Set(parts);
}

function primaryArtistKey(raw: string): string {
  const first = raw
    .toLowerCase()
    .replace(/\s+(?:feat\.|ft\.|x)\s+.*$/i, '')
    .split(/[,•·]/)[0]
    ?.trim();
  if (first && first.length >= 2 && first !== 'youtube music') return first;
  const sorted = Array.from(normalizedArtists(raw)).sort();
  return sorted[0] || raw.toLowerCase();
}

export function extractVibeTags(title: string): Set<string> {
  const lower = title.toLowerCase();
  const tokens = new Set(lower.split(/[^a-z0-9]+/).filter(Boolean));
  const matched = new Set<string>();
  for (const kw of VIBE_KEYWORDS) {
    if (kw.includes(' ') || kw.includes('-') || kw.includes('&')) {
      if (lower.includes(kw)) matched.add(kw);
    } else if (tokens.has(kw)) {
      matched.add(kw);
    }
  }
  return matched;
}

const phraseRegexCache = new Map<string, RegExp>();

function getPhraseRegex(k: string): RegExp {
  let re = phraseRegexCache.get(k);
  if (!re) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefix = /^[a-z0-9]/.test(k) ? '(?:^|[^a-z0-9])' : '';
    const suffix = /[a-z0-9]$/.test(k) ? '(?:[^a-z0-9]|$)' : '';
    re = new RegExp(`${prefix}${escaped}${suffix}`);
    phraseRegexCache.set(k, re);
  }
  return re;
}

function matchesKeyword(lower: string, tokens: Set<string>, kw: string): boolean {
  const k = kw.trim().toLowerCase();
  if (!k) return false;
  if (/^[a-z0-9]+$/.test(k)) {
    return tokens.has(k);
  }
  return getPhraseRegex(k).test(lower);
}

function detectLanguage(rawText: string, lower: string, tokens: Set<string>, clusters: Set<ThemeCluster>): TrackLanguage {
  if (/[\uAC00-\uD7AF\u3130-\u318F]/.test(rawText) || clusters.has('kpop')) {
    return 'korean';
  }
  if (/[\u3040-\u30FF]/.test(rawText) || clusters.has('jpop_anime')) {
    return 'japanese';
  }
  if (clusters.has('dangdut_koplo') || clusters.has('pop_indo')) {
    return 'indonesian';
  }
  const ptHits = PORTUGUESE_HINTS.filter((h) => matchesKeyword(lower, tokens, h)).length;
  if (ptHits >= 1 && (clusters.has('phonk_funk') || ptHits >= 2)) {
    return 'portuguese_brazil';
  }
  const esHits = SPANISH_HINTS.filter((h) => matchesKeyword(lower, tokens, h)).length;
  if (clusters.has('latin_reggaeton') || esHits >= 2) {
    return 'spanish_latin';
  }
  const idHits = INDONESIAN_HINTS.filter((h) => matchesKeyword(lower, tokens, h)).length;
  if (idHits >= 1) {
    return 'indonesian';
  }
  if (/[a-z]{3,}/i.test(rawText)) {
    return 'english';
  }
  return 'other';
}

function detectEnergy(lower: string, vibeTags: Set<string>, clusters: Set<ThemeCluster>): EnergyTier {
  const hasSlowedTag =
    vibeTags.has('slowed') ||
    vibeTags.has('super slowed') ||
    vibeTags.has('ultra slowed') ||
    lower.includes('daycore');
  const hasFastTag =
    vibeTags.has('sped up') ||
    vibeTags.has('nightcore') ||
    lower.includes('speed up') ||
    lower.includes('hardstyle') ||
    lower.includes('workout');

  let calmVotes = 0;
  let highVotes = 0;

  for (const c of clusters) {
    if (CALM_CLUSTERS.has(c)) calmVotes++;
    if (HIGH_ENERGY_CLUSTERS.has(c)) highVotes++;
  }
  if (hasSlowedTag || vibeTags.has('acoustic') || vibeTags.has('akustik') || vibeTags.has('lofi') || vibeTags.has('lo-fi') || vibeTags.has('ballad') || vibeTags.has('piano')) {
    calmVotes += 2;
  }
  if (hasFastTag || vibeTags.has('phonk') || vibeTags.has('montagem') || vibeTags.has('koplo') || vibeTags.has('metal') || vibeTags.has('edm')) {
    highVotes += 2;
  }

  // Slowed phonk sits comfortably in mid rather than hard-clashing with slowed_ambient
  if (hasSlowedTag && highVotes > 0) return 'mid';
  if (highVotes > calmVotes && highVotes >= 1) return 'high';
  if (calmVotes > highVotes && calmVotes >= 1) return 'calm';
  return 'mid';
}

export function analyzeTrackTheme(track: Track): TrackThemeProfile {
  const rawText = `${track.title || ''} ${track.artist || ''} ${track.album || ''}`.trim();
  const lower = rawText.toLowerCase();
  const tokens = new Set(lower.split(/[^a-z0-9]+/).filter(Boolean));
  const vibeTags = extractVibeTags(rawText);
  const artists = normalizedArtists(track.artist || '');
  const clusters = new Set<ThemeCluster>();

  for (const [cluster, keywords] of Object.entries(CLUSTER_KEYWORDS) as Array<[ThemeCluster, string[]]>) {
    for (const kw of keywords) {
      if (matchesKeyword(lower, tokens, kw)) {
        clusters.add(cluster);
        break;
      }
    }
  }

  const language = detectLanguage(rawText, lower, tokens, clusters);
  const energy = detectEnergy(lower, vibeTags, clusters);

  return { clusters, language, energy, vibeTags, artists };
}

function setsOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

function maxClusterAffinity(a: Set<ThemeCluster>, b: Set<ThemeCluster>): number {
  let best = 0;
  for (const [c1, c2, weight] of CLUSTER_AFFINITY) {
    if ((a.has(c1) && b.has(c2)) || (a.has(c2) && b.has(c1))) {
      if (weight > best) best = weight;
    }
  }
  return best;
}

/**
 * Computes mood/theme compatibility in `[0, 1]` between seed track and candidate track.
 * Strongly penalizes opposite energy clashes (`calm` vs `high`) and disjoint genre clusters
 * so unrelated history/liked tracks never hijack a different vibe.
 */
export function themeCompatibility(seed: TrackThemeProfile, candidate: TrackThemeProfile): number {
  if (setsOverlap(seed.artists, candidate.artists)) {
    // Same artist is inherently compatible, lightly tempered by drastic energy clash
    const clash = (seed.energy === 'calm' && candidate.energy === 'high') ||
      (seed.energy === 'high' && candidate.energy === 'calm');
    return clash ? 0.72 : 0.92;
  }

  let score = 0.15; // conservative neutral baseline when both tracks lack genre metadata (prevents false theme-gate pass)

  // 1) Genre/Mood Cluster Alignment (dominant signal)
  if (seed.clusters.size > 0 && candidate.clusters.size > 0) {
    let overlap = 0;
    for (const c of seed.clusters) {
      if (candidate.clusters.has(c)) overlap++;
    }
    if (overlap > 0) {
      const union = seed.clusters.size + candidate.clusters.size - overlap;
      score = 0.56 + 0.30 * (overlap / Math.max(1, union));
    } else {
      const soft = maxClusterAffinity(seed.clusters, candidate.clusters);
      if (soft > 0) {
        score = 0.22 + soft * 0.48;
      } else {
        // Clearly disjoint genres (e.g. dangdut_koplo vs slowed_ambient, rock_metal vs galau_ballad)
        score = 0.08;
      }
    }
  } else if (seed.clusters.size > 0 || candidate.clusters.size > 0) {
    // One side has clear genre cues and the other has none
    score = 0.26;
  }

  // 2) Vibe tag overlap (e.g. both `slowed`, both `acoustic`, both `phonk`)
  if (seed.vibeTags.size > 0 && candidate.vibeTags.size > 0) {
    let vibeOverlap = 0;
    for (const v of seed.vibeTags) {
      if (candidate.vibeTags.has(v)) vibeOverlap++;
    }
    if (vibeOverlap > 0) {
      score += Math.min(0.22, 0.12 + vibeOverlap * 0.05);
    }
  }

  // 3) Language alignment
  if (seed.language !== 'other' && candidate.language !== 'other') {
    if (seed.language === candidate.language) {
      score += 0.12;
    } else {
      // Cross-language mismatch penalty when clusters didn't match
      const hasSharedCluster =
        seed.clusters.size > 0 &&
        Array.from(seed.clusters).some((c) => candidate.clusters.has(c));
      if (!hasSharedCluster) {
        score -= 0.12;
      }
    }
  }

  // 4) Energy alignment (strongly penalize calm <-> high clash)
  if (seed.energy === candidate.energy) {
    score += 0.12;
  } else if (
    (seed.energy === 'calm' && candidate.energy === 'high') ||
    (seed.energy === 'high' && candidate.energy === 'calm')
  ) {
    score -= 0.30;
  } else {
    score += 0.03;
  }

  return Math.max(0, Math.min(1, Number(score.toFixed(4))));
}

function spaceByPrimaryArtist(tracks: Track[], seedArtistRaw: string, limit: number): Track[] {
  const ordered: Track[] = [];
  const remaining = [...tracks];
  const counts = new Map<string, number>();
  for (const t of remaining) {
    const k = primaryArtistKey(t.artist);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let lastArtist = primaryArtistKey(seedArtistRaw);
  let secondLastArtist = '';

  while (ordered.length < limit && remaining.length > 0) {
    // Pigeonhole guard: if an artist holds >= ceil(remaining.length / 2) tracks and isn't lastArtist,
    // pick their highest-scored track now so they aren't forced back-to-back at the tail.
    const urgentThreshold = Math.ceil(remaining.length / 2);
    let urgentArtist: string | null = null;
    for (const [artistKey, cnt] of counts.entries()) {
      if (cnt >= urgentThreshold && artistKey !== lastArtist) {
        urgentArtist = artistKey;
        break;
      }
    }

    let idx = -1;
    if (urgentArtist) {
      idx = remaining.findIndex((c) => primaryArtistKey(c.artist) === urgentArtist);
    }
    // Pass 1: prefer an artist different from both the previous track and the one before it
    if (idx < 0) {
      idx = remaining.findIndex((c) => {
        const k = primaryArtistKey(c.artist);
        return k !== lastArtist && k !== secondLastArtist;
      });
    }
    // Pass 2: at minimum avoid immediate back-to-back same artist
    if (idx < 0) {
      idx = remaining.findIndex((c) => primaryArtistKey(c.artist) !== lastArtist);
    }
    const chosen = remaining.splice(idx >= 0 ? idx : 0, 1)[0];
    const k = primaryArtistKey(chosen.artist);
    const nextCnt = (counts.get(k) ?? 1) - 1;
    if (nextCnt <= 0) counts.delete(k);
    else counts.set(k, nextCnt);
    secondLastArtist = lastArtist;
    lastArtist = k;
    ordered.push(chosen);
  }
  return ordered;
}

export interface CurateContext {
  seed: Track;
  radioCandidates: Track[];
  ytMusicHistory: Track[];
  likedTrackIDs: Set<string>;
  localRecent: Track[];
  recentlyPlayedSessionIDs: Set<string>;
  playCountById?: Record<string, number>;
  allowJitter?: boolean;
}

export function curateNextTracks(ctx: CurateContext, limit = 25): Track[] {
  const seedID = ctx.seed.id;
  const seedProfile = analyzeTrackTheme(ctx.seed);
  const historyIDs = new Set(ctx.ytMusicHistory.map((t) => t.id));
  const localRecentIDs = new Set(ctx.localRecent.map((t) => t.id));

  const radioOrder = new Map<string, number>();
  ctx.radioCandidates.forEach((t, idx) => {
    if (!radioOrder.has(t.id)) radioOrder.set(t.id, idx);
  });
  const radioTopArtists = new Set<string>();
  ctx.radioCandidates.slice(0, 8).forEach((t) => {
    normalizedArtists(t.artist).forEach((a) => radioTopArtists.add(a));
  });

  const poolByID = new Map<string, Track>();
  const orderedIDs: string[] = [];
  const ingest = (track: Track) => {
    if (track.id === seedID || ctx.recentlyPlayedSessionIDs.has(track.id)) return;
    const existing = poolByID.get(track.id);
    if (existing) {
      if (
        (existing.playCountEstimate ?? 0) < (track.playCountEstimate ?? 0) ||
        (existing.durationSeconds <= 0 && track.durationSeconds > 0)
      ) {
        poolByID.set(track.id, track);
      }
    } else {
      poolByID.set(track.id, track);
      orderedIDs.push(track.id);
    }
  };

  ctx.radioCandidates.forEach(ingest);
  ctx.ytMusicHistory.forEach(ingest);
  ctx.localRecent.forEach(ingest);

  const scored: Array<{ track: Track; score: number; order: number }> = [];
  orderedIDs.forEach((id, orderIdx) => {
    const track = poolByID.get(id)!;
    const isInYTHistory = historyIDs.has(track.id);
    const isLiked = ctx.likedTrackIDs.has(track.id);
    const isLocalRecent = localRecentIDs.has(track.id);
    const isFamiliar = isInYTHistory || isLiked || isLocalRecent;
    const radioRank = radioOrder.get(track.id);
    const inRadio = radioRank !== undefined;

    if (!isFamiliar) {
      if (
        track.durationSeconds > 0 &&
        (track.durationSeconds < MIN_MUSIC_DURATION || track.durationSeconds > MAX_MUSIC_DURATION)
      ) {
        return;
      }
      if (track.playCountEstimate !== undefined && track.playCountEstimate < MINIMUM_POPULAR_PLAY_COUNT) {
        return;
      }
    }

    const candProfile = analyzeTrackTheme(track);
    const compat = themeCompatibility(seedProfile, candProfile);
    const sharesSeedArtist = setsOverlap(seedProfile.artists, candProfile.artists);
    const sharesRadioArtist = setsOverlap(radioTopArtists, candProfile.artists);
    const sharesVibeTag = seedProfile.vibeTags.size > 0 && setsOverlap(seedProfile.vibeTags, candProfile.vibeTags);

    // CRITICAL THEME GATE: history/liked/recent songs that are NOT in radio and NOT theme-coherent
    // MUST NEVER hijack a different mood/theme! When neither inRadio nor same artist, require a real
    // theme signal (shared cluster, cluster affinity, or shared vibe tag) in addition to compat >= 0.45.
    const hasSharedCluster =
      seedProfile.clusters.size > 0 &&
      Array.from(seedProfile.clusters).some((c) => candProfile.clusters.has(c));
    const hasClusterAffinity =
      !hasSharedCluster &&
      seedProfile.clusters.size > 0 &&
      candProfile.clusters.size > 0 &&
      maxClusterAffinity(seedProfile.clusters, candProfile.clusters) > 0;
    const hasThemeSignal = hasSharedCluster || hasClusterAffinity || sharesVibeTag;
    const isThemeCoherent =
      inRadio || sharesSeedArtist || (hasThemeSignal && compat >= 0.45);
    if (!isThemeCoherent) {
      return;
    }

    let score = 0;

    // 1) Pure YT Music radio relevance leads curation (+680 .. +280)
    if (inRadio) {
      score += Math.max(280, 680 - radioRank! * 20);
    }

    // 2) Mood & Theme Compatibility (+0 .. +420)
    score += Math.round(compat * 420);

    // 3) Artist & Vibe Tag affinity
    if (sharesSeedArtist) score += 160;
    else if (sharesRadioArtist) score += 80;
    if (sharesVibeTag) score += 110;

    // 4) Strictly theme-gated & capped familiarity bonus (+240 .. +320 max, NEVER +1150!)
    if (isThemeCoherent) {
      if (isInYTHistory && isLiked) {
        score += 320;
      } else if (isInYTHistory) {
        score += 290;
      } else if (isLiked) {
        score += 265;
      } else if (isLocalRecent) {
        score += 240;
      }
    }

    // 5) Moderate popularity tie-breaker
    const plays = track.playCountEstimate ?? 0;
    if (plays >= 100_000_000) score += 140;
    else if (plays >= 10_000_000) score += 105;
    else if (plays >= 1_000_000) score += 75;
    else if (plays >= 250_000) score += 45;

    // 6) Play-count fatigue penalty so overplayed songs don't endlessly repeat
    const localPlays = ctx.playCountById?.[track.id] ?? 0;
    if (localPlays > 4) {
      score -= Math.min(180, (localPlays - 4) * 18);
    }

    // 7) Organic jitter (±95) for fresh order across sessions
    if (ctx.allowJitter !== false) {
      score += (Math.random() - 0.5) * 190;
    }

    if (score > 0) scored.push({ track, score, order: orderIdx });
  });

  scored.sort((a, b) => (b.score === a.score ? a.order - b.order : b.score - a.score));
  return spaceByPrimaryArtist(
    scored.map((s) => s.track),
    ctx.seed.artist,
    limit
  );
}

export function smartShuffleQueue(
  tracks: Track[],
  currentTrack: Track | null,
  ytMusicHistory: Track[],
  likedTrackIDs: Set<string>,
  recentlyPlayedSessionIDs: Set<string>,
  playCountById?: Record<string, number>,
  allowJitter = true
): Track[] {
  if (tracks.length <= 1) return [...tracks];
  const seed = currentTrack ?? tracks[0];
  const remaining = tracks.filter((t) => t.id !== seed.id);
  const historyIDs = new Set(ytMusicHistory.map((t) => t.id));
  const seedProfile = analyzeTrackTheme(seed);

  const scored = remaining.map((track) => {
    const candProfile = analyzeTrackTheme(track);
    const compat = themeCompatibility(seedProfile, candProfile);
    let score = compat * 340;

    // Moderate capped familiarity bonus (max +180) so shuffle stays genuinely varied
    let familiarity = 0;
    if (historyIDs.has(track.id)) familiarity += 110;
    if (likedTrackIDs.has(track.id)) familiarity += 95;
    score += Math.min(180, familiarity);

    if ((track.playCountEstimate ?? 0) >= 1_000_000) {
      score += Math.min(100, Math.log10(track.playCountEstimate!) * 13);
    }

    // Play-count fatigue penalty
    const localPlays = playCountById?.[track.id] ?? 0;
    if (localPlays > 3) {
      score -= Math.min(180, (localPlays - 3) * 20);
    }

    if (recentlyPlayedSessionIDs.has(track.id)) score -= 720;

    // Wide organic jitter (±220)
    if (allowJitter) {
      score += (Math.random() - 0.5) * 440;
    }
    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const spaced = spaceByPrimaryArtist(
    scored.map((s) => s.track),
    seed.artist,
    scored.length
  );
  return [seed, ...spaced];
}

export function interleaveSmartRecommendations(
  playlistTail: Track[],
  recommendations: Track[],
  every = 2
): { tracks: Track[]; injectedIDs: Set<string> } {
  const step = Math.max(1, every);
  const existing = new Set(playlistTail.map((t) => t.id));
  const freshRecs = recommendations.filter((r) => !existing.has(r.id));
  if (freshRecs.length === 0) return { tracks: playlistTail, injectedIDs: new Set() };
  if (playlistTail.length === 0) {
    return { tracks: freshRecs, injectedIDs: new Set(freshRecs.map((r) => r.id)) };
  }

  const combined: Track[] = [];
  const injected = new Set<string>();
  let recIdx = 0;
  playlistTail.forEach((track, idx) => {
    combined.push(track);
    if ((idx + 1) % step === 0 && recIdx < freshRecs.length) {
      const rec = freshRecs[recIdx++];
      combined.push(rec);
      injected.add(rec.id);
    }
  });
  if (recIdx === 0 && freshRecs[0]) {
    combined.push(freshRecs[0]);
    injected.add(freshRecs[0].id);
  }
  return { tracks: combined, injectedIDs: injected };
}
