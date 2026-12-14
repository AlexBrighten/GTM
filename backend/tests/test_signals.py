from sqlmodel import Session, SQLModel, create_engine, select

from app.models import BuyingSignal, Company
from app.pipeline.signals import (
    CandidateAccount,
    RawSignal,
    classify_role_text,
    detect_ats_provider,
    parse_hn_hiring_comment,
    score_candidate,
    upsert_candidate_to_db,
)


def test_classify_role_text():
    assert classify_role_text("Operations Coordinator")[0] == "OPS_REVOPS_EA"
    assert classify_role_text("Outbound SDR / BDR")[0] == "GTM_SDR_GROWTH"
    assert classify_role_text("Junior Full-Stack Engineer")[0] == "ENG_JUNIOR_QA_SUPPORT"
    assert classify_role_text("Staff Astrophysicist")[0] == "LEAN_BATCH_SIGNAL"


def test_detect_ats_provider():
    assert detect_ats_provider("https://jobs.ashbyhq.com/acme-ai/123") == ("ashby", "acme-ai")
    assert detect_ats_provider("https://boards.greenhouse.io/supaglue") == ("greenhouse", "supaglue")
    assert detect_ats_provider("https://job-boards.greenhouse.io/calcom") == ("greenhouse", "calcom")
    assert detect_ats_provider("https://jobs.lever.co/linear") == ("lever", "linear")
    assert detect_ats_provider("https://example.com/careers") is None


def test_parse_hn_hiring_comment():
    comment = {
        "id": 999999,
        "text": (
            'Acme Ops (YC S25) | Operations Coordinator &amp; Growth SDR | Remote | '
            '<a href="https://acmeops.ai">https://acmeops.ai</a> '
            '<a href="https://jobs.ashbyhq.com/acmeops">Ashby</a><p>'
            "We are a 6 people team building workflow automation."
        ),
    }
    parsed = parse_hn_hiring_comment(comment)
    assert parsed is not None
    assert parsed.domain == "acmeops.ai"
    assert parsed.team_size == 6
    assert parsed.yc_batch == "YC S25"
    assert parsed.ats_urls == ["https://jobs.ashbyhq.com/acmeops"]
    assert parsed.signals[0].category == "OPS_REVOPS_EA"


def test_score_candidate_and_upsert_dedup():
    engine = create_engine("sqlite:///:memory:")
    SQLModel.metadata.create_all(engine)

    acct = CandidateAccount(
        name="Acme Ops",
        domain="acmeops.ai",
        website_url="https://acmeops.ai",
        yc_batch="Fall 2026",
        team_size=7,
        stage="Early",
        ats_urls=["https://jobs.ashbyhq.com/acmeops"],
        signals=[
            RawSignal("ashby", "OPS_REVOPS_EA", "Hiring: Ops Coordinator", "https://jobs.ashbyhq.com/acmeops/1", "Ops", 30),
            RawSignal("ashby", "GTM_SDR_GROWTH", "Hiring: Foundational SDR", "https://jobs.ashbyhq.com/acmeops/2", "SDR", 25),
        ],
    )
    score, reasons = score_candidate(acct)
    assert score >= 90
    assert any("Multiple agent-replaceable roles" in r for r in reasons)

    with Session(engine) as session:
        c1 = upsert_candidate_to_db(session, acct)
        c2 = upsert_candidate_to_db(session, acct)
        assert c1.id == c2.id
        companies = session.exec(select(Company)).all()
        signals = session.exec(select(BuyingSignal)).all()
        assert len(companies) == 1
        assert len(signals) == 2
