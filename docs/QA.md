# QA manual — 忍術 Ninjutsu

Checklist untuk tes dengan **kamera asli**. Semua jalur otomatis (E2E, unit test, mode simulasi) sudah lolos,
tetapi deteksi tangan sungguhan, pencahayaan, dan perangkat fisik hanya bisa dicek oleh manusia.

Tandai `[x]` setiap langkah yang berhasil. Jika ada yang gagal, catat perangkat, browser, dan langkahnya.

## 0. Persiapan

- [ ] `npm install` lalu `npm run dev` → buka `http://localhost:5173` di laptop.
- [ ] Di HP (Wi-Fi yang sama): `npm run dev -- --host` → buka alamat `https://192.168.x.x:5173` yang muncul.
      Browser akan memperingatkan sertifikat self-signed → pilih **Lanjutkan / Advanced → Proceed**.

## 1. Layar awal

- [ ] Judul 忍術 tampil dengan font serif Jepang, bukan kotak/tofu.
- [ ] Toggle **ID | EN** mengganti semua teks seketika; setelah reload bahasa tetap.
- [ ] Panel Bantuan dan Pengaturan bisa dibuka/ditutup dengan klik, tombol X, klik di luar, dan Esc.
- [ ] Di HP: panel muncul sebagai sheet dari bawah; bisa di-scroll; tidak ada teks terpotong.

## 2. Kamera dan pelacakan (M1)

- [ ] Klik **Aktifkan kamera & mulai** → izin kamera diminta → progress bar "Memuat model AI… %" naik sampai selesai.
- [ ] Video tampil penuh layar, **tercermin** (seperti kaca) untuk kamera depan, tanpa garis hitam (cover crop).
- [ ] Buka `?debug=1` (atau ketuk logo 忍 lima kali): panel debug menampilkan render fps, inference fps, delegate
      (GPU/CPU), tier.
- [ ] Angkat **tangan kanan** saja: label kerangka bertuliskan **Kanan/Right**. Angkat tangan kiri: **Kiri/Left**.
      - Jika terbalik: catat di laporan, lalu aktifkan Pengaturan → **Tukar tangan kiri/kanan** sebagai solusi sementara.
      - Baris `calibrated` di panel debug menunjukkan `spec` atau `inverted` (kalibrasi otomatis sisi tangan).
- [ ] Kerangka (Pengaturan → Tampilkan kerangka tangan) menempel tepat di jari, juga saat HP diputar potret/landscape.
- [ ] Matikan **Cermin** di pengaturan: video tidak tercermin, kerangka tetap menempel, label kanan/kiri tidak berubah.
- [ ] Ganti kamera depan ↔ belakang (HP): video berganti tanpa error, cermin otomatis mati untuk kamera belakang.
- [ ] Sembunyikan tab 10 detik lalu kembali: video dan pelacakan lanjut tanpa efek "melompat".
- [ ] Tolak izin kamera → layar "Akses kamera diblokir" dengan langkah Chrome/Safari → izinkan di pengaturan browser
      → **Coba lagi** → aplikasi berjalan.
- [ ] Tutup aplikasi lain yang memakai kamera jika muncul "Kamera sedang dipakai", lalu **Coba lagi**.
- [ ] Pencahayaan redup: pelacakan masih berjalan (mungkin lebih lambat); pencahayaan terang/latar jendela: catat hasil.

## 3. Gestur (M2)

Buka `?debug=1`. Panel debug menampilkan pose stabil, pose mentah, dan tekukan tiap jari; bagian **seals** menunjukkan
progres segel.

- [ ] Telapak terbuka, kepalan, dua jari (telunjuk + tengah), menunjuk (telunjuk saja) terbaca benar untuk **kedua tangan**,
      termasuk saat tangan dimiringkan ±45° dan diputar sedikit.
- [ ] Panah kuning (normal telapak) mengarah **ke kamera** (titik penuh) saat telapak menghadap kamera, dan menjauh
      (lingkaran) saat punggung tangan yang terlihat.
- [ ] Segel **silang** (dua jari kedua tangan membentuk +) → cincin progres "Segel silang" penuh → `kageBunshin` aktif.
- [ ] Segel **Ram 未** (menara, ujung telunjuk bersentuhan, pergelangan berjauhan) → `kawarimi` aktif.
- [ ] Segel **Tiger 寅** (dua jari kedua tangan dirapatkan sejajar ke atas) → juga `kawarimi` (sejak pembaruan
      1 Des 2026 keduanya memicu Kawarimi; Katon kini cukup dua jari kanan).
