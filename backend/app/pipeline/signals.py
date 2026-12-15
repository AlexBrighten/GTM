import asyncio
import html
import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any
from bs4 import BeautifulSoup
from sqlmodel import Session, select

from app.models import BuyingSignal, Company, utcnow
from app.services.http_client import PoliteAsyncHTTP, extract_domain, normalize_url


YC_HIRING_URL = "https://yc-oss.github.io/api/companies/hiring.json"
YC_BATCH_URL_TMPL = "https://yc-oss.github.io/api/batches/{batch}.json"
HN_WHOISHIRING_SUBMITTED = "https://hacker-news.firebaseio.com/v0/user/whoishiring/submitted.json"
HN_ITEM_TMPL = "https://hacker-news.firebaseio.com/v0/item/{item_id}.json"

ROLE_RULES: list[tuple[str, int, tuple[str, ...]]] = [
    (
        "OPS_REVOPS_EA",
        30,
        (
            "operations",
            "ops coordinator",
            "business ops",
            "revops",
            "revenue operations",
            "chief of staff",
            "executive assistant",
            "gtm ops",
            "finance ops",
            "people ops",
        ),
    ),
    (
        "GTM_SDR_GROWTH",
        25,
        (
            "sdr",
            "bdr",
            "sales development",
            "business development",
            "outbound",
            "growth",
            "demand gen",
            "account executive",
            "founding sales",
            "gtm",
        ),
    ),
    (
        "ENG_JUNIOR_QA_SUPPORT",
        20,
        (
            "junior",
            "full-stack",
            "full stack",
            "fullstack",
            "founding engineer",
            "software engineer",
            "qa engineer",
            "support engineer",
            "solutions engineer",
            "forward deployed",
        ),
    ),
]

RECENT_BATCH_YEARS = ("2025", "2026", "2027")


@dataclass
class RawSignal:
    source: str
    category: str
    title: str
    evidence_url: str | None
    raw_snippet: str
    weight: int


@dataclass
class CandidateAccount:
    name: str
    domain: str
    website_url: str
    yc_batch: str | None = None
    yc_url: str | None = None
    one_liner: str | None = None
    industries: list[str] = field(default_factory=list)
    team_size: int | None = None
    stage: str | None = None
    ats_urls: list[str] = field(default_factory=list)
    signals: list[RawSignal] = field(default_factory=list)


def classify_role_text(text: str) -> tuple[str, int]:
    """Classify a job title or hiring snippet into a GTM ICP signal bucket."""
    lower = (text or "").lower()
    for category, weight, keywords in ROLE_RULES:
        if any(kw in lower for kw in keywords):
            return category, weight
    return "LEAN_BATCH_SIGNAL", 15


def detect_ats_provider(url: str) -> tuple[str, str] | None:
    """Return (provider, slug) if URL points to a supported public ATS job board."""
    if not url:
        return None
    patterns = [
        ("ashby", r"jobs\.ashbyhq\.com/([a-zA-Z0-9_.-]+)"),
        ("greenhouse", r"(?:boards|job-boards)\.greenhouse\.io/([a-zA-Z0-9_.-]+)"),
        ("lever", r"jobs\.lever\.co/([a-zA-Z0-9_.-]+)"),
    ]
    for provider, pattern in patterns:
        match = re.search(pattern, url, re.IGNORECASE)
        if match:
            slug = match.group(1).strip("/")
            if slug and slug not in {"embed", "jobs", "v1"}:
                return provider, slug
    return None


