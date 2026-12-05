"""Exercise catalog (public, cacheable) and patient programmes (versioned prescriptions)."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.audit import record
from app.core.authz import Perm
from app.core.deps import Access, AdminUser, SessionDep, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.models import ExerciseDefinition, Programme
from app.models.enums import Module
from app.schemas.catalog import ExerciseIn, ExerciseOut, ProgrammeIn, ProgrammeOut
from app.services.catalog import latest_versions

router = APIRouter(prefix="/api/v1", tags=["catalog"], responses=ERROR_RESPONSES)


@router.get("/exercises", response_model=list[ExerciseOut])
async def list_exercises(db: SessionDep, module: Module | None = None) -> list[ExerciseOut]:
    """Latest version of every exercise."""
    latest = (
        select(ExerciseDefinition.slug, func.max(ExerciseDefinition.version).label("v"))
        .group_by(ExerciseDefinition.slug)
        .subquery()
    )
    q = (
        select(ExerciseDefinition)
        .join(latest, (latest.c.slug == ExerciseDefinition.slug) & (latest.c.v == ExerciseDefinition.version))
        .order_by(ExerciseDefinition.module, ExerciseDefinition.slug)
    )
    if module:
        q = q.where(ExerciseDefinition.module == module)
    return [ExerciseOut.model_validate(e) for e in (await db.execute(q)).scalars()]


@router.get("/exercises/{slug}", response_model=ExerciseOut)
async def get_exercise(slug: str, db: SessionDep, version: int | None = Query(None, ge=1)) -> ExerciseOut:
    q = select(ExerciseDefinition).where(ExerciseDefinition.slug == slug)
    q = (
        q.where(ExerciseDefinition.version == version)
        if version
        else q.order_by(ExerciseDefinition.version.desc())
    )
    ex = (await db.execute(q.limit(1))).scalar_one_or_none()
    if ex is None:
        raise AppError(404, ErrorCode.exercise_unknown)
    return ExerciseOut.model_validate(ex)


@router.put("/admin/exercises/{slug}", response_model=ExerciseOut, tags=["admin"])
async def put_exercise(
    slug: str, body: ExerciseIn, request: Request, admin: AdminUser, db: SessionDep
) -> ExerciseOut:
    """Publish a new version of an exercise (existing versions are immutable)."""
    current = (await latest_versions(db)).get(slug, 0)
    ex = ExerciseDefinition(
        slug=slug,
        version=current + 1,
        module=body.module,
        status=body.status,
        data={**body.data, "slug": slug, "version": current + 1},
    )
    db.add(ex)
    record(
        db,
        "catalog.publish",
        actor=admin,
        target_type="exercise",
        target_id=f"{slug}@{current + 1}",
        request=request,
    )
    await db.commit()
    return ExerciseOut.model_validate(ex)


@router.get("/patients/{patient_id}/programme", response_model=ProgrammeOut | None)
async def active_programme(db: SessionDep, acc: Access = require(Perm.programme_read)) -> ProgrammeOut | None:
    p = (
        await db.execute(
            select(Programme)
            .where(Programme.patient_id == acc.patient_id)
            .order_by(Programme.version.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return ProgrammeOut.model_validate(p) if p else None


@router.get("/patients/{patient_id}/programmes", response_model=list[ProgrammeOut])
async def programme_history(db: SessionDep, acc: Access = require(Perm.programme_read)) -> list[ProgrammeOut]:
    rows = (
        await db.execute(
            select(Programme).where(Programme.patient_id == acc.patient_id).order_by(Programme.version.desc())
        )
    ).scalars()
    return [ProgrammeOut.model_validate(p) for p in rows]


@router.post("/patients/{patient_id}/programmes", response_model=ProgrammeOut, status_code=201)
async def create_programme(
    body: ProgrammeIn, request: Request, db: SessionDep, acc: Access = require(Perm.programme_write)
) -> ProgrammeOut:
    """Therapist prescribes a new programme version."""
    versions = await latest_versions(db)
    items = []
    for i, it in enumerate(body.items):
        latest = versions.get(it.exercise_slug)
        if latest is None or (it.exercise_version and it.exercise_version > latest):
            raise AppError(
                422,
                ErrorCode.exercise_unknown,
                [
                    {
                        "loc": ["body", "items", i, "exercise_slug"],
                        "type": "exercise_unknown",
                        "msg": it.exercise_slug,
                    }
                ],
            )
        items.append({**it.model_dump(), "exercise_version": it.exercise_version or latest})
    for _ in range(3):  # concurrent prescriptions: retry on version collision
        nxt = (
            (
                await db.execute(
                    select(func.max(Programme.version)).where(Programme.patient_id == acc.patient_id)
                )
            ).scalar()
            or 0
        ) + 1
        p = Programme(
            patient_id=acc.patient_id, version=nxt, items=items, notes=body.notes, created_by=acc.user.id
        )
        db.add(p)
        try:
            await db.flush()
        except IntegrityError:
            await db.rollback()
            await db.refresh(acc.user)
            continue
        record(
            db,
            "programme.create",
            actor=acc.user,
            patient_id=acc.patient_id,
            target_type="programme",
            target_id=p.id,
            request=request,
            data={"version": nxt},
        )
        await db.commit()
        return ProgrammeOut.model_validate(p)
    raise AppError(409, ErrorCode.conflict)
