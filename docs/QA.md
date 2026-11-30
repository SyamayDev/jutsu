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