async def fetch_ats_jobs(http: PoliteAsyncHTTP, ats_url: str) -> list[RawSignal]:
    """Fetch live open roles from Ashby, Greenhouse, or Lever public JSON endpoints."""
    detected = detect_ats_provider(ats_url)
    if not detected:
        return []
    provider, slug = detected
    signals: list[RawSignal] = []

    if provider == "ashby":
        data = await http.get_json(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")
        jobs = (data or {}).get("jobs") or []
        for job in jobs[:25]:
            title = (job.get("title") or "").strip()
            if not title:
                continue
            dept = job.get("department") or job.get("team") or ""
            loc = job.get("location") or ("Remote" if job.get("isRemote") else "")
            category, weight = classify_role_text(f"{title} {dept}")
            snippet = f"{title} ({dept} - {loc})".strip(" ()-")
            signals.append(
                RawSignal(
                    source="ashby",
                    category=category,
                    title=f"Hiring: {title}",
                    evidence_url=job.get("jobUrl") or ats_url,
                    raw_snippet=snippet[:360],
                    weight=weight,
                )
            )

    elif provider == "greenhouse":
        data = await http.get_json(
            f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs"
        )
        jobs = (data or {}).get("jobs") or []
        for job in jobs[:25]:
            title = (job.get("title") or "").strip()
            if not title:
                continue
            depts = ", ".join(d.get("name", "") for d in (job.get("departments") or []) if d.get("name"))
            loc = (job.get("location") or {}).get("name") or ""
            category, weight = classify_role_text(f"{title} {depts}")
            snippet = f"{title} ({depts} - {loc})".strip(" ()-")
            signals.append(
                RawSignal(
                    source="greenhouse",
                    category=category,
                    title=f"Hiring: {title}",
                    evidence_url=job.get("absolute_url") or ats_url,
                    raw_snippet=snippet[:360],
                    weight=weight,
                )
            )

    elif provider == "lever":
        data = await http.get_json(f"https://api.lever.co/v0/postings/{slug}?mode=json")
        jobs = data if isinstance(data, list) else []
        for job in jobs[:25]:
            title = (job.get("text") or "").strip()
            if not title:
                continue
            cats = job.get("categories") or {}
            team = cats.get("team") or cats.get("department") or ""
            loc = cats.get("location") or ""
            category, weight = classify_role_text(f"{title} {team}")
            snippet = f"{title} ({team} - {loc})".strip(" ()-")
            signals.append(
                RawSignal(
                    source="lever",
                    category=category,
                    title=f"Hiring: {title}",
                    evidence_url=job.get("hostedUrl") or ats_url,
                    raw_snippet=snippet[:360],
                    weight=weight,
                )
            )

    return signals


def _is_recent_batch(batch: str | None) -> bool:
    if not batch:
        return False
    return any(year in batch for year in RECENT_BATCH_YEARS)


async def fetch_yc_candidates(
    http: PoliteAsyncHTTP,
    batch_filter: str | None = None,
    limit: int = 25,
) -> list[CandidateAccount]:
    """Fetch lean hiring startups from yc-oss public JSON directory."""
    url = (
        YC_BATCH_URL_TMPL.format(batch=batch_filter.lower().replace(" ", "-"))
        if batch_filter
        else YC_HIRING_URL
    )
    data = await http.get_json(url)
    if not isinstance(data, list):
        return []

    filtered: list[dict[str, Any]] = []
    for item in data:
        if not item.get("isHiring", True) and not batch_filter:
            continue
        team_size = item.get("team_size")
        if isinstance(team_size, int) and team_size > 40:
            continue
        domain = extract_domain(item.get("website") or "")
        if not domain:
            continue
        filtered.append(item)

    # Prioritize recent batches and lean teams (2-20)
    def _rank(item: dict[str, Any]) -> tuple[int, int, int]:
        recent = 1 if _is_recent_batch(item.get("batch")) else 0
        ts = item.get("team_size") or 99
        lean = 1 if 1 <= ts <= 20 else 0
        launched = item.get("launched_at") or 0
        return (recent, lean, launched)

    filtered.sort(key=_rank, reverse=True)

    candidates: list[CandidateAccount] = []
    for item in filtered[:limit]:
        website = normalize_url(item.get("website") or "")
        domain = extract_domain(website)
        if not domain:
            continue
        batch = item.get("batch")
        one_liner = (item.get("one_liner") or "").strip()
        long_desc = (item.get("long_description") or "").strip()
        industries = item.get("industries") or []
        team_size = item.get("team_size")
        stage = item.get("stage")

        cat, weight = classify_role_text(f"{one_liner} {long_desc}")
        if cat == "LEAN_BATCH_SIGNAL":
            title = f"YC {batch or 'Startup'} actively hiring (team of {team_size or '?'})"
        else:
            title = f"YC {batch or 'Startup'} hiring with {cat.replace('_', '/').lower()} focus"

        candidates.append(
            CandidateAccount(
                name=(item.get("name") or domain).strip(),
                domain=domain,
                website_url=website,
                yc_batch=batch,
                yc_url=item.get("url"),
                one_liner=one_liner or None,
                industries=[str(x) for x in industries],
                team_size=team_size if isinstance(team_size, int) else None,
                stage=stage,
                signals=[
                    RawSignal(
                        source="yc_oss",
                        category=cat,
                        title=title,
                        evidence_url=item.get("url") or website,
                        raw_snippet=(one_liner or long_desc)[:360],
                        weight=weight,
                    )
                ],
            )
        )
    return candidates


def parse_hn_hiring_comment(comment: dict[str, Any]) -> CandidateAccount | None:
    """Parse an individual HN 'Who is hiring?' comment into a CandidateAccount."""
    raw_html = comment.get("text") or ""
    if not raw_html or comment.get("deleted") or comment.get("dead"):
        return None

    soup = BeautifulSoup(raw_html, "html.parser")
    links = [a.get("href") or "" for a in soup.find_all("a", href=True)]
    plain_text = html.unescape(soup.get_text(" ", strip=True))
    first_line = plain_text.split("\n")[0]
    parts = [p.strip() for p in first_line.split("|") if p.strip()]
    if len(parts) == 1:
        parts = [p.strip() for p in re.split(r"\s+[–—-]\s+", first_line) if p.strip()]
    if not parts:
        return None

    company_name = re.sub(r"\s*\([^)]*\)\s*", " ", parts[0]).strip()[:80]
    if not company_name or len(company_name) < 2:
        return None

    ats_urls = [u for u in links if detect_ats_provider(u)]
    domain = ""
    website_url = ""
    for link in links:
        d = extract_domain(link)
        if d:
            domain = d
            website_url = normalize_url(link)
            break

    # Fall back to inline domain mention if no <a> tag matched company site
    if not domain:
        m = re.search(r"\b([a-z0-9-]+\.(?:com|io|ai|co|dev|app|xyz))\b", first_line, re.I)
        if m:
            cand = m.group(1).lower()
            d = extract_domain(cand)
            if d:
                domain = d
                website_url = f"https://{d}"

    if not domain:
        return None

    role_line = " | ".join(parts[1:4]) if len(parts) > 1 else plain_text[:180]
    cat, weight = classify_role_text(f"{role_line} {plain_text[:300]}")
    hn_url = f"https://news.ycombinator.com/item?id={comment.get('id')}"

    team_size_match = re.search(r"\b(\d{1,2})\s*(?:people|employees|person team)\b", plain_text, re.I)
    team_size = int(team_size_match.group(1)) if team_size_match else None
    batch_match = re.search(r"\bYC\s*\(?([WSF]\d{2})\)?\b", plain_text, re.I)
    yc_batch = f"YC {batch_match.group(1).upper()}" if batch_match else None

    return CandidateAccount(
        name=company_name,
        domain=domain,
        website_url=website_url,
        yc_batch=yc_batch,
        one_liner=role_line[:180] if role_line else None,
        team_size=team_size,
        stage="Seed/Early" if yc_batch or "seed" in plain_text.lower() else None,
        ats_urls=ats_urls,
        signals=[
            RawSignal(
                source="hn_whoishiring",
                category=cat,
                title=f"HN Hiring: {parts[1][:90] if len(parts) > 1 else company_name}",
                evidence_url=hn_url,
                raw_snippet=plain_text[:380],
                weight=weight,
            )
        ],
    )


async def fetch_hn_candidates(http: PoliteAsyncHTTP, limit: int = 20) -> list[CandidateAccount]:
    """Fetch recent startup hiring posts from the latest 'Ask HN: Who is hiring?' thread."""
    submitted = await http.get_json(HN_WHOISHIRING_SUBMITTED)
    if not isinstance(submitted, list) or not submitted:
        return []

    target_story: dict[str, Any] | None = None
    for story_id in submitted[:6]:
        item = await http.get_json(HN_ITEM_TMPL.format(item_id=story_id))
        if item and "who is hiring" in (item.get("title") or "").lower():
            target_story = item
            break

    if not target_story:
        return []

    kids = (target_story.get("kids") or [])[:100]
    sem = asyncio.Semaphore(15)

    async def _fetch_comment(cid: int) -> dict[str, Any] | None:
        async with sem:
            return await http.get_json(HN_ITEM_TMPL.format(item_id=cid))

    comments = await asyncio.gather(*(_fetch_comment(cid) for cid in kids))
    candidates: list[CandidateAccount] = []
    for comment in comments:
        if not comment:
            continue
        parsed = parse_hn_hiring_comment(comment)
        if not parsed:
            continue
        # Enrich directly from linked ATS if the HN post includes an Ashby/Greenhouse/Lever link
        for ats_url in parsed.ats_urls[:1]:
            ats_signals = await fetch_ats_jobs(http, ats_url)
            if ats_signals:
                parsed.signals.extend(ats_signals[:5])
        candidates.append(parsed)
        if len(candidates) >= limit:
            break
    return candidates


def score_candidate(account: CandidateAccount) -> tuple[int, list[str]]:
    """Compute deterministic 0-100 ICP score and itemized reasons for lean B2B startups."""
    score = 0
    reasons: list[str] = []

    if account.team_size is not None:
        if 2 <= account.team_size <= 15:
            score += 25
            reasons.append(f"+25 Lean founding team ({account.team_size} people)")
        elif 16 <= account.team_size <= 30:
            score += 18
            reasons.append(f"+18 Scaling startup team ({account.team_size} people)")
        elif 31 <= account.team_size <= 60:
            score += 8
            reasons.append(f"+8 Mid-seed/Series A team ({account.team_size} people)")
        elif account.team_size > 100:
            score -= 25
            reasons.append(f"-25 Larger org ({account.team_size} people)")
    else:
        score += 10
        reasons.append("+10 Startup profile (team size unverified)")

    if _is_recent_batch(account.yc_batch) or (account.stage or "").lower() in {"early", "seed/early"}:
        score += 15
        reasons.append(f"+15 Early-stage / recent batch ({account.yc_batch or account.stage})")

    best_by_category: dict[str, int] = {}
    for sig in account.signals:
        prev = best_by_category.get(sig.category, 0)
        if sig.weight > prev:
            best_by_category[sig.category] = sig.weight

    for cat, wt in best_by_category.items():
        score += wt
        reasons.append(f"+{wt} Signal match: {cat}")

    high_intent_count = sum(1 for s in account.signals if s.category != "LEAN_BATCH_SIGNAL")
    if high_intent_count >= 2:
        score += 10
        reasons.append(f"+10 Multiple agent-replaceable roles ({high_intent_count} openings)")

    if account.ats_urls or any(s.source in {"ashby", "greenhouse", "lever"} for s in account.signals):
        score += 5
        reasons.append("+5 Verified live ATS job board")

    final_score = max(0, min(100, score))
    return final_score, reasons


def upsert_candidate_to_db(session: Session, account: CandidateAccount) -> Company:
    """Insert or merge a CandidateAccount and its BuyingSignals into SQLite."""
    score, reasons = score_candidate(account)
    existing = session.exec(select(Company).where(Company.domain == account.domain)).first()

    if existing:
        company = existing
        company.name = company.name or account.name
        company.yc_batch = account.yc_batch or company.yc_batch
        company.yc_url = account.yc_url or company.yc_url
        company.one_liner = account.one_liner or company.one_liner
        if account.team_size is not None:
            company.team_size = account.team_size
        company.stage = account.stage or company.stage
        company.icp_score = max(company.icp_score, score)
        company.score_reasons_json = json.dumps(reasons)
        company.updated_at = utcnow()
        session.add(company)
        session.flush()
    else:
        company = Company(
            name=account.name,
            domain=account.domain,
            website_url=account.website_url,
            yc_batch=account.yc_batch,
            yc_url=account.yc_url,
            one_liner=account.one_liner,
            industries_json=json.dumps(account.industries),
            team_size=account.team_size,
            stage=account.stage,
            icp_score=score,
            score_reasons_json=json.dumps(reasons),
            status="discovered",
        )
        session.add(company)
        session.flush()

    existing_titles = {
        (s.source, s.title)
        for s in session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company.id)).all()
    }
    for sig in account.signals:
        key = (sig.source, sig.title)
        if key in existing_titles:
            continue
        session.add(
            BuyingSignal(
                company_id=company.id,  # type: ignore[arg-type]
                source=sig.source,
                category=sig.category,
                title=sig.title,
                evidence_url=sig.evidence_url,
                raw_snippet=sig.raw_snippet,
                weight=sig.weight,
                detected_at=datetime.now(timezone.utc),
            )
        )
        existing_titles.add(key)

    session.commit()
    session.refresh(company)
    return company


