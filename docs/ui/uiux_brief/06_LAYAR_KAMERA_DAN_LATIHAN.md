# 06: Latihan gerak dan layar kamera (pola yang dipakai banyak modul)

Layar kamera adalah **inti produk**. Pola yang sama (persiapan → kamera layar penuh → hasil) dipakai oleh latihan
tangan/lengan, permainan, wajah, cermin, contoh gerakan, sehari-hari, dan tes fungsi. Desain di sini menjadi
**template** untuk modul lain (lihat `07_…`).

## 6.1 Persiapan latihan ✅ `#/latihan`
- **Siapa:** semua orang, termasuk tamu (tamu: hasil hanya di perangkat, screenshot `20b-latihan-tamu.png`).
- **Masuk dari:**
  - Beranda (rencana hari ini, dosis ikut terbawa: `?ex=…&reps=…&sets=…`);
  - navigasi "Latihan";
  - Onboarding langkah 7;
  - Selamat datang → [Coba latihan].

### Isi (urut)
1. **Judul** "Latihan hari ini".
2. **Pilih latihan:** dua kelompok kartu.

   | Kelompok | Latihan |
   |---|---|
   | **"Latihan tangan"** | Membuka telapak tangan · Mengangkat pergelangan tangan · Merenggangkan jari · Ibu jari ke ujung jari · Mencubit dan menahan · Mengetuk jari |
   | **"Latihan lengan dan aktivitas"** | Meluruskan siku · Menekuk siku · Mengangkat benda ringan · Mengangkat lengan ke samping · Mengangkat lengan ke depan · Meraih ke depan · Meraih ke samping · Tangan ke mulut (seperti minum) · **Berdiri dari duduk** (perlu pendamping) |

3. **"Tangan yang dilatih":** Kanan / Kiri. Petunjuk: "Pilih tangan yang sedang dilatih. Kami tidak menebak dari
   kamera." Bawaan: sisi lemah dari profil.
4. **"Posisi kamera"** (hanya untuk latihan yang mendukung keduanya):
   - "Tangan di meja (dekat)";
   - "Badan terlihat (duduk)".
