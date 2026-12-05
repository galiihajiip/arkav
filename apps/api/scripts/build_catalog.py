"""Builds app/catalog/exercises.json (the seeded exercise catalog). Edit here, run, commit both.

Live definitions mirror packages/vision/src/exercises.ts exactly (a test checks this); planned ones describe the
exercises PRD modules M1–M6/M12 will run, with their sources (reference repos used with owner permission, datasets).
Usage: python scripts/build_catalog.py
"""

import json
from pathlib import Path

L = lambda i, e: {"id": i, "en": e}  # noqa: E731
ARM = {"left": [11, 13, 15], "right": [12, 14, 16]}
HAND_ONLY = {"left": [], "right": []}
DS = "Upper-limb stroke exercise video dataset (491 clips, 4 exercises; references/datasets/upper-limb-exercise-videos)"
STOP_PAIN = L("Berhenti jika terasa nyeri tajam.", "Stop if you feel sharp pain.")
SEATED = L("Duduk saat berlatih. Berhenti jika pusing.", "Stay seated. Stop if you feel dizzy.")


def levels(reps):
    return [
        {"level": 1, "reps": max(4, reps - 4), "sets": 1, "target_fraction": 0.6},
        {"level": 2, "reps": reps, "sets": 2, "target_fraction": 0.8},
        {"level": 3, "reps": reps + 4, "sets": 3, "target_fraction": 0.9},
    ]


def live(slug, module, title, instruction, signals, rep, sets, cues, safety, pose, needs_hand, sources):
    return dict(
        slug=slug,
        version=1,
        module=module,
        status="live",
        title=title,
        instruction=instruction,
        signals=signals,
        direction=1,
        needs_hand=needs_hand,
        pose_landmarks=pose,
        rep=rep,
        default_sets=sets,
        levels=levels(sets["reps"]),
        cues=cues,
        safety=safety,
        seated=True,
        metrics=["reps", "range", "peak", "duration", "personal_score"],
        sources=sources,
    )


def planned(slug, module, title, instruction, metrics, sources, safety=STOP_PAIN, seated=True, framing=None):
    return dict(
        slug=slug,
        version=1,
        module=module,
        status="planned",
        title=title,
        instruction=instruction,
        metrics=metrics,
        framing=framing or [],
        default_sets={"reps": 10, "sets": 2, "rest_sec": 30},
        levels=levels(10),
        safety=safety,
        seated=seated,
        sources=sources,
    )