- [ ] **Dua kepalan** berdekatan ditahan ±0,7 dtk → `chakra` aktif.
- [ ] **Kedua telapak saling berhadapan** → `odama` aktif; Rasenshuriken/Chidori tidak muncul bersamaan.
- [ ] Dengan Rasenshuriken aktif ≥ 1 dtk: **dorong cepat ke kamera** dan **kibas cepat** masing-masing memicu `throw`;
      lambaian tangan biasa tidak memicu.
- [ ] Sensitivitas **Santai** terasa lebih cepat, **Ketat** lebih lambat tetapi lebih jarang salah deteksi.
- [ ] Gestur yang salah deteksi: tekan **rec 5s** di panel debug sambil melakukan gestur itu, lalu kirim file JSON yang
      terunduh (atau simpan di `tests/fixtures/real/`, lihat README di folder itu) agar bisa dijadikan tes regresi.

## 4. Empat jutsu asli (M3)

Lakukan dengan kamera depan, cermin aktif, pencahayaan normal. Ulangi sekali di ruangan redup dan sekali dengan jarak
±2 m dari kamera.

- [ ] **Rasenshuriken** — buka telapak **kanan** ke kamera: partikel berkumpul, bola Rasengan terbentuk, empat bilah angin
      mengembang dalam ±0,8 dtk, lalu cincin + judul 風遁・螺旋手裏剣. Miringkan/putar telapak: bidang bilah ikut miring.
      Efek tetap menempel di telapak saat tangan digerakkan cepat. Suara dengung terdengar.
- [ ] **Chidori** — buka telapak **kiri**: petir bercabang yang terus berkedip, bola cahaya di telapak, cahaya biru di
      sekitar tangan, suara derak + kicauan.
- [ ] **Satu jutsu dalam satu waktu:** telapak kanan (Rasenshuriken) lalu buka juga telapak kiri dengan menghadap ke
      samping → Chidori **tidak** muncul sampai tangan kanan diturunkan. (Kedua telapak menghadap kamera = Shinra Tensei.)
- [ ] **Kage Bunshin** — segel silang: dua kepulan asap di kiri-kanan, dua klon muncul (bergerak sedikit tertunda
      dari kamu). Lepaskan segel sebelum 2,5 dtk → klon hilang jadi asap.
- [ ] Klon tidak menutupi tubuhmu sendiri (kamu selalu di depan klon); tepi klon cukup rapi di latar polos.
- [ ] **Kawarimi** — segel Ram: asap besar, kamu menghilang dan diganti balok kayu yang jatuh memantul; latar di
      belakangmu terlihat wajar (bergerak sedikit sebelum jutsu membantu plate mempelajari latar). Muncul kembali setelah
      5 dtk (atau durasi di pengaturan) dengan asap.
- [ ] Setelah Kawarimi selesai, tidak ada bekas siluet/kotak yang tertinggal.
- [ ] Judul jutsu tampil dengan efek tinta dalam bahasa yang dipilih; matikan "Tampilkan nama jutsu" → judul tidak muncul.
- [ ] Matikan suara di top bar → semua suara berhenti; nyalakan lagi → kembali.

## 5. Jutsu baru I (M4)

- [ ] **Lempar** — bentuk Rasenshuriken (tunggu bilah terbuka penuh), lalu **dorong telapak cepat ke kamera**: proyektil
      membesar ke tengah layar lalu meledak (kubah angin, garis radial, layar bergetar, HP bergetar jika didukung).
      Ulangi dengan **kibasan cepat** ke samping. Kibasan pelan / tangan bergerak biasa **tidak** melempar.
- [ ] Setelah lemparan, Rasenshuriken tidak langsung muncul lagi (±1,5 dtk).
- [ ] Dengan "Kurangi kilatan" aktif, ledakan tidak berkedip terang (hanya fade lembut) dan getaran layar kecil.
- [ ] **Chidori Eisō** — tunjuk dengan telunjuk kiri: tombak petir lurus dari ujung jari mengikuti arah jari, berhenti di tepi
      layar; tekuk jari lain dengan rapat agar tidak terbaca sebagai telapak terbuka.
- [ ] **Ōdama** — hadapkan kedua telapak seperti memegang bola: bola besar muncul di antaranya, membesar/mengecil saat tangan
      dijauhkan/didekatkan; menghadap kamera lagi → bola memudar (Rasenshuriken/Chidori boleh muncul setelahnya).
- [ ] **Tajū** — tahan segel silang > 2,5 dtk: klon bertambah bergelombang (HP: maks 2–4, desktop Tinggi: 8), judul
      多重影分身の術 muncul. Lepas segel: klon tetap ada ±12 dtk (atur di Pengaturan), lalu hilang satu per satu.

