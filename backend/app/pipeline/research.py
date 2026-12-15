import asyncio
import json
import re
from typing import Any
from urllib.parse import urljoin, urlparse
import dns.exception
import dns.resolver
from bs4 import BeautifulSoup
from pydantic import BaseModel
from sqlmodel import Session, select

from app.config import get_settings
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
from app.pipeline.signals import (
    CandidateAccount,
    detect_ats_provider,
    fetch_ats_jobs,
    score_candidate,
)
from app.services.http_client import PoliteAsyncHTTP
from app.services.llm import LLMClient


TECH_SIGNATURES: dict[str, tuple[str, ...]] = {
    "Next.js": ("/_next/", "__next_data__", "next.js"),
    "React": ("react", "__react"),
    "Vite": ("/@vite", "vite"),
    "Tailwind CSS": ("tailwind", "tw-"),
    "Vercel": ("x-vercel-id", "vercel.app", "vercel-insights"),
    "Cloudflare": ("cf-ray", "cloudflare"),
    "Stripe": ("js.stripe.com", "stripe.com"),
    "PostHog": ("posthog", "i.posthog.com"),
    "Segment": ("cdn.segment.com", "analytics.js"),
    "Mixpanel": ("mixpanel",),
    "Intercom": ("widget.intercom.io", "intercomsettings"),
    "HubSpot": ("js.hs-scripts.com", "hsforms", "hubspot"),
    "Crisp": ("client.crisp.chat",),
    "Clerk": ("clerk.", "clerk.accounts"),
    "Supabase": ("supabase.co", "supabase"),
    "Auth0": ("auth0.com",),
    "Sentry": ("sentry.io", "browser.sentry-cdn"),
    "Plausible": ("plausible.io",),
}

GITHUB_RESERVED_PATHS = {
    "features",
    "pricing",
    "enterprise",
    "login",
    "signup",
    "join",
    "about",
    "topics",
    "trending",
    "explore",
    "marketplace",
    "sponsors",
    "orgs",
    "apps",
    "settings",
    "security",
}

TARGET_SUBPAGE_KEYWORDS = ("about", "team", "company", "career", "job", "pricing", "changelog", "blog")


class DossierSynthesisOutput(BaseModel):
    summary: str
    pain_points: list[dict[str, str]]
    workflow_matches: list[dict[str, str]]
    recommended_tier: str


def fingerprint_html_and_headers(html_text: str, headers: dict[str, str]) -> list[str]:
    """Detect frontend frameworks, analytics, auth, billing, and hosting from HTML + headers."""
    combined = (html_text or "").lower()
    hdr_blob = " ".join(f"{k}:{v}" for k, v in (headers or {}).items()).lower()
    corpus = f"{combined}\n{hdr_blob}"
    found: list[str] = []
    for tech, markers in TECH_SIGNATURES.items():
        if any(m in corpus for m in markers):
            found.append(tech)
    return sorted(set(found))


def detect_pricing_model(text_corpus: str) -> str:
    """Infer pricing posture from homepage + /pricing page copy."""
    lower = (text_corpus or "").lower()
    if not lower:
        return "unknown"
    negated_free = bool(re.search(r"\bno\s+free\s+(?:plan|tier)\b", lower))
    if not negated_free and any(
        p in lower for p in ("free plan", "free tier", "forever free", "$0/mo", "$0 / month")
    ):
        return "freemium"
    if re.search(r"\$\d{2,4}\s*(?:/\s*|per\s+)(?:mo|month|seat|user)", lower):
        return "paid_only"
    if any(p in lower for p in ("book a demo", "request a demo", "schedule a demo", "talk to sales")):
        return "demo_only"
    return "unknown"


