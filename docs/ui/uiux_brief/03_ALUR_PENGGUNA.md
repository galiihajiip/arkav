# 03: Alur pengguna ujung ke ujung

Diagram memakai Mermaid (bisa dibuka di GitHub, Notion, atau mermaid.live). Di bawah setiap diagram ada langkah
tertulis dengan nama tombol yang **persis** dipakai di aplikasi.

---

## A1. Pasien baru: dari nol sampai latihan pertama (target < 2 menit)

```mermaid
flowchart TD
  W[Selamat datang] -->|Buat akun| R[Daftar]
  W -->|Masuk| L[Masuk]
  W -->|Coba latihan tanpa akun| EX0[Latihan sebagai tamu]
  R -->|pilih Pasien + isi + Buat akun| O1[Onboarding 1/7: Tentang Anda]
  O1 --> O2[2/7: Kesulitan utama] --> O3[3/7: Tampilan] --> O4[4/7: Privasi]
  O4 --> O5[5/7: Ajak keluarga] --> O6[6/7: Cek kamera & mikrofon] --> O7[7/7: Siap]
  O7 -->|Mulai latihan pertama| EX[Latihan: setup]
  O7 -->|Ke beranda| H[Beranda pasien]
  EX --> CAM[Layar kamera penuh] --> DONE[Hasil latihan] --> H
```

1. **Selamat datang** → **[Buat akun]**.
2. **Daftar:**
   - pilih peran **Pasien**;
   - isi nama, email/nomor HP, kata sandi;
   - **[Buat akun]**.
3. **Onboarding:** 7 langkah, satu pertanyaan per layar, **[Lanjut]** / **[Kembali]**. Setiap langkah langsung
   tersimpan.
   - Langkah 4 (Privasi): dua sakelar, **mati secara bawaan**.
   - Langkah 5: membuat kode undangan keluarga (boleh dilewati).
   - Langkah 6: cek kamera dan mikrofon.
4. **Langkah 7 Siap:**
   - **[Mulai latihan pertama]** → halaman Latihan (tangan);
   - atau **[Ke beranda]**.
5. **Latihan** → **[Mulai]**:
   1. layar kamera penuh;
   2. panduan posisi;
   3. kalibrasi 2 tahap (posisi awal, gerakan sejauh nyaman);
   4. hitungan repetisi;
   5. selesai otomatis saat target tercapai, atau **[Berhenti]**.
6. **Hasil latihan:**
   - ringkasan dalam kata-kata;
   - "Bagaimana rasanya sekarang?" (tidak nyeri / agak nyeri / nyeri sekali; "nyeri sekali" memunculkan saran
     istirahat dan peringatan);
   - **[Main game tangan]** atau **[Latihan lagi]**, **[Ke beranda]**.

## A2. Latihan harian pasien (lingkaran inti)

```mermaid
flowchart TD
  H[Beranda] --> PLAN{Rencana hari ini}
  PLAN -->|kartu latihan: Mulai| SETUP[Setup latihan<br/>dosis dari rencana]
  PLAN -->|kartu Istirahat hari ini| REST[Tidak ada tombol mulai<br/>alasan ditampilkan]
  SETUP -->|Mulai| STAGE[Kamera layar penuh<br/>pelatih suara]
  STAGE -->|target tercapai / Berhenti / 'berhenti'| RES[Hasil + rasa nyeri]
  STAGE -->|'lanjut'| H
  RES -->|Ke beranda| H
  H --> PROG[Progres: grafik, kalender, pencapaian]
  RES -.sinkron saat online.-> SRV[(Server)]
  SRV -.-> FAM[Keluarga melihat] & TH[Terapis melihat + menyesuaikan program]
  TH -.program baru.-> PLAN
```

- **Kartu latihan di "Latihan hari ini" menampilkan:**
  - nama latihan;
  - lencana keputusan: **Naik / Lebih ringan / Tetap / Mulai / Istirahat**;
  - dosis ("2 × 8 repetisi · level 2");
  - **alasan dalam satu kalimat**, misalnya "Naik ke 10 repetisi karena 3 hari berturut-turut 8 repetisi tercapai";
  - tombol **[Mulai]**.
