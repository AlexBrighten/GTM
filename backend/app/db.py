from collections.abc import Generator
from sqlalchemy import event, text
from sqlmodel import Session, SQLModel, create_engine, select

from app.config import get_settings


def _create_db_engine():
    settings = get_settings()
    connect_args = {}
    if settings.database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    eng = create_engine(settings.database_url, echo=False, connect_args=connect_args)

    if settings.database_url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.close()

    return eng


engine = _create_db_engine()


def ensure_default_profile(session: Session):
    """Ensure at least one active PitchProfile exists in the database."""
    from app.models import PitchProfile

    active = session.exec(select(PitchProfile).where(PitchProfile.is_active == True)).first()  # noqa: E712
    if active is not None:
        return active

    first = session.exec(select(PitchProfile)).first()
    if first is not None:
        first.is_active = True
        session.add(first)
        session.commit()
        session.refresh(first)
        return first

    default_profile = PitchProfile(
        name="B2B SaaS & Automation Pitch",
        slug="b2b-saas-pitch",
        product_name="Your Product",
        product_domain="yourproduct.com",
        sender_name="Alex",
        sender_role="Founder",
        value_prop=(
            "Automate repetitive operational, GTM, and engineering bottlenecks "
            "so lean teams scale output without premature full-time headcount."
        ),
        pricing_summary="Paid plans starting at $99/mo with a guided pilot",
        has_free_tier=False,
        is_active=True,
    )
    session.add(default_profile)
    session.commit()
    session.refresh(default_profile)
    return default_profile


def _migrate_legacy_columns() -> None:
    """Safely migrate legacy local SQLite columns if upgrading an existing DB."""
    if not str(engine.url).startswith("sqlite"):
        return
    with engine.begin() as conn:
        acct_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(accountdossier)")).fetchall()}
        if acct_cols and "workflow_matches_json" not in acct_cols and "tcc_workflow_matches_json" in acct_cols:
            conn.execute(
                text("ALTER TABLE accountdossier RENAME COLUMN tcc_workflow_matches_json TO workflow_matches_json")
            )
        run_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(pipelinerun)")).fetchall()}
        if run_cols and "profile_id" not in run_cols:
            conn.execute(text("ALTER TABLE pipelinerun ADD COLUMN profile_id INTEGER REFERENCES pitchprofile(id)"))
        seq_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(outboundsequence)")).fetchall()}
        if seq_cols and "profile_id" not in seq_cols:
            conn.execute(text("ALTER TABLE outboundsequence ADD COLUMN profile_id INTEGER REFERENCES pitchprofile(id)"))


def init_db() -> None:
    """Create all SQLite tables, migrate legacy columns, and seed a default PitchProfile."""
    import app.models  # noqa: F401

    SQLModel.metadata.create_all(engine)
    _migrate_legacy_columns()
    with Session(engine) as session:
        ensure_default_profile(session)


def get_session() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLModel session."""
    with Session(engine) as session:
        yield session