EX = [
    live(
        "open_hand",
        "hand",
        L("Membuka telapak tangan", "Opening the hand"),
        L(
            "Kepalkan tangan pelan-pelan, lalu buka jari selebar yang nyaman.",
            "Make a gentle fist, then open your fingers as wide as is comfortable.",
        ),
        {"close_up": "hand_openness", "upper_body": "hand_openness"},
        {"enter": 0.8, "exit": 0.3, "start": 0.2, "dwellMs": 300, "gapMs": 1000},
        {"reps": 10, "sets": 2, "rest_sec": 30},
        {
            "start": L("Mulai dari kepalan tangan.", "Start with a fist."),
            "almost": L("Hampir! Coba buka sedikit lagi.", "Almost! Try opening a little more."),
            "good": L("Bagus sekali!", "Well done!"),
            "slow": L("Pelan-pelan saja.", "Nice and slow."),
        },
        STOP_PAIN,
        HAND_ONLY,
        True,
        [DS, "hand_ai (therapist-demo calibration, hysteresis FSM)", "HTV (exercise-definition schema)"],
    ),
    live(
        "lift_wrist",
        "hand",
        L("Mengangkat pergelangan tangan", "Lifting the wrist"),
        L(
            "Letakkan lengan bawah di meja. Angkat punggung tangan ke atas, lalu turunkan.",
            "Rest your forearm on the table. Lift the back of your hand up, then lower it.",
        ),
        {"close_up": "wrist_extension", "upper_body": "wrist_extension"},
        {"enter": 0.8, "exit": 0.3, "start": 0.2, "dwellMs": 300, "gapMs": 1000},
        {"reps": 10, "sets": 2, "rest_sec": 30},
        {
            "start": L("Lengan bawah tetap di meja.", "Keep your forearm on the table."),
            "almost": L("Hampir! Angkat sedikit lagi.", "Almost! Lift a little higher."),
            "good": L("Bagus!", "Good!"),
            "slow": L("Turunkan perlahan.", "Lower it slowly."),
        },
        L("Jangan memaksa gerakan yang terasa sakit.", "Do not force a painful movement."),
        ARM,
        True,
        [DS],
    ),
    live(
        "extend_elbow",
        "upper_limb",
        L("Meluruskan siku", "Extending the elbow"),
        L(
            "Tekuk siku, lalu luruskan lengan ke depan sejauh yang nyaman.",
            "Bend your elbow, then straighten your arm forward as far as is comfortable.",
        ),
        {"upper_body": "elbow_angle", "close_up": "hand_height"},
        {"enter": 0.8, "exit": 0.3, "start": 0.2, "dwellMs": 250, "gapMs": 1000},
        {"reps": 10, "sets": 2, "rest_sec": 45},
        {
            "start": L("Duduk tegak, bahu rileks.", "Sit tall, shoulders relaxed."),
            "almost": L("Hampir lurus! Sedikit lagi.", "Almost straight! A little more."),
            "good": L("Lengan lurus, bagus!", "Arm straight, great!"),
            "slow": L("Kembali pelan-pelan.", "Come back slowly."),
        },
        SEATED,
        ARM,
        False,
        [DS, "reach-and-rise (250 ms dwell rep cycle)"],
    ),
    live(
        "lift_object",
        "upper_limb",
        L("Mengangkat benda ringan", "Lifting a light object"),
        L(
            "Pegang botol plastik kosong, angkat setinggi dada, lalu letakkan kembali.",
            "Hold an empty plastic bottle, lift it to chest height, then put it back.",
        ),
        {"upper_body": "wrist_rise", "close_up": "hand_height"},
        {"enter": 0.8, "exit": 0.3, "start": 0.2, "dwellMs": 250, "gapMs": 1200},
        {"reps": 8, "sets": 2, "rest_sec": 45},
        {
            "start": L("Genggam botolnya dengan mantap.", "Hold the bottle firmly."),
            "almost": L("Hampir! Angkat sedikit lebih tinggi.", "Almost! Lift a little higher."),
            "good": L("Bagus, letakkan perlahan.", "Good, put it down gently."),
            "slow": L("Pelan saja, tidak perlu cepat.", "Take your time."),
        },
        L(
            "Gunakan benda kosong yang tidak pecah. Tetap duduk.",
            "Use an empty, unbreakable object. Stay seated.",
        ),
        ARM,
        True,
        [DS],
    ),
    # M1 hand (planned)
    planned(
        "finger_spread",
        "hand",
        L("Merenggangkan jari", "Spreading the fingers"),
        L(
            "Rapatkan jari, lalu renggangkan selebar mungkin.",
            "Close your fingers together, then spread them wide.",
        ),
        ["spread_range", "reps"],
        ["HTV (finger-spread-close)", "telerehab-hand-therapy (Open/Close)"],
    ),
    planned(
        "thumb_opposition",
        "hand",
        L("Menyentuh ujung jari dengan ibu jari", "Thumb to each fingertip"),
        L(
            "Sentuhkan ibu jari ke tiap ujung jari, satu per satu.",
            "Touch your thumb to each fingertip in turn.",
        ),
        ["touch_accuracy", "sequence_time"],
        ["hand_ai", "neuros-rehab (per-finger guidance)"],
    ),
    planned(
        "pinch_hold",
        "hand",
        L("Mencubit dan menahan", "Pinch and hold"),
        L("Cubit ibu jari dan telunjuk, tahan 3 detik.", "Pinch thumb and index finger, hold for 3 seconds."),
        ["hold_time", "tremor"],
        ["Therapeutic-Hand-Rehab-Game (dual-threshold pinch, EMA tremor damping)"],
    ),
    planned(
        "finger_tapping",
        "hand",
        L("Mengetuk jari", "Finger tapping"),
        L(
            "Ketukkan telunjuk ke ibu jari secepat yang nyaman.",
            "Tap index finger to thumb as fast as is comfortable.",
        ),
        ["tap_rate", "regularity"],
        ["PRD M1"],
    ),
    # M2 upper limb (planned)
    planned(
        "shoulder_flexion",
        "upper_limb",
        L("Mengangkat lengan ke depan", "Raising the arm forward"),
        L(
            "Angkat lengan lurus ke depan setinggi yang nyaman.",
            "Raise your straight arm forward as high as is comfortable.",
        ),
        ["shoulder_angle", "trunk_lean"],
        ["Stroke_Rehab_System (exercise catalog)", "rehabitation (12 definitions)"],
        SEATED,
        framing=["upper_body"],
    ),
    planned(
        "shoulder_abduction",
        "upper_limb",
        L("Mengangkat lengan ke samping", "Raising the arm to the side"),
        L("Angkat lengan ke samping setinggi bahu.", "Raise your arm out to the side to shoulder height."),
        ["shoulder_angle", "shoulder_hiking"],
        ["rehabitation", "TRSP (compensation labels)"],
        SEATED,
        framing=["upper_body"],
    ),
    planned(
        "reach_forward",
        "upper_limb",
        L("Meraih ke depan", "Reaching forward"),
        L(
            "Raih ke depan seolah mengambil gelas, lalu kembali.",
            "Reach forward as if for a cup, then come back.",
        ),
        ["reach_distance", "trunk_lean", "smoothness"],
        ["reach-and-rise", "CogniCare reach games"],
        SEATED,
        framing=["upper_body"],
    ),
    planned(
        "hand_to_mouth",
        "upper_limb",
        L("Tangan ke mulut", "Hand to mouth"),
        L(
            "Bawa tangan ke mulut seperti makan, lalu turunkan.",
            "Bring your hand to your mouth as if eating, then lower it.",
        ),
        ["elbow_angle", "hand_mouth_distance"],
        ["Stroke_Rehab_System (hand_to_mouth)"],
        SEATED,
        framing=["upper_body"],
    ),
    # M3 face (planned)
    planned(
        "face_smile",
        "face",
        L("Tersenyum lebar", "Big smile"),
        L("Tersenyum lebar, tahan 3 detik, lalu santai.", "Smile widely, hold for 3 seconds, then relax."),
        ["mouth_asymmetry", "blendshape_smile"],
        ["Facial-Stroke-Recognition (asymmetry features, quality guard)", "neuros-rehab (mouth exercises)"],
        framing=["face"],
    ),
    planned(
        "face_eyebrows",
        "face",
        L("Mengangkat alis", "Raising the eyebrows"),
        L(
            "Angkat kedua alis setinggi mungkin, lalu turunkan.",
            "Raise both eyebrows as high as you can, then relax.",
        ),
        ["brow_asymmetry"],
        ["Facial-Stroke-Recognition", "FP-codebase"],
        framing=["face"],
    ),
    planned(
        "face_close_eyes",
        "face",
        L("Memejamkan mata rapat", "Closing the eyes tightly"),
        L("Pejamkan mata serapat mungkin, lalu buka.", "Close your eyes tightly, then open them."),
        ["eye_closure_asymmetry"],
        ["Facial-Stroke-Recognition"],
        framing=["face"],
    ),
    planned(
        "face_puff_cheeks",
        "face",
        L("Menggembungkan pipi", "Puffing the cheeks"),
        L("Gembungkan pipi dan tahan udara 3 detik.", "Puff your cheeks and hold the air for 3 seconds."),
        ["cheek_asymmetry", "hold_time"],
        ["PRD M3"],
        framing=["face"],
    ),
    # M4 speech (planned)
    planned(
        "speech_vowel",
        "speech",
        L('Mengucap "aaa" panjang', 'Long "aaa"'),
        L(
            'Tarik napas, lalu ucapkan "aaa" selama mungkin.',
            'Take a breath, then say "aaa" for as long as you can.',
        ),
        ["max_phonation_time", "loudness_stability"],
        ["BM-SPEECH-1 acoustic features", "dysarthria-main"],
    ),
    planned(
        "speech_pataka",
        "speech",
        L('Mengucap "pa-ta-ka"', 'Saying "pa-ta-ka"'),
        L(
            'Ucapkan "pa-ta-ka" berulang secepat dan sejelas mungkin.',
            'Repeat "pa-ta-ka" as fast and clearly as you can.',
        ),
        ["ddk_rate", "ddk_regularity"],
        ["PRD M4", "asr-dysarthria"],
    ),
    planned(
        "speech_phrase",
        "speech",
        L("Kalimat bermakna", "Meaningful phrase"),
        L(
            'Ucapkan kalimat di layar, misalnya "aku sayang kamu".',
            'Say the phrase on screen, e.g. "I love you".',
        ),
        ["phrase_accuracy", "unclear_words"],
        ["10_IDEATION_DECISIONS (target-phrase practice)", "BM-PHRASE-1 plan"],
    ),
    # M5 cognition (planned)
    planned(
        "cog_pattern_memory",
        "cognition",
        L("Mengingat pola", "Pattern memory"),
        L(
            "Perhatikan kotak yang menyala, lalu sentuh dengan urutan yang sama.",
            "Watch the lit squares, then tap them in the same order.",
        ),
        ["span", "accuracy", "reaction_ms"],
        ["freefocusgames", "CogniCare"],
    ),
    planned(
        "cog_visual_search",
        "cognition",
        L("Mencari gambar", "Finding the picture"),
        L("Temukan gambar yang sama dengan contoh.", "Find the picture that matches the example."),
        ["accuracy", "reaction_ms"],
        ["freefocusgames"],
    ),
    planned(
        "cog_daily_sequence",
        "cognition",
        L("Urutan kegiatan sehari-hari", "Daily task order"),
        L("Susun langkah membuat teh sesuai urutan.", "Put the steps for making tea in order."),
        ["accuracy", "errors"],
        ["PRD M5"],
    ),
    # M6 mirror (planned)
    planned(
        "mirror_open_hand",
        "mirror",
        L("Terapi cermin: membuka tangan", "Mirror therapy: opening the hand"),
        L(
            "Gerakkan tangan yang sehat; layar menampilkannya sebagai tangan yang sakit.",
            "Move your healthy hand; the screen shows it as your affected hand.",
        ),
        ["reps", "session_minutes"],
        ["mirror-therapy", "mirror-hand"],
        framing=["close_up"],
    ),
    # M12 ADL (planned)
    planned(
        "adl_cup_to_mouth",
        "adl",
        L("Membawa gelas ke mulut", "Cup to mouth"),
        L(
            "Ambil gelas plastik kosong, bawa ke mulut, lalu letakkan kembali.",
            "Pick up an empty plastic cup, bring it to your mouth, then put it back.",
        ),
        ["phase_times", "hand_mouth_distance"],
        ["PRD M12"],
        SEATED,
        framing=["upper_body"],
    ),
]


