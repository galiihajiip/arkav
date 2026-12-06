# 05: Halaman inti pasien

## 5.1 Beranda pasien ✅🔁 `#/`
- **Tujuan:** "apa yang harus saya lakukan hari ini?" dijawab dalam satu pandangan, dengan **satu tombol Mulai besar**.
- **Masuk dari:** logo, navigasi "Beranda", setelah masuk/onboarding, tombol "Ke beranda" di banyak halaman hasil.
- **Kepala:** "Halo, {nama}" + hari dan tanggal ("Minggu, 6 Desember").
- **Aksi utama halaman:** **[Mulai latihan]** → latihan pertama di rencana (`#/latihan?ex=…`).

### Banner di bagian atas (bila berlaku)
| Banner | Kapan |
|---|---|
| "Akun ini sedang offline" | Sesi dari cache |
| **"Pengingat hari ini"** | Pengingat yang terlewat saat aplikasi tertutup (pakai tangan lemah, menelan, berjalan, jurnal) |
| **"Hari ini latihan lebih ringan"** | Jurnal hari ini mencatat sangat lelah atau nyeri berat |

### Kartu-kartu (urutan sekarang; boleh kamu susun ulang, asal "Latihan hari ini" tetap paling atas)

**1. Latihan hari ini** (rencana adaptif)
- Satu baris per item program terapis. Tanpa program: rencana bawaan 2 latihan tangan + catatan "Rencana bawaan;
  terapis Anda bisa mengubahnya".
- **Setiap item berisi:**
  - nama latihan;
  - **lencana keputusan** (Mulai / Naik / Tetap / Lebih ringan / Istirahat): warna **plus** teks, bukan warna saja;
  - **dosis** "2 × 8 repetisi · level 2";
  - **alasan** satu kalimat (contoh di bawah);
  - tombol **[Mulai]**.
- **Contoh alasan:**
  - "Mulai sedikit di bawah target terapis (8 repetisi) supaya terasa nyaman."
  - "Naik ke 10 repetisi karena 3 hari berturut-turut 8 repetisi tercapai."
  - "Lebih ringan hari ini (6 repetisi) karena Anda sangat lelah."
  - "Turun sedikit karena 2 latihan terakhir baru selesai 40%."
  - "Sesuai resep terapis." (untuk permainan, bicara, dll.)