def _sync_dns_lookup(domain: str) -> dict[str, Any]:
    resolver = dns.resolver.Resolver()
    resolver.lifetime = 3.0
    resolver.timeout = 2.0

    mx_hosts: list[str] = []
    txt_records: list[str] = []
    try:
        for rdata in resolver.resolve(domain, "MX"):
            mx_hosts.append(str(rdata.exchange).rstrip(".").lower())
    except (dns.exception.DNSException, Exception):
        pass

    try:
        for rdata in resolver.resolve(domain, "TXT"):
            txt_records.append(str(rdata).strip('"').lower())
    except (dns.exception.DNSException, Exception):
        pass

    email_provider = "Unknown"
    mx_joined = " ".join(mx_hosts)
    if "google.com" in mx_joined or "googlemail.com" in mx_joined:
        email_provider = "Google Workspace"
    elif "outlook.com" in mx_joined or "protection.outlook.com" in mx_joined:
        email_provider = "Microsoft 365"
    elif "protonmail" in mx_joined:
        email_provider = "Proton Mail"
    elif "fastmail" in mx_joined:
        email_provider = "Fastmail"

    txt_joined = " ".join(txt_records)
    verified_saas: list[str] = []
    for token, label in [
        ("stripe-verification", "Stripe"),
        ("hubspot", "HubSpot"),
        ("atlassian-domain-verification", "Atlassian / Jira"),
        ("notion-domain-verification", "Notion"),
        ("slack-domain-verification", "Slack"),
        ("posthog", "PostHog"),
        ("resend", "Resend"),
        ("zendesk", "Zendesk"),
    ]:
        if token in txt_joined:
            verified_saas.append(label)

    return {
        "email_provider": email_provider,
        "mx_hosts": mx_hosts[:4],
        "verified_saas_txt": verified_saas,
    }


async def inspect_dns_records(domain: str) -> dict[str, Any]:
    """Run non-blocking DNS MX/TXT lookup in worker thread."""
    return await asyncio.to_thread(_sync_dns_lookup, domain)


def _extract_people_from_html(soup: BeautifulSoup, source_label: str) -> list[dict[str, str]]:
    people: list[dict[str, str]] = []
    seen_names: set[str] = set()

    # 1. JSON-LD Person / founder schemas
    for script in soup.find_all("script", type="application/ld+json"):
        raw = script.string or ""
        try:
            data = json.loads(raw)
        except ValueError:
            continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if not isinstance(item, dict):
                continue
            founders = item.get("founder") or item.get("founders") or []
            if isinstance(founders, dict):
                founders = [founders]
            if item.get("@type") == "Person":
                founders = [item]
            for person in founders if isinstance(founders, list) else []:
                if isinstance(person, dict) and person.get("name"):
                    name = str(person["name"]).strip()
                    if 3 <= len(name) <= 60 and name.lower() not in seen_names:
                        seen_names.add(name.lower())
                        people.append(
                            {
                                "full_name": name,
                                "role": str(person.get("jobTitle") or "Founder").strip()[:80],
                                "source": source_label,
                                "confidence": "high",
                            }
                        )

    # 2. Heuristic text patterns on /about or /team pages ("Jane Doe, Co-Founder & CEO")
    text = soup.get_text("\n", strip=True)
    role_pattern = re.compile(
        r"\b([A-Z][a-z]{1,20}\s+[A-Z][a-zA-Z'-]{1,25})\s*[,–—-]\s*"
        r"((?:Co-)?Founder|CEO|CTO|COO|Head of (?:Ops|Operations|Growth|Engineering)|VP [^,\n]{2,25})",
        re.M,
    )
    for match in role_pattern.finditer(text):
        name, role = match.group(1).strip(), match.group(2).strip()
        if name.lower() not in seen_names and not any(w in name.lower() for w in ("the ", "our ", "join ")):
            seen_names.add(name.lower())
            people.append(
                {
                    "full_name": name,
                    "role": role[:80],
                    "source": source_label,
                    "confidence": "high",
                }
            )
        if len(people) >= 5:
            break

    return people


