# 10: Halaman dan fitur Blok 15–17

> **Pembaruan (Blok 17):** semua halaman 🆕 di file ini **sudah dibangun dan berjalan**: Darurat final, cek mandiri
> BE-FAST (`#/cek-befast`), cek keluhan sebelum/sesudah latihan, layar tanda bahaya (Darurat mode berhenti), checklist
> latihan berdiri, ajakan istirahat, pusat persetujuan (`#/persetujuan`), info darurat di Pengaturan, kartu error dan
> banner penyimpanan penuh, serta mode demo (`#/demo`). Belum dibangun: penilaian awal (10.8) dan halaman verifikasi
> terapis untuk admin (10.12). Lihat juga `docs/ui/SCREENS.md` dan `docs/ui/HANDOFF.md`.

File ini memuat **semua yang akan ada di web final** tetapi belum bisa kamu lihat di aplikasi yang sedang berjalan.
Sumbernya rencana blok (`prompts/BLOCK_15–17`), PRD, dan dokumen keselamatan. Desainlah semua halaman 🆕 di sini
**sejajar** dengan halaman yang sudah jadi, karena semuanya akan dibangun.

> Status: 🆕 halaman baru · 🔁 halaman yang ada, akan diubah. Teks dalam kutip adalah **usulan**; nanti disesuaikan
> dengan hasil tinjauan klinis. Strukturnya tetap.

---

## 10.1 🔁 Darurat versi final `#/darurat`
**Prinsip yang tidak boleh berubah:**
- bisa dibuka dari **setiap layar**, termasuk layar kamera penuh (ada tes otomatis);
- bekerja **tanpa internet**;
- **[Telepon 119]** adalah elemen pertama;
- **tidak pernah** ada teks yang menenangkan secara salah ("Anda baik-baik saja").

Susunan target:
1. **[Telepon 119]**, tombol merah raksasa.
2. 🆕 **[Telepon keluarga: {nama}]**, nomor pendamping dari profil. Bila belum diisi: tautan "Tambahkan nomor
   keluarga" → Pengaturan.
3. 🆕 **Panduan BE-FAST bergambar + suara.** Enam kartu, masing-masing:
   - huruf besar;
   - gambar/ilustrasi (wajah mencong, lengan turun, dst.);
   - satu kalimat;
   - tombol 🔊 untuk dibacakan.

   Pertimbangkan ilustrasi lansia Indonesia. Setiap kartu juga bisa dicentang "terlihat sekarang" seperti versi
   sekarang.
4. Bila ada yang dicentang: banner merah + 119 lagi + [Kabari keluarga dan terapis].
5. **T · Waktu:** pencatat jam gejala mulai (sudah ada).
6. 🆕 **Kartu "Yang perlu disampaikan ke petugas 119"**, mudah dibacakan/ditunjukkan:
   - nama pasien, usia, alamat (dari profil, bila ada);
   - **tanda yang terlihat** (dari centang);
   - **jam gejala mulai**;
   - riwayat stroke sebelumnya dan sisi yang lemah;
   - obat pengencer darah (bila diisi di profil).

   Tombol **[Bacakan]** / **[Tampilkan besar]** (layar penuh, teks raksasa untuk ditunjukkan ke petugas).
7. 🆕 **[Cek mandiri BE-FAST]** → 10.2 (aksi kedua, bukan utama; saat panik, utama tetap 119).
8. Catatan bukan alat medis.

## 10.2 🆕 Cek mandiri BE-FAST `#/cek-befast` (nama rute boleh berubah)
- **Untuk:**
  - pasien atau keluarga yang ragu ("apakah ini tanda stroke?");
  - lansia sehat (persona "cek mandiri"), boleh **tanpa akun**.
- **Masuk dari:** Darurat, Tanya pelatih (tautan BE-FAST), hasil cek wajah, Beranda (tautan kecil).

**Alur** (setiap langkah layar penuh, satu instruksi, suara):

