# Playbook Hacking Day: membangun ulang REGAIN dalam 24 jam

**Aturan final (guidebook, ringkas di `docs/01_CONTEXT_LOMBA.md`).** Produk fungsional **hanya boleh dibangun selama
Hacking Day**; progres sebelumnya tidak boleh dibawa. Repo diundang ke panitia di awal. Ada 4 checkpoint commit (tiap 6
jam). Model/API pihak ketiga boleh; aset wajib open source atau public domain.

Jadi yang kita bawa adalah **pengetahuan**: keputusan, versi, spesifikasi algoritma, jebakan yang sudah ditemui, dan
urutan prompt. Kodenya ditulis ulang di tempat. Semua yang tertulis di sini sudah dibuktikan di spike (Blok 00–16).
**Semua pertanyaan "boleh bawa apa" ada di §8 dan wajib dikonfirmasi di Technical Meeting (18 Jan 2027).**

---

## 1. Yang membuat rebuild cepat (pelajaran dari spike)

1. **Thin slice dulu, lalu melebar.** Satu jalur penuh (kamera → hitung repetisi → simpan → terlihat terapis) lebih
   bernilai daripada satu modul sempurna. Juri menilai fungsionalitas 25%, dan *demo tidak boleh error*.
2. **Latihan sebagai data**, bukan kode per latihan. Satu mesin generik (sinyal → kalibrasi → state machine repetisi)
   ditambah tabel definisi latihan. Latihan baru = satu baris data.
3. **AI di perangkat (browser)**, server hanya angka. Tidak ada GPU server, tidak ada antrean video, privasi beres.
4. **Satu bahasa sumber teks** (Bahasa Indonesia) + kunci i18n sejak jam pertama. Menambah EN di akhir itu murah,
   memisahkan teks dari kode di akhir itu mahal.
5. **Uji dengan video dataset sebagai kamera palsu** (`--use-file-for-fake-video-capture`). Tanpa ini, setiap
   perubahan harus dicoba dengan tangan sendiri di depan kamera, yang lambat dan tidak bisa diulang.

## 2. Model, versi, URL, lisensi (dipakai di spike, terbukti jalan)

| Fungsi | Pilihan | Versi | Sumber | Lisensi |
|---|---|---|---|---|
| Pose, tangan, wajah (di browser) | MediaPipe Tasks Vision: Pose Landmarker (full; lite untuk HP lemah), Hand Landmarker, Face Landmarker (+ blendshapes) | npm `@mediapipe/tasks-vision` **1.3.0** | Model `.task`: `https://storage.googleapis.com/mediapipe-models/...` (path persis di `apps/web/scripts/prepare-assets.mjs`) | Apache-2.0 |
| Deteksi benda (gelas, mangkuk) | MediaPipe Object Detector EfficientDet-Lite2 int8 (dipilih lewat BM-OBJ-1) | sama | sama | Apache-2.0 |
| Pengenalan ucapan | Whisper **base** (ONNX q8, onnx-community), dijalankan dengan Transformers.js | `@huggingface/transformers` **4.3.2** | `https://huggingface.co/onnx-community/whisper-base` (dikunci per commit + SHA-256) | MIT |
| Analisis suara | Kode sendiri, setara Praat: intensitas, pitch (autokorelasi), nuklei suku kata, HNR | — | spesifikasi di §4.5 | milik tim |
| LLM (opsional, ringkasan & tanya pelatih) | Anthropic Claude, mati secara bawaan; selalu ada template tanpa LLM | `claude-opus-5-5` | API | sesuai ketentuan penyedia |
| Font | Atkinson Hyperlegible Next | @fontsource 5.x | npm | SIL OFL |
| Video contoh gerakan | VR-AOT (avatar) | — | dataset VR-AOT | **CC BY 4.0** (wajib atribusi) |

**Jangan dibawa ke final tanpa konfirmasi lisensi:** klip dataset *upper-limb exercise videos* (lisensi belum jelas,
`docs/audit/LICENSES.md`). Untuk demo final pakai rekaman anggota tim sendiri (persetujuan tertulis) atau VR-AOT.

