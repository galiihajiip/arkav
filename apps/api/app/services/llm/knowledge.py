"""In-app education content the coach answers from (and cites). Short, plain, bilingual, reviewed by a therapist before
release (team to-do). Retrieval is keyword overlap: small, predictable, and good enough for ~20 articles."""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Article:
    id: str
    route: str  # where the full content lives in the app
    title: dict[str, str]
    body: dict[str, str]
    keywords: tuple[str, ...]


A = Article
ARTICLES: tuple[Article, ...] = (
    A(
        "befast",
        "#/darurat",
        {"id": "Tanda stroke: BE-FAST", "en": "Stroke signs: BE-FAST"},
        {
            "id": "Gejala stroke datang tiba-tiba: keseimbangan hilang (Balance), penglihatan kabur (Eyes), wajah mencong (Face), lengan lemah (Arm), bicara pelo (Speech). Saat itu juga hubungi 119 (Time). Catat jam gejala mulai; jangan menunggu gejala hilang.",
            "en": "Stroke signs come on suddenly: loss of balance, blurred vision, a drooping face, a weak arm, slurred speech. Call 119 straight away (Time). Note when the signs started; do not wait for them to pass.",
        },
        (
            "befast",
            "be-fast",
            "tanda",
            "gejala",
            "stroke",
            "signs",
            "symptoms",
            "warning",
            "119",
            "darurat",
            "emergency",
        ),
    ),
    A(
        "exercise_safety",
        "#/bantuan",
        {"id": "Berlatih dengan aman", "en": "Practising safely"},
        {
            "id": "Latihan sebaiknya terasa sedikit menantang tetapi tidak nyeri. Berhenti bila nyeri tajam, pusing, atau sesak. Duduk di kursi stabil untuk latihan lengan dan tangan. Lebih baik sebentar tetapi setiap hari daripada lama sekali-sekali.",
            "en": "Practice should feel a little challenging but never painful. Stop for sharp pain, dizziness or breathlessness. Sit on a stable chair for arm and hand exercises. Short and daily beats long and occasional.",
        },
        (
            "latihan",
            "aman",
            "safe",
            "safety",
            "exercise",
            "practice",
            "berhenti",
            "berapa lama",
            "how long",
            "setiap hari",
            "each day",
            "every day",
            "durasi",
            "menit",
            "minutes",
        ),
    ),
    A(
        "why_repeat",
        "#/bantuan",
        {"id": "Mengapa harus diulang-ulang", "en": "Why repetition matters"},
        {
            "id": "Otak belajar kembali lewat pengulangan gerakan yang bermakna. Banyak pengulangan yang dilakukan dengan baik, sedikit demi sedikit setiap hari, membantu melatih kembali kemampuan. Kemajuan bisa lambat; itu wajar.",
            "en": "The brain relearns through repeated, meaningful movement. Many good repetitions, a little every day, help retrain abilities. Progress can be slow; that is normal.",
        },
        (
            "ulang",
            "pengulangan",
            "repetisi",
            "repetition",
            "repeat",
            "manfaat",
            "benefit",
            "lambat",
            "slow",
            "kemajuan",
            "harus mengulang",
            "harus diulang",
            "why repeat",
            "why do i have to",
            "keep repeating",
        ),
    ),
    A(
        "fatigue",
        "#/jurnal",
        {"id": "Rasa lelah setelah stroke", "en": "Tiredness after stroke"},
        {
            "id": "Lelah berlebihan sering terjadi setelah stroke. Bagi latihan menjadi sesi pendek, istirahat di antaranya, dan latihan saat paling segar (sering pagi hari). Catat di jurnal: pada hari yang sangat lelah, aplikasi membuat latihan lebih ringan.",
            "en": "Strong tiredness is common after stroke. Split practice into short sessions with rests, and practise when you feel freshest (often mornings). Note it in the journal: on a very tiring day the app makes practice lighter.",
        },
        (
            "lelah",
            "capek",
            "letih",
            "tired",
            "tiredness",
            "fatigue",
            "exhausted",
            "istirahat",
            "rest",
            "tidur",
            "sleep",
            "ngantuk",
        ),
    ),
    A(
        "pain",
        "#/jurnal",
        {"id": "Nyeri saat berlatih", "en": "Pain during practice"},
        {
            "id": "Rasa pegal ringan boleh, nyeri tajam tidak. Bila bahu yang lemah nyeri, jangan ditarik dan topang lengan saat duduk. Catat nyeri setelah latihan; bila nyeri tinggi aplikasi menyarankan istirahat dan memberi tahu terapis.",
            "en": "Mild ache is fine, sharp pain is not. If the weak shoulder hurts, do not pull on it and support the arm when sitting. Record pain after practice; when it is high the app suggests rest and tells your therapist.",
        },
        ("nyeri", "sakit", "pegal", "pain", "hurt", "hurts", "ache", "bahu", "shoulder", "sendi", "joint"),
    ),
    A(
        "mood",
        "#/jurnal",
        {"id": "Perasaan sedih dan cemas", "en": "Feeling low or worried"},
        {
            "id": "Sedih, cemas, atau mudah menangis sering terjadi setelah stroke dan bisa dibantu. Ceritakan pada keluarga; tetap berkegiatan kecil yang disukai. Bila sedih berhari-hari atau muncul pikiran menyakiti diri, segera bicara dengan tenaga kesehatan atau hubungi 119.",
            "en": "Feeling low, worried or tearful is common after stroke and can be helped. Talk to your family; keep doing small things you enjoy. If the sadness lasts for days or thoughts of self-harm appear, talk to a health worker straight away or call 119.",
        },
        (
            "sedih",
            "cemas",
            "khawatir",
            "takut",
            "menangis",
            "suasana hati",
            "mood",
            "sad",
            "low",
            "worried",
            "anxious",
            "depressed",
            "cry",
            "kesepian",
            "lonely",
            "semangat",
            "motivation",
        ),
    ),
    A(
        "swallowing",
        "#/belajar",
        {"id": "Menelan dengan aman", "en": "Swallowing safely"},
        {
            "id": "Duduk tegak saat makan dan 30 menit sesudahnya, suapan kecil dan pelan, jangan bicara sambil mengunyah, dan ikuti kekentalan makanan yang dianjurkan terapis. Batuk atau tersedak saat makan, suara basah, atau demam setelah makan perlu diperiksa tenaga kesehatan.",
            "en": "Sit upright when eating and for 30 minutes after, take small slow mouthfuls, do not talk while chewing, and follow the textures your therapist recommends. Coughing or choking at meals, a wet voice, or fever after meals need a health worker.",
        },
        (
            "menelan",
            "makan",
            "minum",
            "suap",
            "swallow",
            "swallowing",
            "eating",
            "eat",
            "drink",
            "food",
            "makanan",
            "batuk",
            "cough",
        ),
    ),
    A(
        "walking",
        "#/belajar",
        {"id": "Berjalan dengan aman", "en": "Walking safely"},
        {
            "id": "Berjalan hanya bila terapis mengizinkan, dengan alat bantu yang dianjurkan dan pendamping di sisi yang lemah. Lantai kering dan bebas barang, alas kaki tidak licin. Berhenti dan duduk bila pusing.",
            "en": "Walk only when your therapist says so, with the recommended aid and someone on your weak side. Keep floors dry and clear, wear non-slip shoes. Stop and sit if dizzy.",
        },
        (
            "jalan",
            "berjalan",
            "jatuh",
            "tongkat",
            "walk",
            "walking",
            "fall",
            "falls",
            "cane",
            "walker",
            "keseimbangan",
            "balance",
        ),
    ),
    A(
        "weak_hand",
        "#/tangan-lemah",
        {"id": "Memakai tangan yang lemah", "en": "Using the weak hand"},
        {
            "id": "Memakai tangan yang lemah dalam kegiatan sehari-hari (memegang gelas, menyisir, membuka pintu) menambah latihan tanpa terasa. Mulai dari tugas mudah; tangan yang kuat boleh membantu.",
            "en": "Using the weak hand in daily tasks (holding a cup, combing, opening a door) adds practice without feeling like exercise. Start with easy tasks; the strong hand may help.",
        },
        (
            "tangan",
            "lemah",
            "hand",
            "weak",
            "sehari-hari",
            "daily",
            "kegiatan",
            "tasks",
            "jari",
            "fingers",
            "genggam",
            "grip",
        ),
    ),
    A(
        "family_help",
        "#/bantuan",
        {"id": "Cara keluarga membantu", "en": "How family can help"},
        {
            "id": "Dampingi tanpa mengambil alih: beri waktu, puji usaha, bantu menyiapkan tempat latihan dan kamera. Perhatikan tanda bahaya (BE-FAST, sesak, jatuh) dan nyeri. Jaga diri sendiri juga; berbagi tugas dengan anggota keluarga lain.",
            "en": "Support without taking over: give time, praise effort, help set up the space and camera. Watch for danger signs (BE-FAST, breathlessness, falls) and pain. Look after yourself too; share the care with other family members.",
        },
        (
            "keluarga",
            "pendamping",
            "merawat",
            "bantu",
            "family",
            "caregiver",
            "carer",
            "help",
            "support",
            "anak",
            "istri",
            "suami",
        ),
    ),
    A(
        "using_app",
        "#/bantuan",
        {"id": "Memakai aplikasi", "en": "Using the app"},
        {
            "id": "Letakkan ponsel atau laptop stabil, cahaya dari depan, dan pastikan tangan atau badan terlihat. Bila kamera bermasalah, aplikasi menampilkan langkah perbaikan. Latihan tersimpan di perangkat dan terkirim saat ada internet.",
            "en": "Place the phone or laptop steadily, light from the front, and make sure the hand or body is in view. If the camera has problems, the app shows steps to fix them. Practice is stored on the device and sent when online.",
        },
        (
            "aplikasi",
            "kamera",
            "app",
            "camera",
            "ponsel",
            "phone",
            "laptop",
            "internet",
            "offline",
            "tidak muncul",
            "not working",
            "tidak bisa melihat",
            "tidak terlihat",
            "tidak terdeteksi",
            "can't see",
            "cannot see",
        ),
    ),
    A(
        "speech",
        "#/bicara",
        {"id": "Latihan bicara", "en": "Speech practice"},
        {
            "id": "Latihan bicara singkat setiap hari membantu: ucapkan vokal panjang, pa-ta-ka, dan kalimat sehari-hari dengan pelan dan jelas. Nilai di aplikasi dibandingkan dengan diri sendiri, bukan dengan orang lain.",
            "en": "Short daily speech practice helps: long vowels, pa-ta-ka, and everyday sentences, slowly and clearly. Scores in the app compare you with yourself, not with others.",
        },
        (
            "bicara",
            "ucapan",
            "suara",
            "pelo",
            "kata",
            "speech",
            "speak",
            "talk",
            "voice",
            "words",
            "pronounce",
        ),
    ),
    A(
        "brain",
        "#/otak",
        {"id": "Latihan ingatan dan perhatian", "en": "Memory and attention practice"},
        {
            "id": "Permainan otak melatih ingatan, perhatian, dan memindai kedua sisi. Tidak ada batas waktu; tingkat kesulitan menyesuaikan sendiri. Bila sering terlewat di satu sisi, mulailah mencari dari sisi itu.",
            "en": "Brain games train memory, attention and scanning both sides. There is no time limit; difficulty adapts. If you often miss one side, start searching from that side.",
        },
        (
            "ingatan",
            "lupa",
            "perhatian",
            "konsentrasi",
            "memory",
            "forget",
            "attention",
            "concentration",
            "permainan",
            "game",
            "otak",
            "brain",
        ),
    ),
    A(
        "levels",
        "#/",
        {"id": "Mengapa jumlah latihan berubah", "en": "Why the amount of practice changes"},
        {
            "id": "Aplikasi menyesuaikan jumlah dan tingkat latihan dalam batas yang ditetapkan terapis: naik setelah beberapa hari berhasil, turun bila terasa berat, nyeri, atau sangat lelah. Alasannya selalu ditampilkan.",
            "en": "The app adjusts the amount and level of practice within the limits your therapist set: up after several good days, down when it was hard, painful or very tiring. The reason is always shown.",
        },
        (
            "level",
            "tingkat",
            "naik",
            "turun",
            "jumlah latihan",
            "berubah",
            "why change",
            "harder",
            "easier",
            "lebih sulit",
            "lebih mudah",
            "lebih berat",
            "lebih ringan",
            "program",
            "programme",
            "jumlah",
        ),
    ),
)

