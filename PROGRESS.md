# PROGRESS — 忍術 Ninjutsu

Status kerja proyek. Jika sesi terputus dan Aril mengetik **"lanjut"**, baca file ini lalu teruskan dari
milestone aktif tanpa mengulang yang sudah selesai.

## Status

| Milestone | Status |
|---|---|
| M0 — Fondasi | ✅ selesai |
| M1 — Kamera dan vision | ✅ selesai |
| M2 — Mesin gestur | ✅ selesai |
| M3 — Parity web asli | ✅ selesai |
| M4 — Jutsu baru I | ✅ selesai |
| M5 — Jutsu baru II | ✅ selesai |
| M6 — Fitur pendukung | ✅ selesai |
| M7 — Polish dan rilis | ⏳ berikutnya |

**Milestone aktif:** M7.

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

## M2 — Mesin gestur (DoD)

- [x] `handPose` (tekukan jari dari world landmarks, aturan ibu jari, zona ragu → `unknown`, normal telapak dengan tanda per kiralitas tampilan, palmCenter, scale)
- [x] `twoHand` (silang, Ram, Tiger, dua kepalan, bola) persis sesuai tabel 3.3 + tambahan eksklusivitas (lihat Keputusan 20–21)
- [x] `stateMachine` (PoseStabilizer, HoldTracker dengan grace, JutsuMachine idle→charging→active→releasing→cooldown)
- [x] `arbiter` murni (4 aturan prioritas) + `throw` (dorong & kibas) + `side` + `GestureEngine` (grace tangan hilang dengan fade, Tajū persist/perpanjang, Katon charged→fire + fallback tanpa wajah, Chakra berakhir lebih cepat, lempar + cooldown, kombo, event "unsupported" tanpa segmentasi)
- [x] `synthHand` (roll ±60°, yaw ±40°, pitch, skala, noise) + `seals.ts` (penempatan berbasis landmark nyata, transformasi cermin eksak)
- [x] Unit test: 3.600 variasi klasifikasi pose, normal telapak semua kombinasi sisi/cermin, **matriks kebingungan segel** (5 segel × 108 variasi + matriks 5×5 + kasus negatif + sapuan batas Ram↔Tiger), state machine (frame rusak, waktu masuk, grace), arbiter (tiap aturan), lempar (dorong/kibas memicu, lambaian pelan tidak), integrasi engine untuk semua jutsu
- [x] `SyntheticSource` + skenario tombol 1–0 dan K, `DebugPanel` (state jutsu/segel/tangan + tombol simulator + **rec 5s**), `LandmarkRecorder` (unduh JSON) + runner fixture otomatis untuk `tests/fixtures/{synthetic,real}`
- [x] HUD segel: chip pose per tangan + cincin progres di antara tangan + prompt Katon
- [x] **E2E: simulator memicu setiap segel dengan benar** (dan tidak memicu segel lain), satu tangan + lempar + Tajū + kombo, HUD, unduhan fixture
- [x] `npm run check` lolos (110 unit test); `npm run e2e` 34/34 lolos; screenshot HUD diperiksa

## M3 — Parity web asli (DoD)

- [x] **Rasenshuriken**: partikel berkumpul (0–0,35 dtk) → inti Rasengan (shader: rim fresnel, dua lapis fbm berputar berlawanan, inti putih) + wisp mengorbit dengan jejak → 4 bilah bulan sabit mengembang (0,35–0,8 dtk, ±12 putaran/dtk, motion blur 4 salinan, cincin tipis) → gelombang cincin + judul; **bidang bilah mengikuti normal telapak (slerp)**; cahaya biru di video; dengung tinggi
- [x] **Chidori**: 6–10 petir midpoint displacement (5–6 level, cabang 0,3) dibuat ulang tiap 40–60 ms sebagai triangle strip (inti putih + glow biru-ungu), bola cahaya, percikan, cahaya berkedip; suara derak 2–6 kHz + kicauan FM 2–4 kHz
- [x] **Kage Bunshin**: 2 klon (slot ±1, 0,75 × lebar tubuh, dibatasi di layar) dari frame tertunda 120/240 ms × mask tertunda; muncul di puncak kepulan asap (alpha 0→1 dalam 120 ms); hilang jadi asap saat segel dilepas; pengguna digambar ulang di atas klon
- [x] **Kawarimi**: asap besar → setelah 150 ms pengguna diganti background plate (push-pull) + **balok kayu 3D** (kulit kayu & lingkar tahun prosedural, miring ~20°, jatuh-memantul) → cincin hitung mundur → asap → muncul kembali; semua klon dilepas
- [x] **AudioEngine** (semua suara sintetis, buffer noise putih/pink/coklat + derak/kicau/api dibangkitkan saat start; bus loop/sfx/ui → master → compressor → output + cabang MediaStreamDestination; suspend saat tab tersembunyi)
- [x] **Judul jutsu**: kanji Noto Serif JP 900 dengan reveal tinta (CSS mask), romaji, nama sesuai bahasa; antrean 1,6 dtk; aturan "pertama kali atau idle ≥ 3 dtk"
- [x] Kilat & getar layar dengan batas fotosensitif (≤ 3 kilat/dtk; "Kurangi kilatan" → fade lembut, ≤ 1/dtk)
- [x] E2E: keempat jutsu asli mencapai `active` lalu `idle` tanpa error (build produksi, tier Tinggi); screenshot `test-results/jutsu-01/03/05/07.png` diperiksa (lihat Keputusan 27–31 untuk perbaikan hasil pemeriksaan)
- [x] `docs/QA.md` berisi langkah tes kamera asli untuk keempatnya
- [x] `npm run check` lolos; `npm run e2e` 45/45 lolos