## 6. Jutsu baru II (M5)

- [ ] **Katon** — angkat **dua jari tangan kanan** (telunjuk + tengah) ±0,5 dtk → bara di mulut + "Buka mulutmu!".
      Buka mulut lebar → bola api keluar **dari mulut** (ikut bergerak saat kepala bergerak) dan membesar; tutup mulut → api
      berhenti. Turunkan tangan sebelum membuka mulut → Katon batal tanpa api.
- [ ] Untuk menyembur lagi, mulut harus ditutup dulu (tidak ada api beruntun selama mulut terus terbuka).
- [ ] Tutupi wajah (atau menjauh dari kamera) saat charged → api **tidak** keluar dari tangan; petunjuk "Wajah tidak terlihat —
      hadapkan wajahmu ke kamera" muncul. Tampilkan wajah lagi + buka mulut → api dari mulut.
- [ ] (Opsional) Blokir `face_landmarker.task` di DevTools → Network → lakukan Katon → toast "Model wajah tidak tersedia" dan api
      keluar dari ujung jari setelah ±1,5 dtk (satu-satunya kasus api tidak dari mulut).
- [ ] **Chakra Mode** — dua kepalan berdekatan ±0,7 dtk: gelombang emas, aura api emas mengikuti tepi tubuh saat bergerak, bara
      naik. Rasenshuriken/Chidori terlihat lebih besar dengan percikan emas. Dua kepalan lagi → mode berakhir.
- [ ] **Kombo** — Tajū (tahan silang > 2,5 dtk), lepas, lalu buka telapak kanan: klon ikut memegang Rasenshuriken (tertunda).
      Coba juga Chidori/Eisō/Ōdama.

## 7. Fitur pendukung (M6)

- [ ] **Tutorial** muncul pada pemakaian pertama: telapak kanan → telapak kiri → segel silang → tombol "Buka Gulungan".
      Setiap langkah maju sendiri saat jutsu terpicu. Reload → tutorial tidak muncul lagi. (Reset di Pengaturan
      memunculkannya kembali.)
- [ ] **Action bar** bawah (Gulungan, Ujian, Foto, Rekam) hilang setelah 4 dtk tanpa sentuhan, muncul lagi saat layar
      disentuh / mouse digerakkan. Tidak menutupi tangan saat melakukan jutsu di HP potret.
- [ ] **Gulungan** — lakukan satu jutsu 3× → toast "Dikuasai: …", status di Gulungan berubah "Dikuasai ✓", jumlah
      pemakaian bertambah. Progres "x/10" naik.
- [ ] **Ujian Chūnin** — mulai ujian, lakukan 5 jutsu yang diminta. Jutsu yang salah tidak dihitung; suara sukses tiap
      langkah; hasil berisi waktu, peringkat (S/A/B/C) dan rekor. Reload → rekor tetap tersimpan.
- [ ] **Foto** — desktop: file `ninjutsu-YYYYMMDD-HHMMSS.png` terunduh, berisi efek + watermark `忍術 · ninjutsu`
      di pojok kanan bawah. **HP**: share sheet muncul (simpan ke galeri / kirim); jika batal, tidak ada toast.
- [ ] **Rekam** — tekan Rekam, lakukan beberapa jutsu, tekan Stop: video terunduh (desktop) / share sheet (HP), **ada
      suaranya**, gerakan mulus. Biarkan merekam > 30 dtk → berhenti sendiri dengan toast "Rekaman berhenti di 30 detik".
- [ ] Putar HP (potret ↔ landscape) saat merekam → rekaman tetap berjalan dan file tetap bisa diputar.
- [ ] iPhone Safari: tombol Rekam mungkin tidak muncul (MediaRecorder/mp4 tergantung versi iOS) — catat versinya.
- [ ] **Getaran** (Android Chrome): HP bergetar saat lempar, Kawarimi, Chakra Mode, dan api Katon; matikan "Getaran" di
      Pengaturan → tidak bergetar lagi.
- [ ] Tambahkan ke layar utama (Chrome Android: menu ⋮ → *Add to Home screen*; Safari: Share → *Add to Home Screen*):
      ikon 忍 tampil, aplikasi terbuka layar penuh dengan latar gelap.

## 8. Performa, aksesibilitas, dan rilis (M7)

- [ ] **Performa di HP** — buka `?debug=1`, kualitas Otomatis, lakukan Tajū + kombo + Chakra Mode: catat `render fps`,
      `frame ms`, `hand ms`, `seg ms`, dan tier yang dipilih otomatis. Tier boleh turun sekali (mis. Sedang → Rendah) tetapi
      tidak boleh bolak-balik.
