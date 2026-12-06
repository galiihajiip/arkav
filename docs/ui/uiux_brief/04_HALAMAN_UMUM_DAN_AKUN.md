# 04: Halaman umum dan akun

Format setiap halaman:
- **Tujuan**;
- **Masuk dari**;
- **Isi** (urut dari atas);
- **Interaksi** (klik → hasil);
- **Keadaan**;
- **Screenshot**.

Teks di dalam tanda kutip adalah teks asli (Bahasa Indonesia). Versi English ada di `lampiran/teks_ui_id_en.csv`.

---

## 4.1 Selamat datang ✅ `#/selamat-datang`
- **Tujuan:** pintu masuk untuk tamu. Menjelaskan REGAIN dalam 10 detik dan mengarahkan ke daftar, masuk, atau coba.
- **Masuk dari:** membuka aplikasi tanpa akun; logo saat belum masuk; keluar akun.
- **Isi:**
  1. Judul "Selamat datang di REGAIN".
  2. Lead "Latihan pemulihan setelah stroke di rumah, dipandu kamera dan suara."
  3. Tiga poin:
     - "Latihan tangan, lengan, wajah, bicara, dan daya ingat."
     - "Video tidak dikirim ke mana pun. AI bekerja di perangkat Anda."
     - "Keluarga dan terapis bisa ikut memantau, jika Anda izinkan."
  4. Kotak info "Ingin mencoba dulu?": "Coba satu latihan tanpa akun. Hasilnya hanya tersimpan di perangkat ini." +
     tombol **[Coba latihan]**.
  5. Catatan kecil: "bukan alat medis / bukan diagnosis".
  6. Aksi utama **[Buat akun]**, aksi kedua **[Saya sudah punya akun]**.
- **Interaksi:**

  | Tombol | Tujuan |
  |---|---|
  | [Buat akun] | `#/daftar` |
  | [Saya sudah punya akun] | `#/masuk` |
  | [Coba latihan] | `#/latihan` (sebagai tamu) |

- **Keadaan:** banner offline; banner versi baru.
- **Catatan desain:** ruang yang tepat untuk ilustrasi hangat (keluarga + orang tua berlatih di rumah) dan identitas
  merek.
- **Screenshot:** `01-welcome.png`.

## 4.2 Masuk ✅ `#/masuk`
- **Isi:**
  - judul dan lead;
  - kolom "Email atau nomor HP" (petunjuk);
  - kolom kata sandi + tombol **[Tampilkan kata sandi]** (teks berubah menjadi "Sembunyikan");
  - aksi utama **[Masuk]**; aksi kedua **[Belum punya akun? Daftar]**.
- **Interaksi:**
  - **[Masuk]**: tombol berganti "Tunggu…" lalu → Beranda (pasien) / Daftar pasien (keluarga, terapis).
  - Aksi kedua → `#/daftar`.
- **Keadaan error** (banner merah, teks dari `errors.*`):
  - kolom kosong;
  - email/kata sandi salah;
  - terlalu banyak percobaan (tunggu);
  - offline / waktu habis;
  - server bermasalah.
- **Screenshot:** `02-masuk.png`.

## 4.3 Daftar ✅ `#/daftar`
- **Isi:**
  1. "Saya…" pilihan peran (kartu besar, satu kolom):
     - **Saya yang berlatih:** "Penyintas stroke yang ingin berlatih di rumah."
     - **Saya keluarga atau pendamping:** "Membantu dan memantau latihan orang terdekat."
     - **Saya terapis:** "Fisioterapis, terapis okupasi, atau terapis wicara."
  2. Nama.
  3. Email atau nomor HP.
  4. Kata sandi (min. 8 karakter, petunjuk, tombol tampilkan).
  5. Aksi utama **[Buat akun]**; aksi kedua **[Sudah punya akun? Masuk]**.
- **Interaksi:** **[Buat akun]** →
  - pasien → `#/mulai` (onboarding);
  - keluarga/terapis → `#/tautkan`.
