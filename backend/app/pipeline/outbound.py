import json
from typing import Any
from pydantic import BaseModel
from sqlmodel import Session, select

from app.db import ensure_default_profile
from app.models import (
    AccountDossier,
    BuyingSignal,
    Company,
    DecisionMaker,
    OutboundSequence,
    PitchProfile,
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


def _format_cta(profile: PitchProfile, company: Company) -> str:
    tmpl = (profile.cta_prompt or "").strip() or "Open to a quick 3-minute walkthrough tailored to {domain}?"
    try:
        rendered = tmpl.format(domain=company.domain, company=company.name, product=profile.product_name)
    except Exception:
        rendered = tmpl
    return rendered if rendered.endswith("?") else f"{rendered}?"


def _heuristic_outbound(
    company: Company,
    dossier: AccountDossier,
    signals: list[BuyingSignal],
    dm: DecisionMaker | None,
    sender_mode: str,
    profile: PitchProfile,
) -> OutboundDraftOutput:
    """Generate crisp, non-slop grounded sequence tailored to the active PitchProfile."""
    tech_stack: list[str] = json.loads(dossier.tech_stack_json or "[]")
    gh_metrics: dict[str, Any] = json.loads(dossier.github_metrics_json or "{}")
    matches: list[dict[str, str]] = json.loads(dossier.workflow_matches_json or "[]")
    top_repos = gh_metrics.get("top_repos") or []

    first = _first_name(dm, company)
    role_phrase, is_explicit_role = _clean_role_phrase(signals)
    stack_sample = ", ".join(tech_stack[:3]) if tech_stack else "your web stack"
    repo_name = top_repos[0].get("name") if top_repos else ""
    tier = dossier.recommended_tier or "Growth"
    product_name = profile.product_name or "our platform"
    sender_name = profile.sender_name or "Founder"
    pricing_note = profile.pricing_summary or f"{tier} plan"
    cta_line = _format_cta(profile, company)

    raw_pitch = (
        matches[0].get("workflow_pitch")
        if matches
        else profile.value_prop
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
        opener_hook = f"Saw {company.name}{batch_note} is actively hiring{team_note}"
        subj_tail = f"{company.yc_batch.lower()} hiring" if company.yc_batch else "scaling lean ops"

    if sender_mode == "demo_pitch":
        subject_1 = f"Signal + account research demo for {company.name}"
        body_1 = (
            f"Hi {first},\n\n"
            f"Put together a live signal and account teardown on {company.name} ({company.domain}). "
            f"It flagged {role_phrase} alongside {stack_sample}"
            f"{f' and GitHub repo {repo_name}' if repo_name else ''}.\n\n"
            f"For {product_name}, we help teams {workflow_pitch} ({pricing_note}) without adding manual overhead.\n\n"
            f"{cta_line}"
        )
        body_2 = (
            f"Quick follow-up on our research breakdown for {company.name} (ICP {company.icp_score}/100):\n\n"
            f"1. Flagged {role_phrase} from live startup signals.\n"
            f"2. Mapped {stack_sample}{f' and {repo_name}' if repo_name else ''}.\n"
            f"3. Tailored a {tier} rollout plan around {product_name}.\n\n"
            f"Happy to share the full dossier if helpful."
        )
        body_3 = f"Worth a quick 2-minute walkthrough of the {company.name} research brief?"
        social_dm = (
            f"Hey {first} — ran a quick signal + stack breakdown on {company.name} ({subj_tail}, {stack_sample}) "
            f"showing how {product_name} removes manual bottlenecks. Want me to send it over?"
        )
    else:
        subject_1 = f"{company.name} / {subj_tail}"
        stack_ref = f"{stack_sample}{' (' + repo_name + ' on GitHub)' if repo_name else ''}"
        body_1 = (
            f"Hey {first},\n\n"
            f"{opener_hook}, and noticed you are running on {stack_ref}.\n\n"
            f"Before adding full-time headcount, teams use {product_name} to {workflow_pitch} "
            f"({pricing_note}).\n\n"
            f"{cta_line}\n\n"
            f"— {sender_name}"
        )
        body_2 = (
            f"Hey {first} — mapped out what a {tier} setup of {product_name} looks like around {stack_sample}:\n\n"
            f"- Address {subj_tail} bottlenecks using live operational context\n"
            f"- Integrate cleanly with {tech_stack[0] if tech_stack else 'your existing stack'}\n"
            f"- {profile.value_prop}\n\n"
            f"Worth a quick look this week?"
        )
        body_3 = (
            f"{first} — should I close the loop on helping {company.name} with that {subj_tail} bottleneck?"
        )
        social_dm = (
            f"Hey {first} — saw {company.name} hiring ({subj_tail}) on {stack_sample}. "
            f"We built {product_name} to help lean teams handle that workload without extra overhead. Worth a quick look?"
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
    profile_id: int | None = None,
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

    profile = (
        session.get(PitchProfile, profile_id)
        if profile_id is not None
        else None
    ) or ensure_default_profile(session)

    signals = session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company.id)).all()
    dms = session.exec(select(DecisionMaker).where(DecisionMaker.company_id == company.id)).all()
    primary_dm = _pick_primary_dm(dms)

    llm = LLMClient()
    llm_mode = "heuristic"
    draft: OutboundDraftOutput | None = None

    if llm.is_live():
        persona_desc = (
            f"Write as {profile.sender_name} ({profile.sender_role} at {profile.product_name}, {profile.product_domain}), "
            "reaching out directly to the prospect's decision-maker."
            if sender_mode == "founder"
            else f"Write as a GTM engineer presenting a custom signal + stack audit on this target company to pitch {profile.product_name}."
        )
        pricing_rule = (
            f"Pricing info: {profile.pricing_summary}."
            if profile.has_free_tier
            else f"Pricing info: {profile.pricing_summary}. Do NOT claim there is a free plan."
        )
        system_prompt = (
            f"{persona_desc} "
            f"Core value prop: {profile.value_prop} {pricing_rule} "
            "Rules: Touch 1 <= 105 words, plain text, zero AI clichés (no 'delve', 'supercharge', 'game-changer', 'hope this finds you'). "
            "Cite ONLY verified facts present in the input (hiring role, tech stack, GitHub repo, YC batch). "
            "Return strict JSON with keys: subject_1, body_1, body_2, body_3, social_dm, "
            "evidence_refs (list of {claim, source_type, verified_value})."
        )
        payload = {
            "pitch_profile": {
                "product_name": profile.product_name,
                "product_domain": profile.product_domain,
                "sender_name": profile.sender_name,
                "value_prop": profile.value_prop,
                "pricing_summary": profile.pricing_summary,
                "cta_prompt": _format_cta(profile, company),
            },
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
                "workflow_matches": json.loads(dossier.workflow_matches_json or "[]"),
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
                has_free_tier=profile.has_free_tier,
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
            profile=profile,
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
        has_free_tier=profile.has_free_tier,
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
        seq.profile_id = profile.id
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
            profile_id=profile.id,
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