# Block 08: the four hand exercises now run in the engine. Versions are immutable, so the planned v1 entries stay
# (history) and v2 carries the live definition mirrored from packages/vision/src/exercises.ts.
def live_v2(*args):
    return {**live(*args), "version": 2}


EX += [
    live_v2(
        "finger_spread",
        "hand",
        L("Merenggangkan jari", "Spreading the fingers"),
        L(
            "Rapatkan jari-jari, lalu renggangkan selebar yang nyaman.",
            "Bring your fingers together, then spread them as wide as is comfortable.",
        ),
        {"close_up": "finger_spread", "upper_body": "finger_spread"},
        {"enter": 0.8, "exit": 0.3, "start": 0.2, "dwellMs": 300, "gapMs": 1000},
        {"reps": 10, "sets": 2, "rest_sec": 30},
        {
            "start": L("Mulai dengan jari rapat.", "Start with your fingers together."),
            "almost": L("Hampir! Renggangkan sedikit lagi.", "Almost! Spread a little more."),
            "good": L("Bagus!", "Good!"),
            "slow": L("Pelan-pelan saja.", "Nice and slow."),
        },
        STOP_PAIN,
        HAND_ONLY,
        True,
        ["hand_ai (FINGER_SPREAD metric)", "HTV (finger-spread-close)", "telerehab-hand-therapy"],
    ),
    live_v2(
        "thumb_opposition",
        "hand",
        L("Ibu jari ke ujung jari", "Thumb to each fingertip"),
        L(
            "Sentuhkan ibu jari ke ujung telunjuk, lalu buka. Ulangi ke jari tengah, manis, dan kelingking.",
            "Touch your thumb to your index fingertip, then open. Repeat with the middle, ring and little finger.",
        ),
        {"close_up": "thumb_touch", "upper_body": "thumb_touch"},
        {"enter": 0.8, "exit": 0.35, "start": 0.25, "dwellMs": 150, "gapMs": 1000},
        {"reps": 8, "sets": 2, "rest_sec": 30},
        {
            "start": L("Mulai dari telunjuk.", "Start with the index finger."),
            "almost": L("Hampir menyentuh! Sedikit lagi.", "Almost touching! A little more."),
            "good": L("Tersentuh, bagus!", "Touched, well done!"),
            "slow": L("Pelan-pelan, satu jari satu kali.", "Slowly, one finger at a time."),
        },
        STOP_PAIN,
        HAND_ONLY,
        True,
        ["hand_ai (THUMB_OPPOSITION)", "neuros-rehab (per-finger guidance)"],
    ),
    live_v2(
        "pinch_hold",
        "hand",
        L("Mencubit dan menahan", "Pinch and hold"),
        L(
            "Cubit ibu jari dan telunjuk, tahan sampai hitungan tiga, lalu lepas.",
            "Pinch your thumb and index finger, hold for a count of three, then let go.",
        ),
        {"close_up": "pinch", "upper_body": "pinch"},
        {"enter": 0.8, "exit": 0.35, "start": 0.25, "dwellMs": 3000, "gapMs": 1000},
        {"reps": 6, "sets": 2, "rest_sec": 30},
        {
            "start": L("Cubit lalu tahan.", "Pinch and hold."),
            "almost": L("Tahan sedikit lebih lama.", "Hold a little longer."),
            "good": L("Kuat sekali, bagus!", "Strong, well done!"),
            "slow": L("Lepas perlahan.", "Let go slowly."),
        },
        L("Jangan menekan terlalu keras. Berhenti jika nyeri.", "Do not press too hard. Stop if it hurts."),
        HAND_ONLY,
        True,
        ["Therapeutic-Hand-Rehab-Game (dual-threshold pinch)"],
    ),
    live_v2(
        "finger_tapping",
        "hand",
        L("Mengetuk jari", "Finger tapping"),
        L(
            "Ketukkan telunjuk ke ibu jari berulang-ulang, secepat yang nyaman.",
            "Tap your index finger to your thumb again and again, as fast as is comfortable.",
        ),
        {"close_up": "pinch", "upper_body": "pinch"},
        {"enter": 0.75, "exit": 0.4, "start": 0.3, "dwellMs": 40, "gapMs": 800},
        {"reps": 20, "sets": 2, "rest_sec": 30},
        {
            "start": L("Ketuk, ketuk, ketuk.", "Tap, tap, tap."),
            "almost": L("Sentuhkan sampai rapat.", "Touch all the way."),
            "good": L("Ritmenya bagus!", "Nice rhythm!"),
            "slow": L("Tidak perlu terburu-buru.", "No need to rush."),
        },
        L("Berhenti jika tangan terasa kram.", "Stop if your hand cramps."),
        HAND_ONLY,
        True,
        ["PRD M1 (tap rate and regularity)"],
    ),
]


