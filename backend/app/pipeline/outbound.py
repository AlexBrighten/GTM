import json
from typing import Any
from pydantic import BaseModel
from sqlmodel import Session, select

from app.models import (
    AccountDossier,
    BuyingSignal,
    Company,
    DecisionMaker,
    OutboundSequence,
    utcnow,
)
from app.pipeline.critic import evaluate_outbound_sequence
from app.services.llm import LLMClient


class OutboundDraftOutput(BaseModel):
    subject_1: str
    body_1: str
    body_2: str
    body_3: str
    social_dm: str
    evidence_refs: list[dict[str, str]]


def _pick_primary_dm(dms: list[DecisionMaker]) -> DecisionMaker | None:
    if not dms:
        return None
    rank_order = {"high": 0, "medium": 1, "candidate": 2}
    return sorted(dms, key=lambda d: rank_order.get(d.confidence, 3))[0]


def _first_name(dm: DecisionMaker | None, company: Company) -> str:
    if dm is None or "founding team" in dm.full_name.lower():
        return f"{company.name} team"
    return dm.full_name.split()[0]


def _clean_role_phrase(signals: list[BuyingSignal]) -> tuple[str, bool]:
    """Return (clean_phrase, is_explicit_role)."""
    for sig in signals:
        if sig.title.startswith("Hiring: "):
            return sig.title.replace("Hiring: ", "").strip(), True
        if sig.title.startswith("HN Hiring: "):
            return sig.title.replace("HN Hiring: ", "").strip(), True
    if signals:
        return signals[0].title, False
    return "early team scaling", False


def _short_subject_tail(text: str, max_len: int = 38) -> str:
    cleaned = text.strip()
    if len(cleaned) <= max_len:
        return cleaned
    cut = cleaned[:max_len].rsplit(" ", 1)[0].rstrip(" ,-/(")
    return cut or cleaned[:max_len]