_WORD = re.compile(r"[a-z0-9\-']+")
# Words that occur in almost every question: they count a little, so specific words decide.
GENERIC = {
    "latihan",
    "exercise",
    "practice",
    "app",
    "aplikasi",
    "stroke",
    "sakit",
    "cara",
    "program",
    "programme",
}


def _hit(kw: str, words: set[str]) -> bool:
    if kw in words:
        return True
    # Indonesian affixes (me-, ber-, di-, -nya, -kan) and English inflections: a 4+ letter keyword inside the word,
    # or a shared 5-letter stem.
    return len(kw) >= 4 and any(len(w) >= 4 and (kw in w or w.startswith(kw[:5])) for w in words)


def retrieve(question: str, lang: str, k: int = 3) -> list[Article]:
    """Articles ranked by keyword overlap (phrases count double, generic words a third)."""
    q = question.lower()
    words = set(_WORD.findall(q))
    scored = []
    for a in ARTICLES:
        s = 0.0
        for kw in a.keywords:
            if " " in kw:
                s += 2.0 if kw in q else 0.0
            elif _hit(kw, words):
                s += 0.3 if kw in GENERIC else 1.0
        if s >= 0.9:  # at least one specific word (generic words alone are not enough to answer)
            scored.append((s, a))
    scored.sort(key=lambda x: -x[0])
    return [a for _, a in scored[:k]]