# Block 08 hand games (engines in packages/vision/src/games.ts; three levels with automatic adaptation).
def game(slug, title, instruction, metrics, sources):
    return dict(
        slug=slug,
        version=1,
        module="hand",
        status="live",
        kind="game",
        title=title,
        instruction=instruction,
        metrics=metrics,
        framing=["close_up"],
        default_sets={"reps": 10, "sets": 1, "rest_sec": 60},
        levels=[{"level": n} for n in (1, 2, 3)],
        safety=STOP_PAIN,
        seated=True,
        sources=sources,
    )


EX += [
    game(
        "game_bloom",
        L("Bunga Mekar", "Blooming Flower"),
        L(
            "Buka tangan untuk membuat bunga mekar, lalu tahan.",
            "Open your hand to make the flower bloom, then hold.",
        ),
        ["successes", "level", "round_ms"],
        ["telerehab-hand-therapy (Open/Close, Butterfly Garden designs)"],
    ),
    game(
        "game_catch",
        L("Tangkap Kupu-kupu", "Catch the Butterfly"),
        L(
            "Raih kupu-kupu, cubit untuk menangkap, bawa ke bunga, lalu lepaskan.",
            "Reach the butterfly, pinch to catch it, carry it to the flower, then let go.",
        ),
        ["successes", "level", "round_ms"],
        ["Therapeutic-Hand-Rehab-Game (EMA tremor damping, pinch hysteresis)"],
    ),
]


