# 02: Sistem (System.md)

Dokumen ini adalah "peta mesin" aplikasi: peran, hak akses, kerangka layar, semua URL, dan keadaan global yang
berlaku di semua halaman.

## 1. Platform
- **Aplikasi web progresif (PWA):** dibuka di browser, bisa **dipasang ke layar utama** seperti aplikasi, dan **bisa
  dipakai offline** untuk latihan. Hasil latihan disimpan di perangkat lalu dikirim saat ada internet.
- **Perangkat target:**
  - HP 360 px sampai monitor 27";
  - iPhone/iPad (Safari), Android (Chrome), Windows/macOS (Chrome, Edge, Safari, Firefox).
- **URL memakai tanda pagar:** `https://…/#/latihan`. Di dokumen ini cukup ditulis `#/latihan`.
- **Dua bahasa:** Bahasa Indonesia (utama) dan English. Bahasa terdeteksi otomatis dan bisa diganti sekali ketuk di
  setiap layar.
- **Tiga tema:** terang, gelap, kontras tinggi. Bawaannya mengikuti pengaturan perangkat.
- **Ukuran teks:** 5 tingkat (18–32 px untuk teks isi) plus mode otomatis.
- **Suara:**
  - pemandu suara (TTS) membacakan instruksi;
  - perintah suara: "mulai", "berhenti", "lanjut", "ulangi", "bantuan".

## 2. Peran dan hak akses

| Peran | Cara mendapat akses | Melihat apa |
|---|---|---|
| **Tamu** (tanpa akun) | Langsung | Selamat datang, Masuk, Daftar, Bantuan, Darurat, Pengaturan tampilan, **mencoba latihan** (hasil hanya di perangkat), semua modul latihan, alat bantu |
| **Pasien** | Daftar → onboarding | Semua miliknya: rencana, latihan, progres, catatan terapis, laporan, pengaturan, persetujuan |
| **Keluarga** (caregiver) | Daftar sebagai keluarga → **masukkan kode undangan dari pasien** | Pasien yang menautkannya: progres, sesi, peringatan, ringkasan, laporan. Tidak bisa mengubah program. **Tidak bisa membaca catatan terapis** |
| **Terapis** | Daftar sebagai terapis → **kode undangan** → **diverifikasi admin** | Pasien yang menautkannya: semua data, plus mengubah program, memberi label gerakan, model pribadi, catatan, pengingat, aturan pemberitahuan. Sebelum diverifikasi hanya bisa membaca, seperti keluarga |
| **Admin** | Akun khusus | Katalog dan verifikasi terapis. **Tidak melihat data kesehatan pasien.** (Tidak ada layar admin khusus; lihat `10_…`) |

**Aturan akses:**
- **Pasien pemilik data.** Pasien membuat kode undangan, dan bisa mencabut tautan kapan saja.
- Orang yang tidak berhak tidak diberi tahu bahwa pasien itu ada (halaman "tidak ditemukan").
- **Persetujuan (consent) pasien yang memengaruhi tampilan:**

  | Persetujuan | Mengatur |
  |---|---|
  | `cloud_sync` | Hasil latihan dikirim ke server. Tanpa ini, keluarga dan terapis tidak melihat apa-apa |
  | `caregiver_alerts` | Keluarga menerima peringatan dan notifikasi |
  | `ai_summary` | Ringkasan dan jawaban boleh ditulis dengan bantuan AI |
  | `research` | Data tanpa identitas boleh dipakai untuk penelitian |

  **Semua persetujuan tidak pernah tercentang otomatis.**

## 3. Kerangka aplikasi (muncul di semua halaman, kecuali layar kamera layar penuh)

