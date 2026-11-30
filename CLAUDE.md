# CLAUDE.md — 忍術 NINJUTSU

Versi advanced dari https://rasenshuriken.vercel.app/: web app yang memakai kamera dan hand tracking untuk mengeluarkan jutsu Naruto secara real-time di browser. Semua fitur web asli dibuat ulang, lalu ditambah jutsu baru, dua bahasa (Indonesia/English), dan fitur pendukung.

Pemilik proyek: **Aril** (Syahril Maimubdy, GitHub `SyamayDev`). Dokumen ini adalah spesifikasi lengkap dan kontrak kerja. Baca sampai habis sebelum menulis kode.

---

## 0. Kontrak kerja

### 0.1 Cara bekerja
1. Kerjakan milestone **M0 sampai M7** (bagian 12) secara berurutan dan otonom. Jangan berhenti untuk bertanya. Keputusan yang biasanya perlu konfirmasi sudah dijawab di 0.2. Untuk hal yang tidak tercakup, ambil keputusan paling masuk akal, catat di `PROGRESS.md` bagian **Keputusan**, lalu lanjut.
2. Simpan status kerja di `PROGRESS.md`: milestone aktif, checklist DoD, keputusan, masalah terbuka, dan hal yang belum bisa diverifikasi. Perbarui setiap selesai satu langkah berarti. Kalau sesi terputus dan Aril mengetik **"lanjut"**, baca `PROGRESS.md` lalu teruskan dari titik terakhir tanpa mengulang yang sudah selesai.
3. Sebuah milestone baru boleh disebut **selesai** kalau:
   - semua item DoD-nya terpenuhi,
   - `npm run check` lolos tanpa error dan tanpa warning,
   - `npm run e2e` lolos,
   - tidak ada `console.error`, `pageerror`, atau unhandled rejection di halaman,
   - `PROGRESS.md` diperbarui dan perubahan di-commit (`git commit`, pesan dalam bahasa Inggris, format `feat(m3): ...`).
4. Jujur. Jangan menulis "selesai" untuk sesuatu yang belum diverifikasi. Kalau ada fitur yang dipangkas atau disederhanakan, tulis di `PROGRESS.md` dan di laporan akhir beserta alasannya. Empat jutsu asli (1.1) **tidak boleh** dipangkas.
5. Kamu tidak bisa melihat kamera. Karena itu seluruh pipeline wajib bisa dijalankan dengan input sintetis (11.3), sehingga setiap jutsu bisa dites otomatis. Setelah E2E, **buka file screenshot PNG hasil tes** dan nilai visualnya sendiri. Hal yang hanya bisa dites dengan kamera asli ditulis di `docs/QA.md` sebagai langkah tes manual untuk Aril.
6. Kualitas di atas kuantitas. Lebih baik 10 jutsu yang mulus, stabil, dan tidak salah deteksi daripada 20 jutsu yang sering berkedip atau tertukar.

### 0.2 Keputusan yang sudah disetujui Aril
- **Boleh:** `npm install` paket berlisensi MIT, ISC, BSD, Apache-2.0, atau OFL. `npx playwright install chromium`. Mengunduh model resmi MediaPipe dari `storage.googleapis.com`. `git init` dan commit per milestone. Membuat file dan folder apa pun di dalam proyek.
- **Tidak boleh:** layanan berbayar, API key, analytics atau pelacak, CDN eksternal saat runtime (semua aset di-host sendiri), mengirim data kamera ke mana pun, `git push`, dan deploy. Aril akan deploy sendiri ke Vercel.
- **Aset:** dilarang memakai gambar atau karakter anime, logo desa (misalnya simbol daun), potongan suara atau musik anime, dan font berbayar. Semua efek visual dibuat prosedural (shader, partikel, geometri) dan semua suara disintesis dengan Web Audio API. Nama jutsu (teks) boleh dipakai.
- **Font:** `@fontsource/noto-serif-jp` (judul kanji) dan `@fontsource-variable/inter` (UI), di-bundle lokal.
- **Lingkungan dev Aril:** anggap Windows. Semua skrip npm harus lintas platform: pakai skrip Node `.mjs`, bukan bash.
- **Kredit di aplikasi:** "Dibuat oleh Syahril Maimubdy (SyamayDev)" dengan tautan `https://github.com/SyamayDev`, "Terinspirasi dari rasenshuriken.vercel.app", dan disclaimer "Proyek penggemar non-komersial. Naruto © Masashi Kishimoto / Shueisha. Tidak berafiliasi." (versi Inggris juga ada).

---

## 1. Produk

### 1.1 Web asli yang wajib dibuat ulang (parity)
- Tema gelap `#0a0d12`. Judul kanji `螺旋手裏剣` dan latin `Rasenshuriken`. Tiga ikon di kanan atas: `?` (bantuan), speaker (suara), gear (pengaturan).
- Kartu tengah sebelum mulai: judul, daftar petunjuk gestur, tombol **"Enable camera & begin"**, catatan privasi *"Nothing is recorded, uploaded, or saved. Everything runs in this browser tab."*, dan tips HP *"On a phone, hold it steady or prop it up — you need both hands free."*
- Empat jutsu asli:
  1. **Telapak terbuka (paper sign)** → Rasenshuriken terbentuk di telapak. Memiringkan tangan ikut memiringkan Rasenshuriken.
  2. **Telapak yang sama di tangan kiri** → Chidori.
  3. **Silangkan dua jari di kedua tangan** → dua bayangan klon muncul di samping pengguna. Saat segel dilepas, klon hilang menjadi asap.
  4. **Segel Ram** (dua jari yang sama, dibentuk seperti menara dengan ujung jari bersentuhan) → pengguna tertukar dengan balok kayu dan menghilang selama 5 detik.
- Meta: `theme-color #0a0d12`, `mobile-web-app-capable`, viewport `width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover`.

### 1.2 Versi baru: 忍術 · Ninjutsu
- Judul utama `忍術`, subjudul `Ninjutsu`. `<title>`: `忍術 — Ninjutsu`.
- UI tetap minimalis dan gelap seperti aslinya, tetapi lebih rapi dan berkarakter (bagian 7).
- 10 jutsu plus kombo klon (bagian 2).
- Dua bahasa, Indonesia dan English, bisa diganti kapan saja (bagian 8).
- Fitur tambahan: Gulungan Jutsu (daftar dan progres penguasaan), Ujian Chūnin (mode tantangan), tutorial pertama kali, foto, rekam video pendek, HUD segel, dan pengaturan lengkap.
- Semua berjalan di browser. Tidak ada server, tidak ada yang direkam kecuali pengguna sendiri menekan tombol foto atau rekam, dan hasilnya hanya diunduh ke perangkatnya.

---

## 2. Daftar jutsu

Istilah arah: **kanan/kiri = tangan asli pengguna**. Saat mode cermin aktif (default kamera depan), tangan kanan tampil di sisi kanan layar.

