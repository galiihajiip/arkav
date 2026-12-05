from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import Field

from app.models.enums import ExerciseStatus, Module, Side
from app.schemas.common import LargeJSON, Out, Slug, Strict


class ExerciseOut(Out):
    slug: str
    version: int
    module: Module
    status: ExerciseStatus
    data: dict[str, Any]


class ExerciseIn(Strict):
    module: Module
    status: ExerciseStatus
    data: LargeJSON


class ProgrammeItem(Strict):
    exercise_slug: Slug
    exercise_version: int | None = Field(None, ge=1, description="Defaults to the latest catalog version")
    side: Side = Side.none
    level: int = Field(2, ge=1, le=3)
    sets: int = Field(2, ge=1, le=10)
    reps: int = Field(10, ge=1, le=50)
    rest_sec: int = Field(30, ge=0, le=600)
    days_per_week: int = Field(5, ge=1, le=7)
    note: str | None = Field(None, max_length=300)
    # Posture reminders during this exercise: off by default (limited precision on stroke patients, ADR-0012); a
    # therapist turns them on after seeing them work for this patient.
    posture_cues: bool = False
    # Motion amplification for very weak movement (training aid; recorded with the results): 1 = off.
    amplify: float = Field(1.0, ge=1.0, le=3.0)


class ProgrammeIn(Strict):
    items: list[ProgrammeItem] = Field(min_length=1, max_length=30)
    notes: str | None = Field(None, max_length=2000)


class ProgrammeOut(Out):
    id: uuid.UUID
    version: int
    items: list[ProgrammeItem]
    notes: str | None
    created_by: uuid.UUID | None
    created_at: datetime
