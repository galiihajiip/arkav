# Lampiran wireframe dan alur (untuk proposal)

Wireframe low-fi untuk lampiran proposal. Sumber: alur nyata di prototipe. Untuk tiap layar, ambil screenshot dari
`make demo` lalu ubah menjadi wireframe (kotak abu-abu + label) di Figma, atau pakai screenshot asli bila panitia
mengizinkan. Detail setiap halaman dan apa yang terjadi saat diklik: brief UI/UX (`docs/ui/uiux_brief/`).

## A. Alur yang ditampilkan (urutan halaman lampiran)
1. **Pasien baru:** Selamat datang → Daftar (pilih peran) → Onboarding 7 langkah (sisi lemah, kesulitan, tampilan,
   **privasi tanpa centang otomatis**, ajak keluarga, cek kamera/mikrofon, siap) → Latihan pertama.
2. **Latihan harian:** Beranda (rencana hari ini: lencana Naik/Tetap/Lebih ringan + alasan) → **cek keluhan** (5
   pertanyaan) → persiapan → **kamera layar penuh** (panduan posisi, kalibrasi, hitungan, suara) → hasil + rasa nyeri.
3. **Modul lain:** Bicara (rekam kalimat bermakna → kata jelas/kurang jelas) · Wajah · Latihan otak · Terapi cermin ·
   Lihat–bayangkan–lakukan · Kegiatan sehari-hari (gelas).
4. **Keluarga:** daftar pasien (triase) → halaman pasien (peringatan, kalender, tren per modul, jurnal).
5. **Terapis:** triase → program latihan (versi) → **model pribadi: sesi kalibrasi dengan label** → tinjau gerakan →
   laporan PDF.
6. **Keselamatan:** Darurat (119 pertama, BE-FAST bergambar, catat jam gejala, kartu untuk petugas 119) · cek mandiri
   BE-FAST · pusat persetujuan.

## B. Daftar layar untuk lampiran (prioritas)
| # | Layar | Rute | Screenshot acuan |
|---|---|---|---|
| 1 | Selamat datang | `#/selamat-datang` | `docs/ui/screenshots/selamat-datang-360x780-light-largest.png` |
| 2 | Onboarding: privasi | `#/mulai` (langkah 4) | ambil dari `make demo` |
| 3 | Beranda pasien | `#/` | ambil dari `make demo` (langkah 1 presenter) |
| 4 | Cek keluhan | `#/latihan` (pertama kali hari ini) | ambil dari `make demo` |
| 5 | Kamera layar penuh | `#/latihan` → Mulai | ambil dari `make demo` (kamera contoh) |
| 6 | Hasil latihan | `#/latihan` (selesai) | ambil dari `make demo` |
| 7 | Bicara: hasil kalimat | `#/bicara` | ambil dari `make demo` |
| 8 | Keluarga: halaman pasien | `#/pasien/:id` | langkah 4 presenter |
| 9 | Terapis: triase | `#/` (terapis) | langkah 5 presenter |
| 10 | Terapis: model pribadi | `#/pasien/:id` | langkah 6 presenter |
| 11 | Darurat | `#/darurat` | `docs/ui/screenshots/darurat-360x780-light-largest.png` |
| 12 | Pusat persetujuan | `#/persetujuan` | ambil dari `make demo` |

Tips: tampilkan HP (390 px) untuk layar pasien dan laptop (1366 px) untuk layar terapis; satu kalimat keterangan di
bawah setiap layar menjelaskan **masalah yang dijawab** (M1/M2/M3).