5. **Kartu "Persiapan":**
   - letak kamera ("Letakkan HP sehingga lengan bawah dan tangan terlihat di atas meja." / "…kepala sampai pinggang
     terlihat.");
   - untuk gerakan ke depan, kartu **"Kamera dari samping lebih baik"**.
6. **Kartu "Rekam tangan yang sehat"** (latihan tangan) / **"Rekam lengan yang sehat"** (lengan):
   - belum direkam: penjelasan + **[Rekam tangan sehat]**;
   - sudah: "Tangan kiri sudah direkam (6 Des)." + **[Rekam ulang]**.

   Dipakai sebagai target pribadi dan perbandingan simetri.
7. **Kartu "Pilihan latihan"** (lengan):
   - "Pengingat postur (uji coba)", mati secara bawaan;
   - "Bantu gerakan kecil terlihat lebih besar": Tidak / 1,5× / 2×, dengan petunjuk "alat bantu, bukan pengukuran".
8. **"Contoh gerakan"** (opsional): video contoh dari relawan + keterangan sumber.
9. **Kartu "Keselamatan":** catatan singkat (berhenti bila nyeri; gejala mendadak → 119).
10. **Kartu "Latihan berdiri: perlu pendamping"** (hanya *Berdiri dari duduk*):
    - sakelar **"Ada pendamping di samping saya"**;
    - **[Mulai] terkunci sampai sakelar dinyalakan**.
11. **Tip perintah suara:** "Anda bisa bilang 'berhenti', 'ulangi', atau 'bantuan'."
12. **Aksi utama [Mulai]** → layar kamera.

🔁 **Blok 15:** sebelum [Mulai], muncul **cek keluhan sebelum latihan** (lihat `10_…`).

## 6.2 Layar kamera layar penuh ✅ (semua latihan berbasis kamera)
Layar ini **menutupi seluruh layar** (Fullscreen API; iPhone: "sebesar mungkin"). Tidak ada top bar biasa; diganti
kontrol besar di atasnya.

### Tata letak (wireframe)
```
┌──────────────────────────────────────────────┐
│ [✕ Berhenti]                    [Darurat 🆘] │  ← kontrol besar, semi-transparan
│                                              │
│          (video kamera, dicerminkan)         │
│      + kerangka tangan/badan (landmark)      │
│      + siluet panduan posisi / target        │
│                                              │
│  ┌────────────────────────────┐   ┌───────┐  │
│  │ Instruksi besar (1 baris)  │   │  5/10 │  │  ← hitungan besar
│  └────────────────────────────┘   └───────┘  │
│  [████████░░░░] Seberapa jauh gerakan        │  ← meter
│  Saya dengar: "berhenti"  ·  Dibantu 1,5×    │
│  [Ganti kamera]                   [Selesai]  │  ← sisi tangan kuat
└──────────────────────────────────────────────┘
```

### Urutan keadaan
| # | Keadaan | Yang tampil | Teks contoh |
|---|---|---|---|
| 1 | Menyalakan kamera | Spinner + teks | "Menyiapkan kamera…" |
| 2 | Memuat AI | Spinner + teks | "Menyiapkan AI di perangkat Anda…" |
| 3 | **Panduan posisi** | Siluet tangan/badan + petunjuk kualitas | "Tangan belum terlihat. Arahkan tangan ke kamera." / "Badan belum terlihat. Mundur sedikit." / "Sebagian tubuh keluar layar." / "Kurang terang atau tertutup." Bila sudah pas: "Bagus, tahan posisi ini sebentar…" lalu mulai otomatis; atau tombol **[Saya sudah siap]** |
| 4 | Rekam sisi sehat (bila dipilih) | Hitungan mundur, "Rekaman n dari 3" | "Tunjukkan tangan kiri ke kamera dan buka jari selebar mungkin. Tahan." |
| 5 | **Kalibrasi 2 tahap** | Hitungan mundur | "Posisi awal. Tahan sebentar." → "Sekarang gerakkan sejauh yang nyaman, lalu tahan." · gagal: "Tangan belum terlihat jelas. Kita ulangi, ya." |
| 6 | **Berjalan** | Hitungan besar, meter "Seberapa jauh gerakan", instruksi, diagram jari langsung (latihan jari), jari target ("Sentuh telunjuk"), lencana "Dibantu 1,5×", pengingat postur (bila aktif: "Coba punggung tetap bersandar ke kursi.") | Pelatih suara: "Bagus!", "Sudah separuh jalan.", "Tinggal dua lagi.", "Satu lagi, yang terakhir!", setelah gerakan kurang: "Hampir! Coba sedikit lebih jauh.", 20 detik diam: "Siap kapan pun Anda siap…" |
| 6b | Model pribadi (bila terapis sudah kalibrasi) | Kalimat netral setelah tiap gerakan | "Seperti gerakan yang dilatih bersama terapis" / "Coba lagi seperti yang dilatih…" / "Terima kasih. Terapis akan melihat gerakan ini." (**tanpa nilai bila ragu**) |
| 7 | Dijeda | Lapisan gelap | "Dijeda. Kembali ke REGAIN untuk melanjutkan." (aplikasi disembunyikan) |
| 8 | Kehilangan orang | Petunjuk | "Kami kehilangan Anda di kamera. Tetap di tengah layar, ya." |
| 9 | Selesai | Otomatis saat target tercapai | "Selesai! 10 gerakan. Hebat sekali." (juga diucapkan) |

### Kontrol
| Kontrol | Hasil |
|---|---|
| **[Berhenti]** atau ucapan "berhenti" | Ke Hasil (dengan gerakan yang sudah selesai) |
| "ulangi" | Instruksi diucapkan lagi |
| "bantuan" | Panduan suara singkat + "Untuk darurat, telepon 119." |
| "lanjut" | Ke latihan berikutnya di rencana |
| **[Ganti kamera]** / "Pilih kamera" | Bila lebih dari satu kamera |
| 🔁 **[Darurat]** | Blok 15: harus terjangkau dari layar kamera (ke `#/darurat`, kamera berhenti) |
| Tombol kembali browser / Esc | Keluar layar penuh, latihan berhenti dengan aman |

- Teks "Saya dengar: '…'" tampil saat perintah suara dikenali.
- Lencana **"Mode demo"** bila memakai video contoh sebagai kamera palsu (untuk demo/tes).

### Error kamera (lapisan penuh dengan langkah perbaikan, **bukan** layar kosong)
| Kode | Teks | Aksi |
|---|---|---|
| Izin ditolak | "Izin kamera ditolak. Buka pengaturan browser, izinkan kamera untuk situs ini, lalu coba lagi." + **langkah khusus browser** ("Cara mengizinkan kamera:" iPhone / Android / Samsung / Chrome / Edge / Safari Mac / Firefox) | [Coba lagi] · [Bantuan] |
| Tidak ada kamera | "Kamera tidak ditemukan…" | [Coba lagi] |
| Kamera dipakai | "Kamera sedang dipakai aplikasi lain…" | [Coba lagi] |
| Terputus/dicabut | "Kamera terputus atau izinnya dicabut…" | [Coba lagi] |
| Tidak aman | "Kamera hanya bisa dipakai lewat alamat aman (https)." | — |
| Tidak didukung | "Browser ini belum mendukung kamera. Coba Chrome atau Safari terbaru." | — |
| AI gagal | "Model AI gagal dimuat. Periksa koneksi, lalu coba lagi." | [Coba lagi] |

## 6.3 Hasil latihan ✅
- **Judul** "Latihan selesai" + "Selesai! {n} gerakan. Hebat sekali."
- **Kartu hasil:**
  - **Tangan:** gambar tangan dibandingkan tangan sehat; lengkap/hampir per gerakan; kehalusan dan kestabilan
    **dalam kata-kata**; lama menahan; kecepatan mengetuk.
  - **Lengan:** jangkauan, simetri dibandingkan lengan sehat, pengingat postur yang muncul.
  - **Model pribadi:** "dinilai dengan model versi n".
- **Status simpan** (salah satu):

  | Kondisi | Teks |
  |---|---|
  | Masuk, persetujuan aktif | "Hasil tersimpan dan akan dikirim ke terapis/keluarga." |
  | Tanpa persetujuan | "Hasil tersimpan di perangkat ini saja (izin simpan di server belum aktif)." |
  | Tamu | "Hasil tersimpan di perangkat ini. Buat akun agar terapis bisa melihatnya." |

- **"Bagaimana rasanya sekarang?"**
  - Pilihan: Nyaman, tidak nyeri · Sedikit nyeri atau lelah · **Nyeri sekali**.
  - "Nyeri sekali" → banner "Istirahat dulu · …Jika muncul gejala mendadak, telepon 119."
  - Jawaban ini mempengaruhi rencana besok (lebih ringan/istirahat).
- **Aksi:**

  | Tombol | Tujuan |
  |---|---|
  | **[Main game tangan]** (latihan tangan) | `#/permainan` |
  | **[Latihan lagi]** | Persiapan |
  | **[Ke beranda]** | `#/` |
  | Tautan detail sesi | `#/sesi/:id`, bila sudah terkirim |

- 🔁 **Blok 15:** cek keluhan sesudah latihan menggantikan/memperluas "Bagaimana rasanya" (skala nyeri wajah 0–10,
  lelah, pusing, nyeri dada, lemah baru → tanda bahaya ke Darurat).

## 6.4 Sesi kalibrasi terapis ✅ `#/latihan?calibrate=1&patient=…`
- **Siapa:** terapis terverifikasi, **di perangkat terapis**, pasien duduk di depan kamera.
- Layar kamera yang sama, ditambah **bar label besar** setelah tiap gerakan:
  "Gerakan n: bagaimana?" → **[Lengkap] [Belum lengkap] [Kompensasi] [Lewati]**.
- **Kartu akhir:**
  - gerakan yang belum dilabel bisa dilabeli → **[Simpan dan latih model]**;
  - berhasil: "Model versi n tersimpan" + ketepatan dan persentase "tanpa nilai";
  - atau "label belum cukup";
  - atau "belum terkirim (offline)".
- **Kembali:** → Halaman pasien.
- **Catatan desain:** label harus bisa diketuk cepat tanpa melihat lama (tombol besar, posisi tetap, warna + ikon
  berbeda).

## 6.5 Detail sesi ✅ `#/sesi/:id` (pasien, keluarga, terapis)
1. Ringkasan per percobaan + **"Ringkasan sesi"** (kalimat dari pelatih).
2. **Replay landmark:** gambar garis tangan/badan, bukan video.
   - [Putar]/[Jeda], penggeser waktu;
   - penanda tiap gerakan di garis waktu.
3. **Tabel per gerakan:**
   - jangkauan (ROM);
   - lama tahan;
   - kehalusan (LDLJ);
   - tremor;
   - kecocokan/jari;
   - skor model pribadi (atau "Untuk ditinjau" bila model diam).
4. **Label terapis** (hanya terapis terverifikasi): Lengkap / Belum lengkap / Kompensasi per gerakan.
5. **Error:** tidak berhak / tidak ditemukan → "Halaman tidak ditemukan".

- **Screenshot:** `72-terapis-detail-sesi.png`.
- **Catatan desain:** halaman padat data untuk terapis (desktop/tablet). Tabel harus bisa digulir horizontal di HP.
