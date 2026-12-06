"""Authorisation matrix: who may do what with a patient's data. Single source of truth.

`docs/api/AUTHZ.md` is generated from MATRIX (`python -m app.core.authz > ../../docs/api/AUTHZ.md`), and
`tests/test_authz_matrix.py` exercises every cell against the real endpoints.

Relations are computed per (user, patient):
- self                 the patient themself
- caregiver            an active, patient-granted caregiver link
- therapist            an active link to a therapist account verified by an admin
- therapist_unverified an active link to a therapist account not yet verified (read-only, like a caregiver)
- admin                platform administrator: catalog and accounts, **no access to patients' health data**
- none                 everyone else → 404 (existence is not revealed)
"""

from __future__ import annotations

from enum import StrEnum


class Rel(StrEnum):
    self_ = "self"
    caregiver = "caregiver"
    therapist = "therapist"
    therapist_unverified = "therapist_unverified"
    admin = "admin"
    none = "none"


class Perm(StrEnum):
    profile_read = "profile.read"
    profile_write = "profile.write"
    consent_read = "consent.read"
    consent_write = "consent.write"
    links_read = "links.read"
    links_manage = "links.manage"
    programme_read = "programme.read"
    programme_write = "programme.write"
    recordings_read = "recordings.read"  # sessions, attempts, reps, calibrations, assessments
    recordings_write = "recordings.write"  # offline sync upload (requires the patient's cloud_sync consent)
    reps_label = "reps.label"
    models_read = "personal_models.read"
    models_write = "personal_models.write"
    symptoms_read = "symptoms.read"
    symptoms_write = "symptoms.write"
    alerts_read = "alerts.read"
    alerts_ack = "alerts.ack"
    reports_read = "reports.read"
    reports_create = "reports.create"
    access_log_read = "access_log.read"
    notes_read = "notes.read"  # therapist's clinical notes (Block 14)
    notes_write = "notes.write"
    export = "export"


S, C, T, U = Rel.self_, Rel.caregiver, Rel.therapist, Rel.therapist_unverified
READERS = {S, C, T, U}

MATRIX: dict[Perm, set[Rel]] = {
    Perm.profile_read: READERS,
    Perm.profile_write: {S, T},
    Perm.consent_read: READERS,
    Perm.consent_write: {S},
    Perm.links_read: {S},
    Perm.links_manage: {S},
    Perm.programme_read: READERS,
    Perm.programme_write: {T},
    Perm.recordings_read: READERS,
    Perm.recordings_write: {S, C, T},
    Perm.reps_label: {T},
    Perm.models_read: {S, T},
    Perm.models_write: {S, T},
    Perm.symptoms_read: READERS,
    Perm.symptoms_write: {S, C, T},
    Perm.alerts_read: READERS,
    Perm.alerts_ack: {S, C, T},
    Perm.reports_read: READERS,
    Perm.reports_create: {S, C, T},
    Perm.access_log_read: {S},
    Perm.notes_read: {S, T},
    Perm.notes_write: {T},
    Perm.export: {S},
}

# Permissions that additionally require a patient consent to be granted.
CONSENT_REQUIRED: dict[Perm, str] = {Perm.recordings_write: "cloud_sync"}

# Platform-level (not patient-scoped) permissions.
PLATFORM: dict[str, set[str]] = {
    "catalog.read": {"anyone (no login)"},
    "catalog.write": {"admin"},
    "users.list": {"admin"},
    "users.verify_therapist": {"admin"},
    "audit.read_all": {"admin"},
    "account.self (me, password, delete, export)": {"any logged-in user"},
    "links.accept (invite code)": {"caregiver (caregiver invites)", "therapist (therapist invites)"},
    "links.leave (revoke own membership)": {"the linked caregiver/therapist"},
}


def allowed(perm: Perm, rel: Rel) -> bool:
    return rel in MATRIX[perm]


def render_markdown() -> str:
    cols = [S, C, T, U, Rel.admin, Rel.none]
    lines = [
        "# Authorisation matrix",
        "",
        "Generated from `apps/api/app/core/authz.py` (`make authz-doc`); do not edit by hand. Every cell is tested in",
        "`apps/api/tests/test_authz_matrix.py` against the real endpoints.",
        "",
        "## Patient data",
        "Rows are permissions on one patient's data; columns are the caller's relation to that patient.",
        "✅ allowed · ❌ denied (403) · 🚫 not visible (404: the patient's existence is not revealed).",
        "",
        "| Permission | " + " | ".join(c.value for c in cols) + " |",
        "|---|" + "---|" * len(cols),
    ]
    for perm, rels in MATRIX.items():
        cells = []
        for c in cols:
            if c in (Rel.none, Rel.admin):
                cells.append("🚫")
            else:
                cells.append("✅" if c in rels else "❌")
        note = f" (needs consent `{CONSENT_REQUIRED[perm]}`)" if perm in CONSENT_REQUIRED else ""
        lines.append(f"| `{perm.value}`{note} | " + " | ".join(cells) + " |")
    lines += [
        "",
        "Relations: **self** = the patient; **caregiver** / **therapist** = an *active* link the patient granted with an",
        "invite code (revocable by the patient at any time, or by the member leaving); **therapist_unverified** = a",
        "therapist account an admin has not verified yet (read-only); **admin** = platform administrator, deliberately",
        "without access to health data; **none** = anyone else, including pending or revoked links.",
        "",
        "## Platform",
        "| Action | Who |",
        "|---|---|",
    ]
    for action, who in PLATFORM.items():
        lines.append(f"| `{action}` | {', '.join(sorted(who))} |")
    lines += [
        "",
        "## Rules enforced server-side",
        "- Every patient-scoped route resolves the caller's relation in one place (`app/core/deps.py: patient_access`).",
        "- Objects addressed by their own id (session, rep, alert, report, link) are loaded first, then the same check",
        "  runs against their patient; failures return 404, never the object.",
        "- Uploads (`recordings.write`) also require the patient's `cloud_sync` consent (UU PDP: explicit consent).",
        "- Reads of a patient's data by a caregiver or therapist and every write are recorded in the audit log; the",
        "  patient can read who accessed their data (`access_log.read`).",
        "- Unsafe methods from a browser must come from the app's own origin (Origin check + SameSite=Lax cookie).",
        "",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    print(render_markdown(), end="")
