# mozaical — Stay/Spotify shell UI

## Intent
Pasang layout dan gaya visual Stay (Spotify Desktop: gelap monokrom, panel rounded, search pill, action bar bawah) ke mozaical, web downloader PHP — tanpa mengubah backend maupun alur search/convert yang sudah jalan.

## Goals
- Tampilan shell Spotify: topbar search pill + toggle sumber, sidebar kiri untuk custom metadata & artwork, area utama hasil pencarian, action bar bawah untuk format + upload lokal + Convert & Download.
- Semua ID dan kelas yang dipakai `js/search.js`, `js/image-zones.js`, `js/convert.js` tetap ada dan berfungsi.
- `style.css` baru (sebelumnya belum ada), responsif dari desktop sampai mobile.
- Action bar menampilkan lagu terpilih (cover + judul + artist) dan sinkron saat user mengetik custom title/artist.
- Tidak ada data palsu, tombol mati, atau fitur dekoratif.

## Non-goals
- Tidak mengubah `convert.php`, `php/*.php`, atau format request/form data.
- Tidak menambah fitur preview audio, antrean download, atau akun.
- Tidak menyalin aset/logo Spotify.

## Layout
```
┌──────────────────────────────────────────────────────────┐
│ ┌──────────────┐  ┌────────────────────────────────────┐ │
│ │ mozaical     │  │ [≡] [search pill........] [YT|SP]  │ │
│ │              │  │                                    │ │
│ │ Custom       │  │  Search results (rows like         │ │
│ │ metadata     │  │  Spotify tracks)                   │ │
│ │  title       │  │                                    │ │
│ │  artist      │  │                                    │ │
│ │  cover drop  │  │                                    │ │
│ │  album drop  │  │  [Previous]  page 1  [Next]        │ │
│ └──────────────┘  └────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ [art] Title       [WAV|FLAC|M4A]  [Upload] [Convert] │ │
│ │       Artist                                         │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```
- `form#music-form` membungkus seluruh shell (semua input tetap di dalam form).
- Topbar: `#sidebar-toggle`, `.search-row` (`#yt-search-input`, `#search-btn`), segmented `search_source` (`#src-youtube`, `#src-itunes`).
- Sidebar: brand `mozaical`, `<details class="optional-options">` berisi `#song-title`, `#artist-name`, drop zone cover (`#cover-drop`, `#cover-file`, `#cover-url`, `#cover-preview`, `#cover-status`) dan album (`#album-drop`, `#album-file`, `#album-url`, `#album-preview`).
- Main: `#search-status`, `ul#search-results`, `#search-pagination` (`#search-prev-btn`, `#search-page-info`, `#search-next-btn`), empty state.
- Action bar (fixed bawah): cover/title/artist terpilih (`#bar-cover`, `#bar-title`, `#bar-artist`), segmented format (`#fmt-wav`, `#fmt-flac`, `#fmt-m4a`), upload lokal (`#audio-file`, label, `#audio-filename`), submit `#process-btn`.

## JS hooks (minimal)
- `js/search.js`: di `selectSearchResult` panggil update action bar (`#bar-title`, `#bar-artist`, `#bar-cover`); listener input pada `#song-title` / `#artist-name` ikut update bar.
- `js/shell.js` baru: toggle sidebar mobile (`#sidebar-toggle` + class `sidebar-open` di `#music-form`).
- `js/image-zones.js` dan `js/convert.js` tidak diubah.

## Visual tokens
Ikuti Stay: `--bg #000`, panel `#121212`, surface `#1f1f1f`, hover `#2a2a2a`, ink `#fff`, ink-2 `#b3b3b3`, ink-3 `#a7a7a7`, accent `#1ed760`, radius 8px, font Inter/system. Flat tanpa gradient/glass/glow. Fokus keyboard terlihat. Hijau hanya untuk aksi utama dan status terpilih.

## Responsive
- `<= 900px`: sidebar jadi drawer kiri, dibuka `#sidebar-toggle`; main penuh.
- `<= 720px`: topbar wrap (search satu baris penuh), action bar menyusut (track info + Convert tetap terlihat; format/upload tetap bisa diakses).
- Hormati `prefers-reduced-motion`.

## Verification
- `node --check js/search.js js/shell.js js/image-zones.js js/convert.js`, `git diff --check`.
- Jalankan `php -S 127.0.0.1:8010` dan cek halaman via Chromium (desktop 1440x900, mobile 390x844), termasuk state dengan hasil pencarian mock, item terpilih, dan drawer mobile.
- Pastikan semua ID yang direferensikan JS ada di `index.html`.
