"""Patients, profile, consents, care links (invite codes) and the patient's own access log."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import aliased

from app.config import get_settings
from app.core import ratelimit
from app.core.audit import record
from app.core.authz import Perm, Rel
from app.core.deps import Access, CurrentUser, SessionDep, relation, require
from app.core.errors import ERROR_RESPONSES, AppError, ErrorCode
from app.core.security import new_invite_code, normalise_invite_code, token_hash
from app.models import (
    Alert,
    AuditLog,
    CareLink,
    Consent,
    ExerciseAttempt,
    PatientProfile,
    Programme,
    SymptomCheck,
    TrainingSession,
    User,
)
from app.models.enums import ConsentKind, LinkRelation, LinkStatus, Role, Severity
from app.schemas.patients import (
    AcceptIn,
    AuditOut,
    ConsentEvent,
    ConsentIn,
    ConsentState,
    EmergencyInfo,
    InviteIn,
    InviteOut,
    LinkOut,
    PatientOut,
    PatientSummary,
    ProfileOut,
    ProfilePatch,
)
from app.services import triage

router = APIRouter(prefix="/api/v1", tags=["patients"], responses=ERROR_RESPONSES)
INVITE_TTL = timedelta(days=7)


@router.get("/patients", response_model=list[PatientSummary])
async def list_patients(user: CurrentUser, db: SessionDep) -> list[PatientSummary]:
    """Patients the caller can see: themself (patient) or the patients who linked them (caregiver/therapist)."""
    if user.role == Role.patient:
        ids_rel = [(user.id, Rel.self_.value)]
    elif user.role in (Role.caregiver, Role.therapist):
        rows = (
            (
                await db.execute(
                    select(CareLink.patient_id).where(
                        CareLink.member_id == user.id, CareLink.status == LinkStatus.active
                    )
                )
            )
            .scalars()
            .all()
        )
        rel = (
            Rel.caregiver
            if user.role == Role.caregiver
            else Rel.therapist
            if user.verified
            else Rel.therapist_unverified
        )
        ids_rel = [(pid, rel.value) for pid in rows]
    else:
        ids_rel = []
    if not ids_rel:
        return []
    ids = [i for i, _ in ids_rel]
    last = dict(
        (
            await db.execute(
                select(TrainingSession.patient_id, func.max(TrainingSession.started_at))
                .where(TrainingSession.patient_id.in_(ids))
                .group_by(TrainingSession.patient_id)
            )
        ).all()
    )
    open_alerts = dict(
        (
            await db.execute(
                select(Alert.patient_id, func.count())
                .where(Alert.patient_id.in_(ids), Alert.acknowledged_at.is_(None))
                .group_by(Alert.patient_id)
            )
        ).all()
    )
    users = {u.id: u for u in (await db.execute(select(User).where(User.id.in_(ids)))).scalars()}
    signals = await _triage_signals(db, ids, last)
    out = []
    for i, r in ids_rel:
        if i not in users:
            continue
        sig = signals[i]
        level, reasons = triage.triage(sig)
        out.append(
            PatientSummary(
                id=i,
                display_name=users[i].display_name,
                relation=r,
                last_session_at=last.get(i),
                open_alerts=open_alerts.get(i, 0),
                is_synthetic=users[i].is_synthetic,
                triage=level,
                triage_reasons=reasons,
                practised_days_7=sig.practised_days_7,
                planned_days_7=sig.planned_days_7,
                reps_7=sig.reps_7,
                reps_prev_7=sig.reps_prev_7,
            )
        )
    # Most urgent first (stable within a level).
    order = {"red": 0, "amber": 1, "green": 2}
    return sorted(out, key=lambda p: order[p.triage])


async def _triage_signals(
    db: SessionDep, ids: list[uuid.UUID], last: dict
) -> dict[uuid.UUID, triage.Signals]:
    now = datetime.now(UTC)
    wib = timedelta(hours=7)
    today = (now + wib).date()
    since = now - timedelta(days=14)
    sev = (
        await db.execute(
            select(Alert.patient_id, Alert.severity, func.count())
            .where(Alert.patient_id.in_(ids), Alert.acknowledged_at.is_(None))
            .group_by(Alert.patient_id, Alert.severity)
        )
    ).all()
    att = (
        await db.execute(
            select(TrainingSession.patient_id, TrainingSession.started_at, ExerciseAttempt.reps_completed)
            .join(ExerciseAttempt, ExerciseAttempt.session_id == TrainingSession.id)
            .where(TrainingSession.patient_id.in_(ids), TrainingSession.started_at >= since)
        )
    ).all()
    pains = (
        await db.execute(
            select(SymptomCheck.patient_id, func.max(SymptomCheck.pain))
            .where(SymptomCheck.patient_id.in_(ids), SymptomCheck.recorded_at >= now - timedelta(days=2))
            .group_by(SymptomCheck.patient_id)
        )
    ).all()
    progs = (
        await db.execute(
            select(Programme.patient_id, Programme.items)
            .where(Programme.patient_id.in_(ids))
            .order_by(Programme.patient_id, Programme.version.desc())
            .ext(distinct_on(Programme.patient_id))
        )
    ).all()
    out: dict[uuid.UUID, triage.Signals] = {}
    for i in ids:
        days7 = {(t + wib).date() for p, t, _ in att if p == i and (today - (t + wib).date()).days < 7}
        reps7 = sum(n for p, t, n in att if p == i and (today - (t + wib).date()).days < 7)
        reps_prev = sum(n for p, t, n in att if p == i and 7 <= (today - (t + wib).date()).days < 14)
        items = next((it for p, it in progs if p == i), None)
        planned = max((int(x.get("days_per_week", 5)) for x in items), default=5) if items else 5
        lt = last.get(i)
        out[i] = triage.Signals(
            urgent_alerts=sum(n for p, s, n in sev if p == i and s == Severity.urgent),
            warning_alerts=sum(n for p, s, n in sev if p == i and s == Severity.warning),
            days_since_last=(today - (lt + wib).date()).days if lt else None,
            practised_days_7=len(days7),
            planned_days_7=planned,
            reps_7=reps7,
            reps_prev_7=reps_prev,
            max_pain_2d=next((m for p, m in pains if p == i), None),
        )
    return out


async def _patient_out(db: SessionDep, acc: Access) -> PatientOut:
    u = await db.get(User, acc.patient_id)
    prof = await db.get(PatientProfile, acc.patient_id)
    if u is None or prof is None:
        raise AppError(404, ErrorCode.patient_not_found)
    profile = ProfileOut.model_validate(prof)
    em = (prof.extra or {}).get("emergency")
    if isinstance(em, dict):
        try:
            profile.emergency = EmergencyInfo.model_validate(em)
        except ValueError:
            profile.emergency = None
    profile.extra = {k: v for k, v in (prof.extra or {}).items() if k != "emergency"}
    return PatientOut(
        id=u.id,
        display_name=u.display_name,
        relation=acc.rel.value,
        profile=profile,
        is_synthetic=u.is_synthetic,
    )


@router.get("/patients/{patient_id}", response_model=PatientOut)
async def get_patient(
    request: Request, db: SessionDep, acc: Access = require(Perm.profile_read)
) -> PatientOut:
    out = await _patient_out(db, acc)
    if acc.is_member:
        record(db, "patient.read", actor=acc.user, patient_id=acc.patient_id, request=request)
        await db.commit()
    return out


@router.patch("/patients/{patient_id}/profile", response_model=PatientOut)
async def patch_profile(
    body: ProfilePatch, request: Request, db: SessionDep, acc: Access = require(Perm.profile_write)
) -> PatientOut:
    prof = await db.get(PatientProfile, acc.patient_id)
    if prof is None:
        raise AppError(404, ErrorCode.patient_not_found)
    changes = body.model_dump(exclude_unset=True)
    if "emergency" in changes:
        # Stored inside `extra` (no schema migration); typed and validated by EmergencyInfo. null removes it.
        em = changes.pop("emergency")
        em = {k: v for k, v in (em or {}).items() if v not in (None, "")}
        extra = dict(changes.get("extra") or {})
        extra["emergency"] = em or None
        changes["extra"] = extra
    for k, v in changes.items():
        if k == "extra" and v is not None:
            # Merge, so features owning different keys (onboarding, the AAC board, therapist reminders) do not
            # overwrite each other; a key set to null is removed.
            merged = {**(prof.extra or {}), **v}
            v = {kk: vv for kk, vv in merged.items() if vv is not None}
            if len(json.dumps(v)) > 16_384:
                raise AppError(422, ErrorCode.validation_error)
        setattr(prof, k, v)
    record(
        db,
        "profile.update",
        actor=acc.user,
        patient_id=acc.patient_id,
        request=request,
        data={"fields": sorted(changes)},
    )
    await db.commit()
    await db.refresh(prof)
    return await _patient_out(db, acc)


async def _consents(db: SessionDep, patient_id: uuid.UUID) -> list[ConsentState]:
    rows = (
        (
            await db.execute(
                select(Consent)
                .where(Consent.patient_id == patient_id)
                .order_by(Consent.kind, Consent.created_at.desc(), Consent.id.desc())
                .ext(distinct_on(Consent.kind))
            )
        )
        .scalars()
        .all()
    )
    latest = {c.kind: c for c in rows}
    return [
        ConsentState(
            kind=k,
            granted=bool(latest[k].granted) if k in latest else False,
            policy_version=latest[k].policy_version if k in latest else None,
            updated_at=latest[k].created_at if k in latest else None,
        )
        for k in ConsentKind
    ]


@router.get("/patients/{patient_id}/consents", response_model=list[ConsentState])
async def get_consents(db: SessionDep, acc: Access = require(Perm.consent_read)) -> list[ConsentState]:
    return await _consents(db, acc.patient_id)


@router.post("/patients/{patient_id}/consents", response_model=list[ConsentState])
async def set_consent(
    body: ConsentIn, request: Request, db: SessionDep, acc: Access = require(Perm.consent_write)
) -> list[ConsentState]:
    """Grant or withdraw one consent. Stored as an event; history is kept."""
    db.add(
        Consent(
            patient_id=acc.patient_id,
            kind=body.kind,
            granted=body.granted,
            policy_version=body.policy_version,
            actor_id=acc.user.id,
        )
    )
    record(
        db,
        "consent.set",
        actor=acc.user,
        patient_id=acc.patient_id,
        request=request,
        data={"kind": body.kind.value, "granted": body.granted},
    )
    await db.commit()
    return await _consents(db, acc.patient_id)


# ---- Care links -------------------------------------------------------------------------------------------------


def _link_out(link: CareLink, patient: User, member: User | None) -> LinkOut:
    return LinkOut(
        id=link.id,
        patient_id=link.patient_id,
        patient_name=patient.display_name,
        member_id=link.member_id,
        member_name=member.display_name if member else None,
        member_role=member.role.value if member else None,
        member_verified=member.verified if member else None,
        relation=link.relation,
        status=link.status,
        created_at=link.created_at,
        accepted_at=link.accepted_at,
        code_expires_at=link.code_expires_at if link.status == LinkStatus.pending else None,
    )


@router.post("/patients/{patient_id}/invites", response_model=InviteOut, status_code=201)
async def create_invite(
    body: InviteIn, request: Request, db: SessionDep, acc: Access = require(Perm.links_manage)
) -> InviteOut:
    """The patient creates a one-time code to give to a caregiver or therapist."""
    code = new_invite_code()
    expires = datetime.now(UTC) + INVITE_TTL
    link = CareLink(
        patient_id=acc.patient_id,
        relation=body.relation,
        status=LinkStatus.pending,
        code_hash=token_hash(code),
        code_expires_at=expires,
    )
    db.add(link)
    await db.flush()
    record(
        db,
        "link.invite",
        actor=acc.user,
        patient_id=acc.patient_id,
        target_type="care_link",
        target_id=link.id,
        request=request,
        data={"relation": body.relation.value},
    )
    await db.commit()
    return InviteOut(link_id=link.id, code=code, expires_at=expires)


@router.post("/links/accept", response_model=LinkOut)
async def accept_invite(body: AcceptIn, request: Request, user: CurrentUser, db: SessionDep) -> LinkOut:
    await ratelimit.hit(f"invite:user:{user.id}", get_settings().rl_invite_accept_per_user, 900)
    link = (
        await db.execute(
            select(CareLink)
            .where(
                CareLink.code_hash == token_hash(normalise_invite_code(body.code)),
                CareLink.status == LinkStatus.pending,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()
    if link is None or link.code_expires_at is None or link.code_expires_at < datetime.now(UTC):
        raise AppError(404, ErrorCode.invite_invalid)
    expected = Role.caregiver if link.relation == LinkRelation.caregiver else Role.therapist
    if user.role != expected:
        raise AppError(403, ErrorCode.invite_role_mismatch)
    already = (
        await db.execute(
            select(CareLink.id).where(
                CareLink.patient_id == link.patient_id,
                CareLink.member_id == user.id,
                CareLink.status == LinkStatus.active,
            )
        )
    ).first()
    if already:
        raise AppError(409, ErrorCode.already_linked)
    link.member_id, link.status, link.accepted_at = user.id, LinkStatus.active, datetime.now(UTC)
    link.code_hash = None  # single use
    record(
        db,
        "link.accept",
        actor=user,
        patient_id=link.patient_id,
        target_type="care_link",
        target_id=link.id,
        request=request,
    )
    await db.commit()
    patient = await db.get(User, link.patient_id)
    assert patient is not None
    return _link_out(link, patient, user)


@router.get("/patients/{patient_id}/links", response_model=list[LinkOut])
async def list_links(
    db: SessionDep, acc: Access = require(Perm.links_read), include_revoked: bool = Query(False)
) -> list[LinkOut]:
    member = aliased(User)
    q = (
        select(CareLink, member)
        .outerjoin(member, member.id == CareLink.member_id)
        .where(CareLink.patient_id == acc.patient_id)
        .order_by(CareLink.created_at)
    )
    if not include_revoked:
        q = q.where(CareLink.status != LinkStatus.revoked)
    patient = await db.get(User, acc.patient_id)
    assert patient is not None
    return [_link_out(link, patient, m) for link, m in (await db.execute(q)).all()]


@router.get("/links/mine", response_model=list[LinkOut])
async def my_links(user: CurrentUser, db: SessionDep) -> list[LinkOut]:
    """Links where the caller is the caregiver/therapist."""
    patient = aliased(User)
    rows = (
        await db.execute(
            select(CareLink, patient)
            .join(patient, patient.id == CareLink.patient_id)
            .where(CareLink.member_id == user.id, CareLink.status == LinkStatus.active)
        )
    ).all()
    return [_link_out(link, p, user) for link, p in rows]


@router.delete("/links/{link_id}", status_code=204)
async def revoke_link(link_id: uuid.UUID, request: Request, user: CurrentUser, db: SessionDep) -> Response:
    """The patient revokes a link (or cancels an invite); a caregiver/therapist may leave their own link."""
    link = await db.get(CareLink, link_id, with_for_update=True)
    if link is None or link.status == LinkStatus.revoked:
        raise AppError(404, ErrorCode.not_found)
    is_patient = user.id == link.patient_id and (await relation(db, user, link.patient_id)) == Rel.self_
    if not (is_patient or link.member_id == user.id):
        raise AppError(404, ErrorCode.not_found)
    link.status, link.revoked_at, link.revoked_by, link.code_hash = (
        LinkStatus.revoked,
        datetime.now(UTC),
        user.id,
        None,
    )
    record(
        db,
        "link.revoke",
        actor=user,
        patient_id=link.patient_id,
        target_type="care_link",
        target_id=link.id,
        request=request,
    )
    await db.commit()
    return Response(status_code=204)


@router.get("/patients/{patient_id}/access-log", response_model=list[AuditOut])
async def access_log(
    db: SessionDep, acc: Access = require(Perm.access_log_read), limit: int = Query(100, ge=1, le=500)
) -> list[AuditOut]:
    """Who read or changed this patient's data (transparency for the data owner)."""
    rows = (
        (
            await db.execute(
                select(AuditLog)
                .where(AuditLog.patient_id == acc.patient_id)
                .order_by(AuditLog.at.desc(), AuditLog.id.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    names = {
        uid: name
        for uid, name in (
            await db.execute(
                select(User.id, User.display_name).where(
                    User.id.in_({r.actor_id for r in rows if r.actor_id})
                )
            )
        ).all()
    }
    out = []
    for r in rows:
        a = AuditOut.model_validate(r)
        a.actor_name = names.get(r.actor_id) if r.actor_id else None
        out.append(a)
    return out


@router.get("/patients/{patient_id}/consents/history", response_model=list[ConsentEvent])
async def consent_history(
    db: SessionDep, acc: Access = require(Perm.consent_read), limit: int = Query(100, ge=1, le=500)
) -> list[ConsentEvent]:
    """Every consent given or withdrawn, newest first (UU PDP: the person can see what they agreed to and when)."""
    rows = (
        (
            await db.execute(
                select(Consent)
                .where(Consent.patient_id == acc.patient_id)
                .order_by(Consent.created_at.desc(), Consent.id.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return [
        ConsentEvent(
            kind=c.kind,
            granted=c.granted,
            policy_version=c.policy_version,
            at=c.created_at,
            by_patient=c.actor_id == acc.patient_id,
        )
        for c in rows
    ]