| Langkah | Isi | Teknologi yang dipakai |
|---|---|---|
| 0 | "Bila gejala sudah jelas, **jangan cek, langsung telepon 119**" + [Telepon 119] di atas, [Mulai cek] di bawah | — |
| 1 · Wajah | "Tersenyum lebar ke kamera" (≈ 5 detik) | Cek wajah (Blok 10) |
| 2 · Lengan | "Angkat **kedua** lengan lurus ke depan, pejamkan mata, tahan 10 detik": hitung mundur besar, garis bantu bahu | Pose (Blok 09): apakah satu lengan turun |
| 3 · Bicara | "Ulangi kalimat ini: *'Langit cerah, saya minum teh hangat.'*" + [Rekam] | Bicara (Blok 11) |
| 4 · Pertanyaan | Ya/Tidak besar: pusing/hilang keseimbangan mendadak? penglihatan kabur/ganda mendadak? sakit kepala hebat mendadak? | — |

**Hasil:**
- **Ada temuan yang mengkhawatirkan** (atau jawaban Ya) → **layar eskalasi** (merah, sama seperti 10.4):
  - "Ada tanda yang perlu segera diperiksa. Telepon 119 sekarang.";
  - [Telepon 119] utama, [Telepon keluarga];
  - catat jam;
  - kirim tanda bahaya (bila persetujuan).
- **Tidak ada temuan:**
  - **tidak boleh** "Anda baik-baik saja";
  - teks seperti: "Cek ini tidak menemukan tanda yang jelas. Cek ini **tidak bisa memastikan** Anda tidak terkena
    stroke. Bila ada gejala mendadak, atau Anda ragu, telepon 119.";
  - tetap tampilkan [Telepon 119] (aksi kedua) + [Selesai].
- **Tidak bisa diukur** (cahaya, kamera ditolak, mikrofon) → "Langkah ini tidak bisa diperiksa sekarang." Langkah lain
  tetap jalan. **Tidak dihitung sebagai aman.**
- Setiap layar: [Berhenti cek] dan [Telepon 119] selalu terlihat.

## 10.3 🆕 Cek keluhan sebelum dan sesudah latihan (lembar/modal, bukan rute)
**Muncul:**
- **sebelum** setiap sesi latihan berbasis gerak: Latihan, Permainan, Cermin, Sehari-hari, Sensor, (wajah/bicara
  versi singkat);
- **sesudah** sesi, menggantikan "Bagaimana rasanya sekarang?".

**Isi** (satu pertanyaan per layar, tombol besar, bisa dijawab suara):
1. **Nyeri:** skala wajah 0–10 (6 wajah: 0, 2, 4, 6, 8, 10, bergaya Wong-Baker, ilustrasi sendiri) + angka.
2. **Lelah:** Segar / Sedikit / Lelah / Sangat lelah.
3. **Pusing** sekarang? Ya / Tidak.
4. **Nyeri dada atau sesak napas** sekarang? Ya / Tidak.
5. **Lemah, kebas, atau bicara pelo yang baru** (tidak ada kemarin)? Ya / Tidak.
6. Sesudah latihan saja: **Jatuh** selama latihan? Ya / Tidak.

**Hasil:**

| Jawaban | Yang terjadi |
|---|---|
| Nyeri dada/sesak, lemah baru, jatuh, pusing berat | **Sesi dihentikan** → layar eskalasi 10.4 |
| Nyeri ≥ 7 | Sesi tidak dimulai: "Istirahat dulu hari ini…" + saran hubungi tenaga kesehatan bila tidak membaik; peringatan nyeri tinggi ke keluarga/terapis |
| Lelah tinggi / nyeri sedang | "Kita buat lebih ringan hari ini" (dosis dikurangi) + [Lanjut lebih ringan] / [Istirahat saja] |
| Aman | Langsung ke persiapan/kamera |

- Ada **[Lewati]** untuk cek sebelum latihan bila sudah diisi hari ini (≤ 1×/hari).
- **Desain:** cepat (≤ 20 detik), satu tangan, tanpa mengetik.

