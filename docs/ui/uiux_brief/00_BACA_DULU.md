> **Versi di repo:** teks saja. Screenshot (`lampiran/screenshot/`) ada di zip yang dikirim ke desainer; untuk membuat
> ulang, jalankan `make demo` lalu `make screenshots`. Status per Blok 17: lihat catatan di `10_TARGET_BLOK_15_17.md`.

# REGAIN: Brief UI/UX (untuk desainer)

> **Untuk:** Cleo (UI/UX), yang mendesain ulang REGAIN dari nol.
> **Dari:** tim REGAIN (Galih, dkk.) · **Tanggal:** 6 Desember 2026 · **Versi build yang dirujuk:** commit `4371a6f` (Blok 14)

Paket ini menjelaskan **semua halaman dan fitur REGAIN dari ujung ke ujung**, termasuk yang belum dibangun:
- apa isi tiap halaman;
- siapa yang melihatnya;
- **apa yang terjadi ketika setiap tombol diklik** dan ke halaman mana pengguna diarahkan;
- semua keadaan halaman: memuat, kosong, error, offline.

Tujuannya: desain kamu langsung cocok dengan aplikasi yang sedang dibangun, sampai blok terakhir (Blok 17).

Dokumen *design.md* (gaya visual, komponen, warna) kamu buat sendiri. Paket ini memberi **konteks, sistem, alur, dan
spesifikasi isi** sebagai dasarnya.

---

## Status pembangunan (penting dibaca)
Aplikasi dibangun bertahap dalam 17 blok. **Blok 00–14 sudah selesai** dan berjalan. Yang belum:

| Blok | Isi | Dampak untuk desain |
|---|---|---|
| **15** | Keselamatan dan privasi: | **Halaman dan alur baru** yang perlu kamu desain (lihat `10_TARGET_BLOK_15_17.md`) |
| | • panduan BE-FAST bergambar | |
| | • cek mandiri BE-FAST | |
| | • cek keluhan sebelum/sesudah latihan yang bisa menghentikan sesi | |
| | • gerbang latihan berdiri | |
| | • pusat persetujuan (consent) | |
| | • batas waktu sesi | |
| **16** | Pengerasan end-to-end dan QA perangkat | Hampir tidak ada halaman baru. Semua **keadaan error dan pemulihan** harus punya desain |
| **17** | Mode demo, handoff UI/UX, materi lomba | Penanda **mode demo** dan jalur presenter. `docs/ui/HANDOFF.md` akan memakai hasil desainmu |

Di setiap dokumen, status ditandai begini:
- ✅ **Ada**: sudah berjalan di build sekarang (ada screenshot di `lampiran/screenshot/`).
- 🔁 **Berubah**: sudah ada, tetapi akan ditambah atau diubah di Blok 15–17.
- 🆕 **Target**: belum ada; akan dibangun di Blok 15–17. Desainnya sangat ditunggu.

---

## Isi paket

