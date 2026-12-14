import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db import get_session
from app.models import (
    AccountDossier,
    BuyingSignal,
    Company,
    DecisionMaker,
    OutboundSequence,
)


router = APIRouter(prefix="/api", tags=["accounts"])


@router.get("/accounts")
def list_accounts(session: Session = Depends(get_session)):
    companies = session.exec(select(Company).order_by(Company.icp_score.desc())).all()  # type: ignore[arg-type]
    dossiers = {d.company_id: d for d in session.exec(select(AccountDossier)).all()}
    dms = session.exec(select(DecisionMaker)).all()
    dm_counts: dict[int, int] = {}
    for dm in dms:
        dm_counts[dm.company_id] = dm_counts.get(dm.company_id, 0) + 1

    output: list[dict[str, Any]] = []
    for comp in companies:
        dossier = dossiers.get(comp.id or -1)
        if dossier is None:
            continue
        output.append(
            {
                "id": comp.id,
                "name": comp.name,
                "domain": comp.domain,
                "website_url": comp.website_url,
                "yc_batch": comp.yc_batch,
                "team_size": comp.team_size,
                "icp_score": comp.icp_score,
                "status": comp.status,
                "summary": dossier.summary,
                "pricing_model": dossier.pricing_model,
                "recommended_tier": dossier.recommended_tier,
                "tech_stack": json.loads(dossier.tech_stack_json or "[]"),
                "github_metrics": json.loads(dossier.github_metrics_json or "{}"),
                "decision_maker_count": dm_counts.get(comp.id or -1, 0),
                "llm_mode": dossier.llm_mode,
                "researched_at": dossier.researched_at.isoformat(),
            }
        )
    return output


@router.get("/accounts/{company_id}")
def get_account_detail(company_id: int, session: Session = Depends(get_session)):
    comp = session.get(Company, company_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Company not found")

    dossier = session.exec(
        select(AccountDossier).where(AccountDossier.company_id == company_id)
    ).first()
    signals = session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company_id)).all()
    dms = session.exec(select(DecisionMaker).where(DecisionMaker.company_id == company_id)).all()
    sequences = session.exec(
        select(OutboundSequence).where(OutboundSequence.company_id == company_id)
    ).all()

    return {
        "company": {
            "id": comp.id,
            "name": comp.name,
            "domain": comp.domain,
            "website_url": comp.website_url,
            "yc_batch": comp.yc_batch,
            "yc_url": comp.yc_url,
            "one_liner": comp.one_liner,
            "industries": json.loads(comp.industries_json or "[]"),
            "team_size": comp.team_size,
            "stage": comp.stage,
            "icp_score": comp.icp_score,
            "score_reasons": json.loads(comp.score_reasons_json or "[]"),
            "status": comp.status,
        },
        "signals": [
            {
                "id": s.id,
                "source": s.source,
                "category": s.category,
                "title": s.title,
                "evidence_url": s.evidence_url,
                "raw_snippet": s.raw_snippet,
                "weight": s.weight,
            }
            for s in signals
        ],
        "dossier": (
            {
                "id": dossier.id,
                "summary": dossier.summary,
                "pricing_model": dossier.pricing_model,
                "tech_stack": json.loads(dossier.tech_stack_json or "[]"),
                "dns_info": json.loads(dossier.dns_info_json or "{}"),
                "github_metrics": json.loads(dossier.github_metrics_json or "{}"),
                "pain_points": json.loads(dossier.pain_points_json or "[]"),
                "tcc_workflow_matches": json.loads(dossier.tcc_workflow_matches_json or "[]"),
                "recommended_tier": dossier.recommended_tier,
                "citations": json.loads(dossier.citations_json or "[]"),
                "llm_mode": dossier.llm_mode,
                "researched_at": dossier.researched_at.isoformat(),
            }
            if dossier
            else None
        ),
        "decision_makers": [
            {
                "id": dm.id,
                "full_name": dm.full_name,
                "role": dm.role,
                "source": dm.source,
                "github_url": dm.github_url,
                "linkedin_url": dm.linkedin_url,
                "x_url": dm.x_url,
                "email_candidate": dm.email_candidate,
                "confidence": dm.confidence,
            }
            for dm in dms
        ],
        "sequences": [
            {
                "id": seq.id,
                "sender_mode": seq.sender_mode,
                "subject_1": seq.subject_1,
                "qa_score": seq.qa_score,
                "approval_status": seq.approval_status,
            }
            for seq in sequences
        ],
    }