| # | Jutsu | Kanji | Gestur | Status |
|---|---|---|---|---|
| 1 | Rasengan → Fūton: Rasenshuriken | 螺旋丸 → 風遁・螺旋手裏剣 | Telapak **kanan** terbuka | Asli, ditingkatkan dengan animasi pembentukan |
| 2 | Lempar Rasenshuriken | 風遁・螺旋手裏剣 | Setelah Rasenshuriken terbentuk penuh: dorong telapak cepat ke arah kamera, atau kibaskan cepat | Baru |
| 3 | Chidori | 千鳥 | Telapak **kiri** terbuka | Asli |
| 4 | Chidori Eisō | 千鳥鋭槍 | Tangan **kiri** menunjuk (hanya telunjuk lurus) | Baru |
| 5 | Kage Bunshin no Jutsu | 影分身の術 | **Segel silang**: kedua tangan pose dua jari (telunjuk + tengah), disilangkan membentuk tanda + | Asli |
| 6 | Tajū Kage Bunshin no Jutsu | 多重影分身の術 | Tahan segel silang ≥ 2,5 detik | Baru |
| 7 | Kawarimi no Jutsu | 変わり身の術 | **Segel Ram (未)**: dua jari kedua tangan membentuk menara, ujung jari bersentuhan, pergelangan berjauhan | Asli |
| 8 | Ōdama Rasengan | 大玉螺旋丸 | Kedua telapak terbuka **saling berhadapan** seperti memegang bola | Baru |
| 9 | Katon: Gōkakyū no Jutsu | 火遁・豪火球の術 | **Segel Tiger (寅)**: dua jari kedua tangan rapat sejajar menunjuk ke atas, lalu **buka mulut** | Baru |
| 10 | Kyūbi Chakra Mode | 九尾チャクラモード | Kedua tangan **mengepal**, kepalan saling berdekatan, tahan 0,7 detik | Baru |
| K | Kombo klon | — | Klon dari Tajū Kage Bunshin bertahan 12 detik dan meniru semua jutsu tanganmu | Baru |

Perilaku lengkap tiap jutsu ada di bagian 4.

---

## 3. Sistem gestur

Ini bagian paling menentukan apakah aplikasi terasa "tanpa bug". Deteksi harus stabil, tidak berkedip, dan tidak saling tertukar.

### 3.1 Data per tangan
Semua hasil MediaPipe dinormalisasi menjadi struktur berikut sebelum dipakai logika lain. **Semua logika gestur bekerja di display space** (setelah cermin diterapkan).

```ts
type HandSide = 'left' | 'right';           // tangan asli pengguna
type HandPose = 'open' | 'fist' | 'two' | 'point' | 'unknown';

interface TrackedHand {
  side: HandSide;
  screen: Vec2[];        // 21 titik dalam piksel layar (sudah cover-crop + cermin), sudah difilter One Euro
  world: Vec3[];         // 21 titik world landmarks (meter); sumbu x dibalik jika cermin aktif
  pose: HandPose;        // pose stabil (setelah hysteresis)
  rawPose: HandPose;     // pose frame ini (sebelum hysteresis)
  fingerBend: [number, number, number, number, number]; // derajat, ibu jari..kelingking
  palmCenter: Vec2;      // rata-rata titik 0, 5, 9, 13, 17 (layar)
  palmNormal: Vec3;      // normal telapak, keluar dari telapak, display-aligned
  scale: number;         // jarak layar titik 0 → 9 (px), ukuran acuan tangan
  velocity: Vec2;        // px/detik dari palmCenter, dihaluskan
  confidence: number;
  lastSeen: number;      // ms
}
```

Indeks landmark MediaPipe: 0 pergelangan; 1–4 ibu jari (CMC, MCP, IP, TIP); 5–8 telunjuk (MCP, PIP, DIP, TIP); 9–12 tengah; 13–16 manis; 17–20 kelingking.

**Kanan/kiri:** label handedness MediaPipe mengasumsikan gambar input sudah dicerminkan (seperti kamera selfie). Frame kamera depan yang dikirim apa adanya akan membuat label terbalik. Buat satu fungsi `resolveSide(label, isMirroredInput, swapSetting)` dengan unit test untuk semua kombinasi (kamera depan, kamera belakang, cermin ON/OFF, pengaturan "Tukar tangan"). Tampilkan label "Kanan/Kiri" di HUD debug supaya bisa dicek dengan kamera asli.

### 3.2 Pose satu tangan
- Tekukan jari = jumlah sudut di PIP dan DIP (antara vektor MCP→PIP, PIP→DIP, DIP→TIP), dihitung dari **world landmarks** agar tahan rotasi. Jari lurus ≈ 0–30°, jari menekuk ≈ 120–200°.
- Ibu jari: lurus jika jumlah sudut di MCP dan IP < 50° **dan** jarak ujung ibu jari (4) ke MCP telunjuk (5) > 0,55 × lebar telapak (jarak world 5→17).
- Klasifikasi (jari: I telunjuk, M tengah, R manis, P kelingking):
  - `open`: I, M, R, P lurus. Ibu jari boleh setengah.
  - `fist`: I, M, R, P menekuk.
  - `two`: I dan M lurus, R dan P menekuk. Ibu jari bebas.
  - `point`: I lurus, M, R, P menekuk.
  - Selain itu `unknown`. Sudut di antara ambang lurus dan menekuk dianggap ragu, dan pose tetap memakai pose stabil sebelumnya (hysteresis alami).
- Normal telapak: `normalize(cross(w5 - w0, w17 - w0))`, tanda dibalik untuk satu sisi tangan supaya selalu keluar dari telapak. Tentukan tanda yang benar lewat tes dengan tangan sintetis dan tampilkan sebagai panah di HUD debug.

### 3.3 Relasi dua tangan (segel)
Definisi: `f` = vektor arah dua jari = tengah(8, 12) − tengah(5, 9) dalam layar. `S` = rata-rata `scale` kedua tangan.

| Segel | Syarat (semua harus terpenuhi) |
|---|---|
| **Silang** (Kage Bunshin) | Kedua tangan `two`. Sudut antara `f_kiri` dan `f_kanan` 55°–125°. Segmen dua jari kedua tangan berpotongan (toleransi 0,25 S). |
| **Ram 未** (Kawarimi) | Kedua tangan `two`. Jarak ujung telunjuk kiri–kanan < 0,45 S. Jarak pergelangan > 1,1 S. Sudut antara `f` 20°–110°. Kedua `f` mengarah ke atas (komponen y < 0). |
| **Tiger 寅** (Katon) | Kedua tangan `two`. Sudut antara `f` < 22°. Kedua `f` mengarah ke atas (`f.y / |f| < −0,6`). Jarak MCP telunjuk kiri–kanan < 0,8 S. |
| **Dua kepalan** (Chakra Mode) | Kedua tangan `fist`. Jarak titik 9 kiri–kanan < 1,4 S. |
| **Bola** (Ōdama) | Kedua tangan `open`. Normal telapak mengarah ke satu sama lain: `|n.x| > 0,55` dan arah x saling berlawanan menghadap tangan lain. Jarak `palmCenter` 0,9–3,2 S. Selisih y < 0,9 S. |