# Block 09 upper limb & posture (M2): read from the engine snapshot packages/vision/test/fixtures/exercises.snapshot.json
# (guarded by packages/vision/test/defs.test.ts; the API contract test checks catalog = engine). Planned v1 entries stay.
SOURCES_09 = {
    "extend_elbow": [DS, "Block 09 golden test (hand_size close-up signal)"],
    "shoulder_abduction": ["rehabitation (exercise definitions)", "TRSP (compensation labels)"],
    "shoulder_flexion": ["Stroke_Rehab_System (exercise catalog)", "rehabitation"],
    "flex_elbow": ["rehabitation", "mmc-upper-limb (Alt Murphy measures)"],
    "reach_forward": ["reach-and-rise", "CogniCare reach games", "TRSP"],
    "reach_side": ["CogniCare reach games", "TRSP (side-to-side reach)"],
    "hand_to_mouth": ["Stroke_Rehab_System (hand_to_mouth)", "mmc-upper-limb (drinking task)"],
    "sit_to_stand": ["Stroke_Rehab_System (sit_to_stand)"],
}
ENGINE = json.loads(
    (
        Path(__file__).resolve().parents[3] / "packages/vision/test/fixtures/exercises.snapshot.json"
    ).read_text()
)
for e in (x for x in ENGINE if x["module"] != "hand" and x["id"] != "lift_object"):
    entry = live(
        e["id"],
        e["module"],
        e["title"],
        e["instruction"],
        e["signals"],
        e["rep"],
        {
            "reps": e["defaultSets"]["reps"],
            "sets": e["defaultSets"]["sets"],
            "rest_sec": e["defaultSets"]["restSec"],
        },
        e["cues"],
        e["safety"],
        e["poseLandmarks"],
        e["needsHand"],
        SOURCES_09[e["id"]],
    )
    entry.update(
        version=e.get("version", 1),
        direction=e["direction"],
        best_view=e.get("bestView", "front"),
        requires_caregiver=bool(e.get("requiresCaregiver")),
        seated=not e.get("requiresCaregiver"),
    )
    EX.append(entry)


EX += [
    game(
        "game_pop",
        L("Pecahkan Gelembung", "Pop the Bubbles"),
        L(
            "Raih gelembung dengan tangan dan tahan sebentar untuk memecahkannya.",
            "Reach a bubble with your hand and hold for a moment to pop it.",
        ),
        ["successes", "level", "round_ms", "amplify"],
        ["reach-and-rise", "game-based-rehab-system (CogniCare reach games)"],
    ),
    game(
        "game_balloon",
        L("Naikkan Balon", "Raise the Balloon"),
        L(
            "Angkat lengan ke samping untuk menaikkan balon sampai garis, lalu tahan.",
            "Raise your arm to the side to lift the balloon to the line, then hold.",
        ),
        ["successes", "level", "round_ms", "amplify"],
        ["game-based-rehab-system (arm-raise game)", "MotionBridge (motion amplification)"],
    ),
]
for g in EX[-2:]:
    g["module"] = "upper_limb"
    g["framing"] = ["upper_body"]


# Block 10 face exercises (M3): blendshape movements from packages/vision/src/face.ts, read from the engine snapshot
# packages/vision/test/fixtures/face_moves.snapshot.json. The four planned v1 entries stay as history; v2 is live.
FACE_TEXT = {
    "face_smile": (
        L("Tersenyum lebar", "Big smile"),
        L("Tersenyum lebar, tahan, lalu santai.", "Smile widely, hold, then relax."),
        L(
            "Tersenyum lebar, usahakan kedua sisi sama tinggi.",
            "Smile widely, try to lift both sides evenly.",
        ),
        ["Facial-Stroke-Recognition (asymmetry features, quality guard)", "neuros-rehab (mouth exercises)"],
    ),
    "face_eyebrows": (
        L("Mengangkat alis", "Raising the eyebrows"),
        L("Angkat kedua alis, tahan, lalu turunkan.", "Raise both eyebrows, hold, then lower."),
        L("Angkat alis setinggi mungkin.", "Raise your eyebrows as high as you can."),
        ["Facial-Stroke-Recognition", "FP-codebase"],
    ),
    "face_close_eyes": (
        L("Memejamkan mata rapat", "Closing the eyes tightly"),
        L("Pejamkan mata rapat-rapat, tahan, lalu buka.", "Close your eyes tightly, hold, then open."),
        L("Pejamkan rapat, lalu buka perlahan.", "Close tightly, then open slowly."),
        ["Facial-Stroke-Recognition"],
    ),
    "face_puff_cheeks": (
        L("Menggembungkan pipi", "Puffing the cheeks"),
        L("Gembungkan pipi, tahan udara, lalu lepas.", "Puff your cheeks, hold the air, then let go."),
        L("Tahan udaranya, jangan bocor.", "Hold the air in, don't let it escape."),
        ["PRD M3"],
    ),
    "face_lips_side": (
        L("Bibir ke samping", "Lips to the side"),
        L(
            "Geser bibir ke arah sisi yang lemah, tahan, lalu kembali.",
            "Move your lips toward the weaker side, hold, then come back.",
        ),
        L("Geser bibir ke samping dan tahan.", "Move your lips to the side and hold."),
        ["neuros-rehab (mouth exercises)"],
    ),
}
FACE_ENGINE = json.loads(
    (
        Path(__file__).resolve().parents[3] / "packages/vision/test/fixtures/face_moves.snapshot.json"
    ).read_text()
)
for m in FACE_ENGINE:
    title, instruction, cue, sources = FACE_TEXT[m["id"]]
    EX.append(
        dict(
            slug=m["id"],
            version=m["version"],
            module="face",
            status="live",
            kind="face",
            title=title,
            instruction=instruction,
            blendshapes={"left": m["left"], "right": m["right"]},
            rep=m["rep"],
            default_sets={"reps": 8, "sets": 2, "rest_sec": 30},
            levels=levels(8),
            cues={"start": cue},
            safety=L("Berhenti jika wajah terasa nyeri atau kram.", "Stop if your face hurts or cramps."),
            seated=True,
            framing=["face"],
            metrics=["reps", "symmetry", "duration"],
            sources=sources + ["Block 10 (MediaPipe Face Landmarker blendshapes)"],
        )
    )