- **Hari istirahat:** item menulis **"Istirahat hari ini"** + alasan ("…karena nyeri 8 dari 10. Bila nyeri tidak
  membaik, hubungi tenaga kesehatan."). **Tidak ada tombol Mulai.**
- **Tujuan tombol [Mulai] menurut jenis item:**

  | Jenis item | Ke |
  |---|---|
  | Latihan tangan atau lengan | `#/latihan?ex=…&reps=…&sets=…` (dosis terbawa) |
  | `game_*` | `#/permainan?g=…` (permainan) |
  | `speech_*` | `#/bicara?task=…` (tombolnya bertuliskan "Main" untuk permainan/otak) |
  | `face_*` | `#/wajah?mode=exercise&move=…` |
  | `mirror_*` | `#/cermin?move=…` |
  | `aot_*` | `#/amati?ex=…` |
  | `cog_*` | `#/otak?game=…` |
  | `adl_*` | `#/sehari-hari?task=…` |
  | `ft_*` | `#/tes-fungsi` |
  | `phone_*` | `#/sensor` |

- **Keadaan:**
  - memuat;
  - offline (rencana dari resep terakhir yang tersimpan, tanpa alasan);
  - latihan "segera hadir" (bila ada jenis yang belum didukung).

**2. Semangat berlatih** (streak)
- "Hari berturut-turut: n hari" (petunjuk "Berlatih hari ini menambah satu hari." / "Mulai hari ini; sedikit pun
  berarti.").
- "Hari berlatih (total)".
- "Pencapaian terbaru: …".
- Muncul bila ada data online.

**3. Pelatih**
- Kalimat penyemangat hari ini dari server (offline: kalimat bawaan "Setiap gerakan kecil hari ini berarti…").
- Tanda "Ditulis dengan bantuan AI" bila AI dipakai.
- **[Tanya pelatih]** → `#/tanya`.

**4. Minggu ini**
- Tiga angka besar: hari, sesi, repetisi.
- Kalimat penyemangat, atau "Belum ada latihan minggu ini…".

**5. Kartu modul** (masing-masing dengan kalimat singkat dan tombol)

| Kartu | Tombol → tujuan |
|---|---|
| Bicara | [Latihan bicara] → `#/bicara` |
| Terapi cermin | [Cermin] → `#/cermin` · [Lihat contoh] → `#/amati` |
| Latihan otak | [Latihan otak] → `#/otak` |
| Wajah | [Cek dan latihan wajah] → `#/wajah` |
| Permainan | [Main game] → `#/permainan` |
| Kegiatan sehari-hari | [Latihan kegiatan] → `#/sehari-hari` |

**6. Alat bantu lainnya** (kumpulan tautan besar)

| Tautan | Tujuan |
|---|---|
| Papan komunikasi | `#/papan` |
| Pakai tangan yang lemah | `#/tangan-lemah` |
| Jurnal suasana hati & lelah | `#/jurnal` |
| Tes fungsi tangan (bertuliskan **"Tes fungsi mingguan"** bila sudah waktunya) | `#/tes-fungsi` |
| Ponsel sebagai sensor | `#/sensor` |
| Permainan sensor otot | `#/otot` |
| Menelan & berjalan | `#/belajar` |

**7. Pasang aplikasi** (bila belum terpasang): Chrome [Pasang]; iPhone: petunjuk Layar Utama.

### Catatan desain
- Beranda sudah panjang (lihat screenshot `10-beranda-pasien.png`). Pertimbangkan:
  - "Latihan hari ini" + streak + pelatih di atas lipatan;
  - modul dan alat bantu sebagai kisi (grid) ikon besar dengan teks.
- Posisi tombol utama mengikuti **sisi tangan yang kuat**.
- Lihat juga screenshot `10b` (gelap), `10c` (kontras tinggi), `10d` (desktop), `10e` (English).

## 5.2 Progres ✅ `#/progres` (pasien)

**Online dengan riwayat** (dari server):
1. **Tiga angka:** hari berturut-turut · gerakan selesai (total) · hari berlatih (total).
2. **Gerakan per minggu:**
   - grafik batang 8 minggu;
   - kalimat ringkasan di atas grafik: "Minggu ini 120 gerakan; minggu lalu 95.";
   - angka di atas tiap batang;
   - tombol **[Tampilkan sebagai tabel]** ⇄ **[Tampilkan sebagai grafik]**.
3. **Kalender latihan (35 hari):**
   - kotak per hari; hari berlatih diberi tanda ✓ dan warna;
   - setiap hari punya label pembaca layar ("6 Des: berlatih, 12 gerakan");
   - legenda;
   - ringkasan "Berlatih pada 18 dari 35 hari terakhir."
4. **Minggu pertama dan minggu ini:**
   - batang berpasangan per latihan (rata-rata gerakan minggu pertama vs 7 hari terakhir);
   - "Dibandingkan dengan diri sendiri, bukan dengan orang lain."
5. **Pencapaian:** 10 kartu.

   | Status | Tampilan |
   |---|---|
   | Sudah didapat | Ikon, judul, "didapat {tanggal}" |
   | Belum | Garis putus-putus + cara mendapatkannya |

   Daftar pencapaian: Latihan pertama · 3 hari berturut-turut · Seminggu penuh · Dua minggu konsisten · 100 / 500 /
   1.000 gerakan · Mencoba 3 jenis latihan · Rencana seminggu tuntas · Kembali berlatih.

   Catatan: "Pencapaian menghargai usaha dan kebiasaan berlatih, bukan nilai."
6. **Catatan terapis** (hanya baca): daftar catatan dengan nama terapis dan waktu.

**Offline / belum ada data server:**
- "Minggu pertama vs minggu ini" (angka dari perangkat);
- daftar 30 latihan terakhir (nama, "x dari y gerakan", waktu, "terkirim" / "hanya di perangkat").

**Kosong:** "Belum ada latihan" + **[Mulai latihan]**.

- **Screenshot:** `11-progres.png`.
- **Catatan desain:** grafik harus terbaca **tanpa warna** (angka di batang, tabel alternatif). Hindari animasi
  angka/grafik yang ramai.
