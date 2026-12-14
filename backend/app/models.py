from datetime import datetime, timezone
from typing import Any, Optional
from pydantic import BaseModel
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PipelineRun(SQLModel, table=True):
    """Tracks chained or single-stage pipeline execution runs."""

    id: Optional[int] = Field(default=None, primary_key=True)
    source: str = "all"
    batch_filter: Optional[str] = None
    limit_accounts: int = 10
    sender_mode: str = "founder"
    status: str = "running"
    current_stage: str = "signals"
    stats_json: str = "{}"
    error_message: Optional[str] = None
    started_at: datetime = Field(default_factory=utcnow)
    finished_at: Optional[datetime] = None


class Company(SQLModel, table=True):
    """Canonical target startup account keyed by domain."""

    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    domain: str = Field(index=True, unique=True)
    website_url: str
    yc_batch: Optional[str] = None
    yc_url: Optional[str] = None
    one_liner: Optional[str] = None
    industries_json: str = "[]"
    team_size: Optional[int] = None
    stage: Optional[str] = None
    icp_score: int = 0
    score_reasons_json: str = "[]"
    status: str = "discovered"
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class BuyingSignal(SQLModel, table=True):
    """Individual hiring, batch, or intent signal attached to a Company."""

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", index=True)
    source: str
    category: str
    title: str
    evidence_url: Optional[str] = None
    raw_snippet: str = ""
    weight: int = 0
    detected_at: datetime = Field(default_factory=utcnow)


class AccountDossier(SQLModel, table=True):
    """Atlas-style researched account profile with stack, GitHub, and workflow fit."""

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", unique=True, index=True)
    summary: str
    pricing_model: str = "unknown"
    tech_stack_json: str = "[]"
    dns_info_json: str = "{}"
    github_metrics_json: str = "{}"
    pain_points_json: str = "[]"
    tcc_workflow_matches_json: str = "[]"
    recommended_tier: str = "$100/mo"
    citations_json: str = "[]"
    llm_mode: str = "heuristic"
    researched_at: datetime = Field(default_factory=utcnow)


class DecisionMaker(SQLModel, table=True):
    """Discovered founder or operational leader at a target company."""

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", index=True)
    full_name: str
    role: str
    source: str
    github_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    x_url: Optional[str] = None
    email_candidate: Optional[str] = None
    confidence: str = "medium"


class OutboundSequence(SQLModel, table=True):
    """Multi-touch personalized outbound sequence with anti-slop QA score."""

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="company.id", index=True)
    decision_maker_id: Optional[int] = Field(default=None, foreign_key="decisionmaker.id")
    sender_mode: str = "founder"
    subject_1: str
    body_1: str
    body_2: str
    body_3: str
    social_dm: str
    evidence_refs_json: str = "[]"
    qa_score: int = 0
    qa_breakdown_json: str = "{}"
    approval_status: str = "draft"
    llm_mode: str = "heuristic"
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


# --- Pydantic API request/response schemas ---


class RunCreateRequest(BaseModel):
    source: str = "all"  # yc | hn | all | demo
    batch_filter: Optional[str] = None
    limit_accounts: int = 8
    min_icp_score: int = 45
    sender_mode: str = "founder"
    use_demo_fallback: bool = True


class CompanySeedItem(BaseModel):
    name: str
    website_url: str
    note: str = "Manual target import"
    team_size: Optional[int] = None
    yc_batch: Optional[str] = None


class OutboundUpdateRequest(BaseModel):
    subject_1: Optional[str] = None
    body_1: Optional[str] = None
    body_2: Optional[str] = None
    body_3: Optional[str] = None
    social_dm: Optional[str] = None
    approval_status: Optional[str] = None


class OverviewMetrics(BaseModel):
    total_companies: int
    high_fit_companies: int
    total_signals: int
    researched_accounts: int
    total_drafts: int
    approved_drafts: int
    avg_qa_score: float
    active_llm_provider: str
    dry_run: bool
    latest_run: Optional[dict[str, Any]] = None