- [ ] Bandingkan dengan hasil profil desktop di `PROGRESS.md` (bagian M7) atau jalankan `npm run profile` di laptopmu.
- [ ] **Keyboard saja** (desktop): Tab melewati semua tombol dengan cincin fokus biru yang terlihat; Enter/Spasi membuka
      panel; Esc menutup; fokus kembali ke tombol pembuka; fokus tidak keluar dari panel yang terbuka.
- [ ] **Pembaca layar** (opsional: NVDA di Windows / VoiceOver di iPhone): tombol ikon terbaca dengan nama ("Bantuan",
      "Suara", "Pengaturan"), toast diumumkan, judul panel terbaca.
- [ ] **Kurangi kilatan** aktif: lempar Rasenshuriken dan Chakra Mode hanya memberi fade lembut, cahaya Chidori berdenyut
      pelan (tidak berkedip cepat), getaran layar kecil. Dengan pengaturan sistem "kurangi gerakan" aktif, opsi ini sudah
      menyala sejak awal.
- [ ] Di depan dinding putih / jendela terang: teks chip HUD, kartu ujian, tutorial, dan toast tetap mudah dibaca.

## 9. Setelah deploy ke Vercel

- [ ] Buka URL `https://<proyek>.vercel.app` di laptop dan HP: kamera berjalan (HTTPS otomatis).
- [ ] DevTools → Network: `/models/*.task`, `/mediapipe/wasm/*` dan `/assets/*` punya header
      `Cache-Control: public, max-age=31536000, immutable`; reload kedua kali memuat model dari cache (cepat).
- [ ] Tidak ada request ke domain lain selain domain situs (semua aset di-host sendiri).
- [ ] Bagikan tautan di chat (WhatsApp/Telegram/Discord): pratinjau menampilkan gambar `og-image.png` dengan judul 忍術.
- [ ] Tambahkan ke layar utama HP: ikon dan nama "Ninjutsu" benar.

## Melaporkan gestur yang salah deteksi

1. Buka `?debug=1` (atau ketuk logo 忍 lima kali).
2. Lakukan gestur yang bermasalah, lalu tekan **rec 5s** di panel debug dan ulangi gesturnya selama 5 detik.
3. File `ninjutsu-landmarks-*.json` terunduh. Simpan di `tests/fixtures/real/` (lihat README di folder itu) dengan nama
   yang menjelaskan isinya, misalnya `ram-terbaca-tiger.json`, beserta catatan pose yang seharusnya.
4. `npm test` otomatis memutar semua fixture di folder itu, sehingga perbaikan bisa dibuktikan dengan tes.

## 10. Pembaruan setelah uji kamera asli (1 Des 2026)

- [ ] **Rasengan di atas telapak** — telapak kanan menghadap kamera: bola di tengah telapak (bukan di pangkal jari).
      Telapak menghadap **ke atas**: bola melayang di atas telapak. Telapak menghadap ke samping: bola di depan telapak.
- [ ] **Jutsu bertahan selama segel ditahan** — tahan telapak kiri (Chidori) 10 dtk sambil sedikit menekuk jari, memiringkan,
      dan menggerakkan tangan: petir tidak hilang-muncul. Tangan keluar bingkai sesaat (< 0,2 dtk) tidak membuat efek berkedip.
- [ ] **Satu jutsu dalam satu waktu** — selama Chidori aktif, buka telapak kanan: Rasenshuriken tidak muncul. Turunkan tangan
      kiri → setelah Chidori pudar, Rasenshuriken muncul. Setelah melepas segel dua tangan, tidak ada Rasengan/Chidori "nyasar"
      saat tangan turun.
- [ ] Mode Chakra / klon yang bertahan / Sharingan + satu jutsu tangan tetap bisa (Rasengan emas, kombo klon, Chidori bermata
      Sharingan). Segel dua tangan baru (mis. silang) mengakhiri mode itu.
- [ ] **Sharingan** — pejamkan kedua mata ±1 dtk lalu buka: iris berubah merah dengan tiga tomoe yang berputar, menempel di
      mata saat kepala bergerak, cincin merah + judul 写輪眼. Pejamkan ≥ 2 dtk → **Mangekyō** (pola baling-baling). Berkedip biasa
      **tidak** memicu. Catat jika menunduk ke keyboard ±1 dtk lalu menatap layar ikut memicu (kemungkinan salah deteksi).
