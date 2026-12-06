# 12: Aksesibilitas, token desain, responsif

## 12.1 Batas yang TIDAK BOLEH dilanggar
Pengguna utama adalah lansia pascastroke. Batas ini diuji otomatis (axe, Lighthouse ≥ 95, tes kontras token). Desain
yang melanggarnya akan gagal *build*.

| Bidang | Aturan |
|---|---|
| **Teks** | Isi **20 px** bawaan, **minimal 18 px** di ukuran terkecil, maksimal **32 px** (5 tingkat: 0,9 · 1 · 1,2 · 1,4 · 1,6). Judul ikut membesar. Tinggi baris ≥ 1,5; panjang baris ≤ ~60 karakter; rata kiri; tanpa paragraf huruf kapital semua; tanpa font tipis |
| **Teks 200%** | Tata letak tetap utuh tanpa gulir horizontal dan tanpa tombol terpotong |
| **Target sentuh** | ≥ **56 × 56 px**, jarak ≥ 8 px; aksi utama ≥ **64 px** tinggi, **lebar penuh di HP** |
| **Satu tangan** | Aksi utama di **sisi tangan yang kuat** (pengaturan Otomatis/Kiri/Kanan; tata letak dicerminkan) |
| **Gestur** | Tanpa cubit, tanpa tekan-lama saja, tanpa geser saja, tanpa ketukan presisi |
| **Waktu** | Tanpa batas waktu membaca/menjawab; jeda ada di mana-mana; ketukan ganda tak sengaja diabaikan (tremor) |
| **Kontras** | Teks ≥ **4,5 : 1**, bagian UI/grafik/cincin fokus ≥ **3 : 1**, di **ketiga tema** |
| **Warna** | **Tidak pernah** jadi satu-satunya penanda makna; selalu dengan ikon/teks/pola (buta warna umum pada lansia) |
| **Ikon** | Selalu dengan teks; tidak ada tombol ikon saja (kecuali × dengan label tersembunyi + teks di dekatnya) |
| **Tema** | Terang, gelap, **kontras tinggi**; bawaan mengikuti perangkat; hormati *reduced motion*, *prefers-contrast*, *forced colors* |
| **Bahasa** | ID ⇄ EN, satu ketuk dari setiap layar; desain harus muat untuk **teks Inggris dan Indonesia** (Indonesia biasanya 20–30% lebih panjang) |
| **Layar kamera** | Layar penuh; teks di atas video ≥ 24 px dengan scrim; hanya satu baris instruksi |
| **Konfirmasi** | Untuk aksi yang merusak (hapus akun, cabut akses); selain itu lebih baik bisa dibatalkan |
| **Suara** | Setiap instruksi bisa dibacakan; perintah suara mulai/berhenti/lanjut/ulangi/bantuan |
| **Beban kognitif** | Satu tugas per layar; penanda "Langkah 2 dari 5"; posisi Kembali/Bantuan/Darurat konsisten |
| **Darurat** | Tombol Darurat terlihat di **setiap** layar (top bar; layar kamera 🆕) |

## 12.2 Token desain sekarang
- **Lokasi:** `packages/ui-tokens/src/tokens.ts` (salinan JSON: `lampiran/token_desain_saat_ini.json`).
- **Cara pakai:** ganti nilai token → `pnpm --filter @regain/ui-tokens build` → seluruh aplikasi ikut. Tes kontras
  otomatis menolak warna yang tidak lolos AA.

