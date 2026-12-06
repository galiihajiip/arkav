# 11: Komponen dan keadaan (state)

Semua halaman dibangun dari komponen di bawah ini (kode: `apps/web/src/components/ui.tsx`, `charts.tsx`). Kalau kamu
mendesain **setiap komponen dalam setiap keadaannya**, seluruh aplikasi otomatis ikut. Bisa dilihat langsung di
`#/galeri` (screenshot `99-galeri-komponen.png`).

Ikon sekarang: **Lucide** (garis, open source). Boleh diganti set lain asal konsisten dan **selalu disertai teks**.

## 11.1 Inventaris komponen
| Komponen | Dipakai untuk | Varian / properti | Keadaan yang wajib didesain |
|---|---|---|---|
| **Button** | Semua aksi | `primary` (satu per layar), `secondary`, `danger` (darurat/hapus), `ghost`; dengan/tanpa ikon; `block` (lebar penuh di HP) | normal, hover, **fokus (cincin jelas)**, ditekan, nonaktif (+ alasan di dekatnya), **sibuk** ("Tunggu…") |
| **LinkButton** | Navigasi berbentuk tombol | sama dengan Button | sama |
| **ChoiceGroup** | Satu pilihan (sisi, tema, level) | kartu besar 1–3 kolom, dengan judul + deskripsi | belum dipilih, terpilih (**tanda centang + teks, bukan warna saja**), fokus, nonaktif |
| **MultiChoice** | Banyak pilihan (kesulitan utama) | sama | sama + jumlah terpilih |
| **Toggle** | Sakelar (persetujuan, suara) | label + deskripsi | mati / nyala (teks "Nyala/Mati" atau ikon, bukan hanya posisi), fokus, sibuk |
| **TextField** | Input | label di atas, petunjuk, error di bawah | kosong, terisi, fokus, **error** (ikon + teks), nonaktif; tombol tampilkan kata sandi |
| **Card** | Kelompok isi | `plain`, `soft`; judul, isi, aksi | — |
| **Page** | Kerangka setiap halaman | judul, "Langkah n dari N", lead, aksi utama + kedua di bawah (sisi tangan kuat) | — |
| **Banner** | Pesan | `info`, `ok`, `warning`, `error`; judul, isi, aksi; ikon wajib | — |
| **Meter** | Kemajuan (gerakan, suara, kesamaan) | label + nilai teks | 0–100%, nilai teks selalu terlihat |
| **Stat** | Angka besar (hari, sesi, gerakan) | label, nilai, petunjuk | — |
| **Empty** | Daftar kosong | ikon, judul, isi + aksi | — |
| **Loading** | Memuat | teks wajib ("Menyiapkan kamera…") | animasi menghormati *reduced motion* |
| **ConfirmDialog** | Hapus akun, cabut akses, tarik persetujuan | judul, isi, [Ya…] / [Batal]; varian `danger` | fokus awal di [Batal] untuk aksi berbahaya |
| **BarChart** | Gerakan per minggu, tren modul, minggu pertama vs ini | kalimat ringkasan, nilai di batang, bertumpuk/berkelompok, [Tampilkan sebagai tabel] | kosong, satu nilai, banyak seri |
| **CalendarGrid** | Kalender 35 hari | tanda ✓ + warna, label per hari, legenda | hari ini, berlatih, tidak berlatih, masa depan |
| **Badge/lencana** | Keputusan rencana, triase, "AI", "Mode demo", "Dibantu 1,5×" | Mulai/Naik/Tetap/Lebih ringan/Istirahat; Baik/Pantau/Perlu perhatian | warna + **ikon/teks** |
| **TopBar** | Merek, bahasa, Bantuan, Darurat | HP (label di bawah ikon) / desktop | Darurat selalu merah dan terlihat |
| **Nav** | Navigasi utama | bawah (HP) / samping di sisi tangan kuat (≥ 768 px); item per peran | aktif (**bukan hanya warna**), fokus |
| **Kartu kode undangan** | Onboarding 5, Pengaturan | kode besar berjarak ("ABCD-EFGH"), masa berlaku, Salin/Bagikan | disalin |
| **Kartu rencana (plan item)** | Beranda | nama, lencana, dosis, alasan, [Mulai] / "Istirahat hari ini" | istirahat, segera hadir, offline |
| **Ubin AAC** | Papan komunikasi | gambar + kata; mendesak (garis merah) | diketuk/diucapkan, mode ubah (×) |
| **Skala emoji** | Jurnal, 🆕 skala nyeri wajah | 5 atau 6 wajah + teks | terpilih |
| **Lembar bawah / modal** 🆕 | Cek keluhan, ajakan istirahat | satu pertanyaan, tombol besar | — |

