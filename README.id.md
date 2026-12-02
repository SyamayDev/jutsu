<div align="center">

<img src="docs/images/banner.png" alt="忍術 Ninjutsu — keluarkan jutsu dengan tangan aslimu, langsung di browser" width="100%" />

### Rangkai segel tangan. Keluarkan jutsu. Langsung dari browser-mu.

[English](README.md) · **Bahasa Indonesia**

<p>
<img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" />
<img alt="three.js" src="https://img.shields.io/badge/three.js-WebGL-000000?logo=threedotjs&logoColor=white" />
<img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-tangan%20%C2%B7%20tubuh%20%C2%B7%20wajah-0097a7?logo=google&logoColor=white" />
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
<img alt="Tes" src="https://img.shields.io/badge/tes-192%20unit%20%C2%B7%2082%20E2E-2ea44f" />
<img alt="Privasi" src="https://img.shields.io/badge/kamera-tidak%20pernah%20keluar%20dari%20perangkat-5cc8ff" />
<img alt="Lisensi" src="https://img.shields.io/badge/lisensi-MIT-blue" />
</p>

<a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSyamayDev%2Fninjutsu&project-name=ninjutsu&repository-name=ninjutsu"><img src="https://vercel.com/button" alt="Deploy ke Vercel" /></a>

</div>

<br />

<p align="center">
  <img src="docs/images/demo-rasenshuriken.gif" width="720" alt="Rasengan terbentuk di telapak kanan, tumbuh empat bilah angin menjadi Rasenshuriken, lalu dilempar ke arah kamera" />
  <br />
  <sub>Rasengan → Rasenshuriken → lempar. Direkam di mode simulasi bawaan: orang dan landmark tangan sintetis menggerakkan mesin gestur, komposit, dan efek yang asli.</sub>
</p>

