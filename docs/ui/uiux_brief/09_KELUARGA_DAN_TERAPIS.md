# 09: Keluarga dan terapis

Keluarga dan terapis memakai **halaman yang sama**; terapis melihat bagian tambahan (ditandai **[T]**).

| Peran | Perangkat dan gaya |
|---|---|
| Keluarga | Biasanya HP, butuh **ringkasan cepat** |
| Terapis | Biasanya desktop/tablet, butuh **kepadatan data** |

Desain sebaiknya responsif: satu kolom di HP, dua/tiga kolom di desktop.

## 9.1 Daftar pasien ("Pasien saya") ✅ `#/` (beranda keluarga/terapis)
- **Lead:**
  - keluarga: "Lihat latihan dan tanda bahaya orang terdekat Anda.";
  - terapis: "Pasien yang menautkan Anda dengan kode undangan."
- **Banner terapis belum terverifikasi:** "Akun terapis Anda belum diverifikasi admin. Sementara hanya bisa melihat."
- **Aksi:** **[Masukkan kode undangan]** → `#/tautkan`.
- **Kartu per pasien** (urut paling mendesak dulu):
  - nama (tautan → `#/pasien/:id`);
  - **lencana triase** (warna + ikon + teks):

    | Lencana | Arti |
    |---|---|
    | **Perlu perhatian** | Merah |
    | **Pantau** | Kuning |
    | **Baik** | Hijau |

  - alasan triase: "tanda bahaya terbuka", "nyeri tinggi", "lama tidak berlatih", "belum pernah berlatih", "jarang
    berlatih minggu ini", "gerakan turun";
  - "Latihan terakhir 2 hari lalu" / "Belum ada latihan";
  - "2 tanda perlu dilihat".
- **Keadaan:**
  - memuat;
  - error + [Coba lagi];
  - **kosong:** "Belum ada pasien · Minta pasien membuat kode undangan di REGAIN, lalu masukkan kodenya di sini." +
    tombol tautkan.
- **Screenshot:** `60-keluarga-daftar-pasien.png`, `70-terapis-daftar-pasien.png`.

## 9.2 Halaman pasien ✅ `#/pasien/:id`
Kepala: nama pasien + sisi lemah + catatan "Data contoh (sintetis) untuk demo" bila data demo.

Bagian dari atas ke bawah (sekarang; urutan boleh disusun ulang, tetapi **peringatan harus paling atas**):

| # | Bagian | Isi | Interaksi |
|---|---|---|---|
| 1 | **Tanda yang perlu dilihat** | Daftar peringatan terbuka dengan ikon jenis, waktu, teks (lihat tabel 9.4) | **[Sudah saya lihat]** per peringatan → hilang dari daftar. Kosong: "Tidak ada tanda bahaya terbuka." |
| 2 | **Ringkasan minggu ini** | Paragraf bahasa sederhana dari pelatih (+ "Ditulis dengan bantuan AI" bila AI) | **[Tanya pelatih]** → `#/tanya?patient=…` |
| 3 | **Kepatuhan berlatih** | "Minggu ini berlatih 4 dari 5 hari yang direncanakan. Berturut-turut: 3 hari." + kalender 35 hari | — |
| 4 | **Tren per modul** | Kartu per modul (tangan, lengan, wajah, bicara, otak, cermin, …): angka minggu ini vs "minggu lalu n" + grafik batang bertumpuk per minggu, dengan [Tampilkan sebagai tabel] | — |
| 5 | **Minggu pertama dan minggu ini** | Tabel per latihan: gerakan, jangkauan (ROM) | — |
| 6 | **Tes fungsi mingguan** | Garis tren hasil tes balok/pasak ("Belum ada tes.") | — |
| 7 | **Jurnal** | Catatan terakhir pasien (suasana hati, lelah, nyeri, catatan) | — |
| 8 | **Sesi terakhir** | Daftar sesi: latihan, waktu, "8 gerakan lengkap" | Klik → `#/sesi/:id` |
| 9 | **[T] Program latihan (resep terapis)** | Lihat 9.3 | — |
| 10 | **[T] Penyesuaian latihan (14 hari)** | Log perubahan rencana adaptif: tanggal, latihan, keputusan, alasan, "aturan …" ("Belum ada penyesuaian.") | — |
| 11 | **[T] Model pribadi (dikalibrasi terapis)** | Lihat 9.5 | — |
| 12 | **[T] Pengingat untuk pasien** | Jenis (Latihan menelan / Berjalan (didampingi) / Latihan / Pakai tangan yang lemah / Isi jurnal) + Waktu + Pesan | [Tambah pengingat] · [Hapus] → "Pengingat tersimpan." |
| 13 | **[T] Catatan terapis** | Kolom "Catatan baru" + daftar catatan | [Simpan catatan]. Pasien melihatnya (hanya baca) di Progres |
| 14 | **Laporan dan ekspor** | "Laporan 4 minggu terakhir (PDF, dua bahasa) dan data mentah (CSV)." | [Buat laporan PDF] → "Membuat laporan…" → [PDF (Bahasa Indonesia)] [PDF (English)] · CSV: [sesi] [gerakan] [keluhan] |
| 15 | **Aturan pemberitahuan** | Hari tanpa latihan, penurunan %, jam tenang | Terapis/pasien: ubah + [Simpan aturan]; keluarga: hanya baca |

- **Keadaan:**
  - memuat;
  - tidak berhak/tidak ada → "Halaman tidak ditemukan";
  - error + coba lagi.
- **Screenshot:** `61-keluarga-halaman-pasien.png`, `71-terapis-halaman-pasien.png`.
- **Catatan desain:**
  - halaman ini sangat panjang untuk terapis. Pertimbangkan **tab/anchor** (Ringkasan · Program · Model pribadi ·
    Sesi · Laporan) di desktop, dan bagian lipat di HP;
  - laporan PDF juga perlu gaya (kop REGAIN, grafik, "bukan diagnosis").