async def run_signal_scan(
    session: Session,
    source: str = "all",
    batch_filter: str | None = None,
    limit: int = 12,
) -> list[Company]:
    """Run Workflow 1 across configured sources and persist top scored companies."""
    accounts_by_domain: dict[str, CandidateAccount] = {}
    yc_accounts: list[CandidateAccount] = []
    hn_accounts: list[CandidateAccount] = []

    async with PoliteAsyncHTTP() as http:
        yc_task = fetch_yc_candidates(http, batch_filter=batch_filter, limit=limit) if source in {"yc", "all"} else None
        hn_task = fetch_hn_candidates(http, limit=limit) if source in {"hn", "all"} else None
        yc_res, hn_res = await asyncio.gather(
            yc_task or asyncio.sleep(0, result=[]),
            hn_task or asyncio.sleep(0, result=[]),
            return_exceptions=True,
        )
        yc_accounts = yc_res if isinstance(yc_res, list) else []
        hn_accounts = hn_res if isinstance(hn_res, list) else []

    for acct in yc_accounts + hn_accounts:
        if acct.domain in accounts_by_domain:
            accounts_by_domain[acct.domain].signals.extend(acct.signals)
        else:
            accounts_by_domain[acct.domain] = acct

    # Balance across sources when scanning "all" so both YC and HN appear in small demos
    if source == "all" and yc_accounts and hn_accounts:
        yc_ranked = sorted(yc_accounts, key=lambda a: score_candidate(a)[0], reverse=True)
        hn_ranked = sorted(hn_accounts, key=lambda a: score_candidate(a)[0], reverse=True)
        chosen: list[CandidateAccount] = []
        seen_domains: set[str] = set()
        half = max(1, limit // 2)
        for pool in (yc_ranked[:half], hn_ranked[: limit - half], yc_ranked + hn_ranked):
            for acct in pool:
                if len(chosen) >= limit:
                    break
                if acct.domain not in seen_domains:
                    seen_domains.add(acct.domain)
                    chosen.append(accounts_by_domain[acct.domain])
    else:
        chosen = sorted(
            accounts_by_domain.values(),
            key=lambda a: score_candidate(a)[0],
            reverse=True,
        )[:limit]

    return [upsert_candidate_to_db(session, acct) for acct in chosen]