async def crawl_company_site(http: PoliteAsyncHTTP, company: Company) -> dict[str, Any]:
    """Crawl homepage plus up to 4 high-signal internal pages for stack, ATS, and team intel."""
    homepage_resp = await http.get(company.website_url, throttle_domain=True)
    if homepage_resp is None:
        return {
            "reachable": False,
            "tech_stack": [],
            "pricing_model": "unknown",
            "ats_urls": [],
            "github_orgs": [],
            "social_links": [],
            "people": [],
            "snippets": [],
            "citations": [],
        }

    base_url = str(homepage_resp.url)
    base_host = (urlparse(base_url).hostname or "").lower()
    html_pages: list[tuple[str, str, dict[str, str]]] = [
        (base_url, homepage_resp.text, dict(homepage_resp.headers))
    ]

    home_soup = BeautifulSoup(homepage_resp.text, "html.parser")
    candidate_subpages: list[str] = []
    external_links: list[str] = []

    for a in home_soup.find_all("a", href=True):
        href = (a.get("href") or "").strip()
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        abs_url = urljoin(base_url, href)
        parsed = urlparse(abs_url)
        host = (parsed.hostname or "").lower()
        if host == base_host or host.endswith(f".{company.domain}"):
            path_lower = parsed.path.lower()
            if any(kw in path_lower for kw in TARGET_SUBPAGE_KEYWORDS):
                if abs_url not in candidate_subpages and abs_url != base_url:
                    candidate_subpages.append(abs_url)
        else:
            external_links.append(abs_url)

    # Fetch up to 4 subpages concurrently
    subpage_resps = await asyncio.gather(
        *(http.get(u, throttle_domain=True) for u in candidate_subpages[:4])
    )
    for sub_url, resp in zip(candidate_subpages[:4], subpage_resps):
        if resp is not None and resp.text:
            html_pages.append((str(resp.url), resp.text, dict(resp.headers)))

    tech_stack: set[str] = set()
    ats_urls: list[str] = []
    github_orgs: list[str] = []
    social_links: list[str] = []
    people: list[dict[str, str]] = []
    snippets: list[str] = []
    citations: list[dict[str, str]] = []

    for page_url, raw_html, hdrs in html_pages:
        tech_stack.update(fingerprint_html_and_headers(raw_html, hdrs))
        soup = BeautifulSoup(raw_html, "html.parser")
        for a in soup.find_all("a", href=True):
            link = urljoin(page_url, (a.get("href") or "").strip())
            if detect_ats_provider(link) and link not in ats_urls:
                ats_urls.append(link)
            if "github.com/" in link.lower():
                m = re.search(r"github\.com/([a-zA-Z0-9-]+)", link, re.I)
                if m:
                    org = m.group(1).lower()
                    if org not in GITHUB_RESERVED_PATHS and org not in github_orgs:
                        github_orgs.append(org)
            if any(s in link.lower() for s in ("x.com/", "twitter.com/", "linkedin.com/")):
                if link not in social_links:
                    social_links.append(link)

        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        clean_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
        if clean_text:
            excerpt = clean_text[:650]
            snippets.append(f"[{page_url}] {excerpt}")
            citations.append({"url": page_url, "snippet": excerpt[:180]})

        src_label = "about_page" if any(k in page_url.lower() for k in ("about", "team")) else "homepage"
        people.extend(_extract_people_from_html(BeautifulSoup(raw_html, "html.parser"), src_label))

    pricing_model = detect_pricing_model("\n".join(snippets))
    return {
        "reachable": True,
        "tech_stack": sorted(tech_stack),
        "pricing_model": pricing_model,
        "ats_urls": ats_urls,
        "github_orgs": github_orgs,
        "social_links": social_links[:10],
        "people": people,
        "snippets": snippets[:5],
        "citations": citations[:5],
    }