Pastikan Ram dan Tiger tidak saling tertukar: Ram = ujung bertemu, pergelangan jauh, jari menyudut. Tiger = jari sejajar, pangkal jari rapat. Buat tes matriks kebingungan (11.2): setiap segel hanya memicu dirinya sendiri.

### 3.4 State machine dan hysteresis
- Filter titik dengan **One Euro filter** (`minCutoff 1.2`, `beta 0.02`, `dCutoff 1.0`), bisa diatur dari `config.ts`.
- Pose stabil berubah hanya jika `rawPose` baru konsisten selama `POSE_ENTER_MS`.
- Setiap jutsu punya state: `idle → charging → active → releasing → cooldown → idle`.
  - `charging`: syarat terpenuhi terus-menerus, progres = waktu tahan / `HOLD_MS`. Tampilkan cincin progres di HUD.
  - `active`: efek berjalan.
  - Keluar dari `active` hanya jika syarat hilang selama `EXIT_GRACE_MS`, sehingga satu-dua frame yang rusak tidak mematikan efek.
- Tangan hilang dari tracking: efek bertahan di posisi terakhir dan memudar dalam `LOST_HAND_GRACE_MS`, lalu `releasing`.

### 3.5 Arbiter prioritas
Urutan prioritas dari tertinggi:
1. Kawarimi aktif → semua jutsu lain diblokir sampai muncul kembali.
2. Katon `charging` atau `active` → efek tangan (1–4, 8) diblokir. Klon dan aura tetap jalan.
3. Segel dua tangan yang sedang `charging` atau `active` (Ram > Tiger > Silang > Dua kepalan > Bola) → efek satu tangan diblokir.
4. Efek satu tangan: Rasenshuriken (kanan `open`), Chidori (kiri `open`), Chidori Eisō (kiri `point`). Kanan dan kiri boleh aktif bersamaan.

Arbiter adalah modul murni (tanpa DOM atau WebGL) agar bisa dites unit.

### 3.6 Konstanta awal (`src/gestures/config.ts`)
```ts
export const GESTURE = {
  FINGER_STRAIGHT_MAX: 40,     // derajat
  FINGER_CURLED_MIN: 90,       // derajat
  POSE_ENTER_MS: { open: 120, fist: 180, two: 150, point: 150 },
  HOLD_MS: { cross: 250, ram: 350, tiger: 400, fists: 700, ball: 200 },
  TAJU_HOLD_MS: 2500,
  EXIT_GRACE_MS: 250,
  LOST_HAND_GRACE_MS: 300,
  THROW: { minFormedMs: 800, pushRatio: 1.2, pushWindowMs: 250, swipeSpeed: 1.6 /* × sisi pendek viewport per detik */, swipeMinDist: 0.25, cooldownMs: 1500 },
  KATON: { chargeWindowMs: 5000, jawOpen: 0.4, maxFireMs: 3000, cooldownMs: 3000, noFaceFallbackMs: 1500 },
  KAWARIMI: { durationMs: 5000, cooldownMs: 2000 },
  CLONES: { persistMs: 12000, waveIntervalMs: 600, delayStepMs: 120 },
  CHAKRA: { durationMs: 15000, cooldownMs: 5000, buffScale: 1.35 },
} as const;
```
Pengaturan **Sensitivitas** (Santai / Normal / Ketat) mengalikan semua `HOLD_MS` dan `POSE_ENTER_MS` dengan 0,7 / 1 / 1,4.

### 3.7 Alat debug
Aktif dengan `?debug=1` atau ketuk logo 5 kali:
- Overlay kerangka tangan, label pose dan sisi, panah normal telapak, nilai tekukan tiap jari.
- Daftar state semua jutsu dan progres segel.
- FPS render, FPS inferensi, waktu inferensi tiap model, tier kualitas aktif.
- Tombol **Rekam landmark** (unduh JSON `TrackedHand[]` beserta timestamp selama N detik) untuk dijadikan fixture regresi di `tests/fixtures/real/`.
- Simulator (11.3): tombol 1–0 untuk memicu tiap jutsu dengan tangan sintetis.

---

## 4. Spesifikasi efek per jutsu

Ukuran efek selalu relatif terhadap `scale` tangan, sehingga mengecil saat tangan menjauh dari kamera. Semua warna efek memakai blending additive kecuali asap dan balok kayu. Saat Chakra Mode aktif, efek tangan diperbesar `CHAKRA.buffScale` dan mendapat partikel emas tambahan.

### 4.1 Rasengan → Rasenshuriken (kanan `open`)
- **Inti:** bola radius `r = 0,55 × scale`. Shader: rim fresnel putih kebiruan, dua lapis noise fbm berputar berlawanan arah dengan cepat, inti putih terang. 150–300 partikel "wisp" chakra mengorbit pada orbit miring acak, dengan jejak.
- **Pembentukan (setara aslinya tetapi dramatis):** 0–0,35 detik partikel berkumpul ke telapak dan membentuk inti Rasengan. 0,35–0,8 detik empat bilah angin mengembang dari skala 0. Saat selesai muncul gelombang cincin tipis dan judul jutsu.
- **Bilah shuriken:** 4 bilah bentuk bulan sabit (geometri custom atau quad dengan alpha prosedural), putih dengan tepi biru muda, semi-transparan, radius 2,6 r, berputar sekitar 12 putaran per detik. Motion blur dibuat dari 3–4 salinan bayangan dengan offset rotasi dan alpha menurun. Ada cincin tipis putih di sekitar inti.
- **Kemiringan:** bidang bilah mengikuti `palmNormal` (slerp halus) sesuai fitur asli.
- **Cahaya:** pendaran biru di video sekitar tangan (radial light di shader komposit).
- **Suara:** dengung tinggi (noise + bandpass + LFO), volume mengikuti intensitas efek.

### 4.2 Lempar Rasenshuriken
- Hanya bisa jika Rasenshuriken sudah terbentuk minimal `THROW.minFormedMs`.
- Pemicu **dorong**: `scale` saat ini ≥ 1,2 × nilai minimum `scale` dalam 250 ms terakhir dan pose masih `open`. Pemicu **kibas**: kecepatan telapak > `swipeSpeed` dan perpindahan > `swipeMinDist` dalam 250 ms. Kibasan biasa yang pelan tidak boleh memicu.
- **Animasi:** proyektil berputar makin cepat dan membesar dari tangan menuju tengah layar (seolah melesat ke arah penonton) selama 0,6 detik, lalu **meledak**: kubah angin putih kebiruan mengembang menutupi layar, ribuan garis jarum radial halus, getaran layar 0,4 detik, kilat putih (patuhi "Kurangi kilatan"), lalu memudar 1,2 detik dengan debu partikel tersisa.
- Judul besar `風遁・螺旋手裏剣` muncul saat lemparan. Suara: whoosh naik, dentuman rendah, angin menderu. Getar HP jika didukung.
- Setelah itu cooldown `THROW.cooldownMs` sebelum Rasenshuriken bisa terbentuk lagi di tangan kanan.

