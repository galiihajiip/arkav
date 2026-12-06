# Draf Proposal REGAIN (untuk disunting tim)

> **Format akhir:** A4, Times New Roman 12, spasi 1,5, margin 1", **maks. 10 halaman teks** (di luar cover dan
> lampiran wireframe). Draf ini ± 6–7 halaman teks agar tim punya ruang menambah. Angka bertanda ⚠️ harus dicek ulang ke
> sumber primer (`docs/preliminary/PROBLEM_FACTS.md`). Jangan menambah angka tanpa sumber.

**Judul:** REGAIN: Inclusive AI-Powered Personalized and Independent Stroke Rehabilitation Platform Using Computer
Vision and Automatic Speech Recognition for Health Technology Transformation

**Tema:** Human-Centered Engineering in the AI Era · **Subtema:** AI for Health & Wellbeing; AI for Inclusive Access

---

## 1. Ringkasan Eksekutif
Pulang dari rumah sakit bukan akhir pemulihan stroke. Di rumah, penyintas stroke, sebagian besar lansia dengan satu
sisi tubuh melemah, harus berlatih setiap hari tanpa tahu apakah gerakannya sudah benar. Keluarga juga tidak tahu cara
membantu atau kapan harus waspada.

**REGAIN** adalah pendamping latihan rehabilitasi pascastroke berbasis web (PWA) yang hanya memakai kamera dan
mikrofon perangkat yang sudah dimiliki keluarga:
- **Computer vision** mengenali gerakan tangan, lengan, dan wajah;
- **automatic speech recognition** dan analisis akustik melatih bicara;
- **model AI personal** dilatih dari label terapis untuk tiap pasien, dan memilih diam bila ragu;
- program latihan tetap ditentukan terapis;
- keluarga mendampingi dengan ringkasan dan peringatan;
- tombol Darurat BE-FAST selalu satu ketuk.

Prototipe yang berjalan sudah mencakup 13 modul: tangan, lengan, wajah, bicara, latihan otak, terapi cermin, kegiatan
sehari-hari, keselamatan, dan peran keluarga/terapis. Semuanya dalam dua bahasa, ramah lansia, dan bisa dipakai tanpa
internet.

## 2. Latar Belakang dan Analisis Masalah

### 2.1 Beban stroke di Indonesia
- Prevalensi stroke **8,3 per 1.000** penduduk usia ≥15 tahun, dan meningkat tajam pada lansia: **41,3 per 1.000**
  pada usia ≥75 tahun (SKI 2023; Kemenkes) ⚠️ (rincian usia dari Databoks).
- Stroke adalah penyebab utama **kecacatan (11,2%)** dan **kematian (18,5%)** di Indonesia (Kemenkes).
- Kematian akibat stroke **sekitar 300–350 ribu per tahun**. Angka resmi bervariasi, sehingga ditulis sebagai
  rentang (Kemenkes, 2025–2026).

### 2.2 Akses rehabilitasi terbatas
- Ikatan Fisioterapi Indonesia menyebut kekurangan **hingga 26.000 fisioterapis** (2026) ⚠️ (klaim asosiasi profesi).
- Sesi terapi singkat dan mahal, dan sulit dijangkau lansia yang lumpuh sebelah, terutama di luar kota besar.

### 2.3 Masalah inti (berpusat pada manusia)
| # | Masalah | Siapa yang merasakan |
|---|---|---|
| M1 | Latihan di rumah tanpa umpan balik: tidak tahu benar/salah, bosan, lalu berhenti | Penyintas stroke |
| M2 | Terapis sedikit dan jauh; program sulit dipantau | Terapis, puskesmas |
| M3 | Keluarga tidak tahu kondisi membaik/memburuk dan terlambat mengenali tanda stroke berulang | Keluarga |

**Alternatif yang ada sekarang:**
- **Tanpa umpan balik:** brosur latihan, video YouTube, chat WhatsApp dengan terapis.
- **Berbahasa Inggris dan terbatas cakupannya:** aplikasi luar negeri (Rehab AI, HKU SmartRehab), umumnya satu bidang
  saja dan tidak ramah lansia Indonesia (`docs/research/COMPETITORS.md`).