```
┌──────────────────────────────────────────────────────────────┐
│ [Logo REGAIN]        [Bahasa: English] [Bantuan] [☎ Darurat] │  ← top bar
├──────────────────────────────────────────────────────────────┤
│ (banner global: offline / unggahan menunggu / versi baru)    │
│                                                              │
│  Langkah 1 dari 7            ← opsional (step)               │
│  Judul halaman (H1)                                          │
│  Kalimat pembuka (lead)                                      │
│  … isi: kartu, pilihan, formulir …                           │
│                                                              │
│  [ Aksi utama (lebar penuh) ]                                │
│  [ Aksi kedua ]                                              │
├──────────────────────────────────────────────────────────────┤
│  [Beranda] [Progres] [Bantuan] [Pengaturan]  ← navigasi bawah │  (HP)
└──────────────────────────────────────────────────────────────┘
```

### 3.1 Top bar
| Elemen | Aksi saat diklik |
|---|---|
| Logo + "REGAIN" | Ke Beranda (`#/` bila masuk, `#/selamat-datang` bila tamu) |
| Tombol bahasa ("English" / "Bahasa Indonesia") | **Langsung mengganti bahasa** seluruh aplikasi dan suara; tersimpan |
| Bantuan | `#/bantuan` |
| **Darurat** (merah, ikon telepon) | `#/darurat`. **Wajib ada di setiap layar**, termasuk (target Blok 15) di layar kamera |

### 3.2 Navigasi
- **HP (< 768 px):** bar bawah dengan 4 item (ikon + teks). Item aktif ditandai dengan garis dan warna, tidak hanya
  warna.
- **Tablet/desktop (≥ 768 px):** kolom samping. Posisinya di **sisi tangan yang kuat** (pengaturan "Posisi tombol":
  otomatis dari sisi lemah pasien / kiri / kanan).

| Peran | Item navigasi |
|---|---|
| Tamu | Beranda (→ Selamat datang) · Bantuan · Pengaturan |
| Pasien | Beranda · Progres · Bantuan · Pengaturan |
| Keluarga / terapis | Pasien (→ daftar pasien) · Bantuan · Pengaturan |

### 3.3 Banner global (di atas isi halaman)
| Banner | Kapan muncul | Tombol |
|---|---|---|
| **Offline** | Tidak ada internet | Tidak ada; teks menjelaskan bahwa latihan tetap bisa |
| **Versi baru tersedia** | Ada pembaruan aplikasi. **Tidak pernah muncul saat latihan** | "Perbarui sekarang" (memuat ulang) · "Nanti" |
| **n latihan menunggu dikirim** | Hasil latihan belum terkirim | "Kirim sekarang" (bila online). Teks menjelaskan alasannya: offline / persetujuan belum diberikan / error server |

### 3.4 Aturan pengalihan otomatis
- Tamu membuka halaman yang butuh akun (Beranda, Progres, Onboarding, Tautkan, Halaman pasien, Sesi, Tinjau) → **ke
  Selamat datang**.
- Sudah masuk lalu membuka Selamat datang, Masuk, atau Daftar → **ke Beranda**.
- Pasien yang belum menyelesaikan onboarding membuka Beranda → **ke Onboarding**.
- Setelah **Daftar**: pasien → Onboarding; keluarga/terapis → **Tautkan kode**.
- Setelah **Masuk** → Beranda (pasien: Beranda pasien; keluarga/terapis: daftar pasien).

## 4. Peta situs