- **Keadaan error:**
  - per kolom (peran belum dipilih, nama kosong, kontak kosong/tidak valid, kata sandi < 8);
  - akun sudah ada;
  - offline.
- **Screenshot:** `03-daftar.png`.

## 4.4 Onboarding pasien (7 langkah) ✅🔁 `#/mulai`
Satu pertanyaan per layar:
- penanda "Langkah n dari 7";
- **[Lanjut]** (aksi utama, ikon panah);
- **[Kembali]** (mulai langkah 2).

Setiap langkah disimpan ke server sebelum pindah; bila gagal, banner error dan tetap di langkah itu.

| # | Judul | Isi | Catatan |
|---|---|---|---|
| 1 | "Halo, {nama}" · "Ceritakan sedikit tentang Anda supaya latihannya pas." | "Sisi tubuh mana yang paling lemah?" (Kanan / Kiri / Keduanya / Belum tahu), petunjuk "Tombol besar akan ditaruh di sisi yang kuat." · "Tahun lahir" (boleh kosong; error "Tulis 4 angka tahun, misalnya 1958.") | Pilihan sisi menentukan posisi tombol dan sisi latihan bawaan |
| 2 | "Apa yang ingin dilatih?" · "Pilih semua yang sesuai. Bisa diubah nanti." | Pilihan ganda: Tangan dan jari · Lengan dan bahu · Wajah · Bicara · Daya ingat dan konsentrasi · Keseimbangan · Penglihatan · Menelan | Kartu dengan tanda centang yang jelas (bukan hanya warna) |
| 3 | "Tampilan yang nyaman" · "Perubahan langsung terlihat." | Komponen pengaturan tampilan (sama seperti di Pengaturan): Bahasa (Otomatis / Bahasa Indonesia / English), Ukuran teks (Otomatis + 5 contoh "Aa" yang benar-benar membesar), Tema (Ikuti perangkat / Terang / Gelap / Kontras tinggi), Instruksi suara, Perintah suara, Posisi tombol besar (Otomatis / Kiri / Kanan) | Perubahan **langsung** terlihat di layar itu juga |
| 4 | "Privasi Anda" · "Video selalu tetap di perangkat ini. Anda memilih apa yang boleh dikirim." | Sakelar **Simpan hasil latihan di server** (`cloud_sync`) dan **Kirim tanda bahaya ke keluarga** (`caregiver_alerts`), keduanya **mati secara bawaan**; info "Anda bisa mengubah pilihan ini kapan saja di Pengaturan → Privasi." | 🔁 Blok 15: diganti dengan pusat persetujuan yang lebih rinci |
| 5 | "Ajak keluarga" · "Buat kode undangan agar keluarga bisa melihat latihan dan menerima tanda bahaya." | **[Buat kode undangan]** → kartu kode (huruf besar mudah dibaca, "Berlaku sampai {tanggal}. Hanya bisa dipakai sekali.") + **[Salin kode]** (menjadi "Kode disalin") + **[Bagikan]** (lembar berbagi HP: "Ayo pantau latihan saya di REGAIN. Kode undangan: …") | Boleh dilewati dengan [Lanjut] |
| 6 | "Cek kamera dan mikrofon" · "Browser akan meminta izin. Pilih Izinkan." | **Kamera:** [Nyalakan kamera] → pratinjau + "Kamera berfungsi. Anda terlihat di layar." + "Gambar kamera tidak disimpan dan tidak dikirim." **Mikrofon:** "Tekan tombol, lalu ucapkan nama Anda." · [Rekam percobaan] → meter volume ("Suara terdengar." / "Sunyi.") → [Dengarkan rekaman Anda] | Error izin kamera/mikrofon memakai langkah perbaikan per browser (lihat 11) |
| 7 | "Siap berlatih!" · "Mulai dengan satu latihan ringan. Pelan-pelan saja." | Aksi utama **[Mulai latihan pertama]** → `#/latihan`; aksi kedua **[Nanti saja, ke beranda]** → `#/` | Menandai onboarding selesai |