### 4.3 Chidori (kiri `open`)
- 6–10 sambaran petir dari pusat telapak keluar sejauh 1,8 × scale, dibuat ulang setiap 40–60 ms dengan midpoint displacement 5–6 level dan peluang cabang 0,3.
- Render sebagai triangle strip: inti putih tipis dan glow biru-ungu lebar (additive). Ditambah percikan partikel, bola cahaya di telapak, dan cahaya biru berkedip di video sekitar tangan.
- Suara: derak (burst noise pendek lewat bandpass 2–6 kHz, 30–60 kali per detik) ditambah kicauan (sine FM cepat 2–4 kHz), mirip "seribu burung".

### 4.4 Chidori Eisō (kiri `point`)
- Tombak petir bergerigi dari ujung telunjuk (titik 8) searah jari (5→8). Panjang tumbuh dalam 0,25 detik hingga 4 × scale atau sampai tepi layar. Inti 6–10 px dengan cabang-cabang kecil yang terus berkedip.
- Suara: zap tajam di awal, lalu dengung listrik.

### 4.5 Kage Bunshin (segel silang)
- Saat segel aktif: dua kepulan asap di kiri dan kanan pengguna. Klon muncul di puncak kepulan (alpha 0→1 dalam 120 ms).
- Klon = salinan tubuh pengguna dari mask segmentasi (bagian 5), digeser ke samping sejauh 0,75 × lebar bounding box orang dan dibatasi agar tetap di layar. Klon memakai frame tertunda 120 ms dan 240 ms supaya terlihat bergerak sendiri.
- Segel dilepas sebelum 2,5 detik → setiap klon hilang dalam kepulan asap (sesuai web asli).
- Asap: 30–50 sprite tekstur noise prosedural putih keabuan, mengembang 0,5 detik lalu memudar 1,2 detik, normal blending.

### 4.6 Tajū Kage Bunshin (tahan segel silang ≥ 2,5 detik)
- Klon bertambah bergelombang setiap 0,6 detik sampai batas kualitas (2 / 4 / 8). Barisan depan di slot ±1 dan ±2. Barisan belakang skala 0,78, sedikit lebih tinggi, 15% lebih gelap, sedikit blur. Setiap klon punya delay berbeda (kelipatan `delayStepMs`).
- Judul `多重影分身の術` muncul saat gelombang pertama.
- Saat segel dilepas, klon **bertahan** selama `CLONES.persistMs` (bisa diatur 5–30 detik), lalu hilang satu per satu dengan asap berjeda. Membuat segel silang lagi memperpanjang waktunya.
- **Kombo:** selama bertahan, klon meniru semua jutsu tangan (Rasenshuriken, Chidori, Eisō, Ōdama) memakai riwayat `TrackedHand` dengan delay dan transformasi yang sama dengan klon itu. Batasi jumlah instance efek per tier kualitas.

### 4.7 Kawarimi (segel Ram)
- Kepulan asap besar menutupi bounding box pengguna. Pada 150 ms, pengguna diganti background plate (bagian 5) dan **balok kayu 3D** muncul: silinder dengan tekstur kulit kayu prosedural, ujung berlingkar tahun, miring sekitar 20°, jatuh dari sedikit di atas lalu memantul kecil dan diam di posisi badan.
- Menghilang selama `KAWARIMI.durationMs` (bisa diatur 3–10 detik) dengan cincin hitung mundur halus. Semua klon di-dismiss dengan asap.
- Selesai: asap di posisi balok, balok hilang, pengguna muncul kembali. Lalu cooldown.

### 4.8 Ōdama Rasengan (kedua telapak berhadapan)
- Rasengan raksasa di tengah kedua telapak, radius 0,45 × jarak telapak, mengikuti saat tangan dijauhkan atau didekatkan. Wisp lebih liar, distorsi refraksi pada video di sekitar tepi bola, dengung rendah yang lebih keras.
- Jika jarak melewati batas atau pose rusak, bola memudar.

### 4.9 Katon: Gōkakyū (segel Tiger lalu buka mulut)
- Segel Tiger tahan 0,4 detik → status `charged` selama 5 detik: bara api berputar di sekitar mulut, pendaran oranye di wajah, petunjuk "Buka mulutmu!" / "Open your mouth!".
- Face Landmarker (bagian 9.4) mengukur blendshape `jawOpen`. Jika > 0,4 → **bola api raksasa** keluar dari tengah mulut (tengah titik 13 dan 14): shader api fbm dengan gradasi putih → kuning → oranye → merah → asap gelap di tepi, membesar ke arah kamera hingga sekitar 70% layar. Ditambah aliran partikel api, asap gelap, heat haze (distorsi UV video), tint oranye pada seluruh video, dan getaran ringan. Api berlangsung selama mulut terbuka, maksimal 3 detik.
- **Fallback:** jika model wajah gagal dimuat atau wajah tidak terdeteksi selama 1,5 detik saat `charged`, api keluar otomatis dari titik antara kedua tangan. Jutsu tetap bisa dipakai.
- Suara: gemuruh (brown noise + lowpass 400 Hz) ditambah derak api.

### 4.10 Kyūbi Chakra Mode (dua kepalan)
- Aktivasi: gelombang cincin dari tengah badan, kilat emas (patuhi "Kurangi kilatan"), suara drone naik lalu dentuman.
- Aura api emas-oranye (`#ffd35a` → `#ff8a1f`) di sepanjang tepi siluet pengguna: pita tepi mask yang di-dilate (12–24 px), noise fbm bergulir ke atas, additive. Ada tint emas 10–15% di badan dan bara yang naik dari titik-titik tepi siluet.
- Berlangsung `CHAKRA.durationMs`. Membuat dua kepalan lagi selama mode aktif → mode berakhir lebih cepat. Di tier High, klon yang bertahan juga mendapat aura.

### 4.11 Judul jutsu
Saat jutsu aktif pertama kali (atau setelah idle ≥ 3 detik): kanji besar dengan font Noto Serif JP 900 dan animasi reveal seperti tinta (CSS mask), romaji di bawahnya, lalu nama dalam bahasa aktif. Tampil 1,6 detik dengan antrean jika ada beberapa. Bisa dimatikan di pengaturan.

---

## 5. Kompositing video (klon, Kawarimi, aura)

- **Segmentasi:** MediaPipe ImageSegmenter dengan model `selfie_segmenter` (confidence mask 1 kanal). Unggah mask ke `DataTexture`, haluskan tepi (feather) dan haluskan antar frame (EMA). Simpan juga salinan kecil 64×64 di CPU untuk menghitung bounding box orang dan titik tepi siluet.
- **Urutan komposit dalam satu shader layar penuh:**
  1. video asli (atau background plate jika Kawarimi aktif),
  2. lapisan klon (frame tertunda × mask tertunda, dengan offset, skala, dan kecerahan masing-masing klon),
  3. pengguna asli digambar ulang di atas klon memakai mask saat ini,
  4. aura Chakra Mode, cahaya efek (biru, oranye), heat haze, dan distorsi Ōdama.
  Setelah itu scene efek 3D dirender di atasnya, lalu bloom (sesuai tier).