## M4 — Jutsu baru I (DoD)

- [x] **Lempar Rasenshuriken**: hanya setelah terbentuk ≥ 0,8 dtk; dorong (skala ≥ 1,2× minimum 250 ms) atau kibas cepat;
      proyektil berputar makin cepat & membesar ke tengah layar (0,6 dtk) → kubah angin + ribuan jarum radial + getar
      0,4 dtk + kilat (patuh "Kurangi kilatan") → pudar 1,2 dtk dengan debu; judul besar; whoosh + dentuman + angin; getar HP;
      cooldown 1,5 dtk sebelum Rasenshuriken terbentuk lagi
- [x] **Chidori Eisō**: tombak petir dari ujung telunjuk searah jari 5→8, tumbuh 0,25 dtk sampai 4 × ukuran tangan atau tepi
      layar, inti 6–10 px, cabang kecil berkedip; zap + dengung listrik
- [x] **Ōdama Rasengan**: bola raksasa di tengah kedua telapak (radius 0,45 × jarak telapak) mengikuti tangan, wisp lebih liar,
      distorsi refraksi di tepi bola (Sedang/Tinggi), dengung rendah keras
- [x] **Tajū Kage Bunshin**: gelombang tiap 0,6 dtk sampai batas tier (2/4/8), barisan depan ±1/±2, barisan belakang skala
      0,78 lebih tinggi/gelap/blur, delay kelipatan 120 ms, judul saat gelombang pertama, bertahan sesuai pengaturan lalu hilang
      satu per satu dengan asap berjeda; segel silang lagi memperpanjang
- [x] E2E jutsu 2, 4, 6, 8 lolos (screenshot diperiksa); deteksi lempar lolos unit test (M2)
- [x] `npm run check` lolos; `npm run e2e` 45/45 lolos

## M5 — Jutsu baru II (DoD)

- [x] **FaceTracker** (FaceLandmarker + blendshape `jawOpen`, mulut = tengah titik 13 & 14) dimuat **di latar belakang setelah
      start**, GPU → CPU, dijalankan ±15 fps hanya saat Katon charged/fire; E2E memastikan model termuat (`ready`) tanpa
      menahan layar
- [x] **Katon**: segel Tiger 0,4 dtk → charged 5 dtk (bara berputar di mulut, pendaran oranye, "Buka mulutmu!") → `jawOpen` > 0,4
      → bola api fbm (putih → kuning → oranye → merah → asap gelap) membesar ke ±70 % layar + aliran api + asap gelap + heat haze +
      tint oranye + getar ringan, maks 3 dtk; gemuruh + derak
- [x] **Fallback Katon**: model wajah gagal / wajah tak terlihat 1,5 dtk → api dari titik antara kedua tangan (disimpan saat segel
      selesai) + toast penjelasan; **teruji** (unit + E2E `?noface=1`)
- [x] **Chakra Mode**: gelombang cincin emas + kilat emas (terbatas) + drone naik & dentuman; aura api emas-oranye di tepi
      siluet (pita mask di-dilate, fbm bergulir ke atas), tint emas di badan, bara naik dari titik tepi siluet; 15 dtk atau
      berakhir lebih cepat dengan dua kepalan lagi; efek tangan diperbesar 1,35× + partikel emas; aura juga di klon (Tinggi)
- [x] **Kombo klon**: selama klon Tajū ada, tiap klon (batas 1/2/semua per tier) meniru Rasenshuriken, Chidori, Eisō, Ōdama
      memakai riwayat `TrackedHand` dengan delay & transformasi klon itu
- [x] E2E jutsu 9, 10, K lolos; screenshot diperiksa (lihat Keputusan 35)
- [x] `npm run check` lolos; `npm run e2e` 47/47 lolos

