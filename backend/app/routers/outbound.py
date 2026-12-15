import csv
import io
import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlmodel import Session, select

from app.db import ensure_default_profile, get_session
from app.models import (
    AccountDossier,
    BuyingSignal,
    Company,
    DecisionMaker,
    OutboundSequence,
    OutboundUpdateRequest,
    PitchProfile,
    utcnow,
)
from app.pipeline.critic import evaluate_outbound_sequence
from app.pipeline.outbound import generate_outbound_for_company


router = APIRouter(prefix="/api/outbound", tags=["outbound"])


def _serialize_sequence(
    seq: OutboundSequence,
    comp: Company | None,
    dm: DecisionMaker | None,
    dossier: AccountDossier | None,
) -> dict[str, Any]:
    return {
        "id": seq.id,
        "company_id": seq.company_id,
        "company_name": comp.name if comp else "Unknown",
        "domain": comp.domain if comp else "",
        "icp_score": comp.icp_score if comp else 0,
        "recommended_tier": dossier.recommended_tier if dossier else "Growth",
        "tech_stack": json.loads(dossier.tech_stack_json or "[]") if dossier else [],
        "decision_maker": (
            {
                "id": dm.id,
                "full_name": dm.full_name,
                "role": dm.role,
                "email_candidate": dm.email_candidate,
                "confidence": dm.confidence,
            }
            if dm
            else None
        ),
        "sender_mode": seq.sender_mode,
        "subject_1": seq.subject_1,
        "body_1": seq.body_1,
        "body_2": seq.body_2,
        "body_3": seq.body_3,
        "social_dm": seq.social_dm,
        "evidence_refs": json.loads(seq.evidence_refs_json or "[]"),
        "qa_score": seq.qa_score,
        "qa_details": json.loads(seq.qa_breakdown_json or "{}"),
        "approval_status": seq.approval_status,
        "llm_mode": seq.llm_mode,
        "updated_at": seq.updated_at.isoformat(),
    }


@router.get("")
def list_outbound(
    status: str | None = Query(default=None),
    session: Session = Depends(get_session),
):
    sequences = session.exec(select(OutboundSequence).order_by(OutboundSequence.updated_at.desc())).all()  # type: ignore[arg-type]
    companies = {c.id: c for c in session.exec(select(Company)).all()}
    dms = {d.id: d for d in session.exec(select(DecisionMaker)).all()}
    dossiers = {d.company_id: d for d in session.exec(select(AccountDossier)).all()}

    items: list[dict[str, Any]] = []
    for seq in sequences:
        if status and status != "all" and seq.approval_status != status:
            continue
        items.append(
            _serialize_sequence(
                seq,
                companies.get(seq.company_id),
                dms.get(seq.decision_maker_id) if seq.decision_maker_id else None,
                dossiers.get(seq.company_id),
            )
        )
    return items


@router.post("/{company_id}/generate")
async def regenerate_outbound(
    company_id: int,
    sender_mode: str = "founder",
    session: Session = Depends(get_session),
):
    comp = session.get(Company, company_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Company not found")
    seq = await generate_outbound_for_company(session, company_id, sender_mode=sender_mode)
    dm = session.get(DecisionMaker, seq.decision_maker_id) if seq.decision_maker_id else None
    dossier = session.exec(select(AccountDossier).where(AccountDossier.company_id == company_id)).first()
    return _serialize_sequence(seq, comp, dm, dossier)


@router.patch("/{seq_id}")
def update_outbound(
    seq_id: int,
    payload: OutboundUpdateRequest,
    session: Session = Depends(get_session),
):
    seq = session.get(OutboundSequence, seq_id)
    if seq is None:
        raise HTTPException(status_code=404, detail="Sequence not found")

    if payload.subject_1 is not None:
        seq.subject_1 = payload.subject_1
    if payload.body_1 is not None:
        seq.body_1 = payload.body_1
    if payload.body_2 is not None:
        seq.body_2 = payload.body_2
    if payload.body_3 is not None:
        seq.body_3 = payload.body_3
    if payload.social_dm is not None:
        seq.social_dm = payload.social_dm
    if payload.approval_status is not None:
        if payload.approval_status not in {"draft", "approved", "rejected", "exported"}:
            raise HTTPException(status_code=400, detail="Invalid approval_status")
        seq.approval_status = payload.approval_status

    # Re-run deterministic Critic on edits
    comp = session.get(Company, seq.company_id)
    dossier = session.exec(select(AccountDossier).where(AccountDossier.company_id == seq.company_id)).first()
    signals = session.exec(select(BuyingSignal).where(BuyingSignal.company_id == seq.company_id)).all()
    if comp and dossier:
        profile = (
            session.get(PitchProfile, seq.profile_id)
            if seq.profile_id is not None
            else None
        ) or ensure_default_profile(session)
        critic = evaluate_outbound_sequence(
            company=comp,
            dossier=dossier,
            signals=signals,
            subject_1=seq.subject_1,
            body_1=seq.body_1,
            body_2=seq.body_2,
            body_3=seq.body_3,
            evidence_refs=json.loads(seq.evidence_refs_json or "[]"),
            has_free_tier=profile.has_free_tier,
        )
        seq.qa_score = critic.qa_score
        seq.qa_breakdown_json = json.dumps(
            {"breakdown": critic.breakdown, "failures": critic.failure_reasons}
        )
        if seq.approval_status == "approved":
            comp.status = "approved"
            session.add(comp)

    seq.updated_at = utcnow()
    session.add(seq)
    session.commit()
    session.refresh(seq)

    dm = session.get(DecisionMaker, seq.decision_maker_id) if seq.decision_maker_id else None
    return _serialize_sequence(seq, comp, dm, dossier)


@router.get("/export")
def export_outbound_csv(
    status: str = Query(default="approved"),
    session: Session = Depends(get_session),
):
    sequences = session.exec(select(OutboundSequence)).all()
    companies = {c.id: c for c in session.exec(select(Company)).all()}
    dms = {d.id: d for d in session.exec(select(DecisionMaker)).all()}

    filtered = [
        s
        for s in sequences
        if status == "all" or s.approval_status == status or (status == "approved" and s.approval_status == "exported")
    ]

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "company_name",
            "domain",
            "recipient_name",
            "recipient_role",
            "email_candidate",
            "sender_mode",
            "icp_score",
            "qa_score",
            "approval_status",
            "subject_1",
            "body_1",
            "body_2",
            "body_3",
            "social_dm",
            "evidence_summary",
        ]
    )
    for seq in filtered:
        comp = companies.get(seq.company_id)
        dm = dms.get(seq.decision_maker_id) if seq.decision_maker_id else None
        refs = json.loads(seq.evidence_refs_json or "[]")
        ev_summary = " | ".join(r.get("claim", "") for r in refs)
        writer.writerow(
            [
                comp.name if comp else "",
                comp.domain if comp else "",
                dm.full_name if dm else "",
                dm.role if dm else "",
                dm.email_candidate if dm else "",
                seq.sender_mode,
                comp.icp_score if comp else 0,
                seq.qa_score,
                seq.approval_status,
                seq.subject_1,
                seq.body_1,
                seq.body_2,
                seq.body_3,
                seq.social_dm,
                ev_summary,
            ]
        )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="gtm_outbound_sequences.csv"'},
    )