**忍術 Ninjutsu** mengubah webcam-mu menjadi tempat latihan ninja. Angkat tangan, bentuk segelnya, dan jutsu muncul di
atas video secara langsung, mengikuti gerak tanganmu. Ini versi lanjutan dari
[rasenshuriken.vercel.app](https://rasenshuriken.vercel.app/): semua fitur aslinya dibuat ulang, lalu ditambah menjadi
**17 jutsu plus kombo klon**, dua bahasa, gulungan penguasaan, ujian berwaktu, foto dan rekam video, serta panel
pengaturan lengkap.

- **100 % di perangkatmu.** Pelacakan tangan, tubuh, dan wajah berjalan di browser dengan MediaPipe (WebAssembly +
  WebGL). Tanpa server, tanpa akun, tanpa analytics. Tidak ada yang direkam kecuali kamu menekan Foto atau Rekam, dan
  file-nya langsung tersimpan di perangkatmu sendiri.
- **Tanpa aset anime.** Semua efek dibuat prosedural (shader, partikel, geometri) dan semua suara disintesis langsung
  dengan Web Audio API.
- **Dua bahasa.** Bahasa Indonesia dan English, bisa diganti kapan saja tanpa memuat ulang halaman.

## Isi

- [Daftar jutsu](#daftar-jutsu)
- [Demo lainnya](#demo-lainnya)
- [Fitur](#fitur)
- [Tangkapan layar](#tangkapan-layar)
- [Menjalankan di komputer](#menjalankan-di-komputer)
- [Deploy ke Vercel](#deploy-ke-vercel)
- [Cara kerjanya](#cara-kerjanya)
- [Kualitas dan pengujian](#kualitas-dan-pengujian)
- [Struktur proyek](#struktur-proyek)
- [Kredit](#kredit)

## Daftar jutsu

Kanan dan kiri selalu berarti **tangan aslimu**. Saat mode cermin aktif (bawaan untuk kamera depan), tangan kananmu
tampil di sisi kanan layar, seperti bercermin. Aplikasi membedakan kedua tangan dari posisinya terhadap wajah dan
badanmu, lalu mengikuti setiap tangan selama bergerak, jadi angkat tiap tangan di sisinya sendiri.

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-rasenshuriken.jpg" alt="Rasenshuriken berputar di telapak kanan" />
<b>1 · 風遁・螺旋手裏剣</b> <sub>Rasengan → Fūton: Rasenshuriken</sub><br />
Buka telapak <b>kanan</b> ke arah kamera. Rasengan terkumpul, lalu empat bilah angin mengembang. Miringkan tangan dan
shuriken ikut miring.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-throw.jpg" alt="Rasenshuriken melesat ke arah kamera" />
<b>2 · 風遁・螺旋手裏剣</b> <sub>Lempar Rasenshuriken</sub><br />
Setelah terbentuk penuh, <b>dorong telapak cepat ke arah kamera</b> atau <b>kibaskan dengan cepat</b>. Shuriken melesat
ke layar dan meledak menjadi kubah angin.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-chidori.jpg" alt="Petir Chidori di tangan kiri" />
<b>3 · 千鳥</b> <sub>Chidori</sub><br />
Buka telapak <b>kiri</b>. Petir bercabang berderak di sekitar tanganmu dengan suara seribu burung.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-eiso.jpg" alt="Tombak petir dari jari telunjuk" />
<b>4 · 千鳥鋭槍</b> <sub>Chidori Eisō</sub><br />
<b>Tunjuk</b> dengan telunjuk kiri (jari lain ditekuk). Tombak petir bergerigi tumbuh mengikuti arah jarimu.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kageBunshin.jpg" alt="Dua klon muncul dari asap di samping pengguna" />
<b>5 · 影分身の術</b> <sub>Kage Bunshin no Jutsu</sub><br />
<b>Segel silang</b>: telunjuk dan jari tengah di kedua tangan, disilangkan membentuk +. Dua klon dirimu muncul dari
asap dan bergerak sedikit tertunda.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-taju.jpg" alt="Banyak klon dalam dua barisan" />
<b>6 · 多重影分身の術</b> <sub>Tajū Kage Bunshin no Jutsu</sub><br />
<b>Tahan segel silang 2,5 detik.</b> Klon terus berdatangan bergelombang (sampai 8) dalam dua barisan dan tetap ada
setelah segel dilepas.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kawarimi.jpg" alt="Balok kayu menggantikan pengguna" />
<b>7 · 変わり身の術</b> <sub>Kawarimi no Jutsu</sub><br />
Angkat <b>dua jari di kedua tangan lalu rapatkan</b> ke atas — berdampingan (Tiger 寅) atau ujungnya bersentuhan
(Ram 未). Kamu tertukar dengan balok kayu dan menghilang selama 5 detik.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-odama.jpg" alt="Rasengan besar di antara dua telapak" />
<b>8 · 大玉螺旋丸</b> <sub>Ōdama Rasengan</sub><br />
Angkat kedua tangan bersamaan dengan telapak <b>saling berhadapan</b> (miring ke samping, bukan ke kamera), seperti
memegang bola. Ukuran bola mengikuti jarak kedua tanganmu.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-katon.jpg" alt="Bola api raksasa melesat ke arah kamera" />
<b>9 · 火遁・豪火球の術</b> <sub>Katon: Gōkakyū no Jutsu</sub><br />
Angkat <b>dua jari tangan kanan</b>, lalu <b>buka mulut</b>: bola api raksasa menyembur dari mulutmu selama mulut
terbuka.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-chakra.jpg" alt="Aura chakra emas di sepanjang siluet pengguna" />
<b>10 · 九尾チャクラモード</b> <sub>Kyūbi Chakra Mode</sub><br />
<b>Kepalkan kedua tangan</b>, dekatkan, lalu tahan sebentar. Aura emas mengalir di sepanjang siluetmu dan memperkuat
jutsu tangan selama 15 detik.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-sharingan.jpg" alt="Mata Sharingan merah dengan tiga tomoe" />
<b>11 · 写輪眼</b> <sub>Sharingan</sub><br />
<b>Pejamkan kedua mata sekitar 1 detik, lalu buka</b>: matamu berubah menjadi Sharingan. Pejamkan 2 detik atau lebih
untuk <b>Mangekyō Sharingan</b> (万華鏡写輪眼).
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-shinraTensei.jpg" alt="Cincin gelombang kejut menyapu ruangan" />
<b>12 · 神羅天征</b> <sub>Shinra Tensei</sub><br />
Tunjukkan <b>kedua telapak terbuka ke kamera sejajar bahu</b>, lalu <b>dorong ke depan</b>. Matamu berubah menjadi
Rinnegan dan gelombang kejut menyapu layar, melengkungkan semua yang dilewatinya.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kamui.jpg" alt="Pusaran dimensi memelintir gambar di ujung jari" />
<b>13 · 神威</b> <sub>Kamui</sub><br />
<b>Tunjuk dengan telunjuk kanan.</b> Pusaran dimensi terbuka di ujung jarimu dan menyedot sekitarnya selama kamu
menunjuk.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-mangekyo.jpg" alt="Mata Mangekyō Sharingan" />
<b>11 · 万華鏡写輪眼</b> <sub>Mangekyō Sharingan</sub><br />
Tahap kedua Sharingan: pejamkan mata 2 detik atau lebih sebelum membuka (atau saat Sharingan sedang aktif).
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-amaterasu.jpg" alt="Api hitam menyala di bagian bawah layar" />
<b>14 · 天照</b> <sub>Amaterasu</sub><br />
Saat <b>Mangekyō</b> aktif, <b>kedipkan satu mata</b> dan tahan sebentar: api hitam yang tak bisa padam menyala di
sepanjang bawah layar dan merambat naik di sisinya.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-susanoo.jpg" alt="Aura ungu dan tulang rusuk raksasa bercahaya di sekitar pengguna" />
<b>15 · 須佐能乎</b> <sub>Susanoo</sub><br />
Saat <b>Mangekyō</b> aktif, <b>kepalkan kedua tangan dan dekatkan</b>: aura api ungu dan tulang rusuk raksasa
bercahaya muncul di sekelilingmu. Satu jutsu tangan bisa dipakai di dalamnya.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/images/jutsu-kirin.jpg" alt="Petir raksasa menyambar dari awan badai" />
<b>16 · 麒麟</b> <sub>Kirin</sub><br />
Buat <b>Chidori</b>, lalu <b>angkat tangan kiri ke atas kepala</b> dan tahan: awan badai menggelapkan layar dan petir
raksasa menyambar di depanmu.
</td>
<td width="50%" valign="top">
<img src="docs/images/jutsu-hachimon.jpg" alt="Aura hijau dan uap mengepul dari tubuh pengguna" />
<b>17 · 八門遁甲</b> <sub>Hachimon Tonkō</sub><br />
<b>Acungkan jempol</b> dengan tangan mana pun selama setengah detik: Delapan Gerbang terbuka — aura hijau, kulit
memerah, dan uap mengepul dari tubuhmu.
</td>
</tr>
<tr>
<td colspan="2" valign="top">
<img src="docs/images/jutsu-combo.jpg" alt="Dua klon meniru Rasenshuriken pengguna" width="50%" align="right" />
<b>K · 影分身・連携</b> <sub>Kombo klon</sub><br />
Selama klon Tajū masih ada (bawaan 12 detik), keluarkan jutsu tangan apa pun: Rasenshuriken, Chidori, Eisō, atau
Ōdama. Setiap klon menirunya, sedikit tertunda, dari posisinya sendiri.
<br clear="right" />
</td>
</tr>
</table>

> [!TIP]
> **Satu jutsu dalam satu waktu.** Selama sebuah jutsu berjalan, segel lain menunggu sampai jutsu itu selesai (Mode
> Chakra, Susanoo, Delapan Gerbang, klon yang bertahan, dan Sharingan boleh ditemani satu jutsu tangan). Pastikan tangan terkena cahaya merata,
> masukkan kedua tangan dan tubuh bagian atas ke bingkai (sekitar satu lengan dari kamera), lalu bentuk setiap segel
> dengan tenang dan tahan — selama segel ditahan, jutsunya tetap ada walau pelacakan sedikit goyang. Katon,
> Sharingan, Amaterasu, dan Susanoo butuh wajahmu terlihat.

## Demo lainnya

<table>
<tr>
<td width="50%"><img src="docs/images/demo-clones.gif" alt="Jurus Seribu Bayangan muncul bergelombang" /></td>
<td width="50%"><img src="docs/images/demo-katon.gif" alt="Jurus Bola Api Raksasa" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-kawarimi.gif" alt="Jurus Pengganti Tubuh dengan balok kayu yang jatuh" /></td>
<td width="50%"><img src="docs/images/demo-chakra.gif" alt="Aura Mode Chakra Kyuubi" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-shinra.gif" alt="Gelombang kejut Shinra Tensei" /></td>
<td width="50%"><img src="docs/images/demo-kamui.gif" alt="Pusaran Kamui di ujung jari" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-kirin.gif" alt="Sambaran petir Kirin dari awan badai" /></td>
<td width="50%"><img src="docs/images/demo-susanoo.gif" alt="Tulang rusuk Susanoo dan aura ungu" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/demo-amaterasu.gif" alt="Api hitam Amaterasu" /></td>
<td width="50%"><img src="docs/images/demo-hachimon.gif" alt="Aura dan uap Delapan Gerbang" /></td>
</tr>
<tr>
<td colspan="2" align="center"><img src="docs/images/demo-chidori.gif" width="50%" alt="Tombak petir Chidori Eisō" /></td>
</tr>
</table>

## Fitur

| | |
|---|---|
| 📜 **Gulungan Jutsu** | Ke-17 jutsu dan kombo lengkap dengan kanji, romaji, nama, gestur, dan ilustrasi. Keluarkan jutsu yang sama 3 kali untuk menguasainya; pantau progresmu menuju 17/17. |
| ⏱️ **Ujian Chūnin** | Lima jutsu acak melawan waktu. Peringkat S (< 25 dtk), A (< 40 dtk), B (< 60 dtk), atau C, dan rekor terbaikmu tersimpan. |
| 🎓 **Tutorial pertama kali** | Telapak kanan → telapak kiri → segel silang → buka Gulungan. Setiap langkah maju begitu jutsu terpicu. |
| 📸 **Foto & video** | Satu ketukan untuk PNG dengan watermark kecil 忍術, atau rekam video hingga 30 detik lengkap dengan suara. Di HP, menu berbagi langsung terbuka. |
| 🌀 **HUD segel** | Chip pose untuk tiap tangan, cincin progres di antara kedua tangan saat segel diisi, dan judul jutsu bergaya tinta. |
| ⚙️ **Pengaturan** | Bahasa, suara dan volume, kualitas grafis (otomatis/rendah/sedang/tinggi), kamera depan/belakang, cermin, kerangka tangan, HUD, nama jutsu, kurangi kilatan, getaran, sensitivitas gestur, tukar tangan, durasi Kawarimi dan klon, reset. |
| ♿ **Aksesibel** | Navigasi keyboard lengkap dengan focus trap, target sentuh 44 px, kontras WCAG AA (bahkan di atas gambar kamera yang terang), `prefers-reduced-motion`, dan batas fotosensitif: tidak pernah lebih dari 3 kilat layar penuh per detik, hanya fade lembut saat "Kurangi kilatan" aktif. |
| 🚀 **Kualitas adaptif** | Mulai dari Sedang di desktop dan Rendah di HP yang lebih lemah, lalu menyesuaikan dengan frame rate (turun setelah 3 detik di bawah 26 fps, naik setelah 10 detik di atas 55 fps). Segmentasi otomatis melambat di CPU yang lambat. |
| 🛡️ **Tangguh** | Layar error dua bahasa yang jelas dengan tombol "Coba lagi" untuk setiap masalah kamera (diblokir, tidak ada, sedang dipakai, tidak didukung, bukan HTTPS), WebGL tidak tersedia, dan model gagal dimuat. WebGL yang terputus pulih otomatis; tab yang disembunyikan berhenti dengan rapi. |

## Tangkapan layar

<table>
<tr>
<td width="62%" valign="top"><img src="docs/images/start-desktop.jpg" alt="Layar awal di desktop" /></td>
<td width="19%" valign="top"><img src="docs/images/start-phone.jpg" alt="Layar awal di HP dalam Bahasa Indonesia" /></td>
<td width="19%" valign="top"><img src="docs/images/stage-phone.jpg" alt="Ōdama Rasengan di HP dengan HUD dan action bar" /></td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/images/panel-scroll.jpg" alt="Panel Gulungan Jutsu dengan progres penguasaan" /></td>
<td width="50%"><img src="docs/images/exam-card.jpg" alt="Kartu Ujian Chūnin saat berlangsung" /></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/panel-settings.jpg" alt="Panel pengaturan" /></td>
<td width="50%"><img src="docs/images/panel-help.jpg" alt="Panel bantuan dengan panduan gestur" /></td>
</tr>
</table>

## Menjalankan di komputer

Kamu butuh **Node.js 20 atau lebih baru**, webcam, dan Chrome, Edge, Firefox, atau Safari versi terbaru.

```bash
git clone https://github.com/SyamayDev/ninjutsu.git
cd ninjutsu
npm install
npm run dev
```

Buka **http://localhost:5173** lalu klik **Aktifkan kamera & mulai**. Model MediaPipe (±12 MB) sudah ada di dalam
repositori, jadi tidak ada yang diunduh dari pihak ketiga saat aplikasi berjalan.

### Di HP

Browser hanya mengizinkan kamera di HTTPS (atau `localhost`), jadi server dev otomatis memakai sertifikat self-signed
saat dibuka ke jaringan:

```bash
npm run dev -- --host
```

Buka alamat `https://192.168.x.x:5173` yang muncul di terminal dari HP yang tersambung ke Wi‑Fi yang sama. Browser akan
memperingatkan soal sertifikat: pilih **Lanjutan → Lanjutkan**. Sandarkan HP agar kedua tanganmu bebas.

### Mode simulasi dan debug

Kamu tidak butuh kamera (atau orang) untuk melihat setiap jutsu:

| URL | Isinya |
|---|---|
| `/?sim=1` | Ruangan, tubuh, tangan, dan wajah sintetis (pengganti kamera dan model MediaPipe) menggerakkan mesin gestur dan renderer yang asli. Tombol **1–0** memicu jutsu 1–10, **S** / **M** Sharingan / Mangekyō, **P** Shinra Tensei, **V** Kamui, **T** Amaterasu, **U** Susanoo, **I** Kirin, **G** Hachimon, **K** kombo. |
| `/?sim=1&debug=0` | Sama, tanpa panel debug (untuk screenshot bersih). |
| `/?debug=1` (atau ketuk logo 忍 lima kali) | Overlay kerangka, label pose dan sisi tangan, normal telapak, tekukan jari, FPS, waktu per frame, waktu inferensi tiap model, state setiap jutsu, dan **perekam landmark** yang mengunduh fixture JSON untuk tes regresi. |

### Skrip

| Perintah | Keterangan |
|---|---|
| `npm run dev` | Server dev (tambahkan `-- --host` untuk HP lewat HTTPS) |
| `npm run build` / `npm run preview` | Build produksi ke `dist/` / jalankan hasil build secara lokal |
| `npm run check` | Typecheck + ESLint + Prettier (tanpa warning) + unit test + build |
| `npm test` | Unit test (Vitest) |
| `npm run e2e` | Tes end-to-end (Playwright + Chromium dengan kamera palsu) |
| `npm run models` | Unduh ulang model resmi MediaPipe ke `public/models/` (melewati file yang sudah ada) |
| `npm run assets:readme` | Buat ulang gambar dan GIF README dari mode simulasi |
| `npm run profile` | Profil performa per tier (waktu per frame, waktu inferensi, throttling CPU) |

## Deploy ke Vercel

Repositori ini siap deploy: `vercel.json` sudah menetapkan build dan menambahkan cache jangka panjang untuk model,
runtime WASM, dan aset ber-hash, serta `Permissions-Policy` yang mengizinkan kamera hanya untuk situs ini.

1. Push repositori ke GitHub.
2. Di [vercel.com](https://vercel.com/new), pilih **Add New → Project** lalu import repositori ini.
3. Vercel membaca pengaturan dari `vercel.json`: **Framework** Vite, **Build command** `npm run build`, **Output
   directory** `dist`. Tidak perlu environment variable.
4. Klik **Deploy**. Vercel menyajikan situs lewat HTTPS, jadi kamera langsung jalan di HP.

Pratinjau tautan (WhatsApp, X, Discord…) butuh URL gambar absolut: build otomatis membaca domain produksi Vercel
(`VERCEL_PROJECT_PRODUCTION_URL`). Di hosting lain, isi `SITE_URL=https://domainmu` sebelum `npm run build`.

Atau klik tombol **Deploy with Vercel** di bagian atas halaman ini.

## Cara kerjanya

```mermaid
flowchart LR
    cam["📷 Kamera<br/>getUserMedia"] --> hand["HandLandmarker<br/>2 × 21 titik · GPU"]
    cam --> seg["ImageSegmenter<br/>mask orang · ±5–20 fps"]
    cam --> face["FaceLandmarker<br/>mulut · iris · kedipan"]
    hand --> norm["Normalisasi<br/>cover-crop · cermin · sisi · One Euro"]
    norm --> ge["GestureEngine<br/>pose → segel → state machine → arbiter"]
    face --> ge
    ge --> fx["Efek jutsu<br/>three.js · partikel ber-pool"]
    ge --> audio["Web Audio<br/>suara sintetis"]
    seg --> comp["Shader komposit<br/>video · klon · background plate · aura · heat haze"]
    comp --> post["Bloom HDR<br/>→ layar"]
    fx --> post
```

- **Satu sistem koordinat.** Satu pemetaan cover-crop + cermin (`src/render/coords.ts`) dipakai bersama oleh shader
  video, mask, landmark, dan wajah, sehingga efek tetap menempel di tangan pada layar berbentuk apa pun.
- **Gestur yang tidak berkedip.** Sudut tekukan jari dihitung dari landmark dunia 3D (tahan rotasi), pose harus stabil
  120–180 ms sebelum dihitung, segel butuh waktu tahan, dan setiap jutsu punya state machine `idle → charging →
  active → releasing → cooldown` dengan masa tenggang keluar, sehingga satu frame rusak tidak pernah mematikan efek.
  Arbiter murni menentukan prioritas (Kawarimi > Katon > segel dua tangan > jutsu satu tangan) dan menjaga **satu
  jutsu dalam satu waktu**; pose yang sudah stabil tetap bertahan dengan batas tekukan jari yang lebih longgar
  (hysteresis per jari).
- **Segel yang tidak tertukar.** Ram dan Tiger, misalnya, dibedakan dari sentuhan ujung jari, jarak pergelangan, dan
  sudut jari; tes matriks kebingungan membuktikan setiap segel hanya memicu dirinya sendiri.
- **Klon dan Kawarimi dari video.** Ring buffer berisi frame dan mask sebelumnya memberi setiap klon delay sendiri;
  background plate yang dipelajari saat kamu bergerak mengisi tempatmu saat tertukar dengan balok kayu.
- **Bloom selektif.** Efek dirender dalam HDR; hanya nilai di atas 1,0 yang berpendar, jadi video tidak ikut bersinar.

## Kualitas dan pengujian

- **192 unit test** (Vitest): identitas tangan (label berkedip dan salah, tangan bersilangan, kamera belakang), klasifikasi pose pada ribuan tangan sintetis (roll ±60°, yaw ±40°, noise), hysteresis per jari, matriks
  kebingungan segel dan sapuan batas Ram/Tiger, state machine dan hysteresis, prioritas arbiter, deteksi lempar,
  penentuan sisi tangan, pemetaan cover-crop, filter One Euro, kesamaan kunci i18n, storage rusak, logika penguasaan
  dan ujian, perekam video, batas fotosensitif, serta URL pratinjau tautan saat build.
- **82 tes end-to-end** (Playwright + Chromium: kamera palsu dengan model MediaPipe asli, ditambah mode simulasi untuk
  jutsu): setiap jutsu mencapai `active` lalu
  kembali `idle` beserta screenshot, setiap opsi pengaturan punya efek terukur, alur ujian, foto, rekam, dan tutorial,
  tata letak HP (390×844) dan desktop (1440×900), setiap layar error, WebGL terputus, 60 detik tanpa pertambahan
  memori, dan uji stres 60 detik semua jutsu dengan heap datar dan jumlah objek three.js tetap. Setiap `console.error`,
  error halaman, atau request gagal membuat tes gagal.
- **Checklist kamera asli** untuk hal yang tidak bisa dilihat otomasi (pencahayaan, jarak, perangkat nyata):
  [docs/QA.md](docs/QA.md).

## Struktur proyek

```
src/
  app/        Kerangka aplikasi, Engine (kamera → vision → gestur → render loop), pengaturan, storage
  camera/     Pembungkus getUserMedia (ganti kamera, fallback constraint)
  vision/     Pemuat model dengan progres nyata, HandTracker, Segmenter, FaceTracker, filter One Euro
  input/      Interface HandSource: sumber MediaPipe, sumber sintetis, normalizer, perekam landmark
  gestures/   Klasifikasi pose, segel dua tangan, state machine, arbiter, deteksi lempar, GestureEngine
  jutsu/      Satu modul per jutsu + registry (hanya efek, tanpa logika gestur)
  fx/         Partikel, petir, asap, balok kayu, Rasengan, tekstur prosedural, kilat/getar layar
  render/     Renderer, pass komposit, frame history, background plate, mask orang, tier kualitas, shader
  audio/      Mesin Web Audio (semua suara sintetis)
  ui/         Layar awal, bar, HUD, panel (bantuan, pengaturan, gulungan, ujian), tutorial, toast, error
  modes/      Logika penguasaan dan Ujian Chūnin
  capture/    Foto dan rekam video
  dev/        Tangan/adegan/skenario sintetis dan panel debug
  i18n/       id.ts (sumber kebenaran) dan en.ts
tests/        unit/, e2e/, fixtures/
scripts/      Unduh model, salin WASM, subset font, ikon, aset README, profiling
public/       models/ (di-commit), ikon, manifest, og-image
docs/         Checklist QA dan gambar README
```

## Kredit

- Dibuat oleh **Syahril Maimubdy** ([SyamayDev](https://github.com/SyamayDev)).
- Terinspirasi dari [rasenshuriken.vercel.app](https://rasenshuriken.vercel.app/).
- Pelacakan tangan, tubuh, dan wajah: [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) (Apache-2.0).
  Rendering: [three.js](https://threejs.org/) (MIT). Font: [Noto Serif JP](https://fonts.google.com/noto/specimen/Noto+Serif+JP)
  dan [Inter](https://rsms.me/inter/) (SIL Open Font License), di-bundle lokal.

> [!NOTE]
> Proyek penggemar non-komersial. Naruto © Masashi Kishimoto / Shueisha. Tidak berafiliasi dengan atau didukung oleh
> pemegang hak. Kode sumber dirilis dengan [Lisensi MIT](LICENSE); nama dan merek dagang milik pemiliknya masing-masing.