async def collect_github_intel(
    http: PoliteAsyncHTTP,
    company: Company,
    discovered_orgs: list[str],
) -> dict[str, Any]:
    """Inspect company GitHub org, top active repos, primary languages, and contributors."""
    settings = get_settings()
    headers = {"Accept": "application/vnd.github+json"}
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    candidates = list(discovered_orgs)
    slug_guess = re.sub(r"[^a-z0-9-]", "", company.domain.split(".")[0].lower())
    if slug_guess and slug_guess not in candidates:
        candidates.append(slug_guess)

    org_data: dict[str, Any] | None = None
    org_name: str | None = None
    for cand in candidates[:2]:
        data = await http.get_json(f"https://api.github.com/orgs/{cand}", extra_headers=headers)
        if isinstance(data, dict) and data.get("login"):
            org_data = data
            org_name = data["login"]
            break

    if not org_name:
        return {"found": False}

    repos = await http.get_json(
        f"https://api.github.com/orgs/{org_name}/repos?sort=pushed&per_page=8",
        extra_headers=headers,
    )
    repos_list = repos if isinstance(repos, list) else []
    lang_counts: dict[str, int] = {}
    top_repos: list[dict[str, Any]] = []
    for repo in repos_list[:6]:
        if repo.get("fork"):
            continue
        lang = repo.get("language")
        if lang:
            lang_counts[lang] = lang_counts.get(lang, 0) + 1
        top_repos.append(
            {
                "name": repo.get("name"),
                "description": (repo.get("description") or "")[:140],
                "language": lang,
                "stars": repo.get("stargazers_count", 0),
                "open_issues": repo.get("open_issues_count", 0),
                "pushed_at": repo.get("pushed_at"),
                "url": repo.get("html_url"),
            }
        )

    contributors: list[dict[str, str]] = []
    if top_repos:
        primary_repo = top_repos[0]["name"]
        raw_contribs = await http.get_json(
            f"https://api.github.com/repos/{org_name}/{primary_repo}/contributors?per_page=4",
            extra_headers=headers,
        )
        if isinstance(raw_contribs, list):
            for c in raw_contribs[:3]:
                login = c.get("login") or ""
                if not login or "[bot]" in login.lower():
                    continue
                profile = await http.get_json(
                    f"https://api.github.com/users/{login}",
                    extra_headers=headers,
                )
                if isinstance(profile, dict):
                    full_name = (profile.get("name") or login).strip()
                    twitter = profile.get("twitter_username")
                    contributors.append(
                        {
                            "full_name": full_name,
                            "role": "Engineering / Maintainer (GitHub)",
                            "source": "github_contributor",
                            "github_url": profile.get("html_url") or f"https://github.com/{login}",
                            "x_url": f"https://x.com/{twitter}" if twitter else "",
                            "email_candidate": profile.get("email") or "",
                            "confidence": "medium",
                        }
                    )

    top_languages = [k for k, _ in sorted(lang_counts.items(), key=lambda x: x[1], reverse=True)]
    return {
        "found": True,
        "org": org_name,
        "org_url": (org_data or {}).get("html_url") or f"https://github.com/{org_name}",
        "public_repos": (org_data or {}).get("public_repos", len(repos_list)),
        "top_languages": top_languages[:5],
        "latest_push_at": top_repos[0]["pushed_at"] if top_repos else None,
        "top_repos": top_repos[:4],
        "contributors": contributors,
    }


