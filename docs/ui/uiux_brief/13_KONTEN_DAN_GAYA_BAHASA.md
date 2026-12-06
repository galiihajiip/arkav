# 13: Konten dan gaya bahasa

## 13.1 Aturan menulis teks UI
1. **Kalimat pendek, kata sehari-hari.** "Angkat tangan kanan pelan-pelan", bukan "Lakukan fleksi bahu".
2. **Sapaan "Anda"** (hormat ke orang tua). Untuk tombol, kata kerja: "Mulai", "Simpan", "Telepon 119".
3. **Satu pesan, satu tindakan.** Error = apa yang terjadi + apa yang harus dilakukan + tombol untuk itu.
4. **Rayakan usaha:** "Hampir! Coba sedikit lebih jauh", "Terima kasih sudah mencoba".
5. **Bandingkan dengan diri sendiri:** "dibanding minggu pertama Anda", bukan dengan orang lain atau "normal".
6. **Angka dalam kata untuk pasien** ("Mulus", "Sedikit gemetar"). Angka teknis (LDLJ, ROM) hanya untuk terapis.
7. **Jujur kalau tidak tahu:** "Tidak bisa diukur sekarang (cahaya/sudut)" lebih baik daripada angka palsu.
8. **Ramah afasia:** gambar + kata kunci, bisa dibacakan, jawaban Ya/Tidak lewat tombol besar.
9. **Setiap teks ada dalam Bahasa Indonesia DAN English.**

## 13.2 Kata dan pola yang DILARANG
| Jangan | Karena | Ganti dengan |
|---|---|---|
| "Anda baik-baik saja", "normal", "tidak ada stroke" | Menenangkan secara salah, **kegagalan terburuk** | "Cek ini tidak menemukan tanda yang jelas, tetapi tidak bisa memastikan…" + 119 |
| "Diagnosis", "Anda menderita…" | Bukan alat medis | "Ini bukan diagnosis" |
| "Salah", "Gagal", "Buruk" | Mempermalukan | "Belum", "Hampir", "Coba lagi" |
| Istilah medis di layar pasien (hemiparesis, ROM, disartria) | Tidak dipahami | Kata sehari-hari |
| Persetujuan sudah dicentang | Melanggar UU PDP dan prinsip kami | Selalu mati secara bawaan |
| Huruf kapital semua untuk paragraf | Sulit dibaca | Huruf biasa, tebal bila perlu |
| Gambar/ilustrasi kekanak-kanakan | Tidak menghormati lansia | Hangat, dewasa, nyata (rumah Indonesia) |
| Jargon teknologi ("sinkronisasi", "cache", "token") | Bingung | "dikirim", "tersimpan di perangkat" |

## 13.3 Kalimat wajib (selalu ada di tempatnya)
| Di mana | Kalimat |
|---|---|
| Semua hasil skrining (wajah, BE-FAST, bicara) | "Ini bukan diagnosis. Jika muncul tiba-tiba, segera telepon 119." |
| Tanya pelatih | "Pelatih bukan dokter dan tidak memberi diagnosis atau saran obat." |
| Kamera/mikrofon | "Gambar kamera tidak disimpan dan tidak dikirim." / audio tetap di perangkat |
| Teks yang ditulis AI | Lencana "Ditulis dengan bantuan AI" |
| Data demo | "Data contoh (sintetis) untuk demo." |
| Laporan | "Laporan ini catatan latihan, bukan diagnosis medis." |
| Video/contoh dari dataset | Sumber + lisensi |

## 13.4 Nama-nama yang dipakai di aplikasi
| Konsep | ID | EN |
|---|---|---|
| Aplikasi | REGAIN · "Regain what matters." | sama |
| Beranda / Progres / Bantuan / Pengaturan / Darurat | Beranda, Progres, Bantuan, Pengaturan, Darurat | Home, Progress, Help, Settings, Emergency |
| Navigasi keluarga/terapis | Pasien | Patients |
| Keluarga | Keluarga atau pendamping | Family or carer |
| Program terapis | Program latihan (resep terapis) | Exercise programme (therapist's prescription) |
| Rencana harian | Latihan hari ini | Today's practice |
| Pelatih AI | Pelatih | Coach |
| Model pribadi | Model pribadi (dikalibrasi terapis) | Personal model (therapist-calibrated) |
| Peringatan | Tanda yang perlu dilihat / tanda bahaya | Things to look at / warning signs |

## 13.5 Cara memakai file teks (`lampiran/teks_ui_id_en.csv`)
- **Kolom:**
  - `key`: nama teks di kode, **jangan diubah**;
  - `grup`: awalan, kira-kira sama dengan halaman/modul;
  - `bahasa_indonesia`;
  - `english`.
- **Isi:** 1.504 teks, semuanya yang sekarang tampil di aplikasi.
- **Placeholder:** `{name}`, `{count}`, `{reps}`, dll. diganti angka/nama saat berjalan. Jangan dihapus. Posisinya
  boleh dipindah dalam kalimat.
- **Cara mencari teks sebuah halaman** (berdasarkan grup):

  | Halaman/modul | Grup |
  |---|---|
  | Selamat datang | `welcome` |
  | Masuk/Daftar | `auth`, `role` |
  | Onboarding | `onb`, `impairment`, `consent`, `invite`, `check`, `mic` |
  | Beranda | `home`, `coach`, `prog2` |
  | Progres | `progress`, `prog2`, `ach`, `cal`, `chart` |
  | Latihan | `ex`, `cam`, `quality`, `media`, `ref`, `armRef`, `finger`, `sum`, `vc`, `voice`, `comp` |
  | Permainan | `game` |
  | Wajah | `face` |
  | Bicara | `speech` |
  | Otak | `cog` |
  | Cermin | `mirror` |
  | Lihat-bayangkan-lakukan | `aot` |
  | Sehari-hari | `adl` |
  | Tes fungsi | `ft` |
  | Sensor | `sensor` |
  | Otot | `emg` |
  | Papan | `aac` |
  | Tangan lemah | `weak` |
  | Jurnal | `journal` |
  | Menelan & berjalan | `learn`, `rem` |
  | Tanya | `ask` |
  | Keluarga/terapis | `member`, `triage`, `alerts`, `notes`, `exports`, `report`, `aprefs`, `push`, `prog`, `pm`, `pmfeat`, `label`, `session` |
  | Pengaturan | `settings`, `theme`, `install`, `pwa` |
  | Bantuan/Darurat | `help`, `hello`, `browser`, `sos` |
  | Umum | `common`, `nav`, `errors`, `offline`, `outbox`, `notFound`, `gallery`, `side`, `module`, `feat`, `brand`, `app` |
