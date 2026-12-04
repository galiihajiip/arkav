# 00 — Cara menjalankan blok prompt

## Persiapan (sekali)
1. Install: Docker Desktop, Node LTS, Python 3.11/3.12, `uv` atau `pip`, `ffmpeg`, `git`, `gh` (opsional), dan Claude Code.
2. Struktur awal (kondisi sekarang): semua repo & dataset ada langsung di `~/Projects/regain/`.
   Blok 00 akan memindahkannya ke `references/` (setelah kamu konfirmasi).
3. Ekstrak `REGAIN_setup_pack.zip` di `~/Projects/regain/`.
4. Jalankan `claude` dari `~/Projects/regain/`.

## Urutan & paralelisasi

```
00 Bootstrap ─▶ 01 Research ─▶ 02 Repo audit ─▶ 03 Benchmark ─▶ 04 Scaffold+Docker
                                                     │                 │
                         ┌───────────────────────────┘                 ▼
                         │                     ┌── 05 Backend core ────────────┐
                         │                     ├── 06 Frontend shell (A + D) ───┤
                         ▼                     └── 07 Vision engine core ───────┤
            (hasil benchmark memandu modul)                                     ▼
                     08 Hand · 09 Upper limb · 10 Face · 11 Speech · 12 Mirror+Cognitive · 12B Personal model+ADL+extras (paralel)
                                                     ▼
                            13 AI coach · 14 Progress/roles/reports · 15 Safety   (paralel)
                                                     ▼
                                   16 E2E + hardening ─▶ 17 Demo, docs, rebuild playbook
```

- Blok 05/06/07 bisa paralel setelah 04 (3 orang, 3 branch/worktree).
- Blok 08–12B paralel setelah 07 (masing-masing branch). 12B butuh 08 dan 09 sudah punya rekaman landmark.
- 13–15 paralel; 16 dan 17 dikerjakan bersama di `main`.

## Cara menempel blok
- Tempel **seluruh isi** file blok sebagai satu pesan. Biarkan Claude Code bekerja sampai selesai.
- Kalau Claude Code bertanya, jawab singkat. Kalau sesi terputus atau konteks penuh, tempel `LOOP_CONTINUE.md`.
- Di akhir tiap blok Claude Code menulis laporan di `docs/progress/BLOCK_XX.md`. Baca laporannya sebelum lanjut.
- Untuk blok yang berat, aktifkan mode plan dulu (`shift+tab` → plan mode) supaya rencananya bisa kamu setujui.

## Tips
- Blok sengaja tidak mengunci teknologi. Kalau Claude Code memilih berbeda dari draf arsitektur, itu boleh,
  asal ada ADR dan buktinya.
- Jangan skip Blok 02–03. Di situ kita memastikan model yang dipakai benar-benar yang terbaik, bukan yang
  README-nya paling meyakinkan.
- Commit kecil & sering. Ini sekalian latihan untuk 4 checkpoint commit di Hacking Day.