def _heuristic_dossier(
    company: Company,
    signals: list[BuyingSignal],
    tech_stack: list[str],
    dns_info: dict[str, Any],
    github_metrics: dict[str, Any],
    pricing_model: str,
    profile: PitchProfile,
) -> DossierSynthesisOutput:
    """Build deterministic evidence-backed dossier tailored to the active PitchProfile."""
    signal_titles = [s.title for s in signals[:3]]
    stack_str = ", ".join(tech_stack[:5]) if tech_stack else "modern web stack"
    email_prov = dns_info.get("email_provider") or "workspace email"
    gh_langs = ", ".join(github_metrics.get("top_languages") or [])
    top_repo = (github_metrics.get("top_repos") or [{}])[0].get("name")
    product_name = profile.product_name or "Your solution"

    summary = (
        f"{company.name} ({company.domain}) is "
        f"{f'a {company.yc_batch} startup ' if company.yc_batch else 'a lean software startup '}"
        f"building {company.one_liner or 'software products'} on {stack_str}"
        f"{f' with active {gh_langs} repos on GitHub' if gh_langs else ''}."
    )

    pain_points: list[dict[str, str]] = []
    if signals:
        pain_points.append(
            {
                "title": "Scaling headcount for repeatable operational/GTM workflows",
                "evidence": f"Detected active signal(s): {'; '.join(signal_titles)}.",
                "impact": "Full-time hires add recruiting lag and $60k-$120k/yr fixed overhead for a lean team.",
            }
        )
    if github_metrics.get("found") and top_repo:
        pain_points.append(
            {
                "title": "Engineering context-switching across maintenance and delivery",
                "evidence": f"GitHub org '{github_metrics.get('org')}' actively pushes to {top_repo} ({gh_langs or 'codebase'}).",
                "impact": "Founders and senior engineers lose shipping velocity to manual triage and operational drag.",
            }
        )
    if not pain_points:
        pain_points.append(
            {
                "title": "Fragmented startup tooling across GTM and engineering",
                "evidence": f"Stack includes {stack_str} alongside {email_prov}.",
                "impact": "Manual handoffs between inbox, CRM, and codebase slow down small teams.",
            }
        )

    workflow_matches: list[dict[str, str]] = []
    cats = {s.category for s in signals}
    non_email_stack = [t for t in tech_stack if t != email_prov][:2]
    web_stack_short = ", ".join(non_email_stack) if non_email_stack else "your web app"
    if "OPS_REVOPS_EA" in cats or "GTM_SDR_GROWTH" in cats:
        workflow_matches.append(
            {
                "agent_role": f"{product_name} — Ops & GTM Workflow",
                "workflow_pitch": f"streamline account research, CRM hygiene, and outbound follow-ups alongside {email_prov}",
                "replaces_or_defers": "Defers dedicated Ops Coordinator / SDR hire",
            }
        )
    if "ENG_JUNIOR_QA_SUPPORT" in cats or github_metrics.get("found"):
        workflow_matches.append(
            {
                "agent_role": f"{product_name} — Engineering & Support Fit",
                "workflow_pitch": f"accelerate issue triage and workflows around {top_repo or web_stack_short}",
                "replaces_or_defers": "Defers junior/QA engineering capacity",
            }
        )
    if not workflow_matches:
        workflow_matches.append(
            {
                "agent_role": f"{product_name} — Core Platform Fit",
                "workflow_pitch": f"unify workflows across {email_prov} and {web_stack_short} ({profile.value_prop[:90]})",
                "replaces_or_defers": "Reduces manual cross-tool overhead",
            }
        )

    team_sz = company.team_size or 8
    recommended_tier = "Starter" if team_sz <= 5 else ("Growth" if team_sz <= 20 else "Scale")
    if pricing_model == "paid_only":
        pain_points.append(
            {
                "title": "Self-serve paid buyer profile",
                "evidence": f"{company.domain} uses a paid-only model; leadership is accustomed to software ROI.",
                "impact": f"Strong commercial alignment for {product_name} ({profile.pricing_summary}).",
            }
        )

    return DossierSynthesisOutput(
        summary=summary,
        pain_points=pain_points,
        workflow_matches=workflow_matches,
        recommended_tier=recommended_tier,
    )