## 10.4 🆕 Layar eskalasi tanda bahaya (dipakai bersama)
Dipicu oleh: cek keluhan (10.3), cek mandiri (10.2), hasil cek wajah "sangat berbeda", BE-FAST di Darurat, jatuh.

1. Merah penuh, ikon peringatan, **"Hentikan latihan. Ada tanda bahaya."**
2. **[Telepon 119]** (utama), **[Telepon keluarga]**.
3. BE-FAST ringkas + "catat jam gejala mulai" (otomatis terisi jam sekarang, bisa diubah).
4. Status: "Keluarga dan terapis sudah diberi tanda bahaya." / "Dikirim saat online" / tanpa persetujuan: "Telepon
   mereka langsung."
5. **[Saya sudah aman, kembali]**: aksi kecil, perlu konfirmasi. Sesi tidak bisa dilanjutkan hari itu.

## 10.5 🆕 Gerbang latihan berdiri dan tips anti jatuh
- Sudah ada: sakelar pendamping untuk *Berdiri dari duduk* dan kegiatan sehari-hari.
- **Target:** satu **komponen gerbang** yang sama untuk semua latihan berdiri/berisiko:
  - checklist bergambar: pendamping di sisi lemah · kursi kokoh tanpa roda · lantai kering · alas kaki tidak licin;
  - [Mulai] terkunci sampai dicentang;
  - lipatan "Tips mencegah jatuh".

## 10.6 🆕 Batas waktu sesi dan ajakan istirahat
- **Saat latihan:** setelah ±20 menit total hari ini (atau batas dari terapis), muncul lapisan lembut "Sudah 20
  menit. Istirahat dulu, minum air." dengan pilihan:
  - [Istirahat 2 menit] (hitung mundur besar);
  - [Selesai untuk hari ini];
  - [Lanjut sebentar] (hanya bila terapis mengizinkan).
- **Antar set:** istirahat otomatis bila terdeteksi gerakan melambat.

## 10.7 🆕 Pusat persetujuan `#/persetujuan` *(usulan)*, dibuka dari Pengaturan → Privasi
**Tujuan:** hak UU PDP (persetujuan eksplisit, tarik kapan saja, akses, hapus) dalam bahasa sederhana.

**Isi:**
1. Kalimat pembuka: "Video dan suara Anda **tidak pernah** meninggalkan perangkat ini kecuali Anda izinkan secara
   terpisah."
2. **Daftar persetujuan.** Setiap baris punya:
   - judul;
   - **satu kalimat apa artinya**;
   - **[Selengkapnya]** (apa dikirim, ke siapa, berapa lama);
   - sakelar besar;
   - tanggal diberikan.

   **Bawaan selalu MATI**, tidak pernah dicentang sebelumnya.

   | Persetujuan | Arti singkat |
   |---|---|
   | Pemrosesan data latihan di server | Angka hasil latihan disimpan agar tidak hilang dan bisa dilihat |
   | Berbagi dengan keluarga | Keluarga yang Anda tautkan melihat latihan dan menerima tanda bahaya |
   | Berbagi dengan terapis | Terapis yang Anda tautkan melihat detail dan mengatur program |
   | Unggah rekaman (terpisah) | Klip video/suara tertentu dikirim ke terapis; dihapus otomatis setelah n hari |
   | Pemrosesan dengan AI (ringkasan) | Ringkasan mingguan ditulis dengan bantuan AI; tanpa nama/kontak |
   | Penelitian | Data tanpa identitas boleh dipakai untuk penelitian |