```
Tamu
├── Selamat datang  #/selamat-datang
│   ├── Daftar      #/daftar ──(pasien)──▶ Onboarding #/mulai ──▶ Beranda / Latihan pertama
│   │               └──(keluarga/terapis)──▶ Tautkan kode #/tautkan ──▶ Daftar pasien
│   ├── Masuk       #/masuk ──▶ Beranda
│   └── Coba latihan tanpa akun ──▶ #/latihan
├── Bantuan #/bantuan · Darurat #/darurat · Pengaturan #/pengaturan
│
Pasien
├── Beranda #/
│   ├── Rencana hari ini ──▶ #/latihan?ex=… | #/permainan?g=… | #/bicara?task=… | #/wajah?mode=exercise&move=…
│   │                        | #/cermin?move=… | #/amati?ex=… | #/otak?game=… | #/sehari-hari?task=… | #/tes-fungsi | #/sensor
│   ├── Semangat berlatih (streak) · Pelatih ──▶ #/tanya
│   ├── Bicara #/bicara · Terapi cermin #/cermin · Lihat contoh #/amati · Latihan otak #/otak
│   ├── Wajah #/wajah · Permainan #/permainan · Kegiatan sehari-hari #/sehari-hari
│   └── Alat bantu lainnya: #/papan · #/tangan-lemah · #/jurnal · #/tes-fungsi · #/sensor · #/otot · #/belajar
├── Progres #/progres
├── Pengaturan #/pengaturan (tampilan, perangkat, notifikasi, privasi, aturan pemberitahuan, keluarga, akun)
├── Bantuan #/bantuan
└── Darurat #/darurat
│
Keluarga / Terapis
├── Daftar pasien #/ (diurutkan menurut triase)
│   └── Halaman pasien #/pasien/:id
│       ├── Detail sesi #/sesi/:id
│       ├── Tanya pelatih untuk pasien ini #/tanya?patient=:id
│       ├── (terapis) Tinjau gerakan #/tinjau/:id
│       └── (terapis) Sesi kalibrasi #/latihan?calibrate=1&patient=:id&ex=…&side=…
├── Tautkan pasien baru #/tautkan
├── Pengaturan · Bantuan · Darurat
```

## 5. Daftar semua URL

| URL | Nama halaman | Siapa | Status | Dokumen |
|---|---|---|---|---|
| `#/selamat-datang` | Selamat datang | tamu | ✅ | 04 |
| `#/masuk` | Masuk | tamu | ✅ | 04 |
| `#/daftar` | Daftar | tamu | ✅ | 04 |
| `#/mulai` | Onboarding (7 langkah) | pasien baru | ✅ 🔁 | 04 |
| `#/` | Beranda (pasien) / Daftar pasien (keluarga, terapis) | masuk | ✅ 🔁 | 05, 09 |
| `#/progres` | Progres | pasien | ✅ | 05 |
| `#/latihan` | Latihan gerak (setup → kamera → hasil) | semua | ✅ 🔁 | 06 |
| `#/permainan` | Permainan tangan dan lengan | semua | ✅ | 07 |
| `#/wajah` | Wajah: cek dan latihan | semua | ✅ | 07 |
| `#/bicara` | Latihan bicara | semua | ✅ | 07 |
| `#/otak` | Latihan otak | semua | ✅ | 07 |
| `#/cermin` | Terapi cermin | semua | ✅ | 07 |
| `#/amati` | Lihat, bayangkan, lakukan | semua | ✅ | 07 |
| `#/sehari-hari` | Kegiatan sehari-hari (benda sungguhan) | semua | ✅ | 07 |
| `#/tes-fungsi` | Tes fungsi tangan mingguan | semua | ✅ | 07 |
| `#/sensor` | Ponsel sebagai sensor | semua | ✅ | 07 |
| `#/otot` | Permainan sensor otot (EMG) | semua | ✅ | 07 |
| `#/papan` | Papan komunikasi | semua | ✅ | 08 |
| `#/tangan-lemah` | Pakai tangan yang lemah | semua | ✅ | 08 |
| `#/jurnal` | Jurnal suasana hati dan lelah | semua | ✅ | 08 |
| `#/belajar` | Menelan dan berjalan (edukasi) | semua | ✅ | 08 |
| `#/tanya` | Tanya pelatih | masuk | ✅ | 08 |
| `#/pengaturan` | Pengaturan | semua | ✅ 🔁 | 04 |
| `#/bantuan` | Bantuan | semua | ✅ | 04 |
| `#/darurat` | Darurat (BE-FAST) | semua | ✅ 🔁 | 04, 10 |
| `#/tautkan` | Tautkan dengan kode | keluarga, terapis | ✅ | 04 |
| `#/pasien/:id` | Halaman pasien | keluarga, terapis | ✅ | 09 |
| `#/sesi/:id` | Detail sesi | pasien, keluarga, terapis | ✅ | 09 |
| `#/tinjau/:id` | Tinjau gerakan (model pribadi) | terapis | ✅ | 09 |
| `#/galeri` | Galeri komponen (untuk desainer dan tes) | semua | ✅ | 04 |
| (URL lain) | Halaman tidak ditemukan | semua | ✅ | 04 |
| 🆕 `#/cek-befast` *(usulan)* | Cek mandiri BE-FAST | semua | Blok 15 | 10 |
| 🆕 `#/persetujuan` *(usulan)* | Pusat persetujuan | pasien | Blok 15 | 10 |