🔁 **Target (PRD M0, Blok 15–16):** sesudah langkah 6, penilaian awal singkat (satu item dari tiap modul) bisa
menjadi langkah tambahan. Desain sebaiknya menyisakan ruang untuk langkah ke-8.

- **Screenshot:** `04-onboarding-langkah1.png`.

## 4.5 Pengaturan ✅🔁 `#/pengaturan`
Kartu dari atas ke bawah:

| Kartu | Isi | Interaksi |
|---|---|---|
| **Tampilan dan suara** | Bahasa · Ukuran teks · Tema · Instruksi suara (bila aktif terdengar contoh "Suara aktif. Saya akan memandu latihan Anda.") · Perintah suara (penjelasan + "belum didukung browser ini" bila tidak bisa) · Posisi tombol besar | Semua langsung berlaku dan tersimpan (ikut akun bila masuk) |
| **Kamera dan mikrofon** | Cek kamera dan mikrofon (sama seperti onboarding langkah 6) | — |
| **Notifikasi di perangkat ini** (bila masuk) | Sakelar "Terima notifikasi REGAIN" + penjelasan "isinya umum; detail ada di aplikasi" | Nyala → minta izin browser → terdaftar. Ditolak → "Notifikasi diblokir. Izinkan di pengaturan browser." Tidak didukung → penjelasan (iPhone: pasang ke Layar Utama dulu) |
| **Privasi** (pasien) | 4 sakelar persetujuan: simpan data · kirim tanda bahaya ke keluarga · ringkasan mingguan dengan AI · penelitian. Masing-masing dengan penjelasan satu kalimat | Mengubah langsung tersimpan; error → banner. 🔁 Blok 15 menjadi **pusat persetujuan** |
| **Aturan pemberitahuan** (pasien) | Beri tahu bila tidak berlatih selama (2/3/5/7 hari) · bila gerakan turun lebih dari (30/40/50%) · jam tenang mulai/selesai (WIB) · catatan "tanda bahaya tetap dikirim segera" | [Simpan aturan] → "Aturan tersimpan." |
| **Keluarga dan terapis** (pasien) | "Buat kode undangan untuk keluarga. Akses bisa dicabut kapan saja." | [Buat kode untuk keluarga] → kartu kode (salin/bagikan). 🔁 Blok 15: daftar siapa yang terhubung + [Cabut akses] |
| **Pasang aplikasi** (bila belum terpasang) | Chrome/Edge: [Pasang]; iPhone: langkah bergambar "Bagikan → Tambahkan ke Layar Utama" | — |
| **Akun** | "Masuk sebagai {nama} ({login})." · [Unduh data saya] (file JSON) · [Keluar] (→ Selamat datang) · [Hapus akun] (merah) | Hapus → **dialog konfirmasi**: "Hapus akun?" + penjelasan + kolom kata sandi + [Ya, hapus permanen] / [Batal] |
| Tamu | Kartu Akun berisi [Masuk] / [Buat akun] | — |
| Kaki halaman | "Versi {versi}" | — |

- **Screenshot:** `50-pengaturan.png`.

## 4.6 Bantuan ✅ `#/bantuan`
- **Aksi utama:** **[Darurat]** (merah) → `#/darurat`.
- **Kartu:**
  1. **Letak HP/laptop:** 4 langkah bernomor (stabil, cahaya dari depan, jarak, tangan/badan terlihat). Tempat ideal
     untuk ilustrasi.
  2. **Izin kamera dan mikrofon:**
     - langkah untuk browser yang sedang dipakai;
     - lipatan "Browser lain" berisi langkah untuk iPhone, Android, Samsung Internet, Chrome, Edge, Safari Mac,
       Firefox.
  3. **Perintah suara:** daftar kata ("mulai", "berhenti", "ulangi", "bantuan"; 🔁 tambah "lanjut").
  4. **Tanpa internet:** penjelasan offline.
  5. **Cek koneksi:** [Cek koneksi] → "Memeriksa…" → "Tersambung (n)" hijau / alasan gagal merah.
  6. **Tentang:** "bukan diagnosis" + privasi.
