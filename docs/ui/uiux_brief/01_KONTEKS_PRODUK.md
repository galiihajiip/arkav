# 01: Konteks produk

## Ringkasan satu kalimat
**REGAIN** (*Rehabilitation with Exercise Guidance and AI for Neuro-recovery*), tagline **"Regain what matters."**, adalah
pendamping latihan rehabilitasi pascastroke. Aplikasi ini hanya memakai **kamera dan mikrofon perangkat yang sudah
dimiliki keluarga** (HP, tablet, laptop), dengan program yang **tetap ditentukan terapis**.

- **Lomba:** Hackvidia, Arkavidia 11.0.
- **Tema lomba:** *Human-Centered Engineering in the AI Era*.

## Narasi (dipakai di proposal dan pitch)
> Pulang dari rumah sakit bukan akhir pemulihan. Di rumah, penyintas stroke sering harus berlatih tanpa tahu gerakannya
> sudah benar atau belum, dan keluarga bingung cara membantu. REGAIN adalah pendamping latihan yang **melihat,
> mengoreksi, dan mencatat perkembangan**, dengan program yang tetap ditentukan terapis.

Filosofinya adalah mengembalikan **kemandirian dan martabat** lewat hal kecil yang bermakna: memegang sendok,
mengangkat gelas, berbicara pada keluarga ("aku sayang kamu"), menyentuh orang tersayang.

**Lingkaran inti:** penilaian awal → terapis menetapkan program → latihan harian yang menyenangkan → koreksi suara dan
visual saat latihan → progres tercatat → terapis menyesuaikan program. **Keluarga mendampingi di setiap langkah.**

## Masalah yang dijawab
- **Terapis sedikit** dan terpusat di kota; sesi singkat, mahal, dan sulit dijangkau orang tua yang lumpuh sebelah.
- **Di rumah tidak ada umpan balik.** Pasien tidak tahu gerakannya benar, dan keluarga tidak tahu kondisinya membaik
  atau memburuk.
- **Gangguan stroke banyak sekaligus** (wajah, tangan, lengan, bicara, ingatan). Aplikasi lain biasanya hanya satu
  bidang, berbahasa Inggris, dengan teks kecil.
- **Keluarga sering terlambat mengenali tanda stroke berulang** (BE-FAST).

## Pengguna (persona)

| Persona | Gambaran | Kebutuhan utama | Implikasi desain |
|---|---|---|---|
| **Pak Budi, 64, pasien** | Lemah sisi kanan 3 bulan pascastroke; bicara agak pelo; berkacamata baca; HP Android; Bahasa Indonesia | Latihan harian yang jelas dengan suara, tombol besar, pujian, kemajuan terlihat | Teks besar, satu aksi per layar, suara di semua instruksi, kontrol di sisi tangan yang kuat, tanpa gerakan presisi |
| **Bu Sari, 38, keluarga (anak)** | Bekerja; memantau lewat HP; literasi teknologi sedang | Tahu apakah ayah berlatih, melihat tren, diberi tahu bila ada tanda bahaya | Ringkasan cepat, kalender, peringatan yang jelas, notifikasi |
| **Ns. Dimas / Ft. Rina, terapis** | Fisioterapis atau terapis wicara di puskesmas/RS | Memberi program dari jauh, melihat angka objektif, mengekspor laporan | Tampilan padat data di desktop/tablet, triase, tabel, replay gerakan |
| **Pengguna cek mandiri** | Lansia sehat atau anggota keluarga | Edukasi BE-FAST dan cek cepat wajah/lengan/bicara dengan arahan "telepon 119" yang jelas | Halaman darurat yang sangat sederhana, bisa tanpa akun |

**Kondisi yang harus selalu diingat:**
- **Fisik:** mata tua (presbiopi), tremor, hanya satu tangan yang bisa dipakai, cepat lelah.
- **Bahasa dan literasi:** mungkin afasia (sulit berbahasa), literasi digital rendah.
- **Perangkat dan jaringan:** HP murah atau dipakai bergantian, internet putus-sambung.

