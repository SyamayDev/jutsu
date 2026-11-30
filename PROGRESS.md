# PROGRESS — 忍術 Ninjutsu

Status kerja proyek. Jika sesi terputus dan Aril mengetik **"lanjut"**, baca file ini lalu teruskan dari
milestone aktif tanpa mengulang yang sudah selesai.

## Status

| Milestone | Status |
|---|---|
| M0 — Fondasi | ✅ selesai |
| M1 — Kamera dan vision | ✅ selesai |
| M2 — Mesin gestur | ⏳ berikutnya |
| M3 — Parity web asli | — |
| M4 — Jutsu baru I | — |
| M5 — Jutsu baru II | — |
| M6 — Fitur pendukung | — |
| M7 — Polish dan rilis | — |

**Milestone aktif:** M2.

## M0 — Fondasi (DoD)

- [x] Scaffold Vite 8 + TypeScript strict, ESLint (type-aware untuk promise), Prettier, Vitest, Playwright, basic-ssl
- [x] `scripts/fetch-models.mjs` (3 model resmi terunduh, tidak ada 404) dan `scripts/copy-wasm.mjs` (postinstall + predev + prebuild)
- [x] i18n `id.ts` / `en.ts` dengan semua kunci awal; tipe `Dict` diturunkan dari `id.ts`
- [x] Modul settings (versi skema, validasi per-field, aman terhadap data rusak)
- [x] Layar awal: judul 忍術 + Ninjutsu, tagline, 4 jutsu + "Lihat semua 10 jutsu", tombol mulai, catatan privasi, tips HP, kredit
- [x] Top bar: logo 忍 (ketuk 5× = debug), toggle ID | EN, bantuan, suara, pengaturan
- [x] Sheet Bantuan dan Pengaturan (UI lengkap, focus trap, Esc, klik luar)
- [x] Layar error dua bahasa dengan tombol "Coba lagi"
- [x] Ikon prosedural + manifest + og-image
- [x] `npm run check` lolos tanpa error/warning
- [x] E2E skenario 1 (layar awal + bahasa + persist + `<html lang>`) dan skenario 3 untuk bantuan & pengaturan: 9/9 lolos
- [x] Screenshot layar awal (desktop 1440×900, HP 390×844), bantuan, pengaturan diperiksa visual

## M1 — Kamera dan vision (DoD)

- [x] `Camera` (stop track lama, constraint longgar otomatis saat `OverconstrainedError`, tunggu `loadedmetadata`, `playsinline muted autoplay`)
- [x] `Renderer` three.js: komposit video cover + cermin → scene efek (z = 0 = viewport) → bloom HDR per tier → OutputPass
- [x] `HandTracker` (GPU → CPU otomatis, timestamp naik terus) + One Euro (layar px, world dalam mm) + overlay kerangka
- [x] `coords.ts` + unit test (landscape di potret, potret di landscape, cermin on/off, invers)
- [x] `Segmenter` (input diperkecil, mask disalin di dalam callback lalu `close()`), `PersonMask` (EMA, R8, grid 64×64, bbox, titik tepi), `BackgroundPlate` (5 fps + push-pull), `FrameHistory` (ring buffer per tier)
- [x] Pemuat model dengan progress nyata (fetch + ReadableStream; WASM lewat blob URL sehingga ikut dihitung)
- [x] Tier kualitas otomatis (Sedang di desktop, Rendah di perangkat sentuh lemah; turun < 26 fps/3 dtk, naik > 55 fps/10 dtk, maks 1 perubahan/10 dtk) + unit test
- [x] Jeda saat tab tersembunyi (inferensi dilewati, filter & tangan di-reset saat kembali, dt dibatasi)
- [x] Semua error kamera/HTTPS/WebGL/model → layar error dengan "Coba lagi" (E2E untuk tiap jenis)
- [x] WebGL context lost → pulih otomatis (E2E), jika > 4 dtk tidak pulih → layar error
- [x] Mode simulasi: `SynthScene` (ruangan + manekin + tangan dari landmark sintetis + mask + mulut) lewat `captureStream` → seluruh pipeline nyata ikut teruji
- [x] **E2E skenario 2** (kamera palsu + model asli): FPS > 0, inferensi berjalan, delegate GPU, mask ≈ 0 untuk pola uji
- [x] **Overlay kerangka sejajar** di mode simulasi: tiap landmark dicek jatuh di piksel kulit tangan pada frame render (landscape cermin on/off + potret 390×844)
- [x] **Tidak ada kebocoran memori setelah 60 detik** (heap setelah GC < +8 MB, jumlah tekstur/geometri tetap) + bolak-balik tier tanpa kebocoran
- [x] `npm run check` lolos; `npm run e2e` 24/24 lolos
- [x] Screenshot mode simulasi diperiksa (warna, cermin, keselarasan)

## Keputusan