- **Screenshot:** `91-bantuan.png`.

## 4.7 Darurat (BE-FAST) ✅🔁 `#/darurat`
- **Prinsip:** bisa dipakai saat panik dan tanpa internet. **Telepon 119 adalah elemen pertama**, tanpa perlu
  menggulir.
- **Isi sekarang:**
  1. Judul "Darurat" + "Jika muncul tanda stroke mendadak, segera telepon 119. Setiap menit berharga."
  2. **[Telepon 119]**: tombol merah raksasa (`tel:119`, langsung membuka panggilan).
  3. Peringatan "Kapan harus menelepon?": "Jika ada SATU saja tanda di bawah ini yang muncul tiba-tiba, jangan
     menunggu."
  4. **Daftar B-E-F-A-S-T** (pilihan ganda, huruf besar di depan):
     - **B** Keseimbangan: tiba-tiba pusing, sempoyongan, sulit berjalan;
     - **E** Mata: penglihatan kabur, ganda, atau hilang;
     - **F** Wajah: mencong saat tersenyum;
     - **A** Lengan: satu lemah atau turun saat diangkat;
     - **S** Bicara: pelo, sulit bicara atau mengerti.

     Petunjuk: "Ketuk tanda yang terlihat sekarang. Ini membantu saat menjelaskan ke petugas."
  5. Bila ada yang dicentang:
     - banner merah "Segera telepon 119 · Tanda stroke terlihat. Telepon 119 sekarang dan catat jam gejala mulai.";
     - **[Telepon 119]** kedua di bawah.
  6. Kartu **T · Waktu:**
     - "Catat jam gejala mulai. Dokter membutuhkannya…" → [Catat waktu sekarang];
     - setelah dicatat: "Gejala dicatat mulai pukul …" + [Perbarui waktu];
     - [Bacakan] (suara membacakan instruksi).
  7. Pasien dengan persetujuan simpan data: **[Kabari keluarga dan terapis]** → "Keluarga dan terapis sudah diberi
     tanda bahaya." (offline: dikirim saat online). Tanpa persetujuan: "Telepon mereka langsung."
  8. Catatan "bukan alat medis".
- 🔁 **Target Blok 15** (detail di `10_…`):
  - gambar BE-FAST + suara;
  - **[Telepon keluarga]** (nomor dari profil);
  - kartu **"Yang perlu disampaikan ke petugas 119"**;
  - tombol **[Cek mandiri BE-FAST]**;
  - harus terjangkau dari layar kamera juga.
- **Screenshot:** `90-darurat.png`.

## 4.8 Tautkan dengan kode ✅ `#/tautkan` (keluarga, terapis)
- **Isi:**
  - "Tautkan ke pasien" + "Masukkan kode 8 huruf dari pasien.";
  - kolom "Kode undangan" (contoh "ABCD-EFGH. Huruf besar/kecil tidak masalah.");
  - **[Tautkan]**; aksi kedua **[Nanti saja]** (→ Daftar pasien).
- **Hasil:** "Berhasil ditautkan · Anda sekarang terhubung dengan {nama}." + tombol ke daftar pasien.
- **Error:**
  - kode salah/kedaluwarsa;
  - kode untuk peran lain ("kode ini untuk terapis");
  - sudah terhubung;
  - offline.
- **Screenshot:** `62-tautkan-kode.png`.

## 4.9 Halaman tidak ditemukan ✅
- "Halaman tidak ditemukan · Alamat ini tidak ada di REGAIN." + **[Ke beranda]**.
- Juga dipakai saat seseorang tidak berhak melihat data.
- **Screenshot:** `98-not-found.png`.

## 4.10 Galeri komponen ✅ `#/galeri`
- **Tujuan:** halaman kerja untuk desainer dan tes. Semua komponen tampil dalam tema dan ukuran teks yang sedang
  aktif, dengan pengganti tema dan ukuran di atas.
- Saat token barumu dipasang, galeri inilah tempat paling cepat untuk memeriksa hasilnya.
- **Screenshot:** `99-galeri-komponen.png`.
