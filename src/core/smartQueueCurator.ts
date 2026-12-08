import { Track } from '../types/music';

const MINIMUM_POPULAR_PLAY_COUNT = 80_000;
const MIN_MUSIC_DURATION = 45;
const MAX_MUSIC_DURATION = 660;

const VIBE_KEYWORDS = [
  'slowed', 'sped up', 'reverb', 'super slowed', 'ultra slowed',
  'phonk', 'brazilian', 'funk', 'remix', 'mashup', 'acoustic', 'akustik',
  'lofi', 'lo-fi', 'live', 'indie', 'galau', 'chill', 'nightcore', 'synthwave',
  'ballad', 'sad', 'senja', 'rock', 'metal', 'jazz', 'rnb', 'r&b',
  'hip hop', 'rap', 'trap', 'edm', 'house', 'kpop', 'jpop', 'anime',
  'ost', 'dangdut', 'koplo', 'dj', 'jedag', 'piano', 'orchestra', 'instrumental',
];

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

function setsOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

export interface CurateContext {
  seed: Track;
  radioCandidates: Track[];
  ytMusicHistory: Track[];
  likedTrackIDs: Set<string>;
  localRecent: Track[];
  recentlyPlayedSessionIDs: Set<string>;
  allowJitter?: boolean;
}

export function curateNextTracks(ctx: CurateContext, limit = 25): Track[] {
  const seedID = ctx.seed.id;
  const seedArtists = normalizedArtists(ctx.seed.artist);
  const seedVibes = extractVibeTags(ctx.seed.title);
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

    const trackArtists = normalizedArtists(track.artist);
    const trackVibes = extractVibeTags(track.title);
    const sharesSeedArtist = setsOverlap(seedArtists, trackArtists);
    const sharesRadioArtist = setsOverlap(radioTopArtists, trackArtists);
    const sharesVibeTag = seedVibes.size > 0 && setsOverlap(seedVibes, trackVibes);

    let score = 0;
    if (isInYTHistory && (radioRank !== undefined || sharesSeedArtist || sharesRadioArtist || sharesVibeTag)) {
      score += 1700;
    } else if (isLiked && (radioRank !== undefined || sharesSeedArtist || sharesRadioArtist || sharesVibeTag)) {
      score += 1550;
    } else if (isInYTHistory) {
      score += 1150;
    } else if (isLocalRecent && (radioRank !== undefined || sharesSeedArtist || sharesRadioArtist || sharesVibeTag)) {
      score += 1050;
    } else if (isLiked) {
      score += 950;
    }

    if (radioRank !== undefined) {
      score += Math.max(80, 520 - radioRank * 18);
    }
    const plays = track.playCountEstimate ?? 0;
    if (plays >= 100_000_000) score += 480;
    else if (plays >= 10_000_000) score += 360;
    else if (plays >= 1_000_000) score += 240;
    else if (plays >= 250_000) score += 120;
    else if (radioRank !== undefined) score += 180;

    if (sharesVibeTag) score += 160;
    if (sharesSeedArtist) score += 140;
    else if (sharesRadioArtist) score += 90;

    if (ctx.allowJitter !== false) {
      score += (Math.random() - 0.5) * 70;
    }
    if (score > 0) scored.push({ track, score, order: orderIdx });
  });

  scored.sort((a, b) => (b.score === a.score ? a.order - b.order : b.score - a.score));

  // Artist pacing: avoid >2 consecutive songs by same primary artist
  const ordered: Track[] = [];
  const remaining = scored.map((s) => s.track);
  let lastArtist = primaryArtistKey(ctx.seed.artist);
  let consecutive = 1;

  while (ordered.length < limit && remaining.length > 0) {
    const idx = remaining.findIndex((c) => {
      const k = primaryArtistKey(c.artist);
      return !(k === lastArtist && consecutive >= 2);
    });
    const chosen = remaining.splice(idx >= 0 ? idx : 0, 1)[0];
    const k = primaryArtistKey(chosen.artist);
    if (k === lastArtist) consecutive += 1;
    else {
      lastArtist = k;
      consecutive = 1;
    }
    ordered.push(chosen);
  }
  return ordered;
}

export function smartShuffleQueue(
  tracks: Track[],
  currentTrack: Track | null,
  ytMusicHistory: Track[],
  likedTrackIDs: Set<string>,
  recentlyPlayedSessionIDs: Set<string>
): Track[] {
  if (tracks.length <= 1) return tracks;
  const seed = currentTrack ?? tracks[0];
  const remaining = tracks.filter((t) => t.id !== seed.id);
  const historyIDs = new Set(ytMusicHistory.map((t) => t.id));
  const seedArtists = normalizedArtists(seed.artist);
  const seedVibes = extractVibeTags(seed.title);

  const scored = remaining.map((track) => {
    let score = 0;
    if (historyIDs.has(track.id)) score += 520;
    if (likedTrackIDs.has(track.id)) score += 420;
    if (setsOverlap(seedArtists, normalizedArtists(track.artist))) score += 160;
    if (seedVibes.size > 0 && setsOverlap(seedVibes, extractVibeTags(track.title))) score += 180;
    if ((track.playCountEstimate ?? 0) >= 1_000_000) {
      score += Math.min(320, Math.log10(track.playCountEstimate!) * 42);
    }
    if (recentlyPlayedSessionIDs.has(track.id)) score -= 900;
    score += (Math.random() - 0.5) * 280;
    return { track, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return [seed, ...scored.map((s) => s.track)];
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
