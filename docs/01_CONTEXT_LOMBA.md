# 01 — Konteks Lomba: Hackvidia, Arkavidia 11.0

Sumber: `Guidebook Hackvidia Arkavidia 11.0.pdf` (teks lengkap: `appendix/guidebook_hackvidia_11_extracted.txt`).
Kalau dokumen ini berbeda dengan guidebook, **guidebook yang berlaku**. Panitia bisa mengubah aturan sewaktu-waktu.

## Identitas
- Penyelenggara: HMIF ITB. Cabang: **Hackvidia** (hackathon AI).
- Tema: **Human-Centered Engineering in the AI Era**.
- Subtema yang dibidik REGAIN: **AI for Health & Wellbeing** (utama) dan **AI for Inclusive Access**
  (lansia & penyandang disabilitas). Keduanya disebut eksplisit di guidebook.
- Pesan juri yang harus terjawab: *"kapan, bagaimana, dan sejauh mana AI perlu digunakan"*.
  AI harus **esensial**, bukan tempelan. Setiap fitur AI di REGAIN wajib punya jawaban
  "kenapa tidak cukup tanpa AI".

## Tim
2–4 mahasiswa aktif D3/D4/S1. Tim REGAIN: 4 orang. Tidak boleh dibantu pihak luar tim
(kecuali mentor resmi panitia).

## Timeline

| Tanggal | Agenda |
|---|---|
| 1–6 Des 2026 | **Pengumpulan karya preliminary** (deadline 6 Des 2026, 23.59 WIB, tanpa toleransi) |
| 14 Des 2026 – 8 Jan 2027 | Penilaian |
| 16 Jan 2027 | Seminar + pengumuman 10 finalis |
| 18 Jan 2027 | Technical Meeting (daring) |
| 29–31 Jan 2027 | **Final luring di ITB**: Hacking Day 24 jam non-stop + Pitching |
| 31 Jan 2027 | Awarding Night |

## Preliminary: deliverables (deadline 6 Des 2026)

1. `<Nama Tim>_LeanCanvas.pdf`: 1 halaman, 9 komponen (Problem, Customer Segments, UVP, Solution,
   Channels, Revenue Streams, Cost Structure, Key Metrics, Unfair Advantage).
2. `<Nama Tim>_Proposal.pdf`: A4, Times New Roman 12, spasi 1.5, margin 1", **maks. 10 halaman teks**
   (di luar cover & lampiran wireframe). Bagian: Ringkasan Eksekutif, Latar Belakang & Analisis Masalah,
   Deskripsi Solusi, Implementasi AI, Desain UX & Wireframe (low-fi), Rencana Data, Rancangan
   Implementasi/Dampak/Keberlanjutan.
3. Video YouTube unlisted ≤ 5 menit, judul `<Nama Tim> - REGAIN - Hackvidia 11.0`: perkenalan tim &
   masalah, solusi + cara kerja AI, walkthrough wireframe/prototype, feasibility & dampak.
4. `<Nama Tim>_SuratOrisinalitas.pdf`: ketua tanda tangan basah di atas materai, anggota boleh digital.

### Rubrik preliminary
| Aspek | Bobot |
|---|---|
| Pemahaman Masalah & Relevansi Tema (data/fakta, human-centered) | 20% |
| Inovasi & Kualitas Solusi (pembeda, kualitas wireframe) | 20% |
| Rancangan Implementasi AI (alasan domain AI, arsitektur, data) | 20% |
| Kelayakan Bisnis | 15% |
| Potensi Dampak | 15% |
| Kualitas Penyampaian & Kelengkapan | 10% |

## Final: Hacking Day + Pitching

Aturan kunci:
- **1a. Produk fungsional dikembangkan HANYA selama hacking day. Tidak boleh membawa progres sebelumnya.**
- 1b. Undang akun GitHub panitia ke repo di awal sesi. Ada 4 checkpoint commit (tiap 6 jam), jadi commit
  harus kecil dan sering.