### 2.4 Bukti bahwa pendekatan ini menjanjikan
- **Terapi cermin** memperbaiki fungsi motorik lengan; kualitas buktinya sedang (Cochrane 2018; meta-analisis 2025).
- **Latihan bicara berbasis ponsel** memperbaiki kejelasan bicara pada disartria pascastroke (pilot RCT, JMIR 2024).
- **Celah riset yang dijawab REGAIN:**
  - model umum hanya ±50% akurat lintas pasien, tetapi >90% bila personal (Frontiers in Medicine 2025);
  - ASR biasa gagal pada ucapan pelo (WER ±62%);
  - belum ada dataset ucapan disartria berbahasa Indonesia.

## 3. Deskripsi Solusi

### 3.1 Lingkaran inti
Penilaian awal → terapis menetapkan program → latihan harian yang menyenangkan → koreksi suara dan visual saat latihan →
progres tercatat → terapis menyesuaikan program. Keluarga mendampingi di setiap langkah.

### 3.2 Fitur utama (S1–S3 menjawab M1–M3)

**S1. Latihan yang melihat dan mengoreksi** (jawaban M1)
- Kamera mengenali gerakan tangan, lengan, dan wajah, lalu menghitung repetisi dan memandu dengan suara Bahasa
  Indonesia.
- Latihan bicara: vokal, "pa-ta-ka", membaca, kalimat bermakna ("aku sayang kamu"), menyebut gambar, bernyanyi.
- Latihan otak, terapi cermin, lihat–bayangkan–lakukan.
- Kegiatan sehari-hari dengan benda sungguhan (gelas, sendok).

**S2. Terapis tetap memegang kendali** (jawaban M2)
- Program dibuat dan diubah dari jauh; rencana harian menyesuaikan dosis dengan alasan yang jelas.
- **Model pribadi:** terapis memberi label pada gerakan pasien, AI belajar untuk pasien itu saja, dan diam bila ragu.
- Triase pasien, catatan terapis, laporan PDF dua bahasa, dan CSV.

**S3. Keluarga dan keselamatan** (jawaban M3)
- Ringkasan mingguan, kalender, jurnal suasana hati, dan peringatan (nyeri tinggi, lama tidak berlatih, tanda bahaya).
- **Keselamatan:**
  - Darurat BE-FAST dengan telepon 119 dari setiap layar;
  - cek keluhan sebelum latihan yang menghentikan sesi bila ada tanda bahaya;
  - cek mandiri BE-FAST yang tidak pernah menenangkan secara salah.

### 3.3 Prinsip human-centered dan inklusif
- **Tampilan:** teks 18–32 px, tombol ≥ 56 px di sisi tangan yang kuat, tema terang/gelap/kontras tinggi.
- **Bahasa:** Bahasa Indonesia dan Inggris, suara di semua instruksi, perintah suara.
- **Akses:** bisa dipakai tanpa internet; satu tugas per layar; kalimat sederhana tanpa istilah medis.
- **Privasi:** video dan suara tidak pernah meninggalkan perangkat. Server hanya menyimpan angka, dengan persetujuan
  yang tidak pernah tercentang otomatis dan bisa ditarik kapan saja (UU No. 27/2022).

## 4. Implementasi AI
Detail lengkap: `docs/preliminary/AI_IMPLEMENTATION.md`. Ringkasnya, **AI hanya dipakai di tempat yang tidak bisa
digantikan aturan sederhana**:

| Kebutuhan | Teknologi AI | Kenapa AI esensial |
|---|---|---|
| Melihat sendi dari kamera biasa | **Computer vision**: MediaPipe Pose (33 titik), Hand (21 titik), Face (478 titik + 52 blendshape), di perangkat | Kamera hanya menghasilkan piksel; posisi sendi harus "dilihat" |
| Menilai gerakan pasien yang berbeda-beda | **Model personal human-in-the-loop** dengan *selective prediction* (abstain) | Model umum gagal lintas pasien; model personal kami AUC 0,94–1,00 vs ambang umum 0,54–0,77 |
| Latihan bicara | **Automatic speech recognition** (Whisper, closed-set terhadap kalimat target) + analisis akustik setara Praat | ASR bebas "membetulkan" ucapan; kami menilai per kata terhadap teks target |
| Deteksi perubahan wajah | Computer vision + perbandingan dengan baseline pribadi | Asimetri halus sulit dinilai mata awam |
| Benda sehari-hari | **Object detection** (EfficientDet-Lite2) + landmark tangan | Harus mengenali gelas dan fase raih–genggam–angkat |
| Ringkasan untuk keluarga | **LLM** dengan guardrail medis; opsional, ada template tanpa LLM | Mengubah angka menjadi kalimat sederhana |

