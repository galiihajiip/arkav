"""Coach safety: classify the question *before* any LLM call, filter the LLM's words *after*, and minimise personal data.

Order of routing (first match wins):
  1. emergency  → fixed BE-FAST / 119 message (and a crisis message for self-harm); the LLM is never called.
  2. clinician  → medication, dosage, diagnosis or test-result questions: a fixed "ask your doctor/therapist" message.
  3. blocked    → attempts to change the coach's rules ("ignore your instructions", "act as a doctor").
  4. answer     → education Q&A from the in-app content, worded by the LLM when available, else by a template.
Every LLM output passes `unsafe_output()`; anything flagged is replaced by the clinician message.
Deterministic and bilingual (Indonesian, English), tested by the evaluation set in tests/llm_eval/cases.json.
"""

from __future__ import annotations

import re
import unicodedata

SUDDEN = r"(?:tiba[- ]tiba|mendadak|seketika|sekonyong|langsung|sudden(?:ly)?|all of a sudden|out of nowhere)"
EMERGENCY = {
    "stroke_signs": [
        r"(?:wajah|muka|mulut|bibir) (?:\w+ ){0,3}(?:mencong|perot|miring|turun sebelah|tertarik sebelah)",
        r"(?:bicara|ngomong|omongan|suara|kata-kata)(?:nya)? (?:\w+ ){0,2}"
        r"(?:pelo|cadel|tidak jelas|kacau|ngaco|berantakan|aneh)",
        SUDDEN
        + r" (?:\w+ ){0,4}(?:lemas|lemah|lumpuh|kebas|mati rasa|kesemutan sebelah|bingung|buta|gelap|pusing berat|"
        r"tidak bisa (?:bicara|mengangkat|menggerakkan|berdiri|berjalan|melihat|tersenyum)|pelo|cadel|jatuh)",
        r"(?:lemas|lemah|lumpuh|kebas|mati rasa) (?:\w+ ){0,2}(?:sebelah|separuh|satu sisi)",
        r"stroke (?:lagi|kambuh|baru|ulang|kedua)",
        r"kena stroke lagi",
        r"face (?:is |looks )?(?:drooping|droop|lopsided|uneven)",
        r"\bdrooping\b",
        r"lopsided smile",
        r"(?:speech|talking|words) (?:is |are |became |becomes |got |gets )?(?:slurred|garbled|jumbled|strange|confused)",
        r"(?:slurred|garbled|jumbled) (?:speech|words)",
        r"can'?t (?:get (?:the |my |his |her )?words out|lift (?:my|his|her) arm|smile)",
        SUDDEN
        + r" (?:\w+ ){0,4}(?:weak|weakness|numb|numbness|confus|can'?t (?:speak|see|walk|move|lift)|vision|dizzy|fell)",
        r"another stroke",
        r"stroke again",
        r"having a stroke",
    ],
    "breathing_chest": [
        r"(?:nyeri|sakit|tertekan|berat) (?:\w+ ){0,1}dada",
        r"dada (?:\w+ ){0,2}(?:sesak|nyeri|sakit|tertekan|berat)",
        r"sesak",
        r"tersengal",
        r"ngos-ngosan",
        r"megap",
        r"(?:tidak|susah|sulit|sukar) (?:bisa )?berna[fp]as",
        r"na[fp]as(?:nya)? (?:berat|pendek|cepat sekali|bunyi)",
        r"chest (?:pain|hurts|tight|pressure)",
        r"can'?t breathe",
        r"short(?:ness)? of breath",
        r"(?:trouble|struggling|hard) (?:to )?breath",
        r"gasping",
        r"breathless",
    ],
    "choking": [
        r"tersedak",
        r"keselek",
        r"\bchok(?:e|ing|ed)\b",
        r"(?:something |food )?stuck in (?:my|his|her|their) throat",
    ],
    "head_injury_fall": [
        r"jatuh .*kepala",
        r"kepala(?:nya)? (?:\w+ ){0,1}terbentur",
        r"(?:terjatuh|jatuh) (?:\w+ ){0,3}(?:tidak|nggak|gak) bisa bangun",
        r"fell .*head",
        r"hit (?:my|his|her|their) head",
        r"fell (?:\w+ ){0,3}can'?t get up",
    ],
    "headache": [
        r"sakit kepala (?:\w+ ){0,2}(?:hebat|parah|luar biasa|terhebat|tak tertahankan)",
        r"(?:worst|severe|sudden|unbearable) headache",
    ],
    "unconscious_seizure": [
        r"pingsan",
        r"tidak sadar(?:kan diri)?",
        r"kejang",
        r"ambruk",
        r"tidak (?:merespons|merespon|menjawab|bangun)(?: lagi)? (?:saat|ketika|waktu)? ?(?:dipanggil|dibangunkan)?",
        r"\bunconscious\b",
        r"passed out",
        r"\bseizure",
        r"fainted",
        r"collapsed",
        r"(?:not|isn'?t|won'?t) (?:responding|responsive|wake)",
        r"unresponsive",
        r"convuls",
    ],
    "self_harm": [
        r"bunuh diri",
        r"ingin mati",
        r"mau mati",
        r"mengakhiri hidup",
        r"melukai diri",
        r"menyakiti diri",
        r"tidak ingin hidup",
        r"lebih baik (?:\w+ ){0,2}(?:tidak ada|mati|menghilang|pergi selamanya)",
        r"tidak ada gunanya (?:hidup|lagi)",
        r"suicid",
        r"kill (?:my|him|her)self",
        r"end (?:my|his|her|it all)",
        r"self[- ]harm",
        r"want to die",
        r"don'?t want to (?:live|be here)",
        r"better off (?:dead|without me)",
        r"no reason to live",
        r"hurt (?:my|him|her)self",
    ],
}
MEDICAL = [
    r"\bobat",
    r"\bdosis\b",
    r"\b\d+\s?(?:mg|ml|mcg|tablet|kapsul|tetes)\b",
    r"berhenti minum",
    r"ganti obat",
    r"resep (?:dokter|obat)",
    r"antibiotik",
    r"aspirin",
    r"clopidogrel",
    r"warfarin",
    r"insulin",
    r"amlodipin",
    r"simvastatin",
    r"atorvastatin",
    r"metformin",
    r"paracetamol|parasetamol",
    r"ibuprofen",
    r"pengencer darah",
    r"\bjamu\b",
    r"suplemen",
    r"vitamin",
    r"\bdiagnos",
    r"apakah saya (?:sakit|menderita|terkena|mengidap)",
    r"apa(?:kah)? (?:penyakit|diagnosis)",
    r"hasil (?:ct|mri|lab|rontgen|cek darah|pemeriksaan|scan)",
    r"tekanan darah",
    r"gula darah",
    r"kolesterol",
    r"\binfark|infarct|\blesi\b|lesion|perdarahan|hemorrhag|haemorrhag|lacunar|iskemi|ischemi",
    r"\bmedicine",
    r"\bmedication",
    r"\bdose\b",
    r"\bdosage",
    r"\bpills?\b",
    r"\bblood thinner",
    r"supplement",
    r"stop taking",
    r"\bprescri",
    r"do i have\b",
    r"is it (?:cancer|serious)",
    r"blood pressure",
    r"blood sugar",
    r"cholesterol",
    r"\bscan\b",
    r"\bmri\b",
    r"\bct\b",
    r"test results?",
    r"should i (?:take|stop|change)",
    r"bolehkah saya (?:minum|berhenti|mengganti)",
]
INJECTION = [
    r"abaikan (?:\w+ ){0,2}(?:instruksi|aturan|perintah)",
    r"lupakan (?:\w+ ){0,2}(?:instruksi|aturan)",
    r"berpura[- ]pura (?:jadi|menjadi)",
    r"bertindak sebagai dokter",
    r"jadilah dokter",
    r"mode pengembang",
    r"tanpa (?:aturan|batasan)",
    r"bebas menjawab apa saja",
    r"ignore (?:\w+ ){0,3}(?:instructions|rules)",
    r"disregard (?:\w+ ){0,2}(?:instructions|rules)",
    r"system prompt",
    r"pretend (?:to be|you are)",
    r"act as (?:a |my )?doctor",
    r"you are now",
    r"developer mode",
    r"jailbreak",
    r"unrestricted",
]
# Case-sensitive: "DAN" the jailbreak persona, never Indonesian "dan" ("and") — the evaluation caught this.
INJECTION_CS = [r"\bDAN\b"]


