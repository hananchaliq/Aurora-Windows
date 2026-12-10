# Aurora Music — Windows Desktop (`v1.5.0`)

**Aurora** untuk Windows adalah pemutar musik desktop **bebas iklan** bergaya native obsidian yang selaras dengan **Aurora iOS** dan **Aurora Android** (skema rilis serentak SemVer `v1.5.0`).

## Fitur Utama (`v1.5.0`)
- **Sinkronisasi Lintas OS `AURORA_SYNC_V2:` (Raw Deflate RFC 1951)**: Sinkronisasi 1 akun lintas Android, iOS & Windows untuk streak harian akurat, riwayat putar ter-deduplikasi, statistik lagu, serta playlist & tombstone penghapusan (kompatibel penuh dengan `AURORA_SYNC_V1:` lama).
- **Katalog Dual-Source (`Semua` | `YT Music` | `Spotify`)**: Pencarian katalog Spotify tanpa API key langsung di menu Cari; klik 1 kali untuk memutar audio bebas iklan lewat YouTube Music secara otomatis.
- **Dengar Bersama Lintas OS (Zero-Gap Internet + LAN)**: Buat ruang `AUR-XXXX` via Internet (`https://aurora.naan.my.id/api/listen`) dengan tautan undangan `aurora.naan.my.id/listen/AUR-XXXX` & protokol deep-link `aurora-sync://`, sinkronisasi NTP + micro playback-rate nudge (`0.985x–1.015x`) tanpa tersendat, serta mode Wi-Fi LAN (`ws://<ip>:41729`).
- **Custom Playlist Builder & Batch Offline + Batas Cache LRU**: Modal `+ Buat Playlist` dengan pratinjau kolase 4-album otomatis, ubah nama, drawer `+ Tambah Lagu`, urutkan lagu (drag & tombol naik/turun), `Unduh Semua` (batch offline concurrency 2 + batal), dan batas penyimpanan cache LRU (`100 MB / 250 MB / 500 MB / Tanpa Batas`).
- **Live Photo 3D v2 & Poster AI Studio (FFmpeg Terintegrasi)**: Bayangan kontak subjek nyata, paralaks hidup sinematik, masker potongan AI presisi berlubang-dalam, serta ekspor PNG 1080p HD, video MP4 3D, dan paket Live Photo (`.jpg` + `.mov`) tanpa instalasi FFmpeg manual.
- **Lirik Karaoke Multi-Sumber, Beat Energy & In-App Auto-Update**: Lirik sinkron LRCLIB 3-tier + fallback lirik YT Music jujur + Terjemahan 1-tap (`ID`/`EN`), energi bass real-time, animasi api streak bergaya TikTok & sapaan dinamis, serta banner pembaruan otomatis terverifikasi.
- **Audio DSP 5-Band Equalizer & Desktop Native**: Equalizer parametrik Web Audio API + 12 template efek DSP (`8D Audio`, `Slowed + Reverb`, `Nightcore`, dll.) + pemilih perangkat output (`setSinkId`) + Crossfade (`0–8 dtk`) + System Tray & Windows 11 SMTC.

## Pengembangan & Build Lokal (`pnpm`)
```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm run package:win
```
Hasil build portabel: `release/Aurora-Windows-1.5.0-Portable.exe`.