## 11.2 Anatomi layar kamera (komponen khusus, selalu gelap)
| Elemen | Aturan |
|---|---|
| Latar | Video penuh (`cover`), dicerminkan untuk pengguna |
| Kerangka (landmark) | Tangan hijau toska, lengan/badan kuning (token `stage.skeleton*`) |
| Siluet panduan | Garis putus-putus besar, tidak menutupi wajah |
| Baris instruksi | **Satu baris**, ≥ 24 px, di atas scrim gelap |
| Penghitung | Angka sangat besar "5/10" |
| Meter / cincin kemajuan | Meter horizontal atau cincin |
| Lencana | Kuning `stage.badgeBg` ("Mode demo", "Dibantu 1,5×", "Cermin", "Giliran Anda", "Lakukan") |
| Tombol | [Berhenti] besar; [Ganti kamera]; 🆕 [Darurat]. Semua ≥ 56 px, semi-transparan, posisi tetap |
| Lapisan status | Menyiapkan, dijeda, error kamera (dengan langkah per browser), hitung mundur |
| Lapisan label terapis | Bar bawah 4 tombol besar (kalibrasi) |

## 11.3 Keadaan global yang perlu desain
| Keadaan | Tampilan sekarang | Catatan |
|---|---|---|
| **Offline** | Banner atas "Tidak ada internet · Latihan tetap bisa dilakukan. Hasil disimpan di perangkat dan dikirim saat internet kembali." | Latihan tetap jalan |
| **Antrean kirim** | Banner "3 latihan menunggu dikirim · Tersimpan aman di perangkat ini…" + [Kirim sekarang]; tanpa persetujuan: penjelasan + ke Pengaturan → Privasi | — |
| **Versi baru** | Banner "Versi baru REGAIN tersedia · Perbarui sekarang atau nanti…" + [Perbarui] / [Nanti] | **Tidak pernah saat latihan** |
| **Memuat** | Teks + animasi kecil | Selalu ada teks |
| **Error API** | Banner merah dengan teks dari `errors.*` + [Coba lagi] | Kalimat: apa yang terjadi + apa yang harus dilakukan |
| **Kosong** | Komponen Empty + aksi | — |
| **Tidak berhak / 404** | "Halaman tidak ditemukan" + [Ke beranda] | — |
| **Tamu** | Catatan "hanya di perangkat" di hasil | — |
| **Akun offline** | "Server belum tersambung. Anda tetap bisa berlatih; data disimpan di perangkat." | — |
| **Data demo** | "Data contoh (sintetis) untuk demo." | 🆕 lencana global di Blok 17 |
| **Pemasangan PWA** | Kartu [Pasang] (Chrome/Edge) / petunjuk iPhone | — |
| **Izin** (kamera, mikrofon, notifikasi, sensor gerak) | Penjelasan sebelum meminta + langkah perbaikan bila ditolak | — |
| 🆕 **Error bagian halaman** | Kartu "Bagian ini belum bisa ditampilkan" | Blok 16 |

## 11.4 Pesan error (`errors.*`, contoh)
Format: **apa yang terjadi** + **apa yang harus dilakukan**, maksimal dua kalimat, dengan tombol yang melakukannya.

- Kolom wajib kosong.
- Email/nomor HP tidak valid.
- Kata sandi minimal 8 karakter.
- Akun sudah ada → [Masuk].
- Email atau kata sandi salah.
- Terlalu banyak percobaan, tunggu sebentar.
- Tidak tersambung ke internet / waktu habis → [Coba lagi].
- Server sedang bermasalah.
- Kode undangan salah/kedaluwarsa · untuk peran lain · sudah terhubung.
- Tidak berhak melihat data ini.

Daftar lengkap ada di `lampiran/teks_ui_id_en.csv` (grup `errors`).