## 3. Arsitektur minimum (yang dibangun ulang)

```
Browser (PWA, React + Vite + TypeScript)
  ├─ Web Worker: MediaPipe (pose/hand/face)  → landmark per frame
  ├─ Mesin latihan (TypeScript murni): sinyal → One Euro → kalibrasi → state machine repetisi → metrik
  ├─ Worker suara: Whisper (Transformers.js) + analisis akustik
  ├─ IndexedDB outbox (offline) ──sync idempoten──▶
FastAPI (Python) + Postgres            ← hanya angka (repetisi, sudut, skor), dengan persetujuan
  ├─ auth cookie, peran pasien/keluarga/terapis, tautan dengan kode undangan
  ├─ program terapis (versi), rencana harian adaptif (aturan), peringatan
Caddy (HTTPS lokal, wajib untuk kamera di HP via Wi-Fi)
```

**Kalau waktu sangat sempit:** backend boleh diganti satu file FastAPI + SQLite. Kontrak sync tetap sama (§4.7).

## 4. Algoritma inti (spesifikasi + pseudo-code)

### 4.1 Sinyal dari landmark (koordinat ternormalisasi 0..1)
- `hand_openness` = rata-rata jarak 4 ujung jari ke pergelangan ÷ panjang telapak (pergelangan→MCP jari tengah).
  Tidak bergantung jarak kamera.
- `elbow_angle` = sudut di siku antara bahu dan pergelangan (pose).
- `arm_elevation` = sudut di bahu antara batang tubuh (bahu→pinggul) dan lengan atas (bahu→siku).
- `hand_size` = ln(panjang telapak). Dipakai untuk gerakan *ke arah kamera* (meluruskan siku dari depan). Ini
  pelajaran spike: tinggi tangan tidak membedakan lengkap vs tidak, ukuran tangan membedakan (AUC 0,79–0,93).
- `pinch` = 1 − jarak(ibu jari, telunjuk) ÷ panjang telapak, dipotong ke 0..1.
- **Sisi tubuh:** label "Left/Right" MediaPipe adalah sisi anatomis pada gambar yang **tidak** dicerminkan. Tampilan
  dicerminkan untuk pengguna, metrik tidak.

### 4.2 Penghalusan: One Euro filter (Casiez dkk., 2012)
```
alpha(cutoff, dt) = 1 / (1 + 1/(2π·cutoff) / dt)
dx  = (x − x_prev) / dt
edx = edx_prev + alpha(dCutoff, dt) · (dx − edx_prev)
cutoff = minCutoff + beta · |edx|        // default minCutoff 1.0, beta 0.02, dCutoff 1.0
y = y_prev + alpha(cutoff, dt) · (x − y_prev)
NaN (tangan hilang) → reset filter, keluarkan NaN
```

### 4.3 Kalibrasi (per orang, per latihan)
- Kumpulkan sinyal ~6 detik saat orang melakukan gerakan beberapa kali.
- `rest = persentil 5`, `target = persentil 95` (dibalik bila arah gerakan menurun). Minimal 10 frame terlacak.
- `progress = (nilai − rest) / (target − rest)`. Semua latihan jadi "0 = istirahat, 1 = target".
- Target pribadi juga bisa diambil dari **sisi yang sehat** (rekam tangan/lengan sehat, lalu bandingkan).

### 4.4 State machine repetisi (dengan histeresis)
```
config: start 0.2, enter 0.8, exit 0.3, dwell 250 ms, gap 1000 ms
REST      --progress ≥ start-->            RISING (catat mulai, peak)
RISING    --progress ≥ enter selama dwell--> TARGET
RISING    --progress < start-->            REST + event "partial" (hampir; untuk semangat, bukan gagal)
TARGET    --progress ≤ exit-->             RETURNING
RETURNING --progress > exit-->             TARGET
RETURNING --≤ exit selama dwell-->         REST + event "rep" (count++)
NaN lebih lama dari gap saat bukan REST --> REST + "aborted" (jangan mengarang repetisi)
```

