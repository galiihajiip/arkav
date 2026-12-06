# Skrip demo dan pitch (5 menit)

Untuk presenter. Pitching dan Q&A bernilai 15%, live demo wajib dan **tidak boleh error** (Fungsionalitas 25%).

## Persiapan (H-1 dan 30 menit sebelum tampil)
1. **Laptop presenter:**
   - `make demo` (stack mode demo + akun sintetis + cerita);
   - buka `https://localhost/#/demo`;
   - pastikan lencana **DEMO · data contoh** terlihat.
2. **Mode demo:** jalankan sekali seluruh jalur presenter (7 langkah) sambil memegang stopwatch.
3. **Kamera:** cek di lokasi (cahaya dari depan, latar polos). Siapkan **kamera contoh** di halaman presenter sebagai
   cadangan.
4. **Tanpa Wi-Fi:** semua berjalan di laptop (Docker lokal, model AI sudah tersimpan). Tes dengan Wi-Fi dimatikan.
5. **Layar:** zoom browser 125%, tema terang, teks 24 px, mode layar penuh (F11).
6. **Cadangan terakhir:** video rekaman demo (≤ 5 menit) di desktop, siap diputar.

## Alur 5 menit (dipetakan ke rubrik)

| Menit | Isi | Layar | Rubrik |
|---|---|---|---|
| 0:00–0:40 | **Masalah.** "Pulang dari rumah sakit bukan akhir pemulihan." Stroke penyebab utama kecacatan di Indonesia; prevalensi 8,3‰, 41,3‰ pada usia ≥75 (SKI 2023). Terapis sedikit (IFI: kurang hingga 26.000 fisioterapis). Di rumah tidak ada umpan balik. | Slide 1–2 | Tema & dampak 15% |
| 0:40–1:00 | **Solusi satu kalimat:** "REGAIN melihat, mengoreksi, dan mencatat latihan di rumah, cukup HP keluarga, program tetap dari terapis." | Slide 3 | Tema 15% |
| 1:00–1:25 | **Demo 1: Beranda Pak Budi.** Satu rencana lintas modul; lencana Naik/Tetap + alasannya. | `#/demo` → langkah 1 | Fungsionalitas 25% |
| 1:25–2:10 | **Demo 2: latihan tangan.** Cek keluhan (3 ketuk) → kamera penuh → hitungan + suara → hasil. Sebut: "AI berjalan di HP, video tidak dikirim." | langkah 2 | Fungsionalitas, Implementasi AI 20% |
| 2:10–2:30 | **Demo 3: keluarga.** Latihan, jurnal, dan peringatan, dengan izin pasien. | langkah 4 | Tema (human-centered) |
| 2:30–3:15 | **Demo 4: terapis.** Triase: Bu Wati di atas (nyeri tinggi). Pak Budi: **model pribadi**. Terapis memberi label, AI belajar untuk pasien ini saja dan **diam bila ragu**. Laporan PDF. | langkah 5–6 | **Implementasi AI (pembeda)** |
| 3:15–3:40 | **Demo 5: Darurat.** 119 satu ketuk, kartu info untuk petugas, cek mandiri BE-FAST yang tidak pernah menenangkan secara salah. | langkah 7 | Tema, keselamatan |
| 3:40–4:20 | **Kenapa AI esensial + bukti.** Model umum ±50% lintas pasien vs >90% personal (Frontiers 2025); model pribadi kami AUC 0,94–1,00 vs ambang umum 0,54–0,77 (491 video publik). | Slide AI | Implementasi AI 20% |
| 4:20–4:50 | **Bisnis:** gratis untuk keluarga, langganan klinik/RS per pasien aktif (hipotesis). Biaya server kecil karena AI di HP. | Slide bisnis | Kelayakan bisnis 15% |
| 4:50–5:00 | **Penutup:** "Regain what matters." | Slide akhir | Pitching 15% |

## Rencana cadangan per kegagalan

| Gagal | Tindakan (tanpa panik, kalimat siap) |
|---|---|
| Kamera tidak menyala / gelap | Halaman presenter → aktifkan **Pakai kamera contoh** → langkah 2 lagi. "Untuk ruangan ini kami pakai video contoh; AI-nya tetap yang asli." |
| Repetisi tidak terhitung | Ketuk **Saya sudah siap** di panduan posisi; bila tetap tidak, pindah ke kamera contoh |
| Wi-Fi mati | Tidak berpengaruh: semua lokal. Kalau ada yang bertanya, tunjukkan banner offline sebagai fitur |
| Login langkah gagal ("akun contoh belum ada") | Terminal: `make seed-demo`, lalu ulangi langkahnya |
| Browser/laptop macet | Putar video demo cadangan dari menit yang sama |
| Waktu habis | Lewati langkah 3 dan 4; langsung ke terapis (pembeda) dan Darurat |

## Pertanyaan juri yang mungkin + jawaban singkat
- **"Apakah ini alat medis/diagnosis?"** Bukan. REGAIN pendamping latihan dan skrining dengan rujukan ke 119/tenaga
  kesehatan. Tidak ada kata "normal" atau "diagnosis" di aplikasi.
- **"Akurasinya pada pasien stroke?"** Jujur: model pribadi diuji pada 491 video publik dan data TRSP. Validasi dengan
  pasien sungguhan adalah langkah berikutnya bersama terapis mitra. Karena itu model **diam bila ragu**.
- **"Privasi?"** Video dan suara tidak pernah keluar dari HP. Server hanya angka, dengan persetujuan yang bisa ditarik
  (UU PDP).
- **"Kenapa butuh AI, bukan aturan?"** Melihat sendi dari kamera butuh computer vision. Menilai gerakan tiap pasien
  yang berbeda butuh model personal (bukti di atas). Sisanya memang aturan (dosis, peringatan).
- **"Siapa yang bayar?"** Klinik/RS untuk dasbor terapis dan pemantauan jarak jauh. Keluarga gratis. Harga masih
  hipotesis yang divalidasi lewat wawancara klinik.