def _heuristic_outbound(
    company: Company,
    dossier: AccountDossier,
    signals: list[BuyingSignal],
    dm: DecisionMaker | None,
    sender_mode: str,
) -> OutboundDraftOutput:
    """Generate crisp, non-slop grounded sequence without requiring an external LLM key."""
    tech_stack: list[str] = json.loads(dossier.tech_stack_json or "[]")
    gh_metrics: dict[str, Any] = json.loads(dossier.github_metrics_json or "{}")
    matches: list[dict[str, str]] = json.loads(dossier.tcc_workflow_matches_json or "[]")
    top_repos = gh_metrics.get("top_repos") or []

    first = _first_name(dm, company)
    role_phrase, is_explicit_role = _clean_role_phrase(signals)
    stack_sample = ", ".join(tech_stack[:3]) if tech_stack else "your web stack"
    repo_name = top_repos[0].get("name") if top_repos else ""
    tier = dossier.recommended_tier or "$100/mo"
    raw_pitch = (
        matches[0].get("workflow_pitch")
        if matches
        else f"run autonomous research, inbox triage, and code tasks across {stack_sample}"
    )
    workflow_pitch = (raw_pitch or "").strip().rstrip(".")
    if workflow_pitch:
        workflow_pitch = workflow_pitch[0].lower() + workflow_pitch[1:]

    evidence_refs: list[dict[str, str]] = []
    if signals:
        evidence_refs.append(
            {
                "claim": f"Active hiring/growth signal: {role_phrase}",
                "source_type": signals[0].source,
                "verified_value": role_phrase,
            }
        )
    if tech_stack:
        evidence_refs.append(
            {
                "claim": f"Detected stack: {stack_sample}",
                "source_type": "tech_stack",
                "verified_value": tech_stack[0],
            }
        )
    if repo_name:
        evidence_refs.append(
            {
                "claim": f"Active GitHub repo: {repo_name}",
                "source_type": "github",
                "verified_value": repo_name,
            }
        )

    batch_note = f" ({company.yc_batch})" if company.yc_batch else ""
    if is_explicit_role:
        opener_hook = f"Saw {company.name} is hiring for {role_phrase}{batch_note}"
        subj_tail = _short_subject_tail(role_phrase.lower())
    else:
        team_note = f" with a team of {company.team_size}" if company.team_size else ""
        opener_hook = (
            f"Saw {company.name}{batch_note} is actively hiring{team_note}"
        )
        subj_tail = f"{company.yc_batch.lower()} hiring" if company.yc_batch else "scaling lean ops"

    if sender_mode == "demo_pitch":
        subject_1 = f"Atlas-style signal + outbound demo for {company.name}"
        body_1 = (
            f"Hey Julius,\n\n"
            f"Built a live buying-signal + Atlas-style research demo targeting {company.name} ({company.domain}). "
            f"It flagged their signal ({role_phrase}) and detected {stack_sample}"
            f"{f' plus GitHub repo {repo_name}' if repo_name else ''}.\n\n"
            f"Instead of generic cold emails bouncing off your {tier} checkout wall, "
            f"my workflow drafts account-specific pitches showing how TCC agents handle that workload before they hire.\n\n"
            f"Want me to send over the GitHub repo and live dashboard walkthrough?"
        )
        body_2 = (
            f"Quick follow-up on how the pipeline scored {company.name} ({company.icp_score}/100):\n\n"
            f"1. Pulled {role_phrase} from live startup signals.\n"
            f"2. Fingerprinted {stack_sample}{f' and {repo_name}' if repo_name else ''}.\n"
            f"3. Drafted a {tier} workflow replacement pitch backed by citations.\n\n"
            f"Happy to share the sandboxed FastAPI + React codebase if useful."
        )
        body_3 = f"Julius — worth a quick 2-min loom of the {company.name} pipeline run?"
        social_dm = (
            f"Hey Julius — built a working signal + Atlas-style account research engine aimed at TCC's {tier} buyer wedge. "
            f"Sample run on {company.name} ({role_phrase}, {stack_sample}) came out super sharp. Can I send the repo?"
        )
    else:
        subject_1 = f"{company.name} / {subj_tail}"
        stack_ref = f"{stack_sample}{' (' + repo_name + ' on GitHub)' if repo_name else ''}"
        body_1 = (
            f"Hey {first},\n\n"
            f"{opener_hook}, and noticed you are running on {stack_ref}.\n\n"
            f"Before adding full-time headcount, teams use The Company Company to spin up 24/7 agents in isolated Linux sandboxes "
            f"that {workflow_pitch} — starting at {tier} (with a 7-day Pro trial).\n\n"
            f"Open to seeing a 3-minute workflow tailored to {company.domain}?"
        )
        body_2 = (
            f"Hey {first} — mocked up what an autonomous setup for {company.name} looks like around {stack_sample}:\n\n"
            f"- Monitor {subj_tail} bottlenecks and route tasks across shared memory\n"
            f"- Connect {tech_stack[0] if tech_stack else 'your repo'} + inbox into isolated Linux sandboxes\n"
            f"- Ship routine ops/PR work 24/7 for {tier} instead of months of recruiting\n\n"
            f"Worth a quick walkthrough this week?"
        )
        body_3 = (
            f"{first} — should I close the loop on automating parts of that {subj_tail} workload for {company.name}?"
        )
        social_dm = (
            f"Hey {first} — saw {company.name} hiring ({subj_tail}) on {stack_sample}. "
            f"Built an always-on agent crew at The Company Company ({tier}) that takes a big chunk of that ops/eng load off a lean team. Worth a quick look?"
        )

    return OutboundDraftOutput(
        subject_1=subject_1,
        body_1=body_1,
        body_2=body_2,
        body_3=body_3,
        social_dm=social_dm,
        evidence_refs=evidence_refs,
    )