# Block 11 speech tasks (M4): definitions in packages/speech/src/tasks.ts, read from the snapshot
# packages/speech/test/fixtures/speech_tasks.snapshot.json. Planned v1 vowel/pataka/phrase stay as history; v2 is live.
SPEECH_TEXT = {
    "speech_vowel": (
        L('Mengucap "aaa" panjang', 'Long "aaa"'),
        L(
            'Tarik napas, lalu ucapkan "aaa" selama mungkin.',
            'Take a breath, then say "aaa" for as long as you can.',
        ),
        [
            "Praat/de Jong & Wempe metric definitions (parselmouth-checked)",
            "BM-SPEECH-1 acoustic features",
            "dysarthria-main",
        ],
    ),
    "speech_pataka": (
        L('Mengucap "pa-ta-ka"', 'Saying "pa-ta-ka"'),
        L(
            'Ucapkan "pa-ta-ka" berulang secepat dan sejelas mungkin.',
            'Repeat "pa-ta-ka" as fast and clearly as you can.',
        ),
        ["PRD M4 (diadochokinesis)", "asr-dysarthria"],
    ),
    "speech_read": (
        L("Membaca kalimat", "Reading aloud"),
        L("Bacalah kalimat di layar dengan jelas.", "Read the sentence on the screen clearly."),
        ["BM-ASR-1 (on-device Whisper)", "asr-dysarthria (browser ASR)"],
    ),
    "speech_phrase": (
        L("Kalimat bermakna", "Meaningful phrase"),
        L(
            'Ucapkan kalimat di layar, misalnya "aku sayang kamu".',
            'Say the phrase on screen, e.g. "I love you".',
        ),
        ["10_IDEATION_DECISIONS (target-phrase practice)", "BM-PHRASE-1 (known-text scoring)"],
    ),
    "speech_naming": (
        L("Menyebut nama gambar", "Naming pictures"),
        L("Sebutkan nama benda di gambar.", "Say the name of the thing in the picture."),
        ["PRD M4 (aphasia-friendly picture naming)", "neuros-rehab (voice-first interaction)"],
    ),
    "speech_melody": (
        L("Bernyanyi kalimat", "Sing the phrase"),
        L(
            "Ucapkan kalimat sambil bernada tinggi-rendah, mengikuti ketukan.",
            "Say the phrase with high and low notes, on the beat.",
        ),
        ["PRD M4 (melodic/rhythmic practice)"],
    ),
    "speech_free": (
        L("Bercerita singkat", "Tell us about today"),
        L("Ceritakan satu kalimat tentang hari ini.", "Say one sentence about your day."),
        ["PRD M4 (free speech)"],
    ),
}
SPEECH_ENGINE = json.loads(
    (
        Path(__file__).resolve().parents[3] / "packages/speech/test/fixtures/speech_tasks.snapshot.json"
    ).read_text()
)
for t in SPEECH_ENGINE:
    title, instruction, sources = SPEECH_TEXT[t["id"]]
    EX.append(
        dict(
            slug=t["id"],
            version=t["version"],
            module="speech",
            status="live",
            kind="speech",
            title=title,
            instruction=instruction,
            speech={k: t[k] for k in ("maxSec", "stopSilenceSec", "items", "asr")},
            default_sets={"reps": t["items"], "sets": 1, "rest_sec": 10},
            levels=[{"level": n} for n in (1, 2, 3)],
            safety=L("Istirahat jika suara serak atau lelah.", "Rest if your voice gets hoarse or tired."),
            seated=True,
            framing=["audio"],
            metrics=t["metrics"],
            sources=sources,
        )
    )