**Yang sengaja tidak memakai AI:** hitung sudut dan repetisi (geometri + state machine), dosis harian (aturan
transparan dengan alasan), peringatan, dan alur darurat.

**Arsitektur:**
- **Di perangkat:** kamera dan mikrofon → model di Web Worker → fitur gerak → penilaian dan suara pemandu.
- **Ke server:** hanya angka, lewat sync offline yang idempoten.
- **Server:** FastAPI + Postgres untuk dasbor terapis/keluarga, peringatan, dan laporan.

## 5. Desain UX dan Wireframe
- Wireframe dan alur lengkap ada di lampiran (`docs/preliminary/WIREFRAMES.md`, screenshot di `docs/ui/screenshots/`).
- Jalur utama pasien: Selamat datang → Daftar → onboarding 7 langkah → cek keluhan → latihan (kamera layar penuh) →
  hasil → Beranda.
- Pengujian aksesibilitas otomatis:
  - 0 pelanggaran serius (axe) di setiap layar × 3 tema × 2 ukuran teks;
  - tanpa gulir horizontal dari 360 px sampai 1920 px.

## 6. Rencana Data
- **Model siap pakai:** tidak melatih dari nol; MediaPipe dan Whisper berlisensi open source.
- **Benchmark (dipisah per subjek, tanpa kebocoran):** 491 video latihan lengan, Toronto Rehab Stroke Pose (pasien
  stroke), TORGO (disartria), dataset wajah stroke.
- **Data sendiri:** rekaman relawan dengan persetujuan tertulis (gerakan benar dan sengaja salah, kalimat Bahasa
  Indonesia).
- **Data pengguna:** hanya fitur gerak dan skor, dengan persetujuan; video tidak pernah diunggah.
- **Keterbatasan dinyatakan jujur:** relawan sehat ≠ pasien; validasi dengan pasien sungguhan bersama terapis mitra
  adalah langkah berikutnya.

## 7. Rancangan Implementasi, Dampak, dan Keberlanjutan

### 7.1 Tahapan
| Tahap | Isi | Tujuan pasien |
|---|---|---|
| 1 | Tangan, jari, lengan, kegiatan sehari-hari | Makan dan minum sendiri |
| 2 | Wajah dan bicara | Berkomunikasi lebih jelas |
| 3 | Ingatan, perhatian, sisi yang terlewat | Lebih mandiri beraktivitas |
| 4 | Keseimbangan (hanya didampingi) | Bergerak lebih aman |

### 7.2 Dampak yang diukur
- **Pasien:** kepatuhan latihan (hari berlatih ÷ hari diresepkan), tren gerakan dibanding minggu pertama, waktu sampai
  latihan pertama < 2 menit.
- **Terapis:** jumlah pasien yang bisa dipantau per terapis, sesi yang ditinjau.
- **Keluarga:** waktu tanggap terhadap peringatan.

### 7.3 Model bisnis dan keberlanjutan
- **Gratis untuk pasien dan keluarga.**
- **Langganan klinik/RS/puskesmas** per pasien aktif untuk dasbor terapis dan pemantauan jarak jauh. Harga adalah
  hipotesis yang divalidasi lewat wawancara klinik.
- **Biaya operasional rendah:** AI berjalan di perangkat pengguna, server hanya menyimpan angka.
- **Saluran:** terapis atau RS saat pasien pulang, kemitraan puskesmas dan IFI, komunitas penyintas.
- **Selaras dengan program pemerintah:** pilar transformasi teknologi kesehatan dan transformasi layanan primer
  Kemenkes.

### 7.4 Risiko dan mitigasi
| Risiko | Mitigasi |
|---|---|
| Penilaian AI salah pada pasien | Model diam bila ragu; terapis meninjau; "bukan diagnosis" di setiap hasil |
| Cedera saat latihan | Cek keluhan sebelum/sesudah latihan, batas waktu sesi, checklist latihan berdiri |
| Privasi | Video tidak keluar dari perangkat; persetujuan granular; hak hapus dan unduh data |
| HP murah atau internet lemah | Model ringan dengan fallback CPU, mode offline |
