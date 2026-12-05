"""Block 12B: mood in the daily journal, weak-hand self-report assessments, low-mood alert.

- symptom_checks.mood: 0 (very low) … 4 (very good), from the mood & fatigue journal (M13);
- assessments.kind: add weak_hand (the "use your weak hand" daily self-report);
- alerts.kind: add low_mood (three daily journal entries in a row with a low mood).

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-06
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

ALERTS_OLD = ("red_flag", "high_pain", "inactivity", "performance_drop", "befast", "face_change")
ALERTS_NEW = (*ALERTS_OLD, "low_mood")
ASSESS_OLD = ("baseline", "face", "speech", "cognition", "befast")
ASSESS_NEW = (*ASSESS_OLD, "weak_hand")


def _check(col: str, values: tuple[str, ...]) -> str:
    return f"{col} IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.add_column("symptom_checks", sa.Column("mood", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "symptom_mood_range", "symptom_checks", "mood IS NULL OR (mood >= 0 AND mood <= 4)"
    )
    op.drop_constraint("alert_kind", "alerts", type_="check")
    op.create_check_constraint("alert_kind", "alerts", _check("kind", ALERTS_NEW))
    op.drop_constraint("assessment_kind", "assessments", type_="check")
    op.create_check_constraint("assessment_kind", "assessments", _check("kind", ASSESS_NEW))


def downgrade() -> None:
    op.execute("DELETE FROM alerts WHERE kind = 'low_mood'")
    op.execute("DELETE FROM assessments WHERE kind = 'weak_hand'")
    op.drop_constraint("assessment_kind", "assessments", type_="check")
    op.create_check_constraint("assessment_kind", "assessments", _check("kind", ASSESS_OLD))
    op.drop_constraint("alert_kind", "alerts", type_="check")
    op.create_check_constraint("alert_kind", "alerts", _check("kind", ALERTS_OLD))
    op.drop_constraint("symptom_mood_range", "symptom_checks", type_="check")
    op.drop_column("symptom_checks", "mood")
