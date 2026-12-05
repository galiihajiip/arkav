"""Domain enumerations. Stored as VARCHAR + CHECK constraint (non-native enums) so adding a value is a cheap migration."""

from enum import StrEnum

import sqlalchemy as sa


class Role(StrEnum):
    patient = "patient"
    caregiver = "caregiver"
    therapist = "therapist"
    admin = "admin"


class Side(StrEnum):
    left = "left"
    right = "right"
    both = "both"
    none = "none"


class AffectedSide(StrEnum):
    left = "left"
    right = "right"
    both = "both"
    unknown = "unknown"


class ConsentKind(StrEnum):
    cloud_sync = "cloud_sync"  # store derived metrics (never video) on the server
    caregiver_alerts = "caregiver_alerts"  # notify linked caregivers about red flags / inactivity
    ai_summary = "ai_summary"  # send aggregated metrics to the LLM summariser (Block 13)
    research = "research"  # use de-identified metrics for research


class LinkRelation(StrEnum):
    caregiver = "caregiver"
    therapist = "therapist"


class LinkStatus(StrEnum):
    pending = "pending"
    active = "active"
    revoked = "revoked"


class Module(StrEnum):
    hand = "hand"
    upper_limb = "upper_limb"
    face = "face"
    speech = "speech"
    cognition = "cognition"
    mirror = "mirror"
    adl = "adl"


class ExerciseStatus(StrEnum):
    live = "live"  # runs in the current engine
    planned = "planned"  # defined, engine support lands in a later block


class RepLabel(StrEnum):
    complete = "complete"
    incomplete = "incomplete"
    compensation = "compensation"


class CalibrationKind(StrEnum):
    range = "range"  # neutral + comfortable maximum of a signal (lo/hi)
    healthy_ref = "healthy_ref"  # the unaffected side's range, as a target


class AssessmentKind(StrEnum):
    baseline = "baseline"
    face = "face"
    speech = "speech"
    cognition = "cognition"
    befast = "befast"
    weak_hand = "weak_hand"  # "use your weak hand" daily self-report (M13)


class SymptomContext(StrEnum):
    pre_session = "pre_session"
    post_session = "post_session"
    daily = "daily"
    adhoc = "adhoc"


class AlertKind(StrEnum):
    red_flag = "red_flag"
    high_pain = "high_pain"
    inactivity = "inactivity"
    performance_drop = "performance_drop"
    befast = "befast"
    face_change = "face_change"  # face check much different from the personal baseline
    low_mood = "low_mood"  # three daily journal entries in a row with a low mood (M13)


class Severity(StrEnum):
    info = "info"
    warning = "warning"
    urgent = "urgent"


class ReportStatus(StrEnum):
    pending = "pending"
    ready = "ready"
    failed = "failed"


def col_enum(enum: type[StrEnum], name: str) -> sa.Enum:
    return sa.Enum(
        enum,
        name=name,
        native_enum=False,
        length=24,
        create_constraint=True,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )
