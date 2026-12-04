# 07 — Cara kerja tim (4 orang)

## Peran yang disarankan (sesuaikan nama)

| Peran | Tanggung jawab | Blok utama |
|---|---|---|
| **A — Lead / Integrator** | Pegang repo `main`, Docker, CI, review PR, keputusan ADR, demo E2E | 00, 01, 04, 14, 15, 17 |
| **B — ML / Vision** | Audit repo, benchmark, modul tangan, lengan, wajah | 02, 03, 07, 08, 09, 12 |
| **C — Backend & Speech** | API, DB, auth, laporan, modul bicara, LLM coach, safety | 05, 10, 13, 16 |
| **D — UI/UX** | Desain visual, design tokens, wireframe preliminary, Figma, usability test dengan lansia | 06 (bersama A), 11, review aksesibilitas semua blok |

Claude Code bisa dijalankan oleh beberapa orang sekaligus di **branch/worktree terpisah**. Blok yang bisa
paralel ada di `prompts/00_HOW_TO_RUN.md`.

## Git
- `main` selalu hijau (CI lulus, `docker compose up` jalan). Kerja di branch `feat/<modul>`, `fix/...`, `bench/...`.
- PR kecil, deskripsi jelas, minimal 1 review manusia. Claude Code boleh membuat PR, tetapi **tidak** merge sendiri.
- Conventional commits. Latih commit kecil & sering karena Hacking Day punya 4 checkpoint commit.
- Data, model besar, dan `references/` tidak masuk git (pakai `.gitignore`; model via script download + checksum).

## Kontrak handoff ke UI/UX (Peran D)
Agar desain bisa diganti tanpa merusak sistem:
1. **Semua gaya lewat design tokens** (`packages/ui-tokens`): warna per tema, tipografi, spacing, radius,
   shadow, motion. D boleh mengubah token kapan saja.
2. **Komponen dipisah**: *container* (logika, data, kamera) vs *presentational* (tampilan murni). D mengubah
   presentational saja.
3. **Storybook** (atau setara) untuk semua komponen presentational dalam semua tema & ukuran font.
4. **Screen inventory** `docs/ui/SCREENS.md`: daftar layar, state (loading/empty/error/success/offline/
   permission-denied), dan copy ID/EN. D mendesain berdasarkan daftar ini.
5. Copy/teks ada di file i18n; D boleh merevisi wording di sana.
6. Aturan aksesibilitas di `05_ACCESSIBILITY_SPEC.md` tetap berlaku untuk desain apa pun.

## Definition of Done (setiap fitur)
- Berjalan di Docker stack; unit + integration test; E2E jalur utama hijau.
- Semua state ditangani (termasuk kamera ditolak, offline, model gagal load).
- String ID/EN lengkap; lulus axe; diuji di ukuran font terbesar & dark mode.
- Dokumentasi singkat + ADR bila ada keputusan baru.