# Block 12 (M5 cognition, M6 mirror therapy and action observation). Definitions live in packages/cognition and
# packages/vision (mirror.ts, aotLibrary.ts) and are read from their snapshots; the contract test enforces catalog = engine.
PKG = Path(__file__).resolve().parents[3] / "packages"
COG_TEXT = {
    "cog_pattern_memory": (
        L("Mengingat pola", "Pattern memory"),
        L(
            "Perhatikan kotak yang menyala, lalu sentuh kotak-kotak itu.",
            "Watch the lit squares, then touch them.",
        ),
        ["freefocusgames (memory grid)", "CogniCare pattern game (game-based-rehab-system)"],
    ),
    "cog_visual_search": (
        L("Mencari gambar", "Finding pictures"),
        L("Temukan semua gambar yang sama dengan contoh.", "Find every picture that matches the example."),
        [
            "freefocusgames (visual search, Schulte)",
            "CogniCare find game",
            "cancellation tests (left/right misses)",
        ],
    ),
    "cog_sequence_memory": (
        L("Mengingat urutan", "Remembering an order"),
        L(
            "Ingat urutan gambar, lalu sentuh dengan urutan yang sama.",
            "Remember the order of pictures, then touch them in order.",
        ),
        ["freefocusgames (sequence/digit memory)", "c-programming-games (concepts)"],
    ),
    "cog_daily_sequence": (
        L("Urutan kegiatan sehari-hari", "Daily task order"),
        L(
            "Sentuh langkah kegiatan sehari-hari sesuai urutan.",
            "Touch the steps of an everyday task in order.",
        ),
        ["CogniCare everyday-task game (game-based-rehab-system)"],
    ),
    "cog_stroop": (
        L("Warna dan kata", "Colours and words"),
        L("Sentuh warna huruf, bukan bacaan katanya.", "Touch the colour of the letters, not the word."),
        ["freefocusgames (Stroop)"],
    ),
}
for g in json.loads((PKG / "cognition/test/fixtures/cognition_games.snapshot.json").read_text()):
    title, instruction, sources = COG_TEXT[g["id"]]
    EX.append(
        dict(
            slug=g["id"],
            version=g["version"],
            module="cognition",
            status="live",
            kind="cognition",
            title=title,
            instruction=instruction,
            cognition={"rounds": g["rounds"], "optional": g["optional"], "levels": g["levels"]},
            default_sets={"reps": g["rounds"], "sets": 1, "rest_sec": 10},
            levels=[{"level": n} for n in range(1, len(g["levels"]) + 1)],
            safety=L("Istirahat jika lelah atau pusing.", "Rest if you feel tired or dizzy."),
            seated=True,
            framing=[],
            metrics=g["metrics"],
            sources=sources,
        )
    )

MIRROR_TEXT = {
    "mirror_open_hand": L("Terapi cermin: membuka tangan", "Mirror therapy: opening the hand"),
    "mirror_wrist_lift": L("Terapi cermin: mengangkat pergelangan", "Mirror therapy: lifting the wrist"),
    "mirror_thumb_touch": L("Terapi cermin: ibu jari ke jari", "Mirror therapy: thumb to finger"),
    "mirror_arm_raise": L("Terapi cermin: mengangkat lengan", "Mirror therapy: raising the arm"),
    "mirror_elbow_bend": L("Terapi cermin: menekuk siku", "Mirror therapy: bending the elbow"),
    "mirror_reach_side": L("Terapi cermin: meraih ke samping", "Mirror therapy: reaching sideways"),
}
for m in json.loads((PKG / "vision/test/fixtures/mirror_moves.snapshot.json").read_text()):
    EX.append(
        dict(
            slug=m["id"],
            version=m["version"],
            module="mirror",
            status="live",
            kind="mirror",
            title=MIRROR_TEXT[m["id"]],
            instruction=L(
                "Gerakkan sisi yang sehat mengikuti ketukan; layar menampilkannya sebagai sisi yang sakit. "
                "Di akhir, giliran sisi yang sakit.",
                "Move your healthy side with the beat; the screen shows it as your affected side. "
                "At the end, your affected side's turn.",
            ),
            mirror={k: m[k] for k in ("signal", "paceSec", "reps", "sets", "restSec", "ownReps")},
            default_sets={"reps": m["reps"], "sets": m["sets"], "rest_sec": m["restSec"]},
            levels=[{"level": 1}],
            safety=L("Berhenti jika pusing, mual, atau nyeri.", "Stop if you feel dizzy, sick or in pain."),
            seated=True,
            framing=[m["framing"]],
            metrics=["beats", "beats_followed", "healthy_range", "affected_range_own", "own_vs_healthy"],
            sources=["remorehab (MIT)", "mirror-hand (session script)", "mirror-therapy (Unity VR, concept)"],
        )
    )