- **Frame history:** ring buffer `WebGLRenderTarget` berisi frame video yang diperkecil beserta mask dan timestamp (8 / 16 / 24 frame per tier). Klon mengambil frame terdekat dengan `sekarang − delay`.
- **Background plate (untuk Kawarimi):** render target yang terus diperbarui sekitar 5 fps: `plate = mix(plate, frame, 0.15 × (1 − dilate(mask)))`. Simpan cakupan di kanal alpha. Saat Kawarimi, area yang belum pernah terlihat (cakupan < 0,5) diisi dengan push-pull fill (downsample berbobot alpha lalu upsample). Segmentasi berjalan rendah (sekitar 5 fps) sejak kamera aktif agar plate selalu siap.
- Jika segmentasi tidak tersedia di perangkat, Kage Bunshin, Kawarimi, dan Chakra Mode menampilkan toast "Fitur ini tidak didukung perangkatmu". Jutsu lain tetap jalan.

---

## 6. Audio

- Seluruh suara disintesis dengan Web Audio API, tanpa file audio.
- Rantai: suara → gain per kategori → master gain → `DynamicsCompressor` → output. Ada juga cabang `MediaStreamAudioDestinationNode` untuk rekaman video.
- Buffer noise (white, pink, brown) dibuat sekali saat start. Suara kontinu (Rasengan, Chidori, Eisō, Ōdama, api) memakai loop dengan gain yang mengikuti intensitas efek. Suara satu kali (asap "poof", ledakan, stinger saat jutsu aktif seperti taiko sintetis berupa sine dengan pitch turun + noise, klik UI) memakai envelope.
- `AudioContext` dibuat atau di-resume pada klik tombol mulai (kebijakan autoplay). Mute dan volume disimpan. Saat tab tersembunyi, audio di-suspend.
- Getaran (`navigator.vibrate`) pada momen besar (lempar, ledakan, Kawarimi, Chakra Mode) jika didukung dan diaktifkan.

---

## 7. UI/UX

### 7.1 Arah visual
Tinta gelap, minimalis, sinematik. Token:
- Warna: latar `#0a0d12`, panel `rgba(14,18,26,0.72)` + `backdrop-filter: blur(14px)` + border `1px rgba(255,255,255,0.08)`, teks `#e8eef6`, teks redup `#8a97a8`, aksen chakra `#5cc8ff`, petir `#b9c6ff`, api `#ff7a1a`, emas `#ffc94d`.
- Font: kanji Noto Serif JP 700/900, UI Inter.
- Radius 16 px, animasi 200–300 ms ease-out, ikon SVG inline (bukan emoji agar tampil sama di semua OS).
- Butiran film (grain) halus di latar layar awal dan pusaran chakra ringan (canvas 2D atau CSS, harus ringan).

### 7.2 Layar awal (sebelum kamera)
- Judul `忍術` besar dengan gradasi putih → biru chakra dan efek tinta, subjudul `Ninjutsu`, tagline singkat.
- Daftar jutsu ringkas: 4 teratas ditampilkan, sisanya di balik "Lihat semua 10 jutsu".
- Tombol utama **"Aktifkan kamera & mulai" / "Enable camera & begin"**.
- Catatan privasi dan tips HP (terjemahan dari web asli). Footer kredit.
- Setelah tombol ditekan: progress bar pemuatan model yang nyata (unduh model dengan `fetch` + `ReadableStream`, lalu berikan ke MediaPipe sebagai `modelAssetBuffer`).

### 7.3 Layar utama (kamera aktif)
- Kamera layar penuh dengan efek.
- Top bar: kiri logo kecil `忍`. Kanan: toggle bahasa **ID | EN**, `?`, speaker, gear. Semua target sentuh minimal 44 px, punya `aria-label` dua bahasa, dan memperhatikan `env(safe-area-inset-*)`.
- Action bar bawah: Gulungan, Ujian, Foto, Rekam. Bar otomatis tersembunyi setelah 4 detik tanpa interaksi dan muncul lagi saat layar disentuh atau mouse bergerak.
- HUD segel (bisa dimatikan): chip pose per tangan ("Kanan: telapak terbuka") dan cincin progres segel di antara kedua tangan.
- Toast untuk pesan singkat.

### 7.4 Panel (sheet bawah di HP, panel tengah di desktop; focus trap, Esc dan klik luar menutup)
- **Bantuan (?):** panduan gestur setiap jutsu dengan ilustrasi tangan SVG sederhana (garis), tips pencahayaan, kredit, dan disclaimer.
- **Pengaturan (gear):**
  - Bahasa: Indonesia / English
  - Suara: on/off + volume
  - Kualitas grafis: Otomatis / Rendah / Sedang / Tinggi
  - Kamera: depan / belakang, plus pilihan perangkat jika ada lebih dari satu
  - Cermin: on/off (default ON untuk kamera depan, OFF untuk belakang)
  - Tampilkan kerangka tangan
  - Tampilkan HUD segel
  - Tampilkan nama jutsu
  - Kurangi kilatan (default ON jika `prefers-reduced-motion`)
  - Getaran
  - Sensitivitas gestur: Santai / Normal / Ketat
  - Tukar tangan kiri/kanan
  - Durasi Kawarimi (3–10 detik) dan durasi klon bertahan (5–30 detik)
  - Reset semua pengaturan dan progres (dengan konfirmasi)
- **Gulungan Jutsu:** 10 jutsu dan kombo dengan kanji, romaji, nama, gestur, status "Dikuasai ✓" atau "Belum dikuasai", jumlah pemakaian, dan progres "x/10 dikuasai". Ada animasi perayaan saat semua dikuasai.
- **Ujian Chūnin:** 5 jutsu acak. Kartu "Lakukan: 影分身の術" dengan petunjuk gestur dan timer berjalan. Jutsu terpicu → suara sukses lalu lanjut. Hasil: total waktu dan peringkat (S < 25 detik, A < 40, B < 60, C sisanya). Rekor terbaik disimpan.

### 7.5 Tutorial pertama kali
Setelah kamera aktif pertama kali: (1) tunjukkan telapak kanan, (2) telapak kiri, (3) segel silang, (4) buka Gulungan untuk jutsu lainnya. Maju otomatis saat jutsu terpicu, ada tombol Lewati, dan status selesai disimpan.

### 7.6 Foto dan rekam
- **Foto:** ambil canvas tepat setelah render pada frame yang sama (atau render ulang dengan `preserveDrawingBuffer` sementara), tambahkan watermark kecil `忍術 · ninjutsu`, efek shutter, lalu simpan sebagai `ninjutsu-YYYYMMDD-HHMMSS.png`. Di HP pakai Web Share API dengan file jika tersedia, selain itu unduh.
- **Rekam:** `MediaRecorder` dari `canvas.captureStream(30)` ditambah audio Web Audio. Deteksi `mimeType` yang didukung (webm/vp9, webm/vp8, mp4). Maksimal 30 detik, ada indikator merah dan timer. Jika tidak didukung, tombol disembunyikan.

