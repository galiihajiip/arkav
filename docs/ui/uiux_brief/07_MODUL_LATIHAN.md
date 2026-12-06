# 07: Modul latihan

Semua modul di sini bisa dibuka tamu (hasil hanya di perangkat). Semua modul berbasis kamera memakai **layar kamera
penuh** dari `06_…`, beserta error kamera, perintah suara, dan status simpan yang sama.

**Status simpan** di akhir setiap modul:

| Kondisi | Teks |
|---|---|
| Masuk + persetujuan | "Hasil tersimpan dan akan dikirim ke terapis." |
| Tamu / tanpa persetujuan | "Hasil tersimpan di perangkat ini." |

---

## 7.1 Permainan ✅ `#/permainan` (M1, M2)
- **Masuk dari:**
  - Beranda (kartu Permainan; item `game_*` membuka `?g=…`);
  - Hasil latihan tangan → [Main game tangan].
- **Menu:**
  - "Permainan tangan" / "Permainan lengan";
  - lead "Pelan-pelan saja. Game menyesuaikan diri dengan kemampuan Anda."

  | Kelompok | Permainan | Cara main |
  |---|---|---|
  | Tangan | **Bunga Mekar** | Buka tangan untuk membuat bunga mekar, lalu tahan |
  | Tangan | **Tangkap Kupu-kupu** | Raih, cubit untuk menangkap, bawa ke bunga, lepaskan |
  | Lengan | **Pecahkan Gelembung** | Raih gelembung dan tahan |
  | Lengan | **Naikkan Balon** | Angkat lengan ke samping sampai garis, tahan |

  Pengaturan sebelum main:
  - sisi;
  - **"Mulai dari level"**: 1 · Mudah / 2 · Sedang / 3 · Menantang ("Level naik atau turun sendiri sesuai hasil
    Anda.");
  - bantuan gerakan (lengan): Tidak / 1,5× / 2×.

  **[Mulai bermain]**.
- **Bermain** (layar penuh):
  1. Kalibrasi cepat bila belum pernah ("Buka dan tutup tangan beberapa kali, supaya bunga tahu ukuran tangan Anda.").
  2. Area permainan dengan objek besar (bunga, kupu-kupu, gelembung, balon), kursor tangan, cincin tahan yang terisi,
     dan zona target.
  3. Pesan:
     - "Bunga mekar! Sudah 3.";
     - "Tertangkap!";
     - "Terlepas. Tidak apa-apa, coba lagi.";
     - "Hebat! Naik ke level 2.";
     - "Kita buat sedikit lebih mudah: level 1.".
  4. **[Selesai bermain]**.
- **Selesai:**
  - "Permainan selesai";
  - "Anda berhasil 8 kali. Bagus sekali!", atau "Terima kasih sudah mencoba…" bila 0;
  - perubahan level;
  - status simpan;
  - **[Main lagi]** / **[Ke beranda]**.
- **Catatan desain:** gaya visual permainan sebaiknya **dewasa dan tenang** (bukan kartun anak). Objek besar dan
  kontras, animasi lembut.
- **Screenshot:** `21-permainan.png`.

## 7.2 Wajah ✅ `#/wajah` (M3)
**Menu:**
- banner **selalu tampil**: "Wajah tiba-tiba mencong? Jangan menunggu cek ini. Telepon 119 sekarang." + [Telepon 119];
- dua kartu:
  - **Cek wajah** (catatan privasi: gambar tidak pernah disimpan/dikirim) → **[Mulai cek wajah]**;
  - **Latihan wajah** → pilih gerakan.

**A. Cek wajah** (layar penuh, kamera dicerminkan)
1. "Langkah n dari 6", dengan ekspresi diucapkan:
   1. Wajah santai, lihat lurus ke kamera.
   2. Angkat kedua alis setinggi mungkin.
   3. Pejamkan mata rapat-rapat.
   4. Tersenyum lebar sampai gigi terlihat.
   5. Gembungkan pipi dan tahan.
   6. Monyongkan bibir seperti mau bersiul.
2. Garis bantu (mata, mulut, garis tengah) + bar "Merekam ekspresi".
3. Petunjuk kualitas:
   - "Wajah belum terlihat";
   - "Ada lebih dari satu wajah";
   - "Hadapkan wajah lurus";
   - "Tegakkan kepala";
   - "Terlalu gelap";
   - "Gambar buram".

**Hasil cek wajah** ("Hasil cek wajah"):

| Hasil | Tampilan | Aksi utama |
|---|---|---|
| Pertama kali | "Data awal tersimpan" (untuk perbandingan berikutnya) | [Ke beranda] |
| Mirip | "Wajah Anda mirip dengan cek sebelumnya." | [Ke beranda] |
| Berbeda | Peringatan kuning "Ada sedikit perbedaan dibanding biasanya." + tautan BE-FAST | [Buka panduan BE-FAST] |
| **Sangat berbeda** | Banner merah "Wajah Anda tampak sangat berbeda dari biasanya." · "Jika ini baru terjadi, telepon 119 sekarang" | **[Telepon 119]** menjadi aksi utama, + [Buka panduan BE-FAST] |

Selain itu:
- "Bagian yang paling berubah": tinggi sudut mulut, bukaan mata, tinggi alis, gerak pipi;
- "Dibandingkan dengan n cek sebelumnya.";
- selalu ada "bukan diagnosis". **Tidak pernah** menulis "normal".

**B. Latihan wajah**
- **Persiapan:**
  - gerakan (5): Tersenyum · Mengangkat alis · Memejamkan mata rapat · Menggembungkan pipi · Bibir ke samping;
  - "Sisi wajah yang lebih lemah": Kanan / Kiri / Belum tahu ("Sisi yang lebih kuat menjadi target.");
  - catatan cermin.
- **Layar:**
  - kalibrasi ("Lakukan gerakan beberapa kali…");
  - hitungan repetisi;
  - **meter "Kesamaan kiri–kanan"** (sisi lemah dibanding sisi kuat).
- **Selesai:** repetisi, kesamaan kiri–kanan, status simpan.

- **Screenshot:** `22-wajah.png`.

## 7.3 Bicara ✅ `#/bicara` (M4)
**Menu:**
- catatan privasi (audio tetap di perangkat) + "bukan diagnosis; bicara pelo mendadak → 119";
- **[Mulai sesi bicara]**: "Sesi lengkap (sekitar 5 menit)";
- "Atau latih satu bagian saja":

  | Tugas | Yang dilatih |
  |---|---|
  | "aaa" panjang | Lama suara + kestabilan |
  | "pa-ta-ka" | Suku kata, kecepatan, irama |
  | Membaca kalimat | Kata terdengar jelas n dari N |
  | Kalimat bermakna ("aku sayang kamu") | Kejelasan % + kata yang perlu dilatih |
  | Menyebut nama gambar | Benar / petunjuk lembut |
  | Bernyanyi kalimat | Nada tinggi/rendah + ketukan |
  | Bercerita singkat | Kecepatan bicara, jeda (teks hanya ditampilkan, tidak disimpan) |

**Halaman tugas** ("Bagian n dari N"):
1. Petunjuk besar sesuai tugas: kalimat, frasa, gambar emoji besar, atau kotak suku kata tinggi/rendah.
2. **[Dengarkan contoh]** (suara).
3. **Tombol [Rekam] raksasa** → hitung mundur 3-2-1.
4. Merekam: meter "Kekerasan suara" (pelan/pas/keras) + **[Selesai bicara]** ("Rekaman berhenti sendiri saat Anda
   selesai.").
5. Pemuatan pertama: "Menyiapkan pengenal kata di perangkat Anda (sekali saja): 45%".
6. "Menganalisis suara…".

**Hasil tugas:**
- angka dalam kata dan "Terbaik Anda: …";
- chip kata ("jelas" / "kurang jelas");
- **[Dengar rekaman saya] [Dengar contoh] [Ulangi]** (tanpa penalti), **[Lanjut]**;
- pesan khusus:
  - "Ruangan agak bising…";
  - "Suara terlalu keras atau terlalu dekat…";
  - tidak ada suara;
  - "Rekaman belum bisa dianalisis. Silakan ulangi.";
  - "Mikrofon bermasalah" + langkah izin.

**Selesai sesi:**
- "Sesi bicara selesai · Anda menyelesaikan n latihan. Terima kasih!";
- ringkasan per tugas;
- status simpan;
- [Sesi lagi] / [Ke beranda].

- **Screenshot:** `23-bicara.png`.

## 7.4 Latihan otak ✅ `#/otak` (M5)
**Menu:**
- **[Mulai latihan otak]**: "Sesi lengkap (sekitar 8 menit)", 4 permainan;
- "Atau pilih satu permainan":
  - Mengingat pola;
  - Mencari gambar;
  - Mengingat urutan;
  - Urutan kegiatan;
  - Warna dan kata (*lebih sulit*, "Boleh dilewati.");
- sakelar **"Tunjuk dengan jari di depan kamera"** ("Anda tetap bisa menyentuh layar.");
- catatan "bukan tes kesehatan".

**Halaman permainan:**
- kepala "Permainan n dari N · Ronde r dari R · Tingkat l";
- [Dengarkan] (instruksi diucapkan), [Berhenti].

| Permainan | Papan |
|---|---|
| Mengingat pola | Kisi kotak menyala → "Sekarang sentuh kotak yang tadi menyala." → [Sudah] |
| Mencari gambar | "Cari semua kucing 🐱 · 3 lagi" + [Saya tidak menemukan lagi] |
| Mengingat urutan | Satu gambar besar per kali ("Ingat gambar ini (2 dari 4)") → slot bernomor + pilihan + [Hapus yang terakhir] |
| Urutan kegiatan | Kartu langkah (mis. membuat teh) disusun; petunjuk lembut "Belum. Ada langkah yang perlu dilakukan dulu." |
| Warna dan kata | Kata besar di kartu gelap, "Apa warna hurufnya?" + tombol warna dengan contoh warna **dan nama** |

- **Jangkar pemindaian:** garis merah "Mulai dari sini" di sisi yang sebelumnya terlewat (untuk pengabaian sisi).
- **Antar ronde:**
  - "Bagus sekali!" / "Tidak apa-apa. Kita coba lagi.";
  - "Naik ke tingkat 3." / "Kita kembali ke tingkat 2 dulu.";
  - [Mulai].
- **Menunjuk dengan tangan:** pratinjau kamera kecil di kanan bawah; cincin kursor besar terisi saat ditahan;
  "Tangan terlihat" / "Angkat tangan ke depan kamera".

**Selesai:**
- "Latihan otak selesai · Terima kasih! Otak juga perlu berlatih, sama seperti otot.";
- benar/total per permainan + tingkat sekarang;
- kartu "Catatan untuk Anda dan terapis" bila satu sisi lebih sering terlewat;
- status simpan;
- [Kembali ke menu].

- **Screenshot:** `24-latihan-otak.png`.

## 7.5 Terapi cermin ✅ `#/cermin` (M6)
**Persiapan:**
1. "Cara berlatih", 3 langkah bergambar (tempat ideal untuk ilustrasi).
2. Pilihan gerakan:
   - "Gerakan tangan (kamera dekat)": Membuka dan menutup tangan · Mengangkat pergelangan tangan · Menyentuhkan ibu
     jari ke jari;
   - "Gerakan lengan (kamera setengah badan)": Mengangkat lengan ke samping · Menekuk dan meluruskan siku · Meraih ke
     samping.
3. "Sisi yang sakit".
4. Tip letak ("Letakkan perangkat agar kedua tangan terlihat di layar.").
5. Catatan keselamatan.
6. **[Mulai terapi cermin]**.

**Layar penuh:**
- **gambar yang dipantulkan**: sisi sehat tampak seperti sisi sakit, dengan sambungan lembut;
- lencana **"Cermin"**;
- "Set 1 dari 2 · 3/8";
- **cincin pemandu irama** bertuliskan Angkat/Turun (Buka/Tutup, Tekuk/Lurus, dst.), bunyi bip + suara;
- istirahat dengan hitung mundur "Istirahat · 10";
- tombol **[Geser garis cermin ke kiri/kanan]**;
- kelancaran (fps) kecil di pojok;
- bagian **"Giliran Anda"** (cermin mati, sisi sakit sendiri): "Giliran Anda: sisi kanan · 3/8", petunjuk bila sisi
  sakit belum terlihat;
- [Berhenti].

**Hasil "Terapi cermin selesai":**
- "Ikut irama n/N";
- "Giliran sisi kanan: x% dari sisi kiri tadi" (atau "Belum terlihat kamera. Tidak apa-apa.");
- kelancaran cermin;
- "Bagaimana rasanya?" Nyaman / Agak pegal / **Nyeri** (→ "Istirahat dulu. Ceritakan pada terapis…");
- status simpan;
- [Latihan cermin lagi] / [Ke beranda].

- **Screenshot:** `25-terapi-cermin.png`.

## 7.6 Lihat, bayangkan, lakukan ✅ `#/amati` (M6, AOT)
1. **Pilih:**
   - "Gerakan lengan sehari-hari" (8, avatar video): Meraih ke meja · Meraih ke atas · Menekuk siku · Mengangkat
     sabun · Menuang dari botol · Mengelap meja · Memalu · Menggosok gigi;
   - "Gerakan tangan" (4, gambar garis): Membuka tangan · Mengangkat pergelangan · Meluruskan siku · Mengangkat benda;
   - "Sisi yang dilatih";
   - catatan sumber.
2. **Lihat:**
   - video contoh, dicerminkan dan berulang, atau gambar garis;
   - "Sumber: … (lisensi)";
   - [Tampilkan video] ⇄ [Tampilkan gambar garis];
   - **[Saya sudah melihat]**.
3. **Bayangkan:**
   - "Pejamkan mata bila nyaman. Kamera belum menyala.";
   - naskah dibacakan + hitung mundur 12 detik;
   - **[Saya siap]**.
4. **Lakukan** (kamera layar penuh):
   - contoh kecil di pojok;
   - "Mulai dalam 3" → "Lakukan gerakannya · 5";
   - [Selesai].
5. **Hasil gerakan:**
   - "Mirip contoh x%" (Sangat mirip / Cukup mirip / Masih berbeda, coba lagi pelan-pelan);
   - "Besar gerakan" %;
   - jumlah percobaan;
   - **gambar jalur** (putus-putus = contoh, penuh = Anda);
   - catatan "Angka ini penyemangat, bukan nilai atau diagnosis.";
   - **[Coba lagi] [Lihat contoh lagi] [Selesai dan simpan]**.

- **Screenshot:** `26-lihat-bayangkan-lakukan.png`.

## 7.7 Kegiatan sehari-hari ✅ `#/sehari-hari` (M12)
1. **Pilih kegiatan:**
   - Gelas ke mulut;
   - Menyendok dari mangkuk;
   - Memindahkan benda.

   Lalu pilih sisi.
2. **"Persiapan":**
   - apa yang diletakkan di meja (gelas plastik, mangkuk + sendok, benda kecil);
   - letak kamera.
3. **Keselamatan:**
   - "Saya duduk di kursi yang stabil";
   - "Pendamping ada di dekat saya" ("Wajib untuk 3 sesi pertama." / "Dianjurkan, terutama saat lelah.").

   **[Mulai] terkunci** sampai yang wajib dicentang.
4. **Layar penuh, mencari benda:**
   - "Mencari gelas di meja…" + hitung mundur;
   - ditemukan → cincin di sekitar benda, "Gelas ditemukan. Raih gelas, angkat ke mulut, lalu letakkan kembali.";
   - tidak ditemukan → **[Tunjukkan sendiri letaknya]** (ketuk gambar) atau **[Tangan saya ada di gelas]**.
5. **Fase besar:** Siap · Raih · Genggam · Bawa · Sampai! Tahan · Kembalikan dan lepas.
   - penghitung;
   - "Posisi benda: ditemukan kamera / ditunjukkan Anda".
6. **Hasil:**
   - mencapai tujuan n dari N;
   - waktu per gerakan;
   - waktu membawa;
   - status simpan.

- **Screenshot:** `27-kegiatan-sehari-hari.png`.

## 7.8 Tes fungsi tangan ✅ `#/tes-fungsi` (M13)
"Tes singkat mingguan untuk melihat perubahan dari waktu ke waktu."

1. **Status:** "Waktunya tes minggu ini." / "Tes terakhir: {tanggal}. Tes berikutnya minggu depan."
2. **"Pilih tes":**
   - **Pindahkan balok**: "Sebanyak mungkin balok melewati sekat dalam 60 detik.";
   - **Pasang pasak**: "Masukkan 9 pasak ke 9 lubang secepat yang nyaman."
3. **"Cara bermain":**
   - **Sentuh layar**: tekan, geser, lepas;
   - **Kamera (cubit di udara)**: satukan ibu jari dan telunjuk untuk mengambil.

   Lalu pilih sisi.
4. Kartu peringatan **"Tes versi aplikasi"**: terinspirasi Box and Block dan Nine-Hole Peg, bukan tes klinis resmi.
5. **[Mulai tes]**.
6. **Papan tes:** "sisa 42 dtk" / "18 dtk", penghitung "12 balok" / "5 pasak", objek besar untuk diseret atau dicubit,
   [Selesai].
7. **"Tes selesai":**
   - "Balok dipindahkan · dalam 60 detik" / "Pasak terpasang · Waktu";
   - "Bandingkan dengan hasil Anda sendiri minggu lalu, bukan dengan orang lain.";
   - status simpan.

Terapis/keluarga melihat garis tren "Tes fungsi mingguan (versi aplikasi)" di halaman pasien.

- **Screenshot:** `28-tes-fungsi.png`.

## 7.9 Ponsel sebagai sensor ✅ `#/sensor` (M13)
"Ikat ponsel di lengan; ponsel menghitung gerakan saat kamera tidak bisa dipakai."

1. **"Gerakan":**
   - Menekuk siku ("Ponsel di lengan bawah, layar menghadap ke atas");
   - Mengangkat lengan ("Ponsel di lengan atas, menempel di sisi luar");
   - Memutar lengan bawah.

   Lalu pilih sisi.
2. **"Cara memasang":** sarung lengan/pita elastis, tidak terlalu ketat (tempat ideal untuk ilustrasi).
3. **[Mulai]**:
   1. iPhone meminta izin gerak;
   2. "Biarkan lengan rileks sebentar…";
   3. "Siap. Mulai gerakan pelan-pelan.";
   4. tampilan besar: "Gerakan" (hitungan), "Sudut sekarang", "Jangkauan terbesar" ("Perkiraan dari sensor ponsel");
   5. [Selesai].
4. **Pesan:**
   - tanpa sensor (laptop) → saran pakai ponsel;
   - izin ditolak → "Di iPhone: Pengaturan › Safari › Gerakan & Orientasi…".
5. Catatan keselamatan "Hentikan bila nyeri…"; hasil + status simpan.

- **Screenshot:** `29-ponsel-sensor.png`.

## 7.10 Permainan sensor otot (EMG) ✅ `#/otot` (M13, alat tambahan opsional)
"Aktivitas otot sekecil apa pun menggerakkan balon. Perlu sensor EMG, atau coba simulatornya."

1. **"Sumber sinyal":**
   - **Simulator (tanpa alat)**: rekaman otot pasien stroke dari data penelitian, dengan kartu "Simulasi · Sinyal dari
     rekaman, bukan otot Anda.";
   - **Sensor lewat kabel USB**;
   - **Sensor Bluetooth**.

   Bila browser tidak mendukung: pesan "perlu Chrome atau Edge…".
2. Catatan keselamatan: hanya sensor permukaan kulit dengan baterai.
3. **[Hubungkan dan mulai]**.
4. **Kalibrasi:** "Lemaskan otot…" → "Kencangkan otot sekuat yang nyaman…".
5. **"Jaga balon di area hijau":**
   - balon naik saat otot dikencangkan;
   - pita hijau;
   - "Bintang" bertambah tiap menahan 1 detik di area hijau;
   - meter "Aktivitas otot";
   - [Berhenti].
6. **Error:** "Sensor tidak dapat dihubungkan (…). Periksa kabel atau Bluetooth…".

- **Screenshot:** `30-sensor-otot-emg.png`.