async def research_company(
    session: Session,
    company_id: int,
    profile_id: int | None = None,
) -> AccountDossier:
    """Run Workflow 2 (Account Research Agent) for a single Company."""
    company = session.get(Company, company_id)
    if company is None:
        raise ValueError(f"Company {company_id} not found")
    profile = (
        session.get(PitchProfile, profile_id)
        if profile_id is not None
        else None
    ) or ensure_default_profile(session)

    async with PoliteAsyncHTTP() as http:
        crawl_res, dns_res = await asyncio.gather(
            crawl_company_site(http, company),
            inspect_dns_records(company.domain),
        )
        # If website revealed ATS links (Ashby/Greenhouse/Lever), pull live roles back into BuyingSignals!
        ats_urls = crawl_res.get("ats_urls") or []
        if ats_urls:
            ats_lists = await asyncio.gather(*(fetch_ats_jobs(http, u) for u in ats_urls[:2]))
            existing_keys = {
                (s.source, s.title)
                for s in session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company.id)).all()
            }
            for sig_list in ats_lists:
                for sig in sig_list[:8]:
                    if (sig.source, sig.title) not in existing_keys:
                        session.add(
                            BuyingSignal(
                                company_id=company.id,  # type: ignore[arg-type]
                                source=sig.source,
                                category=sig.category,
                                title=sig.title,
                                evidence_url=sig.evidence_url,
                                raw_snippet=sig.raw_snippet,
                                weight=sig.weight,
                            )
                        )
                        existing_keys.add((sig.source, sig.title))
            session.commit()

        gh_res = await collect_github_intel(http, company, crawl_res.get("github_orgs") or [])

    signals = session.exec(select(BuyingSignal).where(BuyingSignal.company_id == company.id)).all()

    # Recompute ICP score if new ATS signals arrived
    if ats_urls:
        from app.pipeline.signals import RawSignal

        cand = CandidateAccount(
            name=company.name,
            domain=company.domain,
            website_url=company.website_url,
            yc_batch=company.yc_batch,
            team_size=company.team_size,
            stage=company.stage,
            ats_urls=ats_urls,
            signals=[
                RawSignal(
                    source=s.source,
                    category=s.category,
                    title=s.title,
                    evidence_url=s.evidence_url,
                    raw_snippet=s.raw_snippet,
                    weight=s.weight,
                )
                for s in signals
            ],
        )
        new_score, new_reasons = score_candidate(cand)
        company.icp_score = max(company.icp_score, new_score)
        company.score_reasons_json = json.dumps(new_reasons)

    # Merge tech stack + GitHub languages + DNS email provider
    combined_stack = list(crawl_res.get("tech_stack") or [])
    if dns_res.get("email_provider") and dns_res["email_provider"] != "Unknown":
        combined_stack.append(dns_res["email_provider"])
    for lang in gh_res.get("top_languages") or []:
        if lang not in combined_stack:
            combined_stack.append(lang)
    for saas in dns_res.get("verified_saas_txt") or []:
        if saas not in combined_stack:
            combined_stack.append(saas)

    # Upsert DecisionMakers (unlink prior sequences first to satisfy FK constraints on re-runs)
    for seq in session.exec(select(OutboundSequence).where(OutboundSequence.company_id == company.id)).all():
        seq.decision_maker_id = None
        session.add(seq)
    old_dms = session.exec(select(DecisionMaker).where(DecisionMaker.company_id == company.id)).all()
    for dm in old_dms:
        session.delete(dm)
    session.flush()

    dm_candidates: list[dict[str, str]] = []
    seen_dm_names: set[str] = set()
    for person in list(crawl_res.get("people") or []) + list(gh_res.get("contributors") or []):
        nm = (person.get("full_name") or "").strip()
        if not nm or nm.lower() in seen_dm_names:
            continue
        seen_dm_names.add(nm.lower())
        first_token = re.sub(r"[^a-z]", "", nm.split()[0].lower()) if nm.split() else ""
        email_cand = person.get("email_candidate") or (
            f"{first_token}@{company.domain}" if first_token else None
        )
        dm_candidates.append(
            {
                "full_name": nm,
                "role": person.get("role") or "Founder / Leader",
                "source": person.get("source") or "homepage",
                "github_url": person.get("github_url") or "",
                "linkedin_url": "",
                "x_url": person.get("x_url") or "",
                "email_candidate": email_cand or "",
                "confidence": person.get("confidence") or "medium",
            }
        )

    if not dm_candidates:
        dm_candidates.append(
            {
                "full_name": f"{company.name} Founding Team",
                "role": "Founder / CEO",
                "source": "inferred",
                "github_url": gh_res.get("org_url") or "",
                "linkedin_url": next((u for u in crawl_res.get("social_links", []) if "linkedin.com" in u), ""),
                "x_url": next((u for u in crawl_res.get("social_links", []) if "x.com" in u or "twitter.com" in u), ""),
                "email_candidate": f"founders@{company.domain}",
                "confidence": "candidate",
            }
        )

    for dm_data in dm_candidates[:4]:
        session.add(
            DecisionMaker(
                company_id=company.id,  # type: ignore[arg-type]
                full_name=dm_data["full_name"],
                role=dm_data["role"],
                source=dm_data["source"],
                github_url=dm_data["github_url"] or None,
                linkedin_url=dm_data["linkedin_url"] or None,
                x_url=dm_data["x_url"] or None,
                email_candidate=dm_data["email_candidate"] or None,
                confidence=dm_data["confidence"],
            )
        )

    # Synthesize AccountDossier via LLM (or grounded heuristic fallback)
    llm = LLMClient()
    llm_mode = "heuristic"
    synthesized: DossierSynthesisOutput | None = None

    if llm.is_live():
        system_prompt = (
            f"You are an AI GTM account research analyst evaluating prospects for {profile.product_name} "
            f"({profile.product_domain or 'B2B product'}). Value proposition: {profile.value_prop} "
            f"Pricing: {profile.pricing_summary}. "
            "Given factual crawled evidence (buying signals, tech stack, DNS, GitHub activity, snippets), "
            "output strict JSON matching keys: summary (str), pain_points (list of {title, evidence, impact}), "
            "workflow_matches (list of {agent_role, workflow_pitch, replaces_or_defers}), "
            "recommended_tier ('Starter' | 'Growth' | 'Scale'). "
            "NEVER invent tools, job titles, or repos absent from the input."
        )
        user_payload = {
            "pitch_profile": {
                "product_name": profile.product_name,
                "value_prop": profile.value_prop,
                "pricing_summary": profile.pricing_summary,
            },
            "company": company.name,
            "domain": company.domain,
            "yc_batch": company.yc_batch,
            "team_size": company.team_size,
            "one_liner": company.one_liner,
            "signals": [{"title": s.title, "category": s.category, "snippet": s.raw_snippet[:180]} for s in signals[:8]],
            "tech_stack": combined_stack,
            "dns": dns_res,
            "github": {k: v for k, v in gh_res.items() if k != "contributors"},
            "page_excerpts": crawl_res.get("snippets", [])[:3],
        }
        synthesized, llm_mode = await llm.generate_json(
            system_prompt,
            json.dumps(user_payload),
            DossierSynthesisOutput,
        )

    if synthesized is None:
        synthesized = _heuristic_dossier(
            company=company,
            signals=signals,
            tech_stack=combined_stack,
            dns_info=dns_res,
            github_metrics=gh_res,
            pricing_model=crawl_res.get("pricing_model") or "unknown",
            profile=profile,
        )
        llm_mode = "heuristic"

    citations = list(crawl_res.get("citations") or [])
    if gh_res.get("org_url"):
        citations.append(
            {"url": gh_res["org_url"], "snippet": f"GitHub org with {gh_res.get('public_repos', 0)} public repos"}
        )
    for sig in signals[:3]:
        if sig.evidence_url:
            citations.append({"url": sig.evidence_url, "snippet": sig.title})

    existing_dossier = session.exec(
        select(AccountDossier).where(AccountDossier.company_id == company.id)
    ).first()
    if existing_dossier:
        dossier = existing_dossier
        dossier.summary = synthesized.summary
        dossier.pricing_model = crawl_res.get("pricing_model") or "unknown"
        dossier.tech_stack_json = json.dumps(combined_stack)
        dossier.dns_info_json = json.dumps(dns_res)
        dossier.github_metrics_json = json.dumps(gh_res)
        dossier.pain_points_json = json.dumps(synthesized.pain_points)
        dossier.workflow_matches_json = json.dumps(synthesized.workflow_matches)
        dossier.recommended_tier = synthesized.recommended_tier
        dossier.citations_json = json.dumps(citations[:8])
        dossier.llm_mode = llm_mode
        dossier.researched_at = utcnow()
    else:
        dossier = AccountDossier(
            company_id=company.id,  # type: ignore[arg-type]
            summary=synthesized.summary,
            pricing_model=crawl_res.get("pricing_model") or "unknown",
            tech_stack_json=json.dumps(combined_stack),
            dns_info_json=json.dumps(dns_res),
            github_metrics_json=json.dumps(gh_res),
            pain_points_json=json.dumps(synthesized.pain_points),
            workflow_matches_json=json.dumps(synthesized.workflow_matches),
            recommended_tier=synthesized.recommended_tier,
            citations_json=json.dumps(citations[:8]),
            llm_mode=llm_mode,
        )
        session.add(dossier)

    company.status = "researched" if company.status == "discovered" else company.status
    company.updated_at = utcnow()
    session.add(company)
    session.commit()
    session.refresh(dossier)
    return dossier
