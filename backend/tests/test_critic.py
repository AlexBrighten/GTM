import json
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlalchemy.pool import StaticPool

from app.db import get_session
from app.main import app
from app.models import AccountDossier, BuyingSignal, Company
from app.pipeline.critic import evaluate_outbound_sequence


def _sample_records():
    comp = Company(
        id=1,
        name="Acme Ops",
        domain="acmeops.ai",
        website_url="https://acmeops.ai",
        yc_batch="Fall 2026",
        team_size=6,
        icp_score=90,
    )
    dossier = AccountDossier(
        id=1,
        company_id=1,
        summary="Acme Ops automates logistics billing on Next.js and PostHog.",
        tech_stack_json=json.dumps(["Next.js", "PostHog", "Google Workspace"]),
        github_metrics_json=json.dumps({"found": True, "top_repos": [{"name": "acme-core"}]}),
        recommended_tier="Growth",
    )
    signals = [
        BuyingSignal(
            id=1,
            company_id=1,
            source="ashby",
            category="OPS_REVOPS_EA",
            title="Hiring: Operations Coordinator",
            raw_snippet="Operations Coordinator on Ashby",
            weight=30,
        )
    ]
    return comp, dossier, signals


def test_critic_accepts_grounded_concise_draft():
    comp, dossier, signals = _sample_records()
    body_1 = (
        "Hey Sam,\n\n"
        "Saw Acme Ops is hiring an Operations Coordinator (Fall 2026) and running Next.js + PostHog "
        "alongside your acme-core repo.\n\n"
        "Before adding full-time headcount, teams use FlowPilot to automate inbox and operational workflows "
        "starting at $99/mo (7-day pilot available).\n\n"
        "Open to a 3-minute walkthrough tailored to acmeops.ai?"
    )
    res = evaluate_outbound_sequence(
        company=comp,
        dossier=dossier,
        signals=signals,
        subject_1="Acme Ops / operations coordinator",
        body_1=body_1,
        body_2="1. Connect Next.js + PostHog signals 2. Automate acme-core PR triage.",
        body_3="Worth a quick look this week?",
        evidence_refs=[
            {"claim": "Hiring Ops Coordinator", "source_type": "ashby", "verified_value": "Operations Coordinator"},
            {"claim": "Next.js detected", "source_type": "tech_stack", "verified_value": "Next.js"},
        ],
        has_free_tier=False,
    )
    assert res.passed is True
    assert res.qa_score >= 90
    assert res.failure_reasons == []


def test_critic_rejects_cliches_and_ungrounded_refs():
    comp, dossier, signals = _sample_records()
    body_1 = (
        "I hope this finds you well! We can supercharge and revolutionize your workflow with a game-changer "
        "free plan forever. No company specifics here."
    )
    res = evaluate_outbound_sequence(
        company=comp,
        dossier=dossier,
        signals=signals,
        subject_1="Quick question",
        body_1=body_1,
        body_2="Touching base to circle back.",
        body_3="Bump",
        evidence_refs=[
            {"claim": "Fake Kubernetes cluster", "source_type": "tech_stack", "verified_value": "Kubernetes"}
        ],
        has_free_tier=False,
    )
    assert res.passed is False
    assert res.qa_score < 60
    assert any("clichés" in r for r in res.failure_reasons)
    assert any("Ungrounded evidence citations" in r for r in res.failure_reasons)
    assert any("free plan" in r.lower() for r in res.failure_reasons)

    # Free plan language is allowed when the pitch profile explicitly supports a free tier
    res_free_ok = evaluate_outbound_sequence(
        company=comp,
        dossier=dossier,
        signals=signals,
        subject_1="Acme Ops / operations coordinator",
        body_1=(
            "Hey Sam, saw Acme Ops is hiring an Operations Coordinator on Next.js and acme-core. "
            "Try our free plan on acmeops.ai?"
        ),
        body_2="Next.js + acme-core workflow breakdown.",
        body_3="Thoughts?",
        evidence_refs=[],
        has_free_tier=True,
    )
    assert not any("free plan" in r.lower() for r in res_free_ok.failure_reasons)


def test_api_profiles_import_and_export_smoke():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)

    def _override_session():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = _override_session
    try:
        with TestClient(app) as client:
            health = client.get("/api/health")
            assert health.status_code == 200
            assert health.json() == {"status": "ok"}

            # Create and activate a custom pitch profile
            prof = client.post(
                "/api/profiles",
                json={
                    "name": "DevTools Q1 Pitch",
                    "product_name": "ShipFast AI",
                    "product_domain": "shipfast.dev",
                    "sender_name": "Taylor",
                    "sender_role": "GTM Lead",
                    "value_prop": "Automate QA and triage bottlenecks.",
                    "pricing_summary": "Free tier + $49/mo Pro",
                    "has_free_tier": True,
                    "cta_prompt": "Want a quick demo for {domain}?",
                    "activate": True,
                },
            )
            assert prof.status_code == 200
            assert prof.json()["is_active"] is True
            assert prof.json()["product_name"] == "ShipFast AI"

            ov = client.get("/api/overview")
            assert ov.status_code == 200
            assert ov.json()["active_profile"]["product_name"] == "ShipFast AI"

            imp = client.post(
                "/api/companies/import",
                json=[
                    {
                        "name": "DemoCo",
                        "website_url": "https://democo.io",
                        "note": "Hiring Ops Coordinator",
                        "team_size": 8,
                        "yc_batch": "Fall 2026",
                    }
                ],
            )
            assert imp.status_code == 200
            assert imp.json()["imported_count"] == 1

            sigs = client.get("/api/signals")
            assert sigs.status_code == 200
            data = sigs.json()
            assert len(data) == 1
            assert data[0]["domain"] == "democo.io"

            csv_resp = client.get("/api/outbound/export?status=all")
            assert csv_resp.status_code == 200
            assert "company_name,domain" in csv_resp.text
    finally:
        app.dependency_overrides.clear()