### 4.5 Metrik
- **Per repetisi:** ROM (puncak), lama tahan, kehalusan = LDLJ (log dimensionless jerk; makin dekat 0 makin halus),
  tremor (energi frekuensi tinggi), ritme ketukan (rate + CV interval).
- **Simetri:** sisi lemah ÷ sisi sehat (wajah: blendshape kiri/kanan; lengan: jangkauan vs rekaman lengan sehat).
- **Wajah (asimetri):** fitur `mouth_v` (beda tinggi sudut mulut ÷ jarak antar-mata) dan blendshape `frown` paling
  informatif (BM-FACE-1). Bandingkan dengan **baseline pribadi** (z ≥ 3 = berbeda; z ≥ 4 di ≥ 2 ekspresi = sangat
  berbeda), jangan dengan populasi.
- **Suara:**
  - lama fonasi maksimal dari pitch bersuara terpanjang;
  - pa-ta-ka: nuklei suku kata dari puncak intensitas dengan dip ≥ 2 dB, lalu rate dan CV;
  - kejelasan kalimat: Whisper dengan **daftar kata target** (closed-set), skor per kata.

  Free ASR mengubah "kucing" jadi "Buking". Pelajaran spike.

### 4.6 Model pribadi (pembeda utama, M11)
- **Data:** fitur per repetisi (rentang, maksimum, kecepatan, pergeseran badan) dan label terapis (Lengkap / Belum
  lengkap / Kompensasi).
- **Model:** regresi logistik kecil per pasien × latihan, dilatih di browser. Imputasi median dipakai **sama** saat
  latih dan prediksi (bug spike).
- **Abstain:** model tidak memberi nilai bila probabilitas di zona ragu atau gerakan jauh dari semua contoh (z-score
  fitur, OOD). Diam lebih jujur daripada nilai palsu.
- **Bukti:**
  - model pribadi AUC 0,94–1,00, dibanding ambang umum 0,54–0,77 (491 video publik);
  - literatur: ~50% lintas orang vs >90% per orang (Frontiers Med 2025).

### 4.7 Sync offline (idempoten)
- Setiap sesi/percobaan/repetisi punya UUID buatan klien. Server melakukan upsert per id (`created / updated /
  unchanged`).
- Outbox di IndexedDB dikirim ulang saat online. Kiriman ganda aman.

### 4.8 Keselamatan (wajib ada di final, juri menilai human-centered)
- **Darurat:** tombol 119 di setiap layar. Satu ketuk, `tel:119`, bekerja offline.
- **Cek keluhan sebelum latihan:**
  - tanda bahaya (nyeri dada, lemah baru, pusing mendadak, jatuh) → stop, lalu buka Darurat;
  - nyeri ≥ 7 → istirahat.
- **Tidak pernah** menulis "Anda baik-baik saja" / "normal".

## 5. Jebakan yang sudah kita alami (hemat jam-jam berharga)

