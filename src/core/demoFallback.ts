import type {
  HomeShelf,
  LocalPlaylist,
  MusicCollectionItem,
  PlayHistoryEntry,
  Track,
  TrackLyrics,
  TrackPlayStat,
} from '../types/music';

export const DEMO_TRACKS: Track[] = [
  {
    id: 'kTJczUoc26U',
    title: 'YAD (Slowed Down)',
    artist: 'Vanna Rainelle',
    album: 'YAD',
    durationSeconds: 198,
    thumbnailURL: 'https://i.ytimg.com/vi/kTJczUoc26U/mqdefault.jpg',
    playCountEstimate: 94_000_000,
  },
  {
    id: 'fHI8X4OXluQ',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    durationSeconds: 200,
    thumbnailURL: 'https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg',
    playCountEstimate: 1_200_000_000,
  },
  {
    id: 'XXYlFuWEuKI',
    title: 'Save Your Tears',
    artist: 'The Weeknd',
    album: 'After Hours',
    durationSeconds: 215,
    thumbnailURL: 'https://i.ytimg.com/vi/XXYlFuWEuKI/mqdefault.jpg',
    playCountEstimate: 980_000_000,
  },
  {
    id: 'JGwWNGJdvx8',
    title: 'circus (super slowed)',
    artist: 'Altare & Eclipse',
    album: 'Phonk Nights',
    durationSeconds: 247,
    thumbnailURL: 'https://i.ytimg.com/vi/JGwWNGJdvx8/mqdefault.jpg',
    playCountEstimate: 62_000_000,
  },
  {
    id: '2Vv-BfVoq4g',
    title: 'KISS IT BETTER',
    artist: 'LIBERTO & TARA',
    album: 'Midnight Glass',
    durationSeconds: 214,
    thumbnailURL: 'https://i.ytimg.com/vi/2Vv-BfVoq4g/mqdefault.jpg',
    playCountEstimate: 41_000_000,
  },
  {
    id: 'fRh_vgS2dFE',
    title: 'AURA FARMING (Ultra Slowed)',
    artist: 'Zenith',
    album: 'Obsidian Wave',
    durationSeconds: 185,
    thumbnailURL: 'https://i.ytimg.com/vi/fRh_vgS2dFE/mqdefault.jpg',
    playCountEstimate: 28_000_000,
  },
];

export const DEMO_COLLECTIONS: MusicCollectionItem[] = [
  {
    id: 'VLPL_aurora_phonk',
    browseId: 'VLPL_aurora_phonk',
    title: 'Midnight Slowed & Reverb',
    subtitle: 'Playlist • 34 lagu',
    kind: 'playlist',
    thumbnailURL: DEMO_TRACKS[3].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_indie',
    browseId: 'VLPL_aurora_indie',
    title: 'After Hours Essentials',
    subtitle: 'Album • The Weeknd',
    kind: 'album',
    thumbnailURL: DEMO_TRACKS[1].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_focus',
    browseId: 'VLPL_aurora_focus',
    title: 'Late Night Drive',
    subtitle: 'Playlist • 28 lagu',
    kind: 'playlist',
    thumbnailURL: DEMO_TRACKS[4].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_synth',
    browseId: 'VLPL_aurora_synth',
    title: 'Obsidian Deep Focus',
    subtitle: 'Album • Zenith',
    kind: 'album',
    thumbnailURL: DEMO_TRACKS[5].thumbnailURL,
  },
];

export const DEMO_HOME_SHELVES: HomeShelf[] = [
  {
    id: 'shelf_quick_picks',
    title: 'Pilihan cepat untukmu',
    subtitle: 'Dipilih dari riwayat dan nuansa lagumu',
    layout: 'quickPicksTracks',
    tracks: DEMO_TRACKS,
    collections: [],
  },
  {
    id: 'shelf_mixes',
    title: 'Dengarkan lagi',
    subtitle: 'Disinkronkan dari YouTube Music',
    layout: 'horizontalCards',
    tracks: [],
    collections: DEMO_COLLECTIONS,
  },
];

export const DEMO_HISTORY: PlayHistoryEntry[] = DEMO_TRACKS.map((track, idx) => ({
  id: `demo_hist_${idx}`,
  track,
  playedAt: Date.now() - idx * 14 * 60_000,
  listenedSeconds: track.durationSeconds,
}));

export const DEMO_STATS: Record<string, TrackPlayStat> = Object.fromEntries(
  DEMO_TRACKS.map((track, idx) => [
    track.id,
    {
      track,
      playCount: 18 - idx * 2,
      totalSeconds: (18 - idx * 2) * track.durationSeconds,
      lastPlayedAt: Date.now() - idx * 14 * 60_000,
    },
  ])
);

export const DEMO_LOCAL_PLAYLISTS: LocalPlaylist[] = [
  {
    id: 'local_demo_midnight',
    title: 'Midnight Drive',
    tracks: [DEMO_TRACKS[1], DEMO_TRACKS[2], DEMO_TRACKS[3], DEMO_TRACKS[4]],
    isSyncedWithYTMusic: false,
    createdAt: Date.now() - 86_400_000 * 7,
  },
  {
    id: 'local_demo_slowed',
    title: 'Slowed & Atmospheric',
    tracks: [DEMO_TRACKS[4], DEMO_TRACKS[5], DEMO_TRACKS[0], DEMO_TRACKS[3]],
    isSyncedWithYTMusic: false,
    createdAt: Date.now() - 86_400_000 * 3,
  },
];

export const DEMO_LYRICS: TrackLyrics = {
  isSynced: true,
  source: 'LRCLIB Synced',
  lines: [
    { id: 0, timeSeconds: 0, text: 'I said, ooh, I’m blinded by the lights' },
    { id: 1, timeSeconds: 18, text: 'No, I can’t sleep until I feel your touch' },
    { id: 2, timeSeconds: 36, text: 'I said, ooh, I’m drowning in the night' },
    { id: 3, timeSeconds: 56, text: 'Oh, when I’m like this, you’re the one I trust' },
    { id: 4, timeSeconds: 74, text: 'I’m running out of time ’cause I can see the sun light up the sky' },
    { id: 5, timeSeconds: 94, text: 'So I hit the road in overdrive, baby, oh' },
    { id: 6, timeSeconds: 114, text: 'The city’s cold and empty, no one’s around to judge me' },
  ],
};