3. **Menarik persetujuan** → dialog konfirmasi yang menjelaskan akibatnya ("Keluarga tidak akan melihat latihan
   baru").
4. **"Siapa yang bisa melihat data saya":**
   - daftar keluarga/terapis yang terhubung (nama, peran, sejak);
   - **[Cabut akses]** per orang (dialog konfirmasi);
   - **[Buat kode undangan]**.
5. 🆕 **Riwayat akses** (opsional): "Terapis Rina melihat data Anda, 3 Des 10.12" (dari log audit).
6. **Hak Anda:**
   - [Unduh data saya] (JSON/CSV);
   - [Hapus akun dan semua data] (dialog + kata sandi);
   - teks hak UU PDP dalam satu paragraf.
7. **Onboarding langkah 4** memakai komponen yang sama (versi ringkas: 3 persetujuan utama + "atur lebih rinci
   nanti").

## 10.8 🆕 Penilaian awal (PRD M0, opsional sebagai langkah onboarding 8) `#/mulai` atau `#/penilaian-awal`
- **"Kenali kemampuan Anda sekarang"**: satu item singkat per modul yang dipilih di langkah 2:
  - buka tangan;
  - angkat lengan;
  - cek wajah;
  - "aaa" panjang;
  - satu permainan ingatan.
- Setiap item: [Lewati] tersedia.
- **Hasil** "Titik awal Anda tersimpan": dipakai sebagai "minggu pertama" di Progres dan dikirim ke terapis.
  **Tanpa nilai, tanpa label "normal/abnormal".**

## 10.9 🆕 Profil pasien (bagian di Pengaturan)
Diperlukan untuk Darurat (10.1) dan kartu petugas 119:
- nama;
- tahun lahir;
- sisi lemah;
- tanggal stroke;
- **nomor telepon keluarga**;
- alamat (opsional);
- obat pengencer darah (Ya/Tidak/Tidak tahu);
- catatan untuk petugas.

Semua opsional selain nama, dengan penjelasan "dipakai hanya di halaman Darurat".

## 10.10 🔁 Penanganan error global (Blok 16)
- **Batas error per halaman:**
  - bila satu bagian rusak, tampil kartu "Bagian ini belum bisa ditampilkan. [Coba lagi] [Ke beranda]", bukan layar
    putih;
  - tombol Darurat tetap ada.
- **Jaringan lambat:** indikator "Koneksi lambat, sedang dicoba lagi…".
- **Penyimpanan penuh:** "Ruang penyimpanan perangkat penuh. Hasil latihan belum bisa disimpan. Hapus beberapa
  foto/video, lalu coba lagi."
- **Server mati di tengah sesi:** sesi tetap selesai, hasil masuk antrean kirim.

## 10.11 🆕 Mode demo / presenter (Blok 17)
- **Lencana "DEMO · data contoh"** di top bar saat mode demo aktif (data sintetis selalu diberi label).
- **Pengalih "Kamera contoh"** (video bawaan menggantikan kamera bila kamera/Wi-Fi tempat lomba gagal). Lencana "Mode
  demo" di layar kamera sudah ada.
- **Jalur presenter:** urutan layar untuk pitch < 3 menit:
  1. Beranda pasien;
  2. latihan tangan;
  3. hasil;
  4. halaman keluarga;
  5. terapis: kalibrasi;
  6. Darurat.

  Desainnya cukup memastikan layar-layar ini **paling dipoles** dan konsisten.

## 10.12 🆕 Admin: verifikasi terapis (opsional)
Lihat `09_…` §9.7.

## 10.13 Ringkasan rute final (gabungan)
| Rute | Status |
|---|---|
| Semua rute di `02_SISTEM.md` | ✅ |
| `#/darurat` (versi final) | 🔁 |
| `#/cek-befast` | 🆕 |
| `#/persetujuan` (pusat persetujuan; Pengaturan → Privasi menautkan ke sini) | 🆕 |
| Profil pasien (bagian Pengaturan) | 🆕 |
| Penilaian awal (onboarding langkah 8 / rute sendiri) | 🆕 |
| Cek keluhan, layar eskalasi, gerbang berdiri, ajakan istirahat | 🆕 (lembar/lapisan, bukan rute) |
| Verifikasi terapis (admin) | 🆕 opsional |