- **Kemana [Mulai] membuka tergantung jenis latihan:**

  | Jenis latihan | Halaman |
  |---|---|
  | Gerak | `#/latihan` |
  | Permainan | `#/permainan` |
  | Bicara | `#/bicara` |
  | Wajah | `#/wajah` |
  | Cermin | `#/cermin` |
  | Contoh gerakan | `#/amati` |
  | Otak | `#/otak` |
  | Sehari-hari | `#/sehari-hari` |
  | Tes fungsi | `#/tes-fungsi` |
  | Sensor | `#/sensor` |

- **Hari "Istirahat"** (nyeri ≥ 7 atau tanda bahaya): kartu menulis "Istirahat hari ini" dan alasannya, **tanpa tombol
  Mulai**.

## A3. Keluarga: menautkan dan memantau

```mermaid
flowchart TD
  P[Pasien: Pengaturan → Keluarga → Buat kode] -->|kode 8 huruf, berlaku terbatas| K[(Kode)]
  R[Keluarga: Daftar sebagai Keluarga] --> T[Tautkan kode]
  K --> T
  T -->|Tautkan| LIST[Daftar pasien]
  LIST -->|nama pasien| PD[Halaman pasien]
  PD --> A[Tanda yang perlu dilihat → Sudah saya lihat]
  PD --> S[Sesi → Detail sesi]
  PD --> Q[Tanya pelatih untuk pasien ini]
```

1. Pasien membuat kode di **Onboarding langkah 5** atau **Pengaturan → Keluarga → [Buat kode untuk keluarga]**, lalu
   **[Salin]** atau **[Bagikan]**.
2. Keluarga mendaftar dengan peran **Keluarga** → otomatis ke **Tautkan kode** → isi kode → **[Tautkan]**.
3. **Daftar pasien:** nama, status triase ("Baik / Pantau / Perlu perhatian" + alasan), terakhir berlatih, jumlah
   peringatan terbuka → klik nama.
4. **Halaman pasien (keluarga):**
   - peringatan;
   - ringkasan minggu ini;
   - kepatuhan dan kalender;
   - tren per modul;
   - minggu pertama vs minggu ini;
   - jurnal;
   - sesi terakhir;
   - laporan dan ekspor;
   - aturan pemberitahuan (hanya baca).

## A4. Terapis: meresepkan, mengkalibrasi, meninjau

```mermaid
flowchart TD
  TL[Daftar pasien<br/>urut triase] --> PD[Halaman pasien]
  PD --> PE[Program latihan: tambah/ubah → Simpan sebagai versi baru]
  PE -.-> PH[Beranda pasien: rencana baru]
  PD --> CAL[Model pribadi → Sesi kalibrasi]
  CAL --> CST[Kamera di perangkat terapis<br/>label tiap gerakan]
  CST --> CR[Hasil: label sisa → Simpan dan latih model]
  CR --> PD
  PD --> RV[Tinjau gerakan → label → Latih ulang]
  PD --> SD[Sesi → Detail sesi: replay, tabel, label]
  PD --> EXP[Laporan: Buat PDF → unduh ID/EN · CSV]
  PD --> NOTE[Catatan terapis]
  PD --> REM[Pengingat menelan/jalan]
  PD --> AP[Aturan pemberitahuan]
```

- **Kalibrasi** (pembeda utama REGAIN):
  1. Pasien duduk di depan perangkat terapis.
  2. Setelah tiap gerakan muncul bar besar: "Gerakan n: bagaimana?" → **[Lengkap] [Belum lengkap] [Kompensasi]
     [Lewati]**.
  3. Di akhir: gerakan yang belum berlabel bisa dilabeli → **[Simpan dan latih model]** → "Model versi n tersimpan" +
     ketepatan.
- **Tinjau gerakan:** gerakan pasien yang membuat model ragu (model diam) muncul paling atas. Terapis:
  1. **[Lihat gerakan]** (replay);
  2. memberi label;
  3. **[Latih ulang dengan n label baru]**.

## A5. Darurat dan tanda bahaya