### 7.7 Layar error (dua bahasa, selalu dengan tombol "Coba lagi")
Izin kamera ditolak (`NotAllowedError`, dengan langkah mengaktifkan di Chrome dan Safari), kamera tidak ada (`NotFoundError`), kamera dipakai aplikasi lain (`NotReadableError`), resolusi tidak didukung (`OverconstrainedError`, ulangi dengan constraint longgar), bukan HTTPS (`SecurityError` atau `!isSecureContext`), WebGL tidak tersedia, gagal memuat model, dan WebGL context lost (pulihkan otomatis, jika gagal tampilkan pesan).

### 7.8 Responsif dan aksesibilitas
- HP portrait dan landscape, tablet, desktop. Tidak ada scroll halaman di layar utama.
- Navigasi keyboard lengkap, focus ring terlihat, kontras teks AA, `prefers-reduced-motion` mengurangi getaran layar dan animasi besar.
- **Keamanan fotosensitif:** dengan "Kurangi kilatan" aktif, tidak ada perubahan kecerahan layar penuh lebih dari 3 kali per detik, dan kilat diganti fade lembut. Tanpa opsi itu pun, kilat layar penuh tidak boleh berulang lebih dari 3 kali per detik.

---

## 8. Bahasa (i18n)

- File `src/i18n/id.ts` dan `src/i18n/en.ts`. Tipe `Dict` diturunkan dari `id.ts` sehingga `en.ts` wajib punya kunci yang sama persis (dicek TypeScript dan unit test).
- Bahasa awal: nilai tersimpan di `localStorage`. Jika belum ada: `navigator.language` diawali `id` → Indonesia, selain itu English.
- Ganti bahasa langsung memperbarui semua teks tanpa reload, termasuk panel yang sedang terbuka, toast, `aria-label`, dan `<html lang>`.
- Kanji dan romaji tidak diterjemahkan. Nama jutsu:

| Kanji | Romaji | Indonesia | English |
|---|---|---|---|
| 螺旋丸 | Rasengan | Bola Spiral | Spiralling Sphere |
| 風遁・螺旋手裏剣 | Fūton: Rasenshuriken | Elemen Angin: Shuriken Spiral | Wind Release: Spiralling Shuriken |
| 千鳥 | Chidori | Seribu Burung | One Thousand Birds |
| 千鳥鋭槍 | Chidori Eisō | Tombak Tajam Chidori | Chidori Sharp Spear |
| 影分身の術 | Kage Bunshin no Jutsu | Jurus Klon Bayangan | Shadow Clone Jutsu |
| 多重影分身の術 | Tajū Kage Bunshin no Jutsu | Jurus Seribu Bayangan | Multi Shadow Clone Jutsu |
| 変わり身の術 | Kawarimi no Jutsu | Jurus Pengganti Tubuh | Substitution Jutsu |
| 大玉螺旋丸 | Ōdama Rasengan | Rasengan Bola Raksasa | Big Ball Rasengan |
| 火遁・豪火球の術 | Katon: Gōkakyū no Jutsu | Elemen Api: Bola Api Raksasa | Fire Release: Great Fireball Jutsu |
| 九尾チャクラモード | Kyūbi Chakura Mōdo | Mode Chakra Kyuubi | Nine-Tails Chakra Mode |

- Teks dari web asli dipakai sebagai versi English, lalu diterjemahkan ke bahasa Indonesia yang natural (bukan terjemahan kaku). Contoh: *"Nothing is recorded, uploaded, or saved. Everything runs in this browser tab."* → *"Tidak ada yang direkam, diunggah, atau disimpan. Semuanya berjalan di tab browser ini."*

---

## 9. Arsitektur dan stack

### 9.1 Stack
- Vite + **TypeScript strict** + vanilla DOM (tanpa framework UI agar ringan dan bebas konflik dengan render loop).
- `three` (WebGLRenderer, EffectComposer + UnrealBloomPass untuk tier Sedang/Tinggi).
- `@mediapipe/tasks-vision` versi stabil terbaru: HandLandmarker, ImageSegmenter, FaceLandmarker.
- Tes: Vitest (unit), Playwright (E2E). ESLint + Prettier.
- `@vitejs/plugin-basic-ssl` agar `npm run dev -- --host` bisa dibuka di HP lewat HTTPS (kamera butuh HTTPS).
- Node 20 LTS atau lebih baru.

