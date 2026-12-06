# CSV exports (Block 14)

## How to get them
- **Endpoint:** `GET /api/v1/patients/{patient_id}/export.csv?kind=sessions|reps|symptoms`.
- **Who may use it:**
  - the patient;
  - linked therapists and caregivers, under the same rules as reading recordings (`recordings.read`) or symptoms
    (`symptoms.read`).
- **Audit:** every member download is written to the patient's access log.

## Format
- UTF-8, comma-separated, RFC 4180 quoting, one header row.
- Timestamps in UTC ISO-8601. Days in reports and the app are WIB (UTC+7).
- Empty cell = not recorded.

## `kind=sessions`: one row per exercise attempt

| Column | Type | Meaning |
|---|---|---|
| session_id | UUID | Practice session (several attempts may share one) |
| started_at, ended_at | timestamp | Session start and end (end may be empty) |
| exercise_slug | text | Catalog id (e.g. `open_hand`, `cog_stroop`, `adl_move_object`) |
| exercise_version | int | Catalog version of the definition used |
| side | `left` / `right` / `both` / `none` | Side practised |
| framing | `close_up` / `upper_body` / empty | Camera framing (empty for non-camera tasks) |
| reps_completed, reps_partial, reps_aborted | int | Repetitions: complete, partial (started, target not reached), aborted (tracking lost) |
| rom_mean | number | Mean calibrated range of motion (1.0 = the calibrated target), where measured |
| model_versions | JSON | Versions of the on-device models and the exercise definition |

## `kind=reps`: one row per repetition

| Column | Type | Meaning |
|---|---|---|
| session_id, attempt_id | UUID | Parents |
| exercise_slug | text | As above |
| rep_idx | int | 0-based order within the attempt |
| outcome | `rep` / `partial` / `aborted` | Engine event |
| started_ms, ended_ms | int | Milliseconds from the attempt's start |
| peak | number | Highest calibrated progress in the repetition |
| personal_score | number 0–1 | Personal model's probability of a well-done repetition (M11), if a model scored it |
| abstained | bool | The personal model declined to score (sent for review) |
| label | `complete` / `incomplete` / `compensation` / empty | Therapist label |
| features_json | JSON | Per-repetition measures; keys are listed in the session page and `docs/benchmark/` model cards (e.g. `rom`, `ldlj`, `cf_*` personal-model features, ADL phase times) |

## `kind=symptoms`: one row per check-in or journal entry

| Column | Type | Meaning |
|---|---|---|
| recorded_at | timestamp | When it was recorded on the device |
| context | `pre_session` / `post_session` / `daily` / `adhoc` | Where it was asked (`daily` = journal) |
| pain, fatigue | int 0–10 | Patient-reported |
| mood | int 0–4 | Journal mood (0 very low … 4 very good) |
| red_flags | text | Semicolon-separated red-flag codes |
| note | text | The patient's or family's note |

Numbers are practice measures for following one person over time. They are not clinical scores and not a diagnosis.