async def generate_outbound_for_company(
    session: Session,
    company_id: int,
    sender_mode: str = "founder",
) -> OutboundSequence:
    """Run Workflow 3: grounded outbound generation + Anti-Slop Critic QA loop."""
    company = session.get(Company, company_id)
    if company is None:
        raise ValueError(f"Company {company_id} not found")

    dossier = session.exec(
        select(AccountDossier).where(AccountDossier.company_id == company.id)
    ).first()
    if dossier is None:
        raise ValueError(f"AccountDossier missing for company {company_id}; run research first.")

    signals = session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company.id)).all()
    dms = session.exec(select(DecisionMaker).where(DecisionMaker.company_id == company.id)).all()
    primary_dm = _pick_primary_dm(dms)

    llm = LLMClient()
    llm_mode = "heuristic"
    draft: OutboundDraftOutput | None = None

    if llm.is_live():
        persona_desc = (
            "Write as Julius Lipp, founder of The Company Company (thecompany.company), reaching out founder-to-founder."
            if sender_mode == "founder"
            else "Write as a GTM Engineer pitching Julius Lipp (founder of The Company Company) with a live proof-of-work demo targeting this account."
        )
        system_prompt = (
            f"{persona_desc} "
            "Rules: Touch 1 <= 105 words, plain text, zero AI clichés (no 'delve', 'supercharge', 'game-changer', 'hope this finds you'). "
            "Cite ONLY verified facts present in the input (hiring role, tech stack, GitHub repo, YC batch). "
            "Do NOT claim there is a free plan (TCC has $40/$100/$200 monthly plans and eligible 7-day Pro trials). "
            "Return strict JSON with keys: subject_1, body_1, body_2, body_3, social_dm, "
            "evidence_refs (list of {claim, source_type, verified_value})."
        )
        payload = {
            "company": {
                "name": company.name,
                "domain": company.domain,
                "yc_batch": company.yc_batch,
                "team_size": company.team_size,
                "one_liner": company.one_liner,
            },
            "decision_maker": {
                "full_name": primary_dm.full_name if primary_dm else f"{company.name} team",
                "role": primary_dm.role if primary_dm else "Founder",
            },
            "signals": [{"source": s.source, "title": s.title, "snippet": s.raw_snippet[:150]} for s in signals[:5]],
            "dossier": {
                "summary": dossier.summary,
                "tech_stack": json.loads(dossier.tech_stack_json or "[]"),
                "github_metrics": json.loads(dossier.github_metrics_json or "{}"),
                "pain_points": json.loads(dossier.pain_points_json or "[]"),
                "workflow_matches": json.loads(dossier.tcc_workflow_matches_json or "[]"),
                "recommended_tier": dossier.recommended_tier,
            },
        }
        draft, llm_mode = await llm.generate_json(system_prompt, json.dumps(payload), OutboundDraftOutput)

        # Evaluate and allow 1 automatic revision if score < 80
        if draft is not None:
            critic_check = evaluate_outbound_sequence(
                company=company,
                dossier=dossier,
                signals=signals,
                subject_1=draft.subject_1,
                body_1=draft.body_1,
                body_2=draft.body_2,
                body_3=draft.body_3,
                evidence_refs=draft.evidence_refs,
            )
            if not critic_check.passed:
                revision_prompt = (
                    f"{json.dumps(payload)}\n\n"
                    f"PREVIOUS_DRAFT_FAILED_QA:\n{json.dumps(critic_check.failure_reasons)}\n"
                    "Rewrite strictly fixing every failure reason while keeping Touch 1 <= 100 words."
                )
                revised, rev_mode = await llm.generate_json(
                    system_prompt, revision_prompt, OutboundDraftOutput
                )
                if revised is not None:
                    draft = revised
                    llm_mode = rev_mode

    if draft is None:
        draft = _heuristic_outbound(
            company=company,
            dossier=dossier,
            signals=signals,
            dm=primary_dm,
            sender_mode=sender_mode,
        )
        llm_mode = "heuristic"

    critic_result = evaluate_outbound_sequence(
        company=company,
        dossier=dossier,
        signals=signals,
        subject_1=draft.subject_1,
        body_1=draft.body_1,
        body_2=draft.body_2,
        body_3=draft.body_3,
        evidence_refs=draft.evidence_refs,
    )

    existing_seq = session.exec(
        select(OutboundSequence).where(
            OutboundSequence.company_id == company.id,
            OutboundSequence.sender_mode == sender_mode,
        )
    ).first()

    if existing_seq:
        seq = existing_seq
        seq.decision_maker_id = primary_dm.id if primary_dm else None
        seq.subject_1 = draft.subject_1
        seq.body_1 = draft.body_1
        seq.body_2 = draft.body_2
        seq.body_3 = draft.body_3
        seq.social_dm = draft.social_dm
        seq.evidence_refs_json = json.dumps(draft.evidence_refs)
        seq.qa_score = critic_result.qa_score
        seq.qa_breakdown_json = json.dumps(
            {"breakdown": critic_result.breakdown, "failures": critic_result.failure_reasons}
        )
        seq.approval_status = "draft"
        seq.llm_mode = llm_mode
        seq.updated_at = utcnow()
    else:
        seq = OutboundSequence(
            company_id=company.id,  # type: ignore[arg-type]
            decision_maker_id=primary_dm.id if primary_dm else None,
            sender_mode=sender_mode,
            subject_1=draft.subject_1,
            body_1=draft.body_1,
            body_2=draft.body_2,
            body_3=draft.body_3,
            social_dm=draft.social_dm,
            evidence_refs_json=json.dumps(draft.evidence_refs),
            qa_score=critic_result.qa_score,
            qa_breakdown_json=json.dumps(
                {"breakdown": critic_result.breakdown, "failures": critic_result.failure_reasons}
            ),
            approval_status="draft",
            llm_mode=llm_mode,
        )
        session.add(seq)

    company.status = "drafted" if company.status in {"discovered", "researched"} else company.status
    company.updated_at = utcnow()
    session.add(company)
    session.commit()
    session.refresh(seq)
    return seq
