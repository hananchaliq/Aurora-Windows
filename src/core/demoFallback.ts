import type { HomeShelf, MusicCollectionItem, Track, TrackLyrics } from '../types/music';

export const DEMO_TRACKS: Track[] = [
  {
    id: 'dQw4w9WgXcQ',
    title: 'Teh Hijau',
    artist: 'Tulus',
    album: 'Manusia',
    durationSeconds: 247,
    thumbnailURL: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    playCountEstimate: 267_000_000,
  },
  {
    id: 'kTJczUoc26U',
    title: 'YAD (Slowed Down)',
    artist: 'Vanna Rainelle',
    album: 'YAD',
    durationSeconds: 198,
    thumbnailURL: 'https://i.ytimg.com/vi/kTJczUoc26U/hqdefault.jpg',
    playCountEstimate: 94_000_000,
  },
  {
    id: 'JGwWNGJdvx8',
    title: 'circus (super slowed)',
    artist: 'Altare & Eclipse',
    album: 'Phonk Nights',
    durationSeconds: 247,
    thumbnailURL: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg',
    playCountEstimate: 62_000_000,
  },
  {
    id: '4NRXx6U8ABQ',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    durationSeconds: 200,
    thumbnailURL: 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg',
    playCountEstimate: 1_200_000_000,
  },
  {
    id: '2Vv-BfVoq4g',
    title: 'KISS IT BETTER (Slowed)',
    artist: 'LIBERTO & TARA',
    album: 'Midnight Glass',
    durationSeconds: 214,
    thumbnailURL: 'https://i.ytimg.com/vi/2Vv-BfVoq4g/hqdefault.jpg',
    playCountEstimate: 41_000_000,
  },
  {
    id: 'fRh_vgS2dFE',
    title: 'AURA FARMING (Ultra Slowed)',
    artist: 'Zenith',
    album: 'Obsidian Wave',
    durationSeconds: 185,
    thumbnailURL: 'https://i.ytimg.com/vi/fRh_vgS2dFE/hqdefault.jpg',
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
    thumbnailURL: DEMO_TRACKS[1].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_indie',
    browseId: 'VLPL_aurora_indie',
    title: 'Senja & Kopi Indonesia',
    subtitle: 'Playlist • 28 lagu',
    kind: 'playlist',
    thumbnailURL: DEMO_TRACKS[0].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_focus',
    browseId: 'VLPL_aurora_focus',
    title: 'Obsidian Deep Focus',
    subtitle: 'Album • Zenith',
    kind: 'album',
    thumbnailURL: DEMO_TRACKS[5].thumbnailURL,
  },
  {
    id: 'VLPL_aurora_synth',
    browseId: 'VLPL_aurora_synth',
    title: 'After Hours Essentials',
    subtitle: 'Album • The Weeknd',
    kind: 'album',
    thumbnailURL: DEMO_TRACKS[3].thumbnailURL,
  },
];

export const DEMO_HOME_SHELVES: HomeShelf[] = [
  {
    id: 'shelf_quick_picks',
    title: 'Pilihan Cepat Untukmu',
    subtitle: 'Dipilih dari riwayat dan nuansa lagumu',
    layout: 'quickPicksTracks',
    tracks: DEMO_TRACKS,
    collections: [],
  },
  {
    id: 'shelf_mixes',
    title: 'Mix & Playlist Populer',
    subtitle: 'Disinkronkan dari YouTube Music',
    layout: 'horizontalCards',
    tracks: [],
    collections: DEMO_COLLECTIONS,
  },
];

export const DEMO_LYRICS: TrackLyrics = {
  isSynced: true,
  source: 'LRCLIB Synced',
  lines: [
    { id: 0, timeSeconds: 0, text: 'Hangatnya seduhan di ujung senja' },
    { id: 1, timeSeconds: 12, text: 'Menemani langkah yang perlahan reda' },
    { id: 2, timeSeconds: 24, text: 'Biarkan melodi mengalir tanpa jeda' },
    { id: 3, timeSeconds: 36, text: 'Di bawah cahaya aurora yang tenang' },
    { id: 4, timeSeconds: 48, text: 'Setiap nada menyimpan cerita kita' },
    { id: 5, timeSeconds: 60, text: 'Mengalun lembut hingga malam tiba' },
  ],
};
