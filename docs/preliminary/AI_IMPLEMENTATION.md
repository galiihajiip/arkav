# Implementasi AI REGAIN (bahan proposal, bagian "Implementasi AI" & "Rencana Data")

Ditulis untuk juri Hackvidia: menjelaskan **di mana AI dipakai, kenapa AI memang dibutuhkan di sana, dan bagaimana kami
membuktikan hasilnya**. Semua angka berasal dari `docs/benchmark/BENCHMARK_REPORT.md` (Blok 03) dan dapat direproduksi.

## 1. Prinsip: AI hanya di tempat yang tidak bisa digantikan aturan sederhana
| Kebutuhan pengguna | Kenapa butuh AI | Domain AI | Yang TIDAK pakai AI (cukup aturan) |
|---|---|---|---|
| Mengetahui apakah gerakan tangan/lengan sudah benar tanpa terapis di samping | Kamera biasa hanya menghasilkan piksel; posisi sendi harus "dilihat" oleh model | **Computer vision**: pose (33 titik), tangan (21 titik/tangan), wajah (478 titik + 52 blendshape), on-device | Menghitung sudut, rentang gerak, dan repetisi dari titik sendi (geometri) |
| Menilai kualitas gerakan pasien yang tiap orangnya berbeda | Model umum gagal pada pasien baru (≈50% vs >90% bila personal; Frontiers Med 2025). Bukti kami di TRSP: AUC terbaik pada pasien baru ≈0,70 | **Machine learning personal**: model kecil per pasien dari repetisi yang dilabeli terapis, dengan opsi *abstain* | Ambang darurat & batas aman dari terapis |
| Latihan bicara: "aku sayang kamu" terdengar jelas atau belum | Speech-to-text biasa "membetulkan" ucapan pelo (WER disartria ≈62%) | **Speech AI**: skor per fonem terhadap teks target (GOP/CTC), ASR multibahasa | Durasi vokal "aaa", tempo "pa-ta-ka", jeda (pemrosesan sinyal) |
| Deteksi perubahan wajah (asimetri) dibanding kondisi biasa pasien | Asimetri halus sulit dinilai manual dari kamera | **Computer vision** (landmark/blendshape) + deteksi perubahan terhadap baseline pribadi | Alur BE-FAST & tombol 119 |
| Keluarga & terapis butuh ringkasan yang mudah dipahami | Mengubah data numerik jadi narasi bahasa sehari-hari | **LLM** (dengan guardrail medis, fallback template offline) | Grafik progres, notifikasi |
| Latihan aktivitas harian dengan gelas/sendok asli | Harus mengenali benda & fase raih–genggam–angkat | **Object detection** + landmark tangan | Timer, hitungan |

## 2. Alur AI (on-device dulu, privasi terjaga)
```
Kamera/Mic (HP/laptop) ──▶ Cek kualitas (cahaya, framing, wajah ganda)
      │                       │ gagal → saran suara "mundur sedikit"
      ▼                       ▼
Landmark (MediaPipe, di perangkat) ─▶ Fitur gerak (sudut, ROM, kecepatan, kehalusan, kompensasi)
      ▼
Penilaian: model personal (dilabeli terapis) + model populasi ─▶ yakin? ─ya─▶ skor + koreksi suara real-time
                                                                  └─tidak─▶ tanpa skor, rekaman fitur ke terapis
      ▼
Server hanya menerima angka (bukan video) ─▶ dasbor terapis & keluarga ─▶ ringkasan LLM ─▶ program disesuaikan
```

## 3. Model yang dipakai (tidak melatih dari nol)
- **MediaPipe Tasks** (Google, Apache-2.0): Pose Landmarker (lite/full/heavy), Hand Landmarker, Face Landmarker.
  Di CPU laptop (M1 Pro): pose full ≈ 28 FPS (36 ms), pose lite ≈ 62 FPS, tangan ≈ 19 FPS, wajah ≈ 38 FPS. Pada 491 video
  latihan jarak dekat, tangan terdeteksi di 96–100% frame. Versi dikunci setelah uji di browser (1.2.3 vs 1.3.0).