## 9.3 [T] Editor program latihan ✅ (di halaman pasien)
- Kepala: "Program latihan (resep terapis) · Versi aktif: 3", atau "Belum ada program; pasien memakai latihan awal."
- **Baris per item:**
  - nama latihan/permainan/tugas;
  - Set, Gerakan, Level, Hari/minggu (kolom angka besar);
  - "Bantu gerakan" (lengan: Tidak/1,5×/2×);
  - "Pengingat postur" (sakelar + catatan presisi);
  - [Hapus].
- **[Tambah latihan]** → pilihan "Pilih latihan…". Daftar berisi **semua** jenis: latihan tangan/lengan, permainan,
  wajah, bicara, cermin, contoh gerakan, otak, sehari-hari, tes fungsi, sensor.
- "Catatan untuk pasien".
- **[Simpan sebagai versi baru]** → "Tersimpan sebagai versi 4."
  - Beranda pasien langsung memakai program ini.
  - Rencana adaptif menyesuaikan dosis **di bawah** batas resep.
- Terapis belum terverifikasi: hanya lihat.

## 9.4 Jenis peringatan (tampil di halaman pasien, daftar pasien, dan notifikasi)
| Jenis | Teks | Tingkat |
|---|---|---|
| Tanda bahaya | "Tanda bahaya dilaporkan. Jika gejala mendadak, segera telepon 119." | **Merah, segera** (abaikan jam tenang) |
| BE-FAST | "Pemeriksaan BE-FAST menunjukkan tanda stroke. Segera telepon 119." | **Merah** |
| Perubahan wajah | "Cek wajah menunjukkan perubahan besar dibanding biasanya. Jika baru terjadi, telepon 119." | **Merah** |
| Nyeri tinggi | "Nyeri tinggi dilaporkan setelah latihan." | Kuning |
| Tidak aktif | "Belum ada latihan beberapa hari terakhir." | Kuning |
| Penurunan | "Hasil latihan menurun dibanding minggu sebelumnya." | Kuning |
| Suasana hati rendah | "Suasana hati sedang rendah 3 hari berturut-turut. Ajak bicara dengan lembut…" | Kuning |

**Notifikasi push:**
- isinya umum ("REGAIN: ada hal yang perlu dilihat"), tanpa detail kesehatan;
- ketuk → halaman pasien.

## 9.5 [T] Model pribadi ✅ (kartu di halaman pasien) — **pembeda utama**
- **Intro:** "Anda memberi label pada beberapa gerakan pasien; aplikasi belajar dari label itu untuk pasien ini
  saja…"
- **Per latihan dan sisi:**
  - "Model v2: 14 gerakan berlabel · tepat 86% pada gerakannya sendiri · tanpa nilai 12%";
  - "Digabung dengan model populasi (bobot pribadi 70%)…";
  - **garis drift**: "Gerakan terbaru masih mirip gerakan kalibrasi." / "…berbeda, tampaknya ke arah lebih baik.
    Sebaiknya kalibrasi ulang" / "…tampaknya menurun…".
- **Tombol:**

  | Tombol | Hasil |
  |---|---|
  | [Latih model] / [Latih ulang] | "Melatih model…" (perlu ≥ 2 "Lengkap" + 2 lainnya) |
  | **[Sesi kalibrasi]** | `#/latihan?calibrate=1&patient=…` (lihat 06 §6.4) |
  | **[Tinjau gerakan (n)]** | `#/tinjau/:id` |

- **"Seberapa hati-hati model memberi nilai":** Biasa / Lebih hati-hati ("…lebih sering diam dan meminta tinjauan
  Anda, tetapi lebih jarang salah.").
- **[Kalibrasi latihan lain]** → pilih latihan.
- **Error:**
  - "Belum cukup label…";
  - "Model tidak dapat dilatih…";
  - "Label belum bisa disimpan: akun terapis perlu diverifikasi admin, dan pasien perlu mengizinkan…".
- Catatan "alat bantu latihan, bukan alat diagnosis".

## 9.6 [T] Tinjau gerakan ✅ `#/tinjau/:id`
- "Tinjau gerakan · Gerakan yang paling membuat model ragu ditampilkan lebih dulu."
- **Kartu per gerakan:**
  - latihan, waktu;
  - **alasan model**:
    - "Model ragu (55% kemungkinan lengkap), jadi tidak memberi nilai.", atau
    - "Gerakan ini jauh berbeda dari semua gerakan kalibrasi…";
  - "Paling mirip dengan gerakan berlabel: …";
  - "Paling berpengaruh: Rentang tekuk siku ↑, Pergeseran badan ↓".
  - **[Lihat gerakan]** → replay garis tangan/lengan gerakan itu saja ([Tutup]);
  - tombol label **[Lengkap] [Belum lengkap] [Kompensasi]**.
- **Bawah:** **[Latih ulang dengan n label baru]** → kembali ke halaman pasien dengan model versi baru.
- **Kosong:** "Tidak ada gerakan yang menunggu tinjauan."
- **Screenshot:** `73-terapis-tinjau-gerakan.png`.

## 9.7 Admin (🔁 minimal)
- Admin **tidak melihat data kesehatan**. Tugas: memverifikasi akun terapis (lewat API/skrip sekarang).
- 🔁 Bila waktu memungkinkan (Blok 16–17), halaman sederhana **"Verifikasi terapis"**:
  - daftar terapis menunggu: nama, kontak, tanggal daftar;
  - [Verifikasi] / [Tolak] dengan dialog konfirmasi.

  Desain opsional, prioritas rendah.