```mermaid
flowchart TD
  ANY[Layar mana pun] -->|tombol Darurat di top bar| SOS[Darurat]
  SOS -->|Telepon 119 - tombol pertama| CALL[(Panggilan 119)]
  SOS --> CHK[Daftar B-E-F-A-S-T]
  CHK -->|ada yang dicentang| POS[Banner merah + Telepon 119 lagi<br/>+ Beri tahu keluarga]
  SOS --> ONSET[Catat jam gejala mulai]
  FACE[Cek wajah: sangat berbeda] -->|Telepon 119 utama| CALL
  ASK[Tanya pelatih: 'wajah mencong'] --> EMG[Jawaban darurat merah + Telepon 119]
  SYM[🆕 Cek keluhan: nyeri dada / lemah mendadak] -->|hentikan sesi| SOS
```

- **Darurat selalu sekali ketuk dari mana saja.** Tombol pertama di halaman adalah **Telepon 119**, tanpa perlu
  menggulir.
- **Jalur darurat datang dari:**
  - tombol Darurat;
  - hasil cek wajah "sangat berbeda";
  - pertanyaan berbahaya di Tanya pelatih;
  - 🆕 cek keluhan sebelum/sesudah latihan (Blok 15);
  - 🆕 cek mandiri BE-FAST (Blok 15).
- **Tidak pernah menenangkan secara salah:** tidak ada teks "Anda baik-baik saja".

## A6. Offline lalu online
1. Internet mati → banner **Offline** di atas.
2. Latihan tetap bisa:
   - model AI, video contoh, dan suara sudah tersimpan setelah pemakaian pertama;
   - hasil disimpan di perangkat.
3. Hasil latihan menunjukkan "Tersimpan, akan dikirim saat online".
4. Banner **"n latihan menunggu dikirim"**.
5. Internet kembali → terkirim otomatis (atau **[Kirim sekarang]**). Tidak ada data ganda.

## A7. Tanya pelatih (AI, aman)
1. Beranda → kartu **Pelatih** → **[Tanya pelatih]**.
2. **Tanya:**
   - panel merah permanen di atas: gejala mendadak → **[Telepon 119]** / **[Tanda stroke (BE-FAST)]**;
   - ketik atau **[Ucapkan pertanyaan]**, atau ketuk contoh pertanyaan;
   - **[Tanyakan]**.
3. **Jawaban:**

   | Jenis pertanyaan | Jawaban |
   |---|---|
   | Darurat | Panel merah + **[Telepon 119]** |
   | Obat, dosis, diagnosis | "Tanyakan dokter/terapis" |
   | Edukasi | Jawaban + tautan **sumber di aplikasi** + baris "Bila ada gejala mendadak… telepon 119" |

   Bila ditulis AI, ada tanda "Ditulis dengan bantuan AI".

## A8. Laporan dan ekspor (keluarga/terapis)
1. Halaman pasien → **Laporan dan ekspor** → **[Buat laporan PDF]**.
2. "Membuat laporan…" → tautan **[PDF (Bahasa Indonesia)] [PDF (English)]**.
3. **[CSV: sesi] [CSV: gerakan] [CSV: keluhan]** langsung mengunduh.

## A9. Pengguna tamu (tanpa akun)
- Bisa membuka semua modul latihan dan alat bantu.
- Hasil **hanya tersimpan di perangkat**. Halaman hasil menjelaskannya: "Tersimpan di perangkat ini. Buat akun agar
  keluarga dan terapis bisa melihat."

## A10. 🆕 Alur keselamatan sesi (Blok 15, lihat `10_…`)

```mermaid
flowchart TD
  START[Mulai latihan] --> PRE[Cek keluhan sebelum latihan<br/>nyeri wajah-skala, lelah, pusing, nyeri dada, lemah baru]
  PRE -->|ada tanda bahaya| STOP[Sesi dihentikan → Darurat]
  PRE -->|nyeri/lelah tinggi| LIGHT[Disarankan istirahat / lebih ringan]
  PRE -->|aman| STAND{Latihan berdiri?}
  STAND -->|ya| GATE[Konfirmasi pendamping ada + tips anti jatuh]
  STAND -->|tidak| RUN[Latihan]
  GATE --> RUN
  RUN -->|batas waktu sesi| RESTP[Ajakan istirahat]
  RUN --> POST[Cek keluhan sesudah latihan] -->|tanda bahaya| STOP
```