### 9.2 Aset lokal
- `scripts/fetch-models.mjs` mengunduh ke `public/models/` (lewati jika sudah ada, cek ukuran file > 0):
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  - `https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`
  - `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
  Jika ada URL yang 404, cari URL resmi terbaru di dokumentasi MediaPipe (ai.google.dev/edge/mediapipe) dan catat perubahannya di `PROGRESS.md`.
- `scripts/copy-wasm.mjs` menyalin `node_modules/@mediapipe/tasks-vision/wasm/*` ke `public/mediapipe/wasm/`, dijalankan otomatis lewat `postinstall` dan sebelum `dev`/`build`. **Versi WASM harus sama dengan versi paket JS.**
- Model di-commit ke repo agar build Vercel tidak bergantung pada unduhan.

### 9.3 Struktur folder
```
ninjutsu/
  CLAUDE.md  PROGRESS.md  README.md  vercel.json
  index.html
  public/  models/  mediapipe/wasm/  icons/  manifest.webmanifest
  scripts/  fetch-models.mjs  copy-wasm.mjs
  src/
    main.ts
    app/        App.ts  settings.ts (simpan/muat aman, versi skema)  events.ts
    i18n/       index.ts  id.ts  en.ts
    ui/         startScreen.ts  topBar.ts  actionBar.ts  sheets/  hud.ts  toast.ts  titleOverlay.ts  tutorial.ts  errors.ts  icons.ts  styles/
    camera/     Camera.ts
    vision/     modelLoader.ts  HandTracker.ts  Segmenter.ts  FaceTracker.ts  OneEuro.ts
    input/      HandSource.ts (interface)  MediaPipeSource.ts  SyntheticSource.ts  LandmarkRecorder.ts
    gestures/   config.ts  handPose.ts  twoHand.ts  stateMachine.ts  arbiter.ts  GestureEngine.ts  side.ts
    render/     Renderer.ts  coords.ts  CompositePass.ts  FrameHistory.ts  BackgroundPlate.ts  PersonMask.ts  quality.ts  shaders/
    jutsu/      Jutsu.ts  Rasenshuriken.ts  Throw.ts  Chidori.ts  ChidoriEiso.ts  KageBunshin.ts  Kawarimi.ts  Odama.ts  Katon.ts  ChakraMode.ts  registry.ts
    fx/         Smoke.ts  Particles.ts  Lightning.ts  Log3D.ts  proceduralTextures.ts  pools.ts
    audio/      AudioEngine.ts  synths/
    capture/    photo.ts  videoRecorder.ts
    modes/      challenge.ts  mastery.ts
    dev/        synthHand.ts  synthMask.ts  synthFace.ts  DebugPanel.ts
  tests/
    unit/  e2e/  fixtures/ (synthetic/, real/)
  docs/  QA.md
```

### 9.4 Pipeline
1. **Camera:** `getUserMedia({ video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })`. Video `playsinline muted autoplay`. Tunggu `loadedmetadata`. Saat ganti kamera, hentikan semua track lama dulu.
2. **Inferensi** dipicu `requestVideoFrameCallback` (fallback: rAF yang hanya memproses jika `video.currentTime` berubah), terpisah dari render loop:
   - Hand: setiap frame kamera baru, `numHands: 2`, `runningMode: 'VIDEO'`.
   - Segmenter: sekitar 5 fps saat idle (untuk plate), 15–30 fps saat klon/Kawarimi/aura aktif.
   - Face: **dimuat di background setelah start** (tidak menahan layar awal) dan hanya dijalankan sekitar 15 fps saat Katon `charged`/`active`.
   - Timestamp per task harus **naik terus**: pakai `performance.now()` dan lewati jika sama atau lebih kecil dari timestamp sebelumnya untuk task itu.
   - Delegate GPU, jika gagal dibuat otomatis fallback ke CPU, dicatat di HUD debug.
   - `ImageSegmenter`: pakai `segmentForVideo` dengan callback dan salin data mask **di dalam callback**, atau panggil `.close()` pada setiap mask. Jangan sampai mask bocor memori.
3. **GestureEngine** → `TrackedHand[]` → state machine → arbiter → event jutsu.
4. **Jutsu** adalah modul yang menerima state tangan dan waktu, lalu mengatur instance efek dari pool. Tidak ada logika gestur di dalam modul efek.
5. **Render loop** (rAF): komposit video → scene efek → post → UI overlay. Efek posisi tangan memakai nilai terfilter terbaru dengan ekstrapolasi kecepatan maksimal 50 ms agar terasa responsif.

### 9.5 Koordinat (satu sumber kebenaran: `render/coords.ts`)
```
k  = max(W / vw, H / vh)          // cover
dw = vw * k,  dh = vh * k
ox = (W - dw) / 2,  oy = (H - dh) / 2
screenX = ox + (mirror ? 1 - nx : nx) * dw
screenY = oy + ny * dh
```
Shader video, mask, landmark, dan wajah semua memakai pemetaan yang sama. Hitung ulang saat resize dan orientasi berubah. Dites unit untuk video landscape di layar portrait, portrait di landscape, cermin ON/OFF.

Scene efek memakai `PerspectiveCamera` (fov 50) dengan bidang z = 0 tepat seukuran viewport, plus fungsi `screenToWorld()`.

### 9.6 Tier kualitas
| | Rendah | Sedang | Tinggi |
|---|---|---|---|
| Pixel ratio maks | 1 | 1,5 | 2 |
| Bloom | mati (glow sprite) | setengah resolusi | penuh |
| Partikel | ×0,4 | ×0,7 | ×1 |
| Klon maks | 2 | 4 | 8 |
| Frame history | 8 | 16 | 24 |
| Heat haze dan refraksi | mati | aktif | aktif |
| Efek kombo per klon | 1 klon | 2 klon | semua |

**Otomatis:** mulai Sedang di desktop dan Rendah di perangkat sentuh dengan `deviceMemory ≤ 4` atau `hardwareConcurrency ≤ 4`. Turun satu tier jika FPS rata-rata < 26 selama 3 detik. Naik jika > 55 selama 10 detik. Maksimal satu perubahan per 10 detik, jadi tidak boleh bolak-balik.

### 9.7 Lain-lain
- `vercel.json`: header cache `public, max-age=31536000, immutable` untuk `/models/*` dan `/mediapipe/*`.
- `manifest.webmanifest` dan ikon sederhana buatan sendiri (SVG/PNG) agar bisa ditambahkan ke layar utama HP. Tanpa service worker.
- Pengaturan dan progres disimpan di `localStorage` dengan kunci `ninjutsu:v1:*`, parsing di dalam `try/catch` dengan fallback ke default. Data rusak tidak boleh membuat aplikasi crash.

---

## 10. Jebakan bug yang wajib dicegah

1. Label kanan/kiri terbalik karena cermin (3.1).
2. Efek meleset dari tangan karena salah hitung cover-crop atau cermin (9.5).
3. Error MediaPipe karena timestamp tidak naik (9.4).
4. Versi WASM berbeda dengan versi paket (9.2).
5. Mask segmentasi bocor memori karena tidak di-close (9.4).
6. iOS Safari: video tanpa `playsinline` menjadi layar hitam; `getUserMedia` dan `AudioContext` harus setelah gestur pengguna; `videoWidth` bernilai 0 sebelum `loadedmetadata`.
7. Kamera hanya jalan di HTTPS atau localhost. Dev di HP butuh `--host` + basic-ssl (browser menampilkan peringatan sertifikat: klik Lanjutkan).
8. Tab tersembunyi: hentikan inferensi dan suspend audio. Saat kembali, lanjutkan tanpa lonjakan timestamp atau efek "melompat".
9. WebGL context lost: tangani `webglcontextlost`/`restored`.
10. Kebocoran memori Three.js: `dispose()` geometri, material, tekstur, dan render target. Pakai object pool untuk partikel, petir, dan asap. Tidak ada alokasi objek baru di hot loop per frame.
11. Gestur berkedip: wajib hysteresis dan grace (3.4).
12. Efek berhenti mendadak saat tangan hilang sesaat: wajib `LOST_HAND_GRACE_MS`.
13. Spam jutsu: cooldown per jutsu (3.6).
14. Model gagal dimuat (offline atau jaringan lambat): tampilkan error dengan tombol coba lagi, bukan layar kosong.
15. Event listener ganda saat panel dibuka-tutup berulang: setiap komponen punya `destroy()`.
16. Resize atau rotasi saat rekam video: tetap aman.
17. Klik tombol mulai dua kali cepat tidak boleh membuat dua stream kamera atau dua render loop (guard state).
18. Tidak ada `console.log` tersisa di build produksi kecuali melalui logger debug.

---

## 11. Testing

### 11.1 Skrip npm
- `dev`, `build`, `preview`
- `typecheck` (`tsc --noEmit`), `lint`, `test` (Vitest), `e2e` (Playwright)
- `check` = typecheck + lint + test + build. Harus lolos tanpa error dan tanpa warning.

### 11.2 Unit test (Vitest)
- `synthHand.ts` membangun 21 landmark (layar dan world) untuk pose `open`, `fist`, `two`, `point` dengan transformasi posisi, roll ±60°, yaw ±40°, skala, dan noise kecil.
- Klasifikasi pose benar di semua variasi tersebut.
- **Matriks kebingungan segel:** fixture positif dan negatif untuk silang, Ram, Tiger, dua kepalan, bola. Setiap segel hanya memicu dirinya sendiri, termasuk kasus perbatasan Ram vs Tiger.
- State machine: urutan frame dengan 1–2 frame rusak tidak mengubah state; pose stabil butuh waktu masuk; grace bekerja.
- Arbiter: setiap aturan prioritas di 3.5.
- Deteksi lempar: dorong dan kibas cepat memicu, gerakan biasa tidak.
- `resolveSide()` semua kombinasi; `coords.ts` semua orientasi; One Euro filter.
- i18n: kunci `id` dan `en` identik dan tidak ada string kosong.
- Settings: `localStorage` rusak atau versi lama → default tanpa crash.
- Fixture rekaman asli di `tests/fixtures/real/` (jika Aril menambahkan) otomatis ikut dites.

### 11.3 Mode simulasi
- `HandSource` adalah interface. `MediaPipeSource` untuk kamera asli. `SyntheticSource` memutar tangan sintetis atau fixture JSON.
- `synthMask.ts` menghasilkan siluet orang (elips kepala + badan) dan `synthFace.ts` posisi mulut + `jawOpen`, sehingga klon, Kawarimi, aura, dan Katon bisa dites tanpa orang sungguhan.
- Diaktifkan dengan `?debug=1&sim=1`. Tombol 1–0 memicu jutsu 1–10, `K` memicu kombo. Dalam mode debug, `window.__NINJUTSU__` membuka state (FPS, state tiap jutsu, error terakhir) untuk dibaca E2E.

### 11.4 E2E (Playwright, Chromium)
- Argumen browser: `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`. Jika WebGL tidak tersedia di headless, tambahkan `--use-angle=swiftshader --enable-unsafe-swiftshader`.
- Setiap tes gagal jika ada `console.error`, `pageerror`, atau request yang gagal.
- Skenario:
  1. Layar awal tampil. Toggle bahasa mengubah teks, tersimpan setelah reload, `<html lang>` berubah.
  2. Tombol mulai → model termuat → render loop jalan (FPS > 0).
  3. Panel bantuan, pengaturan, gulungan, ujian bisa dibuka dan ditutup dengan klik dan Esc. Pengaturan tersimpan.
  4. Mode simulasi: setiap jutsu 1–10 dan kombo mencapai state `active` lalu kembali `idle` tanpa error. Simpan screenshot tiap jutsu ke `test-results/jutsu-XX.png`, lalu **buka dan periksa** screenshot itu.
  5. Ujian Chūnin selesai di mode simulasi dan rekor tersimpan.
  6. Foto menghasilkan unduhan PNG.
  7. Viewport HP (390×844) dan desktop (1440×900).
  8. Stres: semua jutsu dipicu bergantian selama 60 detik. Heap JS tidak terus naik dan jumlah objek Three.js (`renderer.info`) stabil.

### 11.5 `docs/QA.md`
Checklist tes manual untuk Aril dengan kamera asli: setiap jutsu dengan kedua tangan, pencahayaan terang dan redup, jarak dekat dan jauh, HP Android (Chrome), iPhone (Safari) jika ada, desktop (Chrome, Edge, Firefox), ganti kamera, rotasi layar, tab disembunyikan lalu dibuka lagi, izin kamera ditolak lalu diizinkan, rekam video. Sertakan cara merekam fixture landmark dari panel debug untuk melaporkan gestur yang salah deteksi.

---

## 12. Milestone

Setiap milestone diakhiri dengan `npm run check`, `npm run e2e`, update `PROGRESS.md`, dan commit.

**M0 — Fondasi.** Scaffold Vite + TS strict, ESLint, Prettier, Vitest, Playwright, basic-ssl, skrip model dan WASM, i18n dengan semua kunci awal, modul settings, UI layar awal lengkap (setara web asli + desain baru), top bar, sheet bantuan dan pengaturan (UI dulu), layar error, kredit.
*DoD:* `npm run dev` menampilkan layar awal dalam dua bahasa, toggle bahasa tersimpan, E2E skenario 1 lolos, dan skenario 3 lolos untuk panel bantuan dan pengaturan (gulungan dan ujian menyusul di M6).

**M1 — Kamera dan vision.** Camera, Renderer dengan video background (cover + cermin), HandTracker + One Euro, overlay kerangka, `coords.ts` + tes, Segmenter + PersonMask + BackgroundPlate + FrameHistory, model loader dengan progres, fallback GPU → CPU, tier kualitas otomatis, jeda saat tab tersembunyi, penanganan semua error kamera.
*DoD:* E2E skenario 2 lolos dengan kamera palsu, overlay kerangka sejajar di mode simulasi, tidak ada kebocoran memori setelah 60 detik.

**M2 — Mesin gestur.** `handPose`, `twoHand`, `stateMachine`, `arbiter`, `side`, `GestureEngine`, `synthHand` + semua unit test di 11.2, SyntheticSource, DebugPanel, HUD segel dengan cincin progres.
*DoD:* semua unit test gestur lolos termasuk matriks kebingungan, simulator memicu setiap segel dengan benar.

**M3 — Parity web asli.** Rasenshuriken (pembentukan + kemiringan), Chidori, Kage Bunshin (2 klon + asap), Kawarimi (plate + balok kayu + 5 detik), AudioEngine dan suara keempatnya, judul jutsu.
*DoD:* keempat jutsu asli berjalan di mode simulasi tanpa error, screenshot diperiksa, `docs/QA.md` berisi langkah tes kamera asli untuk keempatnya.

**M4 — Jutsu baru I.** Lempar Rasenshuriken + ledakan, Chidori Eisō, Ōdama Rasengan, Tajū Kage Bunshin dengan klon tertunda dan klon bertahan.
*DoD:* jutsu 2, 4, 6, 8 lolos E2E simulasi, deteksi lempar lolos unit test.

**M5 — Jutsu baru II.** FaceTracker (dimuat di background) + Katon dengan fallback, Chakra Mode (aura + buff), kombo klon.
*DoD:* jutsu 9, 10, dan kombo lolos E2E, fallback Katon tanpa model wajah teruji.

**M6 — Fitur pendukung.** Gulungan Jutsu, Ujian Chūnin, tutorial, foto, rekam video, action bar auto-hide, getaran, manifest, semua opsi pengaturan benar-benar berfungsi.
*DoD:* E2E skenario 4–7 lolos (skenario 4 diulang untuk memastikan tidak ada regresi), semua opsi pengaturan punya efek nyata (dites).

**M7 — Polish dan rilis.** Profiling performa per tier, audit aksesibilitas dan fotosensitif, konsistensi visual semua panel, review teks kedua bahasa, uji stres E2E skenario 8, `README.md` (cara menjalankan, tes di HP, struktur, deploy ke Vercel lewat import repo GitHub: framework Vite, build `npm run build`, output `dist`), finalisasi `docs/QA.md`.
*DoD:* semua tes lolos, build produksi bersih, laporan akhir ditulis.

---

## 13. Laporan akhir

Setelah M7, tulis ringkasan di `PROGRESS.md` dan di chat:
- Apa yang sudah jadi dan sudah diverifikasi (beserta cara verifikasinya).
- Apa yang belum bisa diverifikasi tanpa kamera asli, dengan rujukan ke `docs/QA.md`.
- Keputusan penting dan alasannya, serta fitur yang dipangkas (jika ada).
- Cara menjalankan di laptop (`npm install`, `npm run dev`) dan di HP (`npm run dev -- --host`, buka alamat https yang muncul).
- Langkah deploy ke Vercel.
