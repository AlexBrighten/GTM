import asyncio
import json
from collections import defaultdict
from typing import Any
from sqlmodel import Session

from app.db import engine
from app.models import Company, PipelineRun, utcnow
from app.pipeline.outbound import generate_outbound_for_company
from app.pipeline.research import research_company
from app.pipeline.signals import CandidateAccount, RawSignal, run_signal_scan, upsert_candidate_to_db


# In-memory SSE subscriber queues keyed by run_id
_RUN_SUBSCRIBERS: dict[int, list[asyncio.Queue[dict[str, Any]]]] = defaultdict(list)


def subscribe_run_events(run_id: int) -> asyncio.Queue[dict[str, Any]]:
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    _RUN_SUBSCRIBERS[run_id].append(queue)
    return queue


def unsubscribe_run_events(run_id: int, queue: asyncio.Queue[dict[str, Any]]) -> None:
    subs = _RUN_SUBSCRIBERS.get(run_id)
    if subs and queue in subs:
        subs.remove(queue)


async def _emit(run_id: int, event_type: str, payload: dict[str, Any]) -> None:
    msg = {"type": event_type, **payload}
    for queue in list(_RUN_SUBSCRIBERS.get(run_id, [])):
        await queue.put(msg)


DEMO_ACCOUNTS = [
    CandidateAccount(
        name="Supaglue",
        domain="supaglue.com",
        website_url="https://supaglue.com",
        yc_batch="Winter 2023",
        one_liner="Open-source unified API for customer-facing SaaS integrations",
        industries=["B2B", "Developer Tools"],
        team_size=8,
        stage="Early",
        signals=[
            RawSignal(
                source="yc_oss",
                category="OPS_REVOPS_EA",
                title="Hiring: Growth & Operations Associate",
                evidence_url="https://www.ycombinator.com/companies/supaglue",
                raw_snippet="Lean 8-person developer API team scaling outbound and customer onboarding ops.",
                weight=30,
            )
        ],
    ),
    CandidateAccount(
        name="Trigger.dev",
        domain="trigger.dev",
        website_url="https://trigger.dev",
        yc_batch="Winter 2023",
        one_liner="Open-source background jobs & AI agent workflow platform",
        industries=["Developer Tools", "Infrastructure"],
        team_size=14,
        stage="Early",
        signals=[
            RawSignal(
                source="hn_whoishiring",
                category="ENG_JUNIOR_QA_SUPPORT",
                title="HN Hiring: Support & Solutions Engineer",
                evidence_url="https://news.ycombinator.com",
                raw_snippet="Trigger.dev | Support & Solutions Engineer | Remote | TypeScript, React, Node.js",
                weight=20,
            )
        ],
    ),
    CandidateAccount(
        name="Cal.com",
        domain="cal.com",
        website_url="https://cal.com",
        yc_batch="Winter 2021",
        one_liner="Open-source scheduling infrastructure for teams and developers",
        industries=["B2B", "Productivity"],
        team_size=28,
        stage="Growth",
        signals=[
            RawSignal(
                source="hn_whoishiring",
                category="GTM_SDR_GROWTH",
                title="HN Hiring: GTM & Sales Development Lead",
                evidence_url="https://news.ycombinator.com",
                raw_snippet="Cal.com | GTM & SDR | Remote | Next.js, TypeScript, Prisma",
                weight=25,
            )
        ],
    ),
]


def seed_demo_accounts(session: Session) -> list[Company]:
    """Load deterministic showcase accounts (used only on explicit demo mode or offline fallback)."""
    return [upsert_candidate_to_db(session, acct) for acct in DEMO_ACCOUNTS]


async def execute_chained_run(
    run_id: int,
    source: str,
    batch_filter: str | None,
    limit_accounts: int,
    min_icp_score: int,
    sender_mode: str,
    use_demo_fallback: bool,
) -> None:
    """Execute Workflows 1 -> 2 -> 3 end-to-end with live SSE updates."""
    with Session(engine) as session:
        run = session.get(PipelineRun, run_id)
        if run is None:
            return

        try:
            # Stage 1: Buying Signals
            run.current_stage = "signals"
            session.add(run)
            session.commit()
            await _emit(
                run_id,
                "stage",
                {"stage": "signals", "message": f"Scanning live signals from '{source}'..."},
            )

            if source == "demo":
                companies = seed_demo_accounts(session)
            else:
                companies = await run_signal_scan(
                    session,
                    source=source,
                    batch_filter=batch_filter,
                    limit=limit_accounts,
                )
                if not companies and use_demo_fallback:
                    await _emit(
                        run_id,
                        "log",
                        {"message": "Live signal sources returned 0 results; loading fallback sample accounts."},
                    )
                    companies = seed_demo_accounts(session)

            qualified = [c for c in companies if c.icp_score >= min_icp_score]
            if not qualified:
                qualified = companies[:limit_accounts]

            await _emit(
                run_id,
                "log",
                {
                    "message": f"Stage 1 complete: {len(companies)} accounts captured, {len(qualified)} qualified for research.",
                    "discovered": len(companies),
                    "qualified": len(qualified),
                },
            )

            # Stage 2: AI Account Research
            run.current_stage = "research"
            session.add(run)
            session.commit()
            await _emit(
                run_id,
                "stage",
                {"stage": "research", "message": f"Running deep account research across {len(qualified)} accounts..."},
            )

            researched_ids: list[int] = []
            for idx, comp in enumerate(qualified, start=1):
                if comp.id is None:
                    continue
                await _emit(
                    run_id,
                    "log",
                    {"message": f"[{idx}/{len(qualified)}] Crawling {comp.domain}, DNS, GitHub & team intel..."},
                )
                await research_company(session, comp.id, profile_id=run.profile_id)
                researched_ids.append(comp.id)

            # Stage 3: Personalized Outbound + Critic QA
            run.current_stage = "outbound"
            session.add(run)
            session.commit()
            await _emit(
                run_id,
                "stage",
                {"stage": "outbound", "message": f"Drafting & QA-scoring outbound sequences ({sender_mode} mode)..."},
            )

            qa_scores: list[int] = []
            for idx, cid in enumerate(researched_ids, start=1):
                seq = await generate_outbound_for_company(
                    session, cid, sender_mode=sender_mode, profile_id=run.profile_id
                )
                qa_scores.append(seq.qa_score)
                comp = session.get(Company, cid)
                await _emit(
                    run_id,
                    "log",
                    {
                        "message": f"[{idx}/{len(researched_ids)}] Drafted sequence for {comp.name if comp else cid} (QA {seq.qa_score}/100)."
                    },
                )

            avg_qa = round(sum(qa_scores) / len(qa_scores), 1) if qa_scores else 0.0
            stats = {
                "discovered": len(companies),
                "qualified": len(qualified),
                "researched": len(researched_ids),
                "drafted": len(qa_scores),
                "avg_qa_score": avg_qa,
            }
            run.status = "completed"
            run.current_stage = "done"
            run.stats_json = json.dumps(stats)
            run.finished_at = utcnow()
            session.add(run)
            session.commit()

            await _emit(
                run_id,
                "done",
                {"status": "completed", "stats": stats, "message": "Chained GTM pipeline finished."},
            )
        except Exception as exc:
            run.status = "failed"
            run.error_message = str(exc)
            run.finished_at = utcnow()
            session.add(run)
            session.commit()
            await _emit(run_id, "error", {"status": "failed", "message": str(exc)})
