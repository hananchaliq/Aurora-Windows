# Aurora Music — Windows Desktop (`v1.1.0`)

**Aurora** untuk Windows adalah pemutar musik desktop **bebas iklan** bergaya native obsidian yang selaras dengan **Aurora iOS** dan **Aurora Android** (skema rilis serentak SemVer `v1.1.0`).

## Fitur Utama
- **Antarmuka Obsidian Selaras Aurora iOS**: Titlebar frameless dengan pencarian cepat (`/`), sidebar 4 tab (`Beranda`, `Cari`, `Pustaka`, `Kamu`), PlayerBar native solid di bawah, panel samping on-demand (`Lirik` | `Chord` | `Antrean` | `Dengar Bersama`), dan Pemutar Penuh (`F`).
- **YouTube Music Ad-Free & Sinkronisasi Akun**: Login Google/YouTube Music terenkripsi (`safeStorage`), sinkronisasi Riwayat (`FEmusic_history`), Lagu Disukai (`VLLM`), Playlist, dan Album.
- **3-Mode Spotify Smart Shuffle (`Urut` → `Acak` → `Acak Pintar ✨`)**: Menyelipkan rekomendasi bernuansa & riwayat serupa bertanda `✨ Smart`, serta seeding radio otomatis saat memutar dari hasil pencarian.
- **Audio DSP 5-Band Equalizer**: Equalizer parametrik Web Audio API (`60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz`) + 8 preset + Mood Slowed / Ultra Slowed / Sped Up / Nightcore + Crossfade (`0–8s`) + Sleep Timer + SponsorBlock + Offline `.m4a` ter-normalisasi durasi `1.0x`.
- **Karaoke & Chord Gitar Sinkron**: Lirik sinkron LRCLIB + Terjemahan 1-tap (`ID`/`EN`) + Chord gitar dengan Transpose (`-6..+6`), Capo (`0..7`), Kunci Mudah, & Diagram Fretboard 6 senar.
- **Auvalys Poster & TikTok Video Studio**: 8 template viral (`Fotolive`, `Vinyl`, `Polaroid`, `Struk`, `CD Y2K`, `Magazine`, `Lockscreen 26`, `Neon`), foto kustom, ekspor PNG 1080p HD & Video MP4 + potongan musik.
- **Impor Playlist Spotify Gratis & Dengar Bersama (LAN `AUR-XXXX`)**.

## Pengembangan & Build Lokal (`pnpm`)
```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm run package:win
```
Hasil build portabel: `release/Aurora-Windows-1.0.1-Portable.exe`.
