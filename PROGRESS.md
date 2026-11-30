# PROGRESS — 忍術 Ninjutsu

Status kerja proyek. Jika sesi terputus dan Aril mengetik **"lanjut"**, baca file ini lalu teruskan dari
milestone aktif tanpa mengulang yang sudah selesai.

## Status

| Milestone | Status |
|---|---|
| M0 — Fondasi | ✅ selesai |
| M1 — Kamera dan vision | ⏳ berikutnya |
| M2 — Mesin gestur | — |
| M3 — Parity web asli | — |
| M4 — Jutsu baru I | — |
| M5 — Jutsu baru II | — |
| M6 — Fitur pendukung | — |
| M7 — Polish dan rilis | — |

**Milestone aktif:** M1.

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

## Masalah terbuka

- og-image: kanji masih memakai font fallback (font file:// tidak termuat dari `about:blank`). Diperbaiki di M7
  bersama aset README.

## Belum bisa diverifikasi tanpa kamera asli

Lihat `docs/QA.md`.