| File | Isi |
|---|---|
| `01_KONTEKS_PRODUK.md` | Apa itu REGAIN, masalah, pengguna (persona), prinsip, modul, gaya bahasa |
| `02_SISTEM.md` | **System.md:** peran dan hak akses, kerangka aplikasi (top bar, navigasi, banner), peta situs, daftar semua URL, keadaan global |
| `03_ALUR_PENGGUNA.md` | **Alur ujung ke ujung** (diagram + langkah): pasien baru, latihan harian, keluarga, terapis, darurat, offline, dll. |
| `04_HALAMAN_UMUM_DAN_AKUN.md` | Selamat datang, Masuk, Daftar, Onboarding 7 langkah, Pengaturan, Bantuan, Darurat, Tautkan kode, 404, Galeri |
| `05_HALAMAN_PASIEN_INTI.md` | Beranda pasien (semua kartu), Progres |
| `06_LAYAR_KAMERA_DAN_LATIHAN.md` | Latihan gerak (setup → layar kamera layar penuh → hasil): pola yang dipakai semua modul kamera |
| `07_MODUL_LATIHAN.md` | Permainan, Wajah, Bicara, Latihan otak, Terapi cermin, Lihat–bayangkan–lakukan, Kegiatan sehari-hari, Tes fungsi, Ponsel sebagai sensor, Sensor otot |
| `08_ALAT_BANTU_DAN_PELATIH.md` | Papan komunikasi, Tangan lemah, Jurnal, Menelan & berjalan, Tanya pelatih (AI) |
| `09_KELUARGA_DAN_TERAPIS.md` | Daftar pasien (triase), Halaman pasien (semua kartu per peran), Detail sesi, Tinjau gerakan, Sesi kalibrasi, Penyusun program |
| `10_TARGET_BLOK_15_17.md` | Halaman dan alur yang **belum ada**, wajib didesain |
| `11_KOMPONEN_DAN_STATE.md` | Inventaris komponen, anatomi layar kamera, grafik, banner, dialog, semua keadaan |
| `12_AKSESIBILITAS_TOKEN_RESPONSIF.md` | **Batas yang tidak boleh dilanggar** (ukuran, kontras, sentuh, tema, bahasa), token sekarang, breakpoint |
| `13_KONTEN_DAN_GAYA_BAHASA.md` | Aturan menulis teks UI, kata yang dilarang, cara memakai file teks |
| `lampiran/teks_ui_id_en.csv` | **Semua 1.504 teks UI** (Bahasa Indonesia + English) dengan kuncinya. Teks final, pakai langsung di desain |
| `lampiran/token_desain_saat_ini.json` | Warna, tipografi, jarak, radius yang berlaku sekarang (titik awal, boleh diganti) |
| `lampiran/screenshot/` | 39 screenshot kondisi **sekarang** (bukan desain akhir!) per peran, HP 390 px dan desktop, terang/gelap/kontras tinggi |

---

## Apa yang boleh diubah, apa yang tidak

| Bebas diubah (wilayahmu) | Harus tetap |
|---|---|
| Warna, tipografi, ikon, ilustrasi, gaya kartu, tata letak, motion, nada visual | **Batas aksesibilitas** di `12_…`: teks ≥ 18 px, target sentuh ≥ 56 px, kontras WCAG AA di 3 tema, tanpa makna yang hanya lewat warna |
| Urutan kartu di Beranda, pengelompokan menu | **Satu aksi utama yang jelas per layar**; tombol **Darurat** terlihat di setiap layar |
| Nama tampilan tombol (selama makna sama, dan kedua bahasa diubah) | Logika alur: siapa melihat apa, urutan langkah keselamatan, persetujuan yang **tidak pernah tercentang otomatis** |
| Bentuk grafik, kalender, pencapaian | Angka yang ditampilkan dan artinya; label **"bukan diagnosis"** |
| Ilustrasi panduan (letak kamera, BE-FAST, dll.) | Layar latihan kamera **layar penuh** dengan kontrol besar di atas video |

**Cara kerja tim:** semua warna, ukuran, dan jarak disimpan di *design token* (`packages/ui-tokens`). Kamu cukup
menyerahkan token baru dan komponen visual; logika tidak perlu disentuh. Lihat `12_…` bagian "Serah terima".

---

## Cara mencoba aplikasinya
- **Lokal di laptop Galih:** `https://localhost/` (setelah `make up`).
- **Akun demo** (kata sandi semua: `regain-demo-2026`):

  | Peran | Email |
  |---|---|
  | Pasien | `budi@demo.example.com`, `wati@demo.example.com` |
  | Keluarga | `keluarga@demo.example.com` |
  | Terapis | `terapis@demo.example.com` |

- **Mencoba tanpa akun:** dari halaman Selamat datang → "Coba latihan tanpa akun".
- Data demo adalah data sintetis, dan selalu diberi label begitu.