| Jebakan | Gejala | Solusi |
|---|---|---|
| ≥ 3 task MediaPipe dalam satu worker | "ModuleFactory not set" | Simpan factory hasil import pertama; pulihkan sebelum membuat task berikutnya |
| GPU "palsu" (software rendering) | 2 FPS | Ukur 8 frame pertama; bila lambat, buat ulang worker dengan delegate CPU |
| Fullscreen | Gagal bila stage belum tampil / tanpa gestur | Tampilkan stage dulu (flushSync), lalu requestFullscreen di dalam handler klik; iOS tidak punya Fullscreen API → CSS layar penuh |
| Pose mengunci kain/baju tergantung | Lengan "melompat" | Jangkar orang (ukuran bahu & posisi awal), tolak lompatan besar |
| Meluruskan siku dari depan | Tidak terdeteksi | Pakai `hand_size`, bukan tinggi tangan |
| FPS rendah (HP murah, CPU sibuk) | Median/EMA berbasis jumlah frame jadi lambat | Semua jendela berbasis waktu (ms), bukan jumlah frame |
| Whisper bebas | Kata Indonesia jadi kata lain | Closed-set terhadap teks target; encoder sekali per rekaman |
| Workbox precache WASM 15 MB | Build gagal | Model & WASM pakai runtime CacheFirst, bukan precache |
| Ketukan ganda (tremor) | Satu ketukan menjawab dua pertanyaan | Debounce 450 ms per tombol; tes E2E menunggu seperti manusia |
| Teks 32 px | Grid meluber di HP 360 px | `minmax(0, 1fr)`; uji ukuran teks terbesar sejak awal |
| Zona waktu | Laporan "hari ini" salah antara 00:00–07:00 WIB | Hitung hari dalam WIB di server |
| Lock dependency | Rebuild menarik versi baru yang merusak (opentelemetry) | `requirements.lock` dan `pnpm-lock` sejak jam pertama |
| Izin sensor gerak di Chrome desktop | "denied" padahal tidak punya sensor | Anggap "tidak ada sensor" kecuali iOS |
| Klip dataset sebagai kamera palsu | Latihan siku hanya terhitung dengan bantuan gerakan 1,5× | Untuk demo pakai bantuan 1,5× atau rekaman tim; selidiki target kalibrasi |

## 6. Rencana 24 jam untuk 4 orang

**Peran:**
- **A:** vision dan mesin latihan.
- **B:** backend dan data.
- **C:** UI/UX (pemilik token dan komponen).
- **D:** bicara, keselamatan, QA, demo, pitch.

| Jam | A (vision) | B (backend) | C (UI/UX) | D (speech/QA/pitch) |
|---|---|---|---|---|
| 0–1 | Setup repo, Vite+React+TS, undang panitia | FastAPI + Postgres/SQLite + Caddy HTTPS | Token (warna, ukuran teks, tombol 56 px), shell + top bar Darurat | Cek kamera palsu dari video tim; skrip E2E pertama |
| 1–6 | Worker MediaPipe tangan → sinyal → kalibrasi → repetisi; layar kamera penuh | Auth, peran, sesi + sync idempoten | Beranda pasien, setup latihan, hasil | Halaman Darurat (119, BE-FAST), cek keluhan sebelum latihan |
| **6 · Checkpoint 1** | **Jalur tipis: buka → latihan tangan → hitung → hasil tersimpan** | | | |
| 6–12 | Lengan (pose) + bantuan gerakan; 2 permainan | Program terapis, tautan kode undangan, halaman pasien | Onboarding (persetujuan tidak pernah tercentang), keluarga | Latihan bicara: vokal + kalimat bermakna (Whisper closed-set) |
| **12 · Checkpoint 2** | **Pasien, keluarga, terapis saling terhubung; 2 modul gerak + bicara** | | | |
| 12–18 | Model pribadi + label terapis + abstain; wajah (baseline pribadi) | Rencana adaptif (aturan dengan alasan), peringatan, PDF | Progres (grafik + tabel), tema gelap/kontras, EN | Offline outbox; E2E golden journey 1 dan 4 |
| **18 · Checkpoint 3** | **Pembeda utama (model pribadi) jalan di demo** | | | |
| 18–22 | Perbaikan bug dari E2E; mode kamera contoh untuk demo | Seed data sintetis + mode demo | Polesan layar jalur demo | Video demo ≤ 5 menit, deck pitch |
| 22–24 | **Freeze fitur.** Hanya perbaikan bug | | | Latihan pitch 5 menit × 3 |
| **24 · Checkpoint 4** | **Tag rilis; demo dijalankan 2× tanpa error** | | | |

**Tingkat cakupan dan garis potong:**
- **Wajib (must):** latihan tangan + lengan dengan kamera, hitungan + suara pemandu, Darurat 119, cek keluhan, sync ke
  terapis, program terapis, dua bahasa (minimal teks ID lengkap), teks besar.
- **Sebaiknya (should):** model pribadi + label terapis (pembeda!), latihan bicara kalimat bermakna, keluarga +
  peringatan, offline.
- **Bisa (could):** wajah, otak, cermin, kegiatan sehari-hari, PDF, LLM.