## M6 — Fitur pendukung (DoD)

- [x] **Gulungan Jutsu**: 10 jutsu + kombo (kanji, romaji, nama, gestur, ilustrasi), status "Dikuasai ✓"/"Belum dikuasai",
      jumlah pemakaian, progres "x/10 dikuasai", perayaan saat semua dikuasai; dikuasai = 3× dipakai (Keputusan 37)
- [x] **Ujian Chūnin**: 5 jutsu acak berbeda (yang butuh segmentasi dilewati jika tidak didukung), kartu "Lakukan:" + petunjuk +
      timer + langkah n/5, suara sukses, hasil total waktu + peringkat S/A/B/C + rekor terbaik tersimpan, batal
- [x] **Tutorial pertama kali**: telapak kanan → telapak kiri → segel silang → buka Gulungan; maju otomatis, Lewati, status
      tersimpan; jutsu yang tidak didukung perangkat tetap memajukan langkah
- [x] **Foto**: frame kanvas tepat setelah render + watermark `忍術 · ninjutsu` + efek shutter (lembut jika "Kurangi kilatan") →
      `ninjutsu-YYYYMMDD-HHMMSS.png`; Web Share API berisi file di perangkat sentuh, selain itu unduh
- [x] **Rekam**: `MediaRecorder` dari `canvas.captureStream(30)` + audio Web Audio, deteksi mimeType (webm vp9/vp8, mp4),
      maks 30 dtk, indikator merah + timer, tombol disembunyikan jika tidak didukung; aman saat resize/rotasi (kanvas tidak
      pernah diganti)
- [x] **Action bar** (Gulungan, Ujian, Foto, Rekam) sembunyi otomatis setelah 4 dtk, muncul lagi saat sentuh/mouse/keyboard;
      tetap tampil selama merekam; menyingkir saat panel terbuka
- [x] **Getaran** pada momen besar (lempar, ledakan, Kawarimi, Chakra, api) jika didukung dan diaktifkan
- [x] **Manifest** + ikon (sudah sejak M0), dapat ditambahkan ke layar utama
- [x] **Semua opsi pengaturan berfungsi — dites E2E satu per satu**: bahasa, suara, volume, kualitas, kamera depan/belakang
      (constraint `getUserMedia` diperiksa), cermin, kerangka tangan, HUD, nama jutsu, kurangi kilatan, getaran (spy
      `navigator.vibrate`), sensitivitas (waktu tahan ×0,7/1/1,4), tukar tangan (telapak kanan memicu Chidori), durasi Kawarimi
      (3 dtk vs 5 dtk diukur), durasi klon (5 dtk vs 8 dtk diukur), reset (dengan konfirmasi)
- [x] Unit test baru: penguasaan, ujian (peringkat, pemilihan, alur, rekor, data rusak), perekam (batas 30 dtk, tidak bisa mulai
      dua kali selama file belum selesai, error hanya sekali)
- [x] **E2E skenario 4–7**: 4 diulang (11 jutsu tanpa regresi), 5 ujian selesai di simulasi + rekor tersimpan setelah reload,
      6 foto PNG (signature + dimensi = kanvas), 7 viewport 390×844 & 1440×900 (tanpa scroll halaman, semua target ≥ 44 px di
      dalam layar, panel muat); plus rekam, tutorial, auto-hide, penguasaan, panel Gulungan/Ujian (klik + Esc)
- [x] Temuan dari tes/screenshot yang diperbaiki: tombol ID/EN hanya 38 px (kini 44×44 dengan pil visual 36 px); action bar
      terlihat menembus panel kaca di HP; perekam bisa dimulai ulang saat file sebelumnya belum selesai (race); getar layar
      kini juga mengikuti `prefers-reduced-motion` walau "Kurangi kilatan" dimatikan
- [x] `npm run check` lolos (126 unit test); `npm run e2e` 67/67 lolos (8,4 menit); screenshot ujian, foto, tutorial, Gulungan, viewport diperiksa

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

20. **Tiger mensyaratkan pergelangan tidak berjauhan (≤ 1,1 S)**: tabel 3.3 memberi Ram 20°–110° dan Tiger < 22°
    (tumpang tindih 20°–22°). Deskripsi spesifikasi ("Tiger = jari sejajar, pangkal jari rapat") menyiratkan pergelangan
    dekat, jadi syarat ini ditambahkan agar keduanya saling eksklusif. Sapuan batas di unit test membuktikan tidak ada
    sudut yang memicu keduanya.
21. **Silang harus benar-benar menyilang**: titik temu segmen dua jari harus berada di bagian tengah minimal satu segmen
    (parameter < 0,75), sehingga "menara" Ram (ujung bertemu ujung) tidak terbaca sebagai segel silang.
