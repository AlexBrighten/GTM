import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from app.db import ensure_default_profile, get_session
from app.models import BuyingSignal, Company, CompanySeedItem
from app.pipeline.outbound import generate_outbound_for_company
from app.pipeline.research import research_company
from app.pipeline.signals import CandidateAccount, RawSignal, upsert_candidate_to_db
from app.services.http_client import extract_domain, normalize_url


router = APIRouter(prefix="/api", tags=["signals"])


@router.get("/signals")
def list_signals(
    source: str | None = Query(default=None),
    category: str | None = Query(default=None),
    min_score: int = Query(default=0),
    max_team_size: int | None = Query(default=None),
    q: str | None = Query(default=None),
    session: Session = Depends(get_session),
):
    companies = session.exec(select(Company).order_by(Company.icp_score.desc())).all()  # type: ignore[arg-type]
    all_signals = session.exec(select(BuyingSignal)).all()

    signals_by_company: dict[int, list[BuyingSignal]] = {}
    for sig in all_signals:
        signals_by_company.setdefault(sig.company_id, []).append(sig)

    results: list[dict[str, Any]] = []
    query_lower = (q or "").strip().lower()

    for comp in companies:
        if comp.icp_score < min_score:
            continue
        if max_team_size is not None and comp.team_size is not None and comp.team_size > max_team_size:
            continue

        comp_sigs = signals_by_company.get(comp.id or -1, [])
        if source and source != "all":
            comp_sigs = [s for s in comp_sigs if s.source == source]
        if category and category != "all":
            comp_sigs = [s for s in comp_sigs if s.category == category]
        if (source and source != "all" or category and category != "all") and not comp_sigs:
            continue

        if query_lower:
            hay = f"{comp.name} {comp.domain} {comp.one_liner or ''} {' '.join(s.title for s in comp_sigs)}".lower()
            if query_lower not in hay:
                continue

        results.append(
            {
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
                    for s in comp_sigs
                ],
            }
        )
    return results


@router.post("/companies/import")
def import_companies(items: list[CompanySeedItem], session: Session = Depends(get_session)):
    imported: list[dict[str, Any]] = []
    for item in items:
        domain = extract_domain(item.website_url)
        if not domain:
            continue
        acct = CandidateAccount(
            name=item.name.strip() or domain,
            domain=domain,
            website_url=normalize_url(item.website_url),
            yc_batch=item.yc_batch,
            team_size=item.team_size,
            stage="Seed/Early" if item.yc_batch else None,
            signals=[
                RawSignal(
                    source="manual",
                    category="OPS_REVOPS_EA",
                    title=f"Target: {item.note[:90]}",
                    evidence_url=normalize_url(item.website_url),
                    raw_snippet=item.note,
                    weight=25,
                )
            ],
        )
        comp = upsert_candidate_to_db(session, acct)
        imported.append({"id": comp.id, "name": comp.name, "domain": comp.domain, "icp_score": comp.icp_score})
    return {"imported_count": len(imported), "companies": imported}


@router.post("/companies/{company_id}/research")
async def trigger_company_research(
    company_id: int,
    generate_outbound: bool = True,
    sender_mode: str = "founder",
    session: Session = Depends(get_session),
):
    comp = session.get(Company, company_id)
    if comp is None:
        raise HTTPException(status_code=404, detail="Company not found")
    profile = ensure_default_profile(session)
    dossier = await research_company(session, company_id, profile_id=profile.id)
    seq_id = None
    if generate_outbound:
        seq = await generate_outbound_for_company(
            session, company_id, sender_mode=sender_mode, profile_id=profile.id
        )
        seq_id = seq.id
    return {"company_id": company_id, "dossier_id": dossier.id, "sequence_id": seq_id}