- **Model personal M11**: regresi logistik / gradient boosting kecil di atas fitur gerak, dilatih di perangkat dari
  beberapa repetisi berlabel terapis. Pada 491 video publik (4 latihan, 10 relawan), membedakan repetisi lengkap vs tidak
  lengkap: **model personal AUC 0,94–1,00** vs ambang umum 0,54–0,77 vs model populasi 0,69–0,97. Pada pasien stroke (TRSP),
  deteksi kompensasi: personal 0,67 vs populasi 0,57, sehingga kompensasi hanya ditampilkan sebagai saran.
- **Speech**: fitur akustik bahasa-netral; skor pengucapan berbasis fonem (wav2vec2-XLSR multibahasa); ASR multibahasa
  (Whisper) untuk latihan kalimat. Baseline deteksi disartria (TORGO, dipisah per pembicara) hanya AUC 0,68, sehingga
  REGAIN **tidak** menampilkan "skor disartria" ke pasien; yang ditampilkan adalah tren latihan terhadap baseline pribadi.
- **LLM**: penyedia dapat diganti (provider-agnostic), hanya merangkum & memotivasi, tidak mendiagnosis.

## 4. Rencana data
| Lapisan | Data | Peran | Catatan jujur |
|---|---|---|---|
| Model siap pakai | Data latih Google untuk MediaPipe | Landmark | Tidak dilatih ulang |
| Dataset publik (benchmark) | 491 video latihan lengan (4 latihan, lengkap vs tidak lengkap, 10 subjek); Toronto Rehab Stroke Pose (9 pasien stroke, 10 sehat, label kompensasi); TORGO (disartria, Inggris) | Memilih model & mengukur akurasi secara adil (dipisah per subjek) | Subjek video adalah relawan; TORGO berbahasa Inggris |
| Data sendiri | Rekaman 5–10 relawan (gerakan benar & sengaja salah), kalimat Bahasa Indonesia jelas vs disimulasikan pelo, dengan persetujuan tertulis | Validasi lokal & bahasa Indonesia | Relawan sehat ≠ pasien stroke |
| Data pengguna (nanti) | Hanya fitur gerak & skor, video tetap di perangkat | Personalisasi & progres | Persetujuan eksplisit (UU PDP No. 27/2022) |

## 5. Bagaimana kami membuktikan (evaluasi)
- Semua evaluasi dipisah **per subjek/pasien/pembicara** (tidak ada orang yang sama di data latih dan uji).
- Kami menemukan bahwa beberapa klaim akurasi di proyek open-source tidak valid (misalnya 94,6% yang dihitung pada data
  latih sendiri); karena itu REGAIN mempublikasikan protokol dan angka yang dapat direproduksi.
- Metrik: AUC, balanced accuracy, interval kepercayaan 95%, latensi & FPS di perangkat nyata.
- Keterbatasan dinyatakan di aplikasi: skor = indikator latihan, bukan diagnosis.

## 6. Hasil benchmark ringkas (untuk tabel di proposal)
| Uji | Data | Hasil | Arti untuk REGAIN |
|---|---|---|---|
| Lengkap vs tidak lengkap | 491 video, 4 latihan | Personal 0,94–1,00 · populasi 0,69–0,97 · ambang 0,54–0,77 (AUC) | Kalibrasi personal oleh terapis adalah inti penilaian |
| Kompensasi pasien stroke | TRSP, 6 pasien | Personal 0,67 · populasi 0,57 · aturan 0,64 | Kompensasi = saran lembut, bukan skor |
| Deteksi disartria | TORGO, 11 pembicara | AUC 0,68 | Tidak ditampilkan; pakai tren pribadi |
| Kecepatan | Laptop CPU | Pose 28–62 FPS, tangan 19 FPS | Real-time di perangkat, tanpa kirim video |
Keterbatasan: relawan sehat mensimulasikan gerakan tidak lengkap; ada bias rekaman (fitur non-gerak saja mencapai AUC ≈0,8);
validasi pada pasien stroke dengan webcam adalah langkah berikutnya.