**Garis potong:**
1. Jam 12, bila jalur tipis belum stabil: buang semua *could*.
2. Jam 18, bila model pribadi belum jalan: tampilkan label terapis + "ditinjau terapis" tanpa melatih model.
3. Jam 22: freeze, apa pun keadaannya.

## 7. Urutan prompt Claude Code (masing-masing ~1–2 jam)
Setiap prompt dimulai dengan menempel §2–§5 playbook ini sebagai konteks. Tulis dalam bahasa Inggris agar ringkas.

1. *"Scaffold a pnpm monorepo: apps/web (Vite, React 19, TypeScript, PWA), apps/api (FastAPI, SQLAlchemy, Postgres),
   Caddy with local HTTPS, docker compose with healthchecks, Makefile up/test/e2e. Design tokens package with
   text scale (18–32 px), touch 56 px, light/dark/contrast. i18n with ID source + EN typed against it."*
2. *"Camera stage: getUserMedia with plain bilingual errors (denied with per-browser steps, busy, no camera,
   insecure), fullscreen with iOS fallback, a MediaPipe tasks-vision 1.3.0 module worker (hand, pose) with GPU→CPU
   fallback after an 8-frame probe. Playwright with a fake camera file from a video."*
3. *"Exercise engine as data: signals (§4.1), One Euro (§4.2), percentile calibration (§4.3), rep state machine (§4.4),
   per-rep metrics. Unit tests on synthetic signals. Exercise setup → stage → result screens with voice coaching."*
4. *"Backend: cookie auth (argon2id), roles patient/caregiver/therapist, invite-code links, consent events (never
   pre-ticked), idempotent sync of sessions/attempts/reps by client UUIDs, therapist programme versions. Authz tests
   per route × role."*
5. *"Offline outbox in IndexedDB with flush on online and after each exercise; banner with count; no duplicates (E2E:
   go offline mid-exercise)."*
6. *"Safety: Emergency page (tel:119 first, BE-FAST checklist, onset time, works offline) reachable from every screen
   including the camera stage; pre-session symptom check that stops on red flags."*
7. *"Therapist: patient list with triage, patient page with sessions, programme editor, labelling of movements;
   personal logistic model per patient × exercise with abstention (§4.6), trained in the browser."*
8. *"Speech: record with level meter and auto stop, sustained vowel and target-phrase practice with Whisper base
   closed-set scoring (§4.5), result with per-word chips and replay."*
9. *"Adaptive daily plan from the programme (rules with a reason sentence), progress charts with table fallback,
   caregiver view with alerts."*
10. *"Demo mode: synthetic seed, one-tap presenter path, sample-camera fallback (canvas.captureStream of a clip).
    Golden E2E journeys; fix every failure."*

## 8. Pertanyaan untuk Technical Meeting (wajib dikonfirmasi)
1. Bolehkah membawa **dokumen dan prompt** (playbook ini, PRD, spesifikasi algoritma)?
2. Bolehkah membawa **model hasil fine-tune/kalibrasi kami sendiri** (bobot), atau hanya model publik?
3. Bolehkah memakai **template/boilerplate** publik (mis. Vite template) dan **library** open source sebebasnya?
4. Bolehkah memakai **rekaman video/suara anggota tim** yang dibuat sebelum acara sebagai data uji dan demo?
5. Apakah **dataset publik** (VR-AOT CC BY 4.0, dataset latihan lengan) boleh dipakai bila lisensinya mengizinkan?
6. Apakah **commit checkpoint** harus di branch utama, dan apakah force-push dilarang?
7. Format demo: boleh **video cadangan** bila kamera/Wi-Fi lokasi gagal?
8. Apakah **akses internet** tersedia stabil (untuk unduh model ±150 MB), atau kami harus membawa salinan model di
   laptop (bolehkah)?
9. Bolehkah memakai **asisten AI coding** (Claude Code) selama Hacking Day?
10. Apakah produk final harus bisa **di-deploy publik**, atau cukup berjalan di laptop tim?