### Warna (nama peran, bukan nama warna)
| Token | Terang | Gelap | Kontras tinggi | Fungsi |
|---|---|---|---|---|
| bg | #fbfaf7 | #121614 | #000000 | Latar halaman |
| surface / surface2 | #ffffff / #eef3f0 | #1c221f / #26302b | #000000 / #1a1a1a | Kartu, input / bagian halus |
| text / muted | #1d1f1e / #4a514e | #eef1ef / #b9c2bd | #ffffff / #ffffff | Teks / teks kedua (tetap ≥ 4,5 : 1) |
| border / borderStrong | #d9dcd8 / #6b7470 | #36403b / #8b9690 | #ffffff | Pemisah / garis kontrol (≥ 3 : 1) |
| primary / onPrimary | #0f5c4d / #fff | #6fd1b5 / #08261f | #ffff00 / #000 | Aksi utama, tautan, terpilih |
| primarySoft / onPrimarySoft | #d6efe7 / #0b3d33 | #1f4a3f / #d6f5ea | #333300 / #ffff00 | Latar pilihan terpilih |
| danger / onDanger | #b3261e / #fff | #ff8a80 / #3b0906 | #ff6b6b / #000 | **Darurat**, hapus |
| ok / warning / error | #1f6f3a / #8a4b00 / #a3241b | #7fd49a / #ffc46b / #ff8a80 | #00ff66 / #ffd400 / #ff8080 | Status |
| focus | #b35c00 | #ffb35c | #00ffff | Cincin fokus |
| chart1–4 | Okabe-Ito (#0072b2, #b35900, #00795a, #8e4585) | versi terang | versi neon | Grafik, aman untuk buta warna |

### Lainnya
| Kelompok | Nilai |
|---|---|
| **Font** | **Atkinson Hyperlegible Next** (dirancang untuk penglihatan rendah, I/l/1 dan O/0 berbeda; disimpan lokal). Boleh diganti dengan font terbuka lain yang setara keterbacaannya dan mendukung Bahasa Indonesia; sertakan alasannya |
| **Ukuran (rem, skala 1; 1 rem = 16 px)** | small 1,125 (18 px) · body 1,25 (20 px) · lead 1,4 · h3 1,4 · h2 1,6 · h1 2 · display 3,5 |
| **Tebal** | 400 / 700 / 800 |
| **Jarak** | 1 = 0,5 rem · 2 = 1 rem · 3 = 1,5 rem · 4 = 2,5 rem · 5 = 4 rem |
| **Sudut** | sm 10 px · md 16 px · lg 24 px · pill |
| **Bayangan** | elevation 1–3 |
| **Gerak** | fast 120 ms · base 200 ms · slow 320 ms (0 bila *reduced motion*) |
| **Sentuh** | min 56 px · primary 64 px · gap 8 px |
| **Layar kamera** (selalu gelap) | bg #000, teks #fff, scrim 55%, aksen #6fd1b5, lencana kuning #ffd54a / teks hitam, kerangka tangan toska, lengan kuning, teks minimal 24 px |

Saat ini **belum ada identitas merek** (logo, ilustrasi, warna merek). Itu sepenuhnya ruangmu.

## 12.3 Responsif
- **Breakpoint kode:**

  | Lebar | Tata letak |
  |---|---|
  | < 768 px | HP: navigasi bawah, satu kolom |
  | ≥ 768 px | Tablet: navigasi samping di sisi tangan kuat |
  | ≥ 1180 px | Desktop |

- Isi halaman dibatasi ±48 rem di tengah. Untuk halaman terapis yang padat data, kamu boleh mengusulkan tata letak
  lebar.
- **Ukuran yang divalidasi:** 360, 390, 768, 820, 1024, 1180, 1366, 1920 px; potret dan lanskap.
- **Perangkat target:**
  - iPhone (Safari);
  - iPad (Safari, *split view*);
  - Android HP/tablet (Chrome);
  - Windows (Chrome/Edge);
  - macOS (Safari/Chrome);
  - Firefox.
- **Layar kamera:** HP potret untuk tangan di meja; lanskap/tablet/laptop untuk badan (setengah badan). Desain kedua
  orientasi.
- **Frame yang disarankan:**

  | Kebutuhan | Frame |
  |---|---|
  | Minimum | 390 × 844 (HP) dan 1440 × 900 (desktop) |
  | Plus | 768 × 1024 (tablet) dan 360 px (HP kecil) |

  Setiap layar utama dibuat dalam **terang, gelap, kontras tinggi**, dan dicek pada **teks terbesar** (skala 1,6).

## 12.4 Serah terima ke kode (supaya desainmu langsung terpakai)
1. **Token:** kirim sebagai **JSON** (format Tokens Studio / Figma Variables) dengan nama peran seperti tabel di atas.
   Tim memetakannya ke `tokens.ts`. Tambah token baru boleh (mis. `brand`, `illustrationBg`); sebutkan fungsinya.
2. **Komponen:** desain per komponen di `11_…` lengkap dengan keadaannya. Developer hanya mengubah gaya
   (`app.css` + `ui.tsx`), logika tidak disentuh.
3. **Layar:** beri nama frame sesuai rute ("`#/latihan` · Persiapan · HP · Gelap").
4. **Teks:** bila ingin mengubah kata, tulis di kolom baru di `teks_ui_id_en.csv` (kolom `usulan_id`, `usulan_en`)
   dengan `key` yang sama, supaya bisa langsung dimasukkan.
5. **Ilustrasi/ikon:** SVG (ringan, bisa diwarnai token), dengan lisensi jelas. Lottie boleh asal ada versi diam
   untuk *reduced motion*.
6. **Yang tetap:** urutan langkah, logika keselamatan, batas aksesibilitas, isi persetujuan (bawaan mati), "bukan
   diagnosis", tombol 119 pertama.