- [ ] **Shinra Tensei** — (diganti di §11: telapak sejajar bahu, lalu dorong ke depan.)
- [ ] **Kamui** — tunjuk dengan telunjuk kanan: pusaran ungu terbuka di ujung jari, gambar di sekitarnya terpelintir dan
      tersedot; turunkan jari → pusaran menutup. Menunjuk sekilas (< 0,3 dtk) tidak memicu.
- [ ] Top bar di depan dinding terang: tombol ID/EN dan ikon tetap terbaca jelas.

## 11. Pembaruan kedua (1 Des 2026): kanan/kiri, Shinra, Kage Bunshin, Ōdama, Tajū, jutsu baru

Buka panel debug (`?debug=1` atau ketuk logo 5 kali): baris **identity** menunjukkan setiap tangan yang dilacak
(`r3.2` = kanan dengan keyakinan 3,2; `l-5.0` = kiri) dan chip HUD menunjukkan "Kanan/Kiri".

- [ ] **Kanan/kiri tidak tertukar** — angkat tangan **kanan** di samping wajah: chip "Kanan" langsung menyala dan tetap
      "Kanan" selama 30 dtk sambil tangan digerakkan, dibuka-tutup, dan diputar. Ulangi dengan tangan kiri. Tidak boleh ada
      kedipan ke sisi lain, termasuk di frame-frame pertama saat tangan baru muncul.
- [ ] Angkat tangan kanan, turunkan, lalu angkat tangan **kiri** di tempat yang sama dengan cepat → terbaca "Kiri".
- [ ] Silangkan kedua tangan untuk Kage Bunshin, lalu lepas: sisi tetap benar sebelum, selama, dan sesudah segel.
- [ ] Kamera belakang (mode cermin OFF): orang yang difoto mengangkat tangan kanannya → terbaca "Kanan".
- [ ] Wajah tidak terlihat (mis. kamera menghadap dada): sisi tetap ditentukan dari posisi badan (mask) — catat jika salah.
- [ ] **Tutorial** — langkah 1 (telapak kanan) maju dengan tangan kanan, langkah 2 (telapak kiri) maju dengan tangan kiri
      setelah tangan kanan diturunkan, langkah 3 dengan segel silang.
- [ ] **Shinra Tensei** — tunjukkan kedua telapak terbuka ke kamera sejajar bahu: muncul "Dorong ke depan!"; dorong kedua
      tangan ke arah kamera → mata berubah Rinnegan (ungu, cincin) dan gelombang kejut keluar. Menahan telapak tanpa mendorong
      tidak memicu. Rasengan/Chidori tidak muncul saat kedua telapak terbuka.
- [ ] **Kage Bunshin** — segel silang (+ atau ×) terpicu dalam ±0,2 dtk, juga saat jari saling menutupi; tahan 2,5 dtk →
      Tajū tanpa putus.
- [ ] **Tajū** — setelah judul 多重影分身の術 muncul, klon langsung bertambah (Rendah 4, Sedang 6, Tinggi 8) walau segel
      dilepas.
- [ ] **Ōdama** — angkat kedua tangan bersamaan dengan telapak saling berhadapan (miring ke samping): Ōdama muncul tanpa
      Rasengan/Chidori lebih dulu. Coba juga dengan telapak agak menghadap kamera (±45°): yang muncul Ōdama atau "Dorong ke
      depan!" (Shinra), bukan Rasengan/Chidori.
- [ ] **Amaterasu** — Mangekyō dulu (pejamkan mata 2 dtk lalu buka), lalu kedipkan **satu** mata ±0,5 dtk → api hitam di bawah
      layar 6 dtk. Kedipan biasa (dua mata) tidak memicu. Catat jika mengedip satu mata sulit terbaca (nilai blinkL/blinkR).
- [ ] **Susanoo** — Mangekyō dulu, lalu dua kepalan berdekatan → aura ungu + tulang rusuk; tanpa Mangekyō dua kepalan tetap
      Mode Chakra. Dua kepalan lagi mengakhiri Susanoo.
- [ ] **Kirin** — Chidori (telapak kiri), lalu angkat tangan kiri ke atas kepala (di atas mata) dan tahan ±0,4 dtk → awan badai,
      petir raksasa dari langit ke tanah, getar, guntur. Chidori biasa setinggi bahu tidak memicu.
- [ ] **Hachimon Tonkō** — acungkan jempol (tangan mana pun) ±0,5 dtk → aura hijau, kulit memerah, uap. Kepalan biasa dan
      jempol ke samping tidak memicu; dua kepalan berdekatan tetap Mode Chakra.