- 1c. Boleh pakai API/model AI pihak ketiga (OpenAI, Google Vision, Hugging Face, dll.), tetapi
  **aset wajib berlisensi open source atau public domain**.
- 1d. Tidak wajib melatih model dari nol.
- Output boleh berupa aplikasi fungsional (target REGAIN), prototype Figma, atau mockup hi-fi.

Deliverables final: produk yang bisa dijalankan, pitch deck (latar belakang, solusi, demo, penerapan AI,
rencana implementasi, bisnis, dampak & keberlanjutan), dan video demo YouTube ≤ 5 menit.

### Rubrik final
| Aspek | Bobot | Implikasi untuk REGAIN |
|---|---|---|
| Fungsionalitas & Kualitas Prototipe | 25% | Demo **tidak boleh error**. Estetika & user journey dinilai |
| Implementasi AI | 20% | Integrasi model benar, efisien, dan terbukti memecahkan masalah |
| Kesesuaian Tema & Validasi Dampak | 15% | Bukti human-centered: lansia, stroke, Indonesia |
| Kelayakan Bisnis & Operasional | 15% | Siap implementasi, skalabel, berkelanjutan |
| Konsistensi Karya | 10% | Produk final harus konsisten dengan proposal. Pivot wajib beralasan |
| Pitching & Q&A | 15% | Live demo + presentasi **dalam 5 menit** |

## Implikasi strategis untuk pengerjaan sekarang

1. **Keputusan tim: bangun visi penuh sekarang** untuk proposal dan demo preliminary. Aturan Hacking Day
   (produk final dibangun saat sesi) baru diurus kalau lolos 10 besar; Blok 17 tetap menyiapkan *Rebuild Playbook*.
2. **Konsistensi Karya 10%**: tampilkan visi penuh di proposal, dengan roadmap bertahap (lihat
   `10_IDEATION_DECISIONS.md`) supaya juri melihat kelayakannya.
3. **Lisensi**: pemilik repo referensi sudah memberi izin pakai & kembangkan. Simpan bukti di `docs/permissions/`
   dan kredit di `CREDITS.md`. Dataset/model pihak ketiga tetap dicatat syaratnya.
   Surat Pernyataan Orisinalitas tetap ditandatangani, jadi tulis di proposal bagian mana yang dikembangkan
   dari karya lain (dengan izin) dan bagian mana kontribusi tim sendiri.
4. **Demo 5 menit**: siapkan *demo mode* deterministik (video dataset sebagai kamera palsu) sebagai cadangan
   kalau kamera/jaringan di venue bermasalah.
5. **Pertanyaan untuk panitia** (Technical Meeting): boleh bawa dokumen desain/prompt? Boleh bawa bobot model
   hasil fine-tune sendiri (dianggap "model pihak ketiga" atau "progres")? Boleh pakai repo template sendiri?

## Data dukung masalah (untuk proposal; WAJIB diverifikasi ulang ke sumber primer)
- Stroke termasuk penyebab kematian & disabilitas utama di Indonesia. Cek angka prevalensi terbaru di
  **Survei Kesehatan Indonesia (SKI) 2023** dan **Riskesdas 2018** (Kemenkes); prevalensi naik sesuai usia.
- Rasio fisioterapis/rehabilitasi medik per penduduk rendah dan terkonsentrasi di kota besar; cek data
  Kemenkes / IFI (Ikatan Fisioterapi Indonesia) / PERDOSRI.
- Rehabilitasi pasca-stroke butuh repetisi tinggi; adherence latihan di rumah rendah tanpa supervisi.
- Afasia/disartria umum terjadi pasca-stroke dan memengaruhi komunikasi; facial palsy sentral juga umum.
- BE-FAST: setiap menit keterlambatan penanganan stroke akut memperburuk outcome. REGAIN mengedukasi
  keluarga untuk mengenali gejala.

Claude Code: saat menulis bahan proposal/pitch, **jangan mengarang angka**. Cari sumber, kutip, dan
tandai bagian yang belum terverifikasi.