AOT_TEXT = {
    "aot_reach_table": L("Meraih ke meja", "Reaching to the table"),
    "aot_reach_high": L("Meraih ke atas", "Reaching up high"),
    "aot_elbow_flex": L("Menekuk siku", "Bending the elbow"),
    "aot_bring_soap": L("Mengangkat sabun", "Lifting the soap"),
    "aot_pour": L("Menuang dari botol", "Pouring from a bottle"),
    "aot_clean_table": L("Mengelap meja", "Wiping the table"),
    "aot_hammer": L("Memalu", "Hammering"),
    "aot_toothbrush": L("Menggosok gigi", "Brushing teeth"),
    "aot_open_hand": L("Membuka tangan", "Opening the hand"),
    "aot_lift_wrist": L("Mengangkat pergelangan", "Lifting the wrist"),
    "aot_extend_elbow": L("Meluruskan siku", "Straightening the elbow"),
    "aot_lift_object": L("Mengangkat benda", "Lifting an object"),
}
for a in json.loads((PKG / "vision/test/fixtures/aot_library.snapshot.json").read_text()):
    EX.append(
        dict(
            slug=a["id"],
            version=a["version"],
            module="mirror",
            status="live",
            kind="aot",
            title=AOT_TEXT[a["id"]],
            instruction=L(
                "Lihat contoh, bayangkan Anda melakukannya, lalu tirukan di depan kamera.",
                "Watch the example, imagine doing it, then copy it in front of the camera.",
            ),
            aot={k: a[k] for k in ("kind", "sides", "video", "source", "licence")},
            default_sets={"reps": 3, "sets": 1, "rest_sec": 20},
            levels=[{"level": 1}],
            safety=STOP_PAIN,
            seated=True,
            framing=["close_up" if a["kind"] == "hand" else "upper_body"],
            metrics=["similarity", "extent_ratio", "dtw"],
            sources=[a["source"]],
        )
    )

# Block 12B (M12 daily activities, M13 function tests and phone-as-sensor): definitions in packages/vision (adl.ts,
# ftest.ts, motion.ts), read from their snapshots; the contract test enforces catalog = engine. The planned v1
# adl_cup_to_mouth stays as history; v2 is live.
for t in json.loads((PKG / "vision/test/fixtures/adl_tasks.snapshot.json").read_text()):
    EX.append(
        dict(
            slug=t["id"],
            version=t["version"],
            module="adl",
            status="live",
            kind="adl",
            title=L(t["title"]["id"], t["title"]["en"]),
            instruction=L(t["instruction"]["id"], t["instruction"]["en"]),
            adl={k: t[k] for k in ("objects", "goal", "objectMoves")},
            default_sets={"reps": t["defaultReps"], "sets": 1, "rest_sec": 30},
            levels=[{"level": 1}],
            safety=L(t["safety"]["id"], t["safety"]["en"]),
            seated=True,
            framing=["upper_body"],
            metrics=[
                "success",
                "reach_ms",
                "grasp_ms",
                "transport_ms",
                "total_ms",
                "path_ratio",
                "peaks",
                "trunk_shift",
            ],
            sources=[
                "PRD M12",
                "VR-AOT (CC BY 4.0) for the test clip",
                "MediaPipe Object Detector (EfficientDet-Lite2)",
            ],
        )
    )
TOOLS = json.loads((PKG / "vision/test/fixtures/tools.snapshot.json").read_text())
FT_TEXT = {
    "ft_blocks": (
        L("Tes fungsi: pindahkan balok", "Function test: move the blocks"),
        L("Pindahkan balok melewati sekat selama 60 detik.", "Move blocks over the divider for 60 seconds."),
        ["blocks", "per_minute"],
    ),
    "ft_pegs": (
        L("Tes fungsi: pasang pasak", "Function test: place the pegs"),
        L("Masukkan 9 pasak ke 9 lubang.", "Put 9 pegs into 9 holes."),
        ["placed", "time_ms", "complete"],
    ),
}
for f in TOOLS["functionTests"]:
    title, instruction, metrics = FT_TEXT[f["id"]]
    EX.append(
        dict(
            slug=f["id"],
            version=f["version"],
            module="hand",
            status="live",
            kind="function_test",
            title=title,
            instruction=instruction,
            function_test={
                "kind": f["kind"],
                "duration_ms": f["durationMs"],
                "interval_days": 7,
                "proxy": True,
            },
            default_sets={"reps": 1, "sets": 1, "rest_sec": 0},
            levels=[{"level": 1}],
            safety=STOP_PAIN,
            seated=True,
            framing=["close_up"],
            metrics=metrics,
            sources=["Box and Block Test / Nine-Hole Peg Test (concept only; app-based proxy)"],
        )
    )
SENSOR_TEXT = {
    "elbow_flex": L("Ponsel di lengan: menekuk siku", "Phone on the arm: bending the elbow"),
    "shoulder_raise": L("Ponsel di lengan: mengangkat lengan", "Phone on the arm: raising the arm"),
    "forearm_rotation": L("Ponsel di lengan: memutar lengan bawah", "Phone on the arm: turning the forearm"),
}
for m in TOOLS["motion"]:
    EX.append(
        dict(
            slug=f"phone_{m['id']}",
            version=m["version"],
            module="upper_limb",
            status="live",
            kind="sensor",
            title=SENSOR_TEXT[m["id"]],
            instruction=L(
                "Ikat ponsel di lengan, lalu ulangi gerakan pelan-pelan.",
                "Strap the phone to your arm, then repeat the movement slowly.",
            ),
            sensor={k: m[k] for k in ("axis", "targetDeg", "placement")},
            default_sets={"reps": 10, "sets": 1, "rest_sec": 30},
            levels=[{"level": 1}],
            safety=STOP_PAIN,
            seated=True,
            framing=[],
            metrics=["reps", "rom_deg"],
            sources=["DeviceOrientation (W3C)"],
        )
    )

if __name__ == "__main__":
    out = Path(__file__).resolve().parents[1] / "app/catalog/exercises.json"
    out.write_text(json.dumps(EX, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {len(EX)} exercises -> {out}")