22. **Pose `unknown` butuh 250 ms** untuk menggantikan pose stabil (tidak ada di 3.6); frame ragu yang singkat tidak
    mengubah apa pun, tetapi ambiguitas panjang tidak menahan pose lama selamanya.
23. **Pemicu tepi untuk jutsu berdurasi** (Kawarimi, Katon, Chakra): segel harus dibentuk ulang setelah cooldown, jadi menahan
    segel tidak memicu berulang. Jutsu "selama ditahan" (Rasenshuriken, Chidori, Eisō, Ōdama, Kage Bunshin) tetap level-triggered.
24. **Tangan hilang**: efek bertahan dengan fade selama `LOST_HAND_GRACE_MS`, lalu langsung `releasing` tanpa tambahan
    `EXIT_GRACE_MS`.
25. **Kawarimi melepas semua jutsu lain** saat aktif (termasuk Chakra Mode dan klon), sesuai aturan 1 arbiter.
26. **Durasi release/cooldown yang tidak ditentukan spesifikasi** (mis. Chidori 300/200 ms) didefinisikan di `LIFECYCLE`
    pada `GestureEngine.ts`; durasi yang ditentukan (lempar, Katon, Kawarimi, Chakra) memakai konstanta 3.6.

27. **Bloom diperketat** (strength 0,55–0,65, radius 0,28): screenshot pertama menunjukkan mip bloom besar membuat
    seluruh frame berkabut. Cahaya efek di shader komposit memakai falloff Gaussian dan lebih lembut.
28. **Bilah Rasenshuriken**: badan bilah tembus pandang dengan tepi biru terang, karena versi awal (badan putih tebal +
    blur) terbaca sebagai gumpalan putih.
29. **Frame history 480 px** (sebelumnya 384 px) dan mask di alpha di-feather saat ditangkap: tepi klon tampak kotak-kotak.
30. **Kawarimi menyembunyikan siluet yang di-dilate** dan background plate hanya belajar dari piksel yang jelas latar
    (mask dilate < 0,03); isian push-pull diukur hanya berbeda 2–6 level warna dari dinding di sekitarnya.
31. **Judul tanpa `-webkit-text-stroke`** (menggambar kontur internal glyph Noto Serif JP) dan elemen ber-mask diberi
    padding agar glow tidak terpotong jadi persegi.
32. Skenario "align" memakai pose yang tidak memicu efek (dua jari + kepalan), agar efek tidak menutupi tangan saat
    menguji keselarasan kerangka.

33. **Cahaya efek proporsional terhadap warna permukaan** (`col += col × light + glow kecil`), bukan aditif murni:
    screenshot menunjukkan kulit terang "terbakar" jadi putih.
34. **Bola energi punya badan semi-opak** (normal blending, sebelum lapisan aditif) agar Rasengan/Ōdama terbaca sama di atas
    latar terang maupun gelap. Ledakan lemparan diredam (kilat 0,5, isian kubah lebih tipis) agar layar tidak putih total.

35. Pemeriksaan screenshot M5: bola api awalnya terlalu putih (boost HDR inti + partikel aditif + cahaya oranye kuat) dan aura
    Chakra terlalu tebal serta bocor ke dalam tubuh; keduanya diredam dan pita aura dibatasi ke luar siluet.
36. **Bola api memakai alpha premultiplied** (`ONE, ONE_MINUS_SRC_ALPHA`) agar tepi asap bisa menggelapkan video sementara inti
    api menambah cahaya HDR.

37. **Dikuasai = 3× pemakaian** (spesifikasi tidak menentukan ambang). Kombo dihitung sebagai bonus di luar "x/10".
38. **Katon dihitung saat api keluar**, bukan saat segel Tiger selesai — itulah momen jutsu benar-benar terjadi (penguasaan,
    ujian, tutorial). Jutsu lain dihitung saat `activate`.
39. **Ujian melewati jutsu yang tidak didukung perangkat** (tanpa segmentasi), agar ujian selalu bisa diselesaikan.
40. **Foto memakai share sheet hanya bila input utama perangkat adalah sentuhan** (`pointer: coarse`); laptop layar sentuh
    tetap mengunduh. Jika share gagal (mis. aktivasi pengguna kedaluwarsa), otomatis jatuh ke unduhan.
41. **Mode simulasi tanpa panel debug** dengan `?sim=1&debug=0` (screenshot bersih untuk README dan tes pengaturan).

## Masalah terbuka

- og-image: kanji masih memakai font fallback (font file:// tidak termuat dari `about:blank`). Diperbaiki di M7
  bersama aset README.

## Belum bisa diverifikasi tanpa kamera asli

Lihat `docs/QA.md`.
