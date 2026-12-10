# Aurora Music — Windows Desktop (`v1.4.0`)

**Aurora** untuk Windows adalah pemutar musik desktop **bebas iklan** bergaya native obsidian yang selaras dengan **Aurora iOS** dan **Aurora Android** (skema rilis serentak SemVer `v1.4.0`).

## Fitur Utama
- **Antarmuka Obsidian Selaras Aurora iOS**: Titlebar frameless dengan pencarian cepat (`/`), sidebar 4 tab (`Beranda`, `Cari`, `Pustaka`, `Kamu`), PlayerBar native solid di bawah, panel samping on-demand (`Lirik` | `Chord` | `Antrean` | `Dengar Bersama`), menu aksi baris lagu (*Tambah ke Antrean*, *Tambah ke Playlist*, *Hapus dari Playlist*), dan Pemutar Penuh (`F`).
- **Stabilitas Desktop Windows & System Tray**: Single-instance lock (mencegah duplikasi jendela), opsi persisten **Minimize ke System Tray saat ditutup**, serta integrasi **Windows 11 SMTC** dengan live seek bar (`MediaSession.setPositionState`).
- **YouTube Music Ad-Free, Sinkronisasi 3 Perangkat & Keamanan**: Login Google/YouTube Music terenkripsi (`safeStorage`) dengan allowlist cookie autentikasi ketat, sinkronisasi lintas perangkat (`Aurora Sync Vault`), Riwayat (`FEmusic_history`), Lagu Disukai (`VLLM`), Playlist, dan Album.
- **3-Mode Spotify Smart Shuffle (`Urut` → `Acak` → `Acak Pintar ✨`)**: Menyelipkan rekomendasi bernuansa & riwayat serupa bertanda `✨ Smart`, kontrol **Radio Putar Otomatis (Autoplay)**, serta seeding radio otomatis saat memutar dari hasil pencarian.
- **Audio DSP 5-Band Equalizer & Output Switcher**: Equalizer parametrik Web Audio API (`60Hz`, `230Hz`, `910Hz`, `3.6kHz`, `14kHz`) + 12 template efek DSP (`8D Audio`, `Slowed + Reverb`, `Nightcore`, dll.) + pemilih **Perangkat Output Audio** (`setSinkId`) + Crossfade (`0–8 dtk`) bebas bug gain + Sleep Timer + SponsorBlock + Offline `.m4a` ter-normalisasi durasi `1.0x`.
- **Karaoke & Chord Gitar Sinkron**: Lirik sinkron ketat LRCLIB + Terjemahan 1-tap (`ID`/`EN`) + Chord gitar dengan Transpose (`-6..+6`), Capo (`0..7`), Kunci Mudah, & Diagram Fretboard 6 senar.
- **Poster 3D AI Depth & Live Photo MP4 Studio (FFmpeg Terintegrasi)**: 3D Depth Collage AI + 12 template viral (`Auvalys Card`, `Aurora 3D`, `Fotolive`, `Vinyl`, `Polaroid`, `Struk`, `CD Y2K`, `Magazine`, `Lockscreen` dengan tanggal/jam real-time, `Neon`), serta ekspor PNG 1080p HD & Video MP4 / Live Photo 3D langsung tanpa instalasi FFmpeg manual (`ffmpeg-static` ter-bundle).
- **Impor Playlist Spotify Gratis & Dengar Bersama (LAN `AUR-XXXX`)**: Deteksi IP LAN fisik otomatis (melewati adapter virtual WSL/Docker/VPN) dan proteksi rate-limit anti brute-force.

## Pengembangan & Build Lokal (`pnpm`)
```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm run package:win
```
Hasil build portabel: `release/Aurora-Windows-1.4.0-Portable.exe`.
