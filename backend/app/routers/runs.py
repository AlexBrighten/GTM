import asyncio
import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlmodel import Session, select

from app.config import get_settings
from app.db import ensure_default_profile, get_session
from app.models import (
    AccountDossier,
    BuyingSignal,
    Company,
    OutboundSequence,
    OverviewMetrics,
    PipelineRun,
    PitchProfile,
    RunCreateRequest,
)
from app.pipeline.orchestrator import (
    execute_chained_run,
    subscribe_run_events,
    unsubscribe_run_events,
)
from app.routers.profiles import serialize_profile
from app.services.llm import LLMClient


router = APIRouter(prefix="/api", tags=["runs"])


def _serialize_run(run: PipelineRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "source": run.source,
        "batch_filter": run.batch_filter,
        "limit_accounts": run.limit_accounts,
        "sender_mode": run.sender_mode,
        "status": run.status,
        "current_stage": run.current_stage,
        "stats": json.loads(run.stats_json or "{}"),
        "error_message": run.error_message,
        "started_at": run.started_at.isoformat(),
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
    }


@router.get("/overview", response_model=OverviewMetrics)
def get_overview(session: Session = Depends(get_session)):
    settings = get_settings()
    companies = session.exec(select(Company)).all()
    signals = session.exec(select(BuyingSignal)).all()
    dossiers = session.exec(select(AccountDossier)).all()
    sequences = session.exec(select(OutboundSequence)).all()
    latest_run = session.exec(select(PipelineRun).order_by(PipelineRun.id.desc())).first()  # type: ignore[arg-type]

    approved = [s for s in sequences if s.approval_status in {"approved", "exported"}]
    avg_qa = round(sum(s.qa_score for s in sequences) / len(sequences), 1) if sequences else 0.0
    active_profile = ensure_default_profile(session)

    return OverviewMetrics(
        total_companies=len(companies),
        high_fit_companies=sum(1 for c in companies if c.icp_score >= 50),
        total_signals=len(signals),
        researched_accounts=len(dossiers),
        total_drafts=len(sequences),
        approved_drafts=len(approved),
        avg_qa_score=avg_qa,
        active_llm_provider=settings.resolved_llm_provider(),
        dry_run=settings.dry_run,
        active_profile=serialize_profile(active_profile),
        latest_run=_serialize_run(latest_run) if latest_run else None,
    )


@router.get("/runs")
def list_runs(session: Session = Depends(get_session)):
    runs = session.exec(select(PipelineRun).order_by(PipelineRun.id.desc()).limit(20)).all()  # type: ignore[arg-type]
    return [_serialize_run(r) for r in runs]


@router.post("/llm/test")
async def test_llm_connection():
    """Verify configured LLM API key (e.g., Gemini free tier) with a minimal JSON ping."""
    return await LLMClient().ping()


@router.post("/runs")
async def start_pipeline_run(req: RunCreateRequest, session: Session = Depends(get_session)):
    profile = (
        session.get(PitchProfile, req.profile_id)
        if req.profile_id is not None
        else None
    ) or ensure_default_profile(session)
    run = PipelineRun(
        profile_id=profile.id,
        source=req.source,
        batch_filter=req.batch_filter,
        limit_accounts=max(1, min(req.limit_accounts, 25)),
        sender_mode=req.sender_mode,
        status="running",
        current_stage="signals",
    )
    session.add(run)
    session.commit()
    session.refresh(run)

    asyncio.create_task(
        execute_chained_run(
            run_id=run.id,  # type: ignore[arg-type]
            source=req.source,
            batch_filter=req.batch_filter,
            limit_accounts=run.limit_accounts,
            min_icp_score=req.min_icp_score,
            sender_mode=req.sender_mode,
            use_demo_fallback=req.use_demo_fallback,
        )
    )
    return _serialize_run(run)


@router.get("/runs/{run_id}/events")
async def stream_run_events(run_id: int, session: Session = Depends(get_session)):
    run = session.get(PipelineRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Pipeline run not found")

    async def event_stream():
        # If run already completed/failed before subscriber connected, emit final snapshot
        if run.status in {"completed", "failed"}:
            payload = {
                "type": "done" if run.status == "completed" else "error",
                "status": run.status,
                "stats": json.loads(run.stats_json or "{}"),
                "message": run.error_message or "Run finished.",
            }
            yield f"data: {json.dumps(payload)}\n\n"
            return

        queue = subscribe_run_events(run_id)
        try:
            yield f"data: {json.dumps({'type': 'connected', 'stage': run.current_stage})}\n\n"
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"data: {json.dumps(event)}\n\n"
                    if event.get("type") in {"done", "error"}:
                        break
                except asyncio.TimeoutError:
                    yield f"data: {json.dumps({'type': 'heartbeat'})}\n\n"
        finally:
            unsubscribe_run_events(run_id, queue)

    return StreamingResponse(event_stream(), media_type="text/event-stream")
