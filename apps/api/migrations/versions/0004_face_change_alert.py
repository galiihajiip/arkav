"""alerts.kind: add face_change (face check far from the personal baseline)

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-05
"""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

OLD = ("red_flag", "high_pain", "inactivity", "performance_drop", "befast")
NEW = (*OLD, "face_change")


def _check(values: tuple[str, ...]) -> str:
    return "kind IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.drop_constraint("alert_kind", "alerts", type_="check")
    op.create_check_constraint("alert_kind", "alerts", _check(NEW))


def downgrade() -> None:
    op.execute("DELETE FROM alerts WHERE kind = 'face_change'")
    op.drop_constraint("alert_kind", "alerts", type_="check")
    op.create_check_constraint("alert_kind", "alerts", _check(OLD))
