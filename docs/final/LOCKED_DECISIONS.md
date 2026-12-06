# Locked decisions for the competition (proposal, Lean Canvas, video, pitch, prototype)

Change nothing here without updating every document below. Source of truth for numbers: `docs/preliminary/finance/model.py`.

- **Title:** REGAIN: Inclusive AI-Powered Personalized and Independent Stroke Rehabilitation Platform Using Computer Vision and Automatic Speech Recognition for Health Technology Transformation
- **Theme / subthemes:** Human-Centered Engineering in the AI Era; AI for Health & Wellbeing (main), AI for Inclusive Access.
- **Languages:** Bahasa Indonesia and English (app); the proposal is English.
- **Features (modules):** hand, upper limb and posture, face, speech, cognition, mirror therapy and watch-imagine-do, daily activities with real objects, adaptive coach and reports, family and therapist views, BE-FAST emergency path, consent centre.
- **AI:** MediaPipe Tasks Vision 1.3.0 (pose, hand, face), EfficientDet-Lite2 int8, Whisper-base ONNX (Transformers.js + ONNX Runtime Web), Web Audio acoustics, therapist-labelled personal logistic models with abstention. All on device. No third-party AI API; the LLM gateway stays off.
- **Stack:** React 19, TypeScript 5.9, Vite 7 PWA; FastAPI (Python 3.12), SQLAlchemy 2 + Alembic, PostgreSQL 17, Redis 7, ARQ, ReportLab, Caddy 2, Docker Compose.
- **Business model:** freemium; Patient Premium Rp79,000/user/month; Clinic SaaS Rp750,000/clinic/month; Institutional Rp35,000/patient/month; Implementation and Training Rp3,000,000 one-off.
- **Financials (corrected):** CAPEX Rp86M; OPEX Rp200.16M / 220.18M / 242.19M; revenue Rp150M / 270M / 405M; net -67.4M / 32.6M / 145.6M; NPV Rp31.9M at 10%; IRR 20.4%; payback about 30 months; R/C 1.10; seed Rp150M.
- **SDGs:** 3 (targets 3.4, 3.8), 10 (10.2), 9.
- **Deliverable:** `docs/preliminary/proposal/REGAIN_Proposal_DRAFT.pdf` (rename to `<Team name>_Proposal.pdf`); workbook `docs/preliminary/finance/FINPRO_REGAIN_adjusted.xlsx`.
