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