## Prinsip produk (berlaku di semua layar)
1. **Satu langkah besar berikutnya.** Setiap layar punya satu aksi utama yang jelas.
2. **Sisi sehat mengajari sisi yang sakit.** Target diambil dari tangan atau lengan pasien yang sehat dan riwayatnya
   sendiri, bukan dari norma orang lain.
3. **AI hanya di tempat yang penting:** penglihatan (tangan/tubuh/wajah), pengenalan suara, penilaian kualitas gerakan,
   penyesuaian program, dan ringkasan bahasa sederhana. Sisanya cukup aturan.
4. **Video dan suara tetap di perangkat.** Server hanya menyimpan angka turunan, dan hanya dengan persetujuan.
5. **Angka jujur.** Tampilkan "tidak bisa diukur sekarang (cahaya/sudut)" daripada angka palsu.
6. **Bukan diagnosis.** Hanya skrining dan pendampingan. Bila ada tanda bahaya, arahkan ke manusia (119, tenaga
   kesehatan).

## Modul (semua dibangun, tidak dipotong)

| Kode | Modul | Halaman utama |
|---|---|---|
| M0 | Onboarding dan profil | `#/mulai` |
| M1 | Tangan dan jari | `#/latihan` (tangan), `#/permainan` |
| M2 | Lengan dan postur | `#/latihan` (lengan), `#/permainan` |
| M3 | Wajah (cek asimetri + latihan) | `#/wajah` |
| M4 | Bicara (vokal, pa-ta-ka, membaca, frasa bermakna, menamai gambar, melodi) | `#/bicara` |
| M5 | Latihan otak (ingatan, perhatian, sisi yang terlewat) | `#/otak` |
| M6 | Terapi cermin dan lihat–bayangkan–lakukan | `#/cermin`, `#/amati` |
| M7 | Pelatih AI dan program adaptif | Beranda (rencana hari ini), `#/tanya` |
| M8 | Progres, keluarga, terapis, laporan, peringatan | `#/progres`, `#/pasien/:id`, dll. |
| M9 | Keselamatan, BE-FAST, persetujuan, privasi | `#/darurat`, **Blok 15** |
| M10 | Platform: PWA, offline, aksesibilitas, dua bahasa, tema | semua |
| M11 | Model pribadi yang dikalibrasi terapis (pembeda utama) | `#/tinjau/:id`, sesi kalibrasi |
| M12 | Kegiatan sehari-hari dengan benda sungguhan (gelas, sendok) | `#/sehari-hari` |
| M13 | Alat tambahan: papan komunikasi, tangan lemah, tes fungsi, ponsel sebagai sensor, sensor otot, jurnal, menelan dan berjalan | `#/papan`, `#/tangan-lemah`, `#/tes-fungsi`, `#/sensor`, `#/otot`, `#/jurnal`, `#/belajar` |

## Pembeda yang ingin ditonjolkan desain
- **Model pribadi yang dikalibrasi terapis.** Terapis memberi label pada gerakan pasien, aplikasi belajar untuk pasien
  itu saja, dan **diam (tidak memberi nilai) bila ragu**. Desainnya harus membuat sikap "jujur kalau ragu" ini terasa
  menenangkan, bukan gagal.
- **Latihan dengan benda sungguhan** (gelas plastik, sendok) dalam konteks rumah Indonesia.
- **Bahasa Indonesia lebih dulu**, termasuk latihan bicara dengan frasa bermakna ("aku sayang kamu").
- **Keluarga sebagai rekan terapi:** ringkasan, peringatan, panduan.

## Gaya dan nada (untuk desain visual dan teks)
- **Hangat, tenang, menghormati orang tua.** Tidak kekanak-kanakan, meski ada unsur permainan.
- **Merayakan usaha, bukan hanya hasil.** Tidak ada nada menyalahkan; "Hampir! Coba sedikit lagi" alih-alih
  "Salah".
- **Jelas dan langsung,** dengan kalimat pendek dan kata sehari-hari.
- **Keselamatan selalu terlihat, tanpa menakut-nakuti.**