**Parameter URL yang dipakai antarhalaman** (agar desain tahu halaman bisa dibuka "sudah terisi"):

| Halaman | Parameter |
|---|---|
| `#/latihan` | `ex` (latihan), `side` (kiri/kanan), `reps` dan `sets` (dosis hari ini dari rencana), `framing`, `cues=1` (pengingat postur), `amp` (pembesaran gerakan), `autocal=1` (mode demo/tes, berlabel di layar), `calibrate=1&patient=&n=&caution=` (sesi kalibrasi terapis) |
| `#/permainan` | `g` (bloom/catch/pop/balloon), `side`, `amp` |
| `#/bicara` | `task` |
| `#/wajah` | `mode=exercise`, `move` |
| `#/cermin` | `move`, `side`, `quick=1` |
| `#/amati` | `ex`, `side` |
| `#/otak` | `game`, `seed`, `pointer=hand` |
| `#/sehari-hari` | `task`, `side`, `reps` |
| `#/tanya` | `patient` (untuk keluarga/terapis) |

## 6. Keadaan global yang harus didesain di semua halaman data

| Keadaan | Tampilan sekarang | Catatan desain |
|---|---|---|
| **Memuat** | Indikator berputar + teks "Memuat…" | Sebaiknya kerangka (skeleton) yang tenang; tanpa animasi kencang (hormati *reduced motion*) |
| **Kosong** | Komponen *Empty*: ikon + judul + penjelasan + tombol tindakan | Contoh: "Belum ada latihan minggu ini" → [Mulai latihan] |
| **Error** | Banner merah: apa yang terjadi + apa yang harus dilakukan + tombol "Coba lagi" | Satu atau dua kalimat, tanpa kode teknis |
| **Offline** | Banner offline + data dari perangkat | Fitur yang butuh internet menjelaskan dirinya (mis. Tanya pelatih) |
| **Tidak berhak / tidak ada** | "Halaman tidak ditemukan" + [Ke beranda] | Tidak membocorkan bahwa data itu ada |
| **Belum disetujui** (tanpa `cloud_sync`) | "Tersimpan di perangkat ini" + penjelasan | Ajak ke Pengaturan → Privasi |
| **Mode demo** 🆕 | — | Lencana "Data contoh / demo" yang selalu terlihat (Blok 17) |

## 7. Notifikasi
- **Di aplikasi:** "Tanda yang perlu dilihat" di halaman pasien (keluarga/terapis), dan banner di Beranda pasien
  (pengingat terlewat, hari latihan lebih ringan).
- **Notifikasi perangkat (Web Push):**
  - teksnya umum: "Ada pemberitahuan baru. Buka aplikasi untuk melihatnya";
  - tanpa detail kesehatan di layar kunci;
  - mengetuknya membuka aplikasi;
  - non-darurat ditahan selama **jam tenang** (bawaan 21.00–07.00 WIB); tanda bahaya selalu langsung dikirim.
- **Pengingat lokal:** tangan lemah, jurnal, menelan, berjalan. Muncul saat aplikasi terbuka; yang terlewat ditampilkan
  saat aplikasi dibuka.

**Jenis peringatan:**

| Jenis | Muncul bila |
|---|---|
| Tanda bahaya | Dari jawaban cek keluhan |
| BE-FAST positif | Dari halaman Darurat |
| Nyeri tinggi | Nyeri ≥ 7/10 setelah latihan |
| Tidak berlatih | Tidak berlatih N hari |
| Penurunan performa | Gerakan menurun |
| Wajah berubah | Berbeda dari biasanya |
| Suasana hati rendah | 3 hari berturut-turut |
