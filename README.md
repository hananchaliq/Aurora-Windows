# Aurora Music — Windows Desktop (`v1.6.0`)

**Aurora** untuk Windows adalah pemutar musik desktop **bebas iklan** bergaya native obsidian yang selaras dengan **Aurora iOS** dan **Aurora Android** (skema rilis serentak SemVer `v1.6.0`).

## Fitur Utama (`v1.6.0`)
- **Smooth Pause Fade-Out / Resume Fade-In & Ketahanan Background**: Transisi jeda halus `220ms`, lanjut halus `180ms`, fade-down pindah lagu `120ms` tanpa lonjakan volume, native WebAudio LFO 8D Spatial, wall-clock Sleep Timer, zero-contention RAM stream proxy, serta MediaSession `play`/`pause` idempoten.
- **Smart Shuffle Sadar Suasana/Tema (14 Klaster Mood)**: Penilaian kesesuaian tema, bahasa, dan energi (`calm`/`mid`/`high`), filter ketat agar riwayat berbeda mood tidak membajak antrean, spacing artis otomatis, serta antrean `"Sedang Diputar"` & `"Berikutnya"` dengan drag/urutkan & `"Bersihkan"`.
- **Pustaka Flagship Terpadu**: Tab `Semua | Playlist | Lagu | Album | Artis | Diunduh`, pencarian & pengurutan universal, sematkan playlist (`Pin`), Hero Bar `Putar Semua`/`Acak` + ringkasan durasi & penyimpanan, serta playlist pintar Mingguan/Bulanan berbasis timestamp nyata.
- **Sinkronisasi Lirik & Kalibrasi Presisi**: Dukungan `[offset:+/-ms]`, Enhanced LRC `<mm:ss.xx>`, `timedLyricsData` sinkron YouTube Music, cache lirik lokal per-`videoId`, kalibrasi offset `-0.2s / 0.0s / +0.2s`, sweep karakter CJK/Jepang/Korea/Thai, dan skala durasi khusus lagu slowed/sped-up.
- **Sinkronisasi Lintas OS `AURORA_SYNC_V2:` (Raw Deflate RFC 1951)**: Sinkronisasi 1 akun lintas Android, iOS & Windows untuk streak harian akurat, riwayat putar ter-deduplikasi, statistik lagu, serta playlist & tombstone penghapusan.
- **Katalog Dual-Source (`Semua` | `YT Music` | `Spotify`) & Dengar Bersama Lintas OS**: Pencarian katalog Spotify tanpa API key dengan pemutaran bebas iklan otomatis, plus ruang `AUR-XXXX` Internet + Wi-Fi LAN zero-gap NTP sync.
- **Live Photo 3D v2, Poster AI Studio & Audio DSP 5-Band**: Ekspor PNG 1080p HD, MP4 3D, Live Photo (`.jpg` + `.mov`) dengan FFmpeg terintegrasi, plus EQ 5-band, 12 template efek DSP, pemilih perangkat output (`setSinkId`), dan System Tray Windows.

## Pengembangan & Build Lokal (`pnpm`)
```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm run package:win
```
Hasil build portabel: `release/Aurora-Windows-1.6.0-Portable.exe`.