1. **TypeScript 6.0.3**, bukan 7.x: `typescript-eslint` 8.74 baru mendukung `typescript <6.1`.
2. **Hanya runtime WASM klasik** (`vision_wasm_internal.js/.wasm`) yang disalin ke `public/mediapipe/wasm/`.
   Varian ES-module (15 MB) tidak dipakai aplikasi. Folder ini di-*gitignore* karena dibuat ulang otomatis
   oleh `postinstall`/`prebuild` dari versi paket yang terpasang (versi selalu cocok).
3. **Cache-busting aset**: karena `/models/*` dan `/mediapipe/*` memakai header `immutable`, URL model diberi
   `?v=<hash konten>` dan WASM `?v=<versi paket>`. Ukuran & versi disuntikkan saat build (`__ASSETS__`) dari
   `public/models/manifest.json` dan `public/mediapipe/wasm/manifest.json`, sehingga progress bar akurat
   walau server memakai kompresi (tanpa `Content-Length`).
4. **Font Noto Serif JP di-subset**: paket penuh berisi ~2000 file (99 MB). `scripts/gen-font-subset.mjs`
   memindai karakter Jepang di `src/` + `index.html` dan hanya memakai subset unicode-range yang dibutuhkan
   (22 subset per ketebalan). Unit test gagal jika ada karakter baru yang belum tercakup.
5. **HTTPS dev hanya dengan `--host`** (atau `HTTPS=1`): `localhost` sudah secure context, jadi dev di laptop
   tetap http tanpa peringatan sertifikat; `npm run dev -- --host` otomatis memakai basic-ssl untuk HP.
6. **Reset semua** menghapus pengaturan, penguasaan, rekor ujian, dan tutorial, tetapi **bahasa tampilan
   dipertahankan** (lebih masuk akal bagi pengguna).
7. **Panel debug berbahasa Inggris saja** (alat pengembang, bukan UI pengguna).
8. **Nama kombo**: 影分身・連携 (Kage Bunshin Renkei), ID "Kombo Klon", EN "Clone Combo". Lemparan:
   ID "Lempar Rasenshuriken", EN "Rasenshuriken Throw".
9. **Prettier tidak memformat Markdown** (agar `CLAUDE.md` milik Aril tidak diubah) dan file hasil generator.
10. Playwright 1.65.1 membutuhkan Chromium build 1255 → dipasang lewat `npx playwright install chromium`.
11. Glow judul dipindah ke elemen pembungkus: `drop-shadow` + `background-clip:text` pada elemen yang sama
    menghasilkan kotak bayangan di Chrome (ditemukan saat memeriksa screenshot).

12. **Konvensi label handedness**: dokumentasi MediaPipe tidak konsisten (dokumen lama: label mengasumsikan
    gambar tercermin; d.ts 1.2.3 / dokumen Tasks: label = tangan subjek). `resolveSide()` mengikuti spesifikasi
    (frame mentah → label dibalik). Sebagai jaring pengaman ditambahkan `HandednessCalibrator`: bila dua tangan
    terpisah jelas dan sisi hasil resolve konsisten bertentangan dengan tata letak alami (≥ 85 % dari ≥ 45 frame),
    konvensi dibalik otomatis (sekali, dengan histeresis). Pengaturan "Tukar tangan" tetap jadi override manual.
    Perlu dicek dengan kamera asli (lihat QA).
13. **Video harus dikomposit**: `<video>` dengan `opacity: 0` membuat Chrome men-throttle
    `requestVideoFrameCallback` (~1×/dtk). Video kini ada di bawah kanvas WebGL dengan opacity 0,01 (tak terlihat),
    plus fallback: jika rVFC diam > 150 ms, polling `currentTime` lewat rAF.
14. **Dekode sRGB manual**: three.js mengunggah `VideoTexture` tanpa dekode sRGB, jadi shader kustom melinearkan
    sampel video/plate/klon sendiri (tanpa ini warna pucat — terlihat di screenshot).
15. **Bloom selektif tanpa pass terpisah**: render target HalfFloat, threshold bloom = 1,0. Video tak pernah melebihi
    1,0, jadi hanya inti efek (HDR > 1) yang berpendar.
16. **Segmenter memakai delegate CPU** dengan input ≤ 256 px: model sangat kecil; menghindari readback GPU→CPU per mask.
17. **Log TFLite/MediaPipe** (stderr WASM, mis. "INFO: Created TensorFlow Lite XNNPACK delegate") dialihkan ke
    logger debug lewat `self.Module.printErr` (dibaca MediaPipe saat membuat task), bukan menambal `console`.
18. **E2E memakai GPU bila ada** (`--use-angle=default`); headless default (SwiftShader) hanya ~3 fps.
    `--enable-unsafe-swiftshader` tetap ada sebagai fallback mesin tanpa GPU.
19. **Mode simulasi juga mensimulasikan video**: kanvas adegan → `captureStream(30)` → `<video>`, sehingga cover-crop,
    cermin, resolusi sisi, segmentasi-ke-plate/history berjalan lewat jalur yang sama dengan kamera asli.

## Masalah terbuka

- og-image: kanji masih memakai font fallback (font file:// tidak termuat dari `about:blank`). Diperbaiki di M7
  bersama aset README.

## Belum bisa diverifikasi tanpa kamera asli

Lihat `docs/QA.md`.
