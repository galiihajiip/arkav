"""Block 11: speech fixtures + Praat (parselmouth) reference values for the TS acoustic metrics in packages/speech.

Audio is synthetic only (no person): Praat KlattGrid vowels and Praat's built-in eSpeak synthesizer (Indonesian and
English). Writes 16 kHz mono 16-bit WAVs and `reference.json` to packages/speech/test/fixtures/.

Reference values (Praat defaults, the usual clinical-research settings):
- Pitch: To Pitch (ac), 0.01 s step, 75–600 Hz → median F0, F0 SD in semitones (re 100 Hz), voiced fraction.
- Intensity: To Intensity, 75 Hz min pitch, mean subtracted → mean and SD in dB over frames above the silence floor.
- Harmonicity: To Harmonicity (cc), 0.01 s, 75 Hz → mean HNR over voiced frames.
- Syllable nuclei (de Jong & Wempe 2009, as in their Praat script): intensity peaks ≥ 2 dB above the preceding dip,
  above (99th-percentile intensity − 25 dB) and voiced → count, speech rate, articulation rate, pauses ≥ 0.3 s.
- Maximum phonation time: longest voiced stretch (gaps < 0.25 s bridged).

Usage: .venv/bin/python bench/export_speech_fixtures.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import parselmouth
from parselmouth.praat import call

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "packages/speech/test/fixtures"
SR = 16000


def pad(snd: parselmouth.Sound, before=0.5, after=0.5) -> parselmouth.Sound:
    x = snd.values[0]
    sr = snd.sampling_frequency
    y = np.concatenate([np.zeros(int(before * sr)), x, np.zeros(int(after * sr))])
    return parselmouth.Sound(y, sampling_frequency=sr)


def normalise(snd: parselmouth.Sound, peak=0.5) -> parselmouth.Sound:
    snd = snd.resample(SR) if snd.sampling_frequency != SR else snd
    x = snd.values[0]
    x = x / (np.max(np.abs(x)) + 1e-12) * peak
    # A faint noise floor like a quiet room (deterministic), so silence is not digital zero.
    rng = np.random.default_rng(11)
    x = x + rng.normal(0, 0.0008, x.shape)
    x = np.round(x * 32767) / 32767  # what the 16-bit file will hold
    return parselmouth.Sound(x, sampling_frequency=SR)


def vowel(f0: float, dur: float, formants, glide: float = 0.0) -> parselmouth.Sound:
    kg = call("Create KlattGrid from vowel", "a", dur, f0, formants[0], 80, formants[1], 90, formants[2], 120, 3500, 0.1, 1000)
    if glide:
        call(kg, "Remove pitch points between", 0, dur)
        call(kg, "Add pitch point", 0, f0)
        call(kg, "Add pitch point", dur / 2, f0 * glide)
        call(kg, "Add pitch point", dur, f0)
    return call(kg, "To Sound")


def espeak(lang: str, voice: str, text: str, rate: int = 175, gap: float = 0.01) -> parselmouth.Sound:
    syn = call("Create SpeechSynthesizer", lang, voice)
    call(syn, "Speech output settings", 44100, gap, 1.0, 1.0, rate, "IPA")
    return call(syn, "To Sound", text, "no")[0]


def nuclei(snd: parselmouth.Sound, silence_db=-25.0, min_dip=2.0, min_pause=0.3):
    """de Jong & Wempe syllable nuclei (simplified to the published thresholds)."""
    inten = snd.to_intensity(minimum_pitch=50, time_step=0.016, subtract_mean=True)
    t = inten.xs()
    v = inten.values[0]
    thr = np.percentile(v, 99) + silence_db
    pitch = snd.to_pitch_ac(time_step=0.01, pitch_floor=75, pitch_ceiling=600)
    peaks = []
    for i in range(1, len(v) - 1):
        if v[i] > v[i - 1] and v[i] >= v[i + 1] and v[i] > thr:
            peaks.append(i)
    kept = []
    for p in peaks:
        if not kept:
            prev = 0
        else:
            prev = kept[-1]
        dip = np.min(v[prev : p + 1]) if p > prev else v[p]
        if v[p] - dip >= min_dip or not kept:
            f0 = pitch.get_value_at_time(t[p])
            if f0 == f0 and f0 > 0:  # voiced
                kept.append(p)
        elif v[p] > v[kept[-1]]:
            kept[-1] = p
    # pauses: stretches below threshold ≥ min_pause, between speech
    sounding = v > thr
    idx = np.where(sounding)[0]
    pauses = []
    if len(idx):
        start, end = idx[0], idx[-1]
        run = 0
        for i in range(start, end + 1):
            if not sounding[i]:
                run += 1
            else:
                if run * 0.016 >= min_pause:
                    pauses.append(run * 0.016)
                run = 0
        speak = (end - start + 1) * 0.016
    else:
        speak = 0.0
    return dict(
        syllables=len(kept),
        times=[round(float(t[k]), 3) for k in kept],
        pauses=len(pauses),
        pause_s=round(float(sum(pauses)), 3),
        speaking_s=round(float(speak), 3),
    )


def longest_voiced(pitch: parselmouth.Pitch, bridge=0.25) -> float:
    f = pitch.selected_array["frequency"]
    dt = pitch.time_step
    best = cur = gap = 0.0
    for v in f:
        if v > 0:
            cur += dt + gap
            gap = 0.0
            best = max(best, cur)
        else:
            if cur > 0:
                gap += dt
                if gap > bridge:
                    cur = gap = 0.0
    return best


def reference(snd: parselmouth.Sound) -> dict:
    pitch = snd.to_pitch_ac(time_step=0.01, pitch_floor=75, pitch_ceiling=600)
    f = pitch.selected_array["frequency"]
    voiced = f[f > 0]
    st = 12 * np.log2(voiced / 100) if len(voiced) else np.array([])
    inten = snd.to_intensity(minimum_pitch=75, time_step=0.01, subtract_mean=True)
    iv = inten.values[0]
    loud = iv[iv > np.percentile(iv, 99) - 25]
    hnr = snd.to_harmonicity_cc(time_step=0.01, minimum_pitch=75)
    hv = hnr.values[0]
    hv = hv[hv > -199]
    return dict(
        duration=round(snd.get_total_duration(), 4),
        f0_median=round(float(np.median(voiced)), 2) if len(voiced) else None,
        f0_sd_st=round(float(np.std(st)), 3) if len(st) else None,
        voiced_fraction=round(float(len(voiced) / len(f)), 3),
        intensity_mean=round(float(np.mean(loud)), 2),
        intensity_sd=round(float(np.std(loud)), 2),
        hnr_mean=round(float(np.mean(hv)), 2) if len(hv) else None,
        mpt=round(longest_voiced(pitch), 3),
        **nuclei(snd),
    )


def write(name: str, snd: parselmouth.Sound, meta: dict, refs: dict):
    snd = normalise(pad(snd))
    snd.save(str(OUT / f"{name}.wav"), "WAV")
    refs[name] = {**meta, **reference(parselmouth.Sound(str(OUT / f"{name}.wav")))}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    refs: dict = {}
    write("vowel_male", vowel(120, 3.0, (750, 1200, 2500)), dict(kind="vowel", truth_mpt=3.0, truth_f0=120), refs)
    write(
        "vowel_female_glide",
        vowel(210, 2.2, (850, 1300, 2700), glide=1.25),
        dict(kind="vowel", truth_mpt=2.2, truth_f0=210),
        refs,
    )
    ddk = espeak("Indonesian", "Male1", " ".join(["pa ta ka"] * 4), rate=150, gap=0.05)
    write("ddk_id", ddk, dict(kind="ddk", text="pa ta ka ×4", truth_syllables=12), refs)
    write(
        "sentence_id",
        espeak("Indonesian", "Female1", "saya mau minum air putih. hari ini cuacanya cerah.", rate=150),
        dict(kind="sentence", lang="id", text="saya mau minum air putih. hari ini cuacanya cerah.", truth_syllables=17),
        refs,
    )
    write(
        "sentence_en",
        espeak("English (America)", "Male1", "I would like a glass of water. The weather is nice today.", rate=150),
        dict(kind="sentence", lang="en", text="I would like a glass of water. The weather is nice today.", truth_syllables=15),
        refs,
    )
    (OUT / "reference.json").write_text(
        json.dumps({"source": "Synthetic (Praat KlattGrid, Praat eSpeak); reference values from Praat via parselmouth "
                    f"{parselmouth.__version__} / Praat {parselmouth.PRAAT_VERSION}", "files": refs}, indent=1) + "\n"
    )
    for k, v in refs.items():
        print(k, {x: v[x] for x in ("duration", "f0_median", "voiced_fraction", "intensity_mean", "hnr_mean", "mpt", "syllables", "pauses")})


if __name__ == "__main__":
    main()
