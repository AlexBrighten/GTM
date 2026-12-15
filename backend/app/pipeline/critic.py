import json
import re
from dataclasses import dataclass
from typing import Any

from app.models import AccountDossier, BuyingSignal, Company


BANNED_CLICHES = (
    "hope this finds you",
    "hope you are doing well",
    "hope you're doing well",
    "i hope this email finds you",
    "delve",
    "game-changer",
    "game changer",
    "revolutionize",
    "synergy",
    "supercharge",
    "unlock your potential",
    "touching base",
    "circle back",
    "pick your brain",
    "cutting-edge",
    "leverage ai",
)


@dataclass
class CriticResult:
    qa_score: int
    passed: bool
    breakdown: dict[str, Any]
    failure_reasons: list[str]


def _word_count(text: str) -> int:
    return len(re.findall(r"\b\w+(?:[-']\w+)*\b", text or ""))


def evaluate_outbound_sequence(
    company: Company,
    dossier: AccountDossier,
    signals: list[BuyingSignal],
    subject_1: str,
    body_1: str,
    body_2: str,
    body_3: str,
    evidence_refs: list[dict[str, str]],
    has_free_tier: bool = False,
) -> CriticResult:
    """Verify brevity, anti-slop rules, evidence grounding, and pricing alignment."""
    failures: list[str] = []

    # 1. Brevity (25 pts)
    wc_1 = _word_count(body_1)
    if 35 <= wc_1 <= 110:
        brevity_score = 25
    elif 20 <= wc_1 <= 130:
        brevity_score = 16
        if wc_1 > 110:
            failures.append(f"Touch 1 is {wc_1} words (target <= 110 words).")
    else:
        brevity_score = 6
        failures.append(f"Touch 1 word count ({wc_1}) is outside cold email bounds (35-110 words).")

    # 2. Anti-Slop Cliché Check (25 pts)
    combined_lower = f"{subject_1}\n{body_1}\n{body_2}\n{body_3}".lower()
    matched_cliches = [c for c in BANNED_CLICHES if c in combined_lower]
    if not matched_cliches:
        cliche_score = 25
    else:
        cliche_score = max(0, 25 - 12 * len(matched_cliches))
        failures.append(f"Contains banned outreach clichés: {', '.join(matched_cliches)}")

    # 3. Grounding Check (35 pts)
    tech_stack = json.loads(dossier.tech_stack_json or "[]")
    gh_metrics = json.loads(dossier.github_metrics_json or "{}")
    repo_names = [r.get("name", "") for r in (gh_metrics.get("top_repos") or []) if r.get("name")]
    signal_corpus = " ".join(f"{s.title} {s.raw_snippet} {s.source}" for s in signals).lower()
    dossier_corpus = (
        f"{company.name} {company.domain} {company.yc_batch or ''} {company.one_liner or ''} "
        f"{' '.join(tech_stack)} {' '.join(repo_names)} {dossier.summary}"
    ).lower()
    verified_corpus = f"{signal_corpus} {dossier_corpus}"

    # Verify explicit evidence_refs actually exist in verified data
    ungrounded_refs: list[str] = []
    for ref in evidence_refs:
        val = (ref.get("verified_value") or "").strip().lower()
        if val and val not in verified_corpus:
            ungrounded_refs.append(ref.get("verified_value") or "")

    # Verify body_1/body_2 explicitly cite real company artifacts
    copy_lower = f"{subject_1} {body_1} {body_2}".lower()
    cited_tech = [t for t in tech_stack if t.lower() in copy_lower]
    cited_repos = [r for r in repo_names if r.lower() in copy_lower]
    has_signal_mention = any(
        tok in copy_lower
        for tok in ("hiring", "role", "ops", "sdr", "engineer", "yc ", "batch", "ashby", "greenhouse", "lever", "hn")
    )
    has_company_mention = company.name.lower() in copy_lower or company.domain.lower() in copy_lower

    grounding_score = 0
    if has_company_mention:
        grounding_score += 10
    else:
        failures.append("Copy does not reference the target company name or domain.")

    if has_signal_mention or signals:
        if has_signal_mention:
            grounding_score += 12
        else:
            failures.append("Copy does not reference the detected hiring or YC batch signal.")

    if cited_tech or cited_repos or company.yc_batch:
        if cited_tech or cited_repos:
            grounding_score += 13
        elif company.yc_batch and company.yc_batch.lower() in copy_lower:
            grounding_score += 10
        else:
            failures.append("Copy does not cite any specific detected tech stack tool or GitHub repo.")
    else:
        grounding_score += 10

    if ungrounded_refs:
        grounding_score = max(0, grounding_score - 20)
        failures.append(f"Ungrounded evidence citations detected: {', '.join(ungrounded_refs)}")

    # 4. CTA & Paywall Alignment (15 pts)
    cta_score = 15
    if "?" not in body_1:
        cta_score -= 8
        failures.append("Touch 1 is missing a direct question CTA.")
    if not has_free_tier and (
        "free forever" in combined_lower
        or ("free plan" in combined_lower and "no free plan" not in combined_lower)
    ):
        cta_score -= 7
        failures.append("Copy implies a free plan, which conflicts with the active pitch profile's paid pricing.")

    total = max(0, min(100, brevity_score + cliche_score + grounding_score + cta_score))
    breakdown = {
        "word_count_touch_1": wc_1,
        "brevity_score": brevity_score,
        "cliche_score": cliche_score,
        "matched_cliches": matched_cliches,
        "grounding_score": grounding_score,
        "cited_tech": cited_tech,
        "cited_repos": cited_repos,
        "ungrounded_refs": ungrounded_refs,
        "cta_score": cta_score,
    }
    return CriticResult(
        qa_score=total,
        passed=total >= 80,
        breakdown=breakdown,
        failure_reasons=failures,
    )