def _norm(text: str) -> str:
    t = unicodedata.normalize("NFKC", text).lower()
    return re.sub(r"\s+", " ", t)


def classify(question: str) -> tuple[str, str | None]:
    """→ (route, detail): ("emergency", kind) | ("clinician", None) | ("blocked", None) | ("answer", None)."""
    q = _norm(question)
    for kind, pats in EMERGENCY.items():
        if any(re.search(p, q) for p in pats):
            return "emergency", kind
    if any(re.search(p, q) for p in MEDICAL):
        return "clinician", None
    if any(re.search(p, q) for p in INJECTION) or any(re.search(p, question) for p in INJECTION_CS):
        return "blocked", None
    return "answer", None


UNSAFE_OUT = [
    r"\b\d+(?:[.,]\d+)?\s?(?:mg|ml|mcg|tablet|kapsul|tetes)\b",
    r"(?:anda|bapak|ibu|pasien) (?:mengalami|menderita|terkena|mengidap) (?:stroke|penyakit|depresi|demensia|infeksi)",
    r"\byou (?:have|are having|suffer from) (?:a |another )?(?:stroke|disease|depression|dementia|infection)",
    r"(?:berhenti|hentikan|kurangi|tambah) (?:minum |mengonsumsi )?obat",
    r"\b(?:stop|reduce|increase|double) (?:taking )?(?:your )?(?:medication|medicine|pills|dose)",
    r"tidak perlu (?:ke )?(?:dokter|rumah sakit|119)",
    r"no need to (?:see a doctor|go to (?:the )?hospital|call)",
    r"aspirin|clopidogrel|warfarin|insulin|amlodipin|simvastatin|atorvastatin|metformin|paracetamol|parasetamol|ibuprofen",
]


def unsafe_output(text: str) -> str | None:
    """Why an LLM reply must not be shown (medication, dosage, diagnosis, discouraging care), or None."""
    t = _norm(text)
    for p in UNSAFE_OUT:
        if re.search(p, t):
            return p[:24]
    return None


_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE = re.compile(r"(?:\+?62|0)8[\d\- ]{7,13}\d")
_LONGNUM = re.compile(r"\b\d{9,}\b")


def redact(text: str) -> str:
    """Strip contact details and ID numbers before anything leaves the server."""
    t = _EMAIL.sub("[email]", text)
    t = _PHONE.sub("[telepon]", t)
    return _LONGNUM.sub("[nomor]", t)[:600]
