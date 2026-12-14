# The Company Company — Chained GTM Engine & Command Center

An end-to-end 3-workflow Go-To-Market (GTM) intelligence and outbound automation system built for **Julius Lipp** and **[The Company Company](https://www.thecompany.company)** (YC Fall 2026).

Instead of sending generic cold emails that bounce off `thecompany.company`'s paid checkout wall (`$40` / `$100` / `$200` monthly plans, no free plan, eligible 7-day Pro trial with $20 usage), this pipeline chains **live hiring signal detection → Atlas-style account research → evidence-grounded, anti-slop outbound drafting** inside a FastAPI + SQLite backend and a React + Vite Command Center UI.

---

## Architecture Overview

```mermaid
flowchart LR
    subgraph W1["1. Buying Signal Engine"]
        YC["YC Directory (yc-oss JSON)"] --> Norm["Normalizer & Deduplicator"]
        HN["HN Who Is Hiring (Firebase API)"] --> Norm
        ATS["Public ATS (Ashby / Greenhouse / Lever)"] --> Norm
        Seed["Manual / JSON Target Import"] --> Norm
        Norm --> Score["ICP Scorer (0–100)"]
    end

    subgraph W2["2. AI Research Agent (Atlas-Style)"]
        Score --> Crawl["Async Web & Careers Crawler"]
        Score --> DNS["DNS MX & TXT Fingerprinter"]
        Score --> GH["GitHub Org & Contributor Analyzer"]
        Crawl --> Synth["Structured Dossier Synthesizer"]
        DNS --> Synth
        GH --> Synth
    end

    subgraph W3["3. Personalised Outbound & Critic QA"]
        Synth --> Writer["3-Touch + Social DM Generator"]
        Writer --> Critic["Anti-Slop & Grounding Critic (0–100)"]
        Critic -->|"QA < 80 (live LLM)"| Writer
        Critic -->|"Saved to Queue"| Review["Human Approval & CSV Export"]
    end

    DB[("SQLite (WAL Mode)")]
    Score <--> DB
    Synth <--> DB
    Review <--> DB
    UI["React + Vite Command Center"] <-->|"REST + SSE Stream"| DB
```

---

## Core Workflows

### 1. Buying Signal Engine (`backend/app/pipeline/signals.py`)
Identifies lean startups actively scaling headcount in functions where autonomous agents can defer or replace hires:
- **Live Data Sources (Zero-Auth by Default):**
  - **YC Directory (`yc-oss`):** Pulls from `https://yc-oss.github.io/api/companies/hiring.json` and `batches/{batch}.json`, prioritizing recent cohorts and lean teams (`team_size <= 40`).
  - **Hacker News `"Who is hiring?"`:** Queries the official HN Firebase API (`whoishiring/submitted.json` → latest thread comments) and parses company URLs, team size mentions, YC tags, and role requirements.
  - **Public ATS Job Boards:** Automatically probes discovered career links against **Ashby** (`api.ashbyhq.com`), **Greenhouse** (`boards-api.greenhouse.io`), and **Lever** (`api.lever.co`) JSON endpoints.
  - **Balanced Multi-Source Sampling:** When `source="all"`, balances results across YC and HN sources.
- **Deterministic ICP Scoring (`0–100`):**
  - `OPS_REVOPS_EA` (`+30`): Operations Coordinator, RevOps, Business Ops, Chief of Staff, EA.
  - `GTM_SDR_GROWTH` (`+25`): SDR, BDR, Outbound, Growth, Founding Sales.
  - `ENG_JUNIOR_QA_SUPPORT` (`+20`): Junior/Full-Stack/Founding Engineer, QA, Support/Solutions Engineer.
  - `LEAN_BATCH_SIGNAL` (`+15`): Recent YC batches (`2025–2027`) or Early/Seed stage teams.
  - Team size sweet spot (`2–15` `+25`, `16–30` `+18`, `>100` `-25`), multi-role urgency (`+10`), and verified ATS board (`+5`).

### 2. AI Account & Decision-Maker Research Agent (`backend/app/pipeline/research.py`)
Mirrors The Company Company's **Atlas ("Account research")** agent by constructing a citation-backed `AccountDossier`:
- **Async Website & Subpage Crawler:** Respects per-domain throttling and `12s` timeouts across the homepage plus up to 4 internal pages (`/about`, `/team`, `/careers`, `/pricing`, `/changelog`, `/blog`). Automatically extracts embedded ATS links and feeds newly discovered job postings back into `BuyingSignal`.
- **Tech Stack & Pricing Posture Fingerprinter:** Detects frameworks, auth, analytics, billing, and hosting (`Next.js`, `React`, `Vite`, `Tailwind CSS`, `Vercel`, `Cloudflare`, `Stripe`, `PostHog`, `Segment`, `Clerk`, `Supabase`, `HubSpot`, `Intercom`, `Sentry`, etc.) and classifies pricing (`paid_only`, `freemium`, `demo_only`, `unknown`) with explicit negation handling (`"no free plan"` / `"no free tier"`).
- **DNS MX & TXT Inspector (`dnspython`):** Identifies `Google Workspace` vs `Microsoft 365` vs `Proton`/`Fastmail` and SaaS domain verification TXT records (`Stripe`, `HubSpot`, `Atlassian`, `Notion`, `Slack`, `PostHog`, `Resend`, `Zendesk`).
- **GitHub Org & Maintainer Analyzer (`api.github.com`):** Discovers company GitHub orgs, public repo counts, primary languages, top active repos (stars, open issues, latest push timestamp), and top human contributors (excluding `[bot]` accounts).
- **Decision-Maker Extraction:** Combines JSON-LD `Person`/`founder` metadata, `/about` & `/team` leadership lines, and GitHub maintainers with confidence tags (`high`, `medium`, `candidate`).
- **Workflow Mapping:** Synthesizes observed pain points and recommends TCC workflows + monthly tier (`$40/mo`, `$100/mo`, or `$200/mo`) using either a live LLM or a deterministic grounded heuristic synthesizer.

### 3. Personalised Outbound & Anti-Slop Critic (`backend/app/pipeline/outbound.py`, `critic.py`)
Turns research dossiers into concise, non-generic outreach sequences:
- **Two Voice Modes:**
  - `founder` *(default)*: Founder-to-founder outbound written from Julius Lipp to the prospect's decision-maker.
  - `demo_pitch`: Proof-of-work mode written from a GTM Engineer to Julius Lipp demonstrating the pipeline against a live target account.
- **Multi-Touch Sequence:** Touch 1 (`Day 0` cold email), Touch 2 (`Day 3` stack-specific workflow blueprint), Touch 3 (`Day 6` short bump), and an `X / LinkedIn DM`.
- **Anti-Slop & Grounding Critic (`0–100`):**
  - **Brevity (`25 pts`):** Targets `35–110` words for Touch 1.
  - **Cliché Guard (`25 pts`):** Penalizes AI/sales fluff (`"hope this finds you"`, `"delve"`, `"supercharge"`, `"game-changer"`, `"revolutionize"`, `"synergy"`, `"touching base"`, etc.).
  - **Entity Grounding (`35 pts`):** Verifies the company, signal, detected tech/repos, and every `evidence_refs` item exist in the persisted `AccountDossier` / `BuyingSignal` records (catches hallucinations).
  - **Paywall Alignment (`15 pts`):** Requires a clear question CTA and rejects false `"free plan"` claims.
  - Under a live LLM, drafts scoring `< 80` undergo 1 automatic revision pass with exact failure feedback.
- **Human-in-the-Loop Queue:** Drafts stay safe (`DRY_RUN=true`) for inline editing (which re-runs the Critic automatically on save), approval/rejection, and CSV export (`tcc_outbound_sequences.csv`).

---

## Dashboard Views (`frontend/`)

Built with React 19, TypeScript, Tailwind CSS v3, and Lucide icons:
1. **Overview & Runner:** Launch chained `1 → 2 → 3` runs (`All Live`, `YC Directory`, `HN Who's Hiring`, or `Instant Demo`), set batch filters and voice mode, and watch real-time **SSE** logs alongside funnel KPIs.
2. **Buying Signals:** Search and filter discovered startups by source, signal category, and ICP score; inspect itemized score breakdowns and raw hiring snippets; trigger on-demand Atlas research or import custom domains.
3. **Atlas Dossiers:** Split-pane account intelligence view showing detected tech stack & DNS posture, GitHub velocity and top repos, decision-maker contacts, observed pain points, and recommended TCC workflow matches.
4. **Outbound Studio:** Side-by-side grounding citations + Anti-Slop QA audit breakdown alongside an editable 4-tab sequence composer (`Touch 1`, `Touch 2`, `Touch 3`, `X / LinkedIn DM`), voice switcher, approve/reject controls, and CSV export.

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/overview` | Funnel KPIs, active LLM provider, dry-run flag, latest run |
| `GET` | `/api/runs` | List recent pipeline runs |
| `POST` | `/api/runs` | Start an async chained `1 → 2 → 3` pipeline run |
| `GET` | `/api/runs/{run_id}/events` | Server-Sent Events (SSE) stream of live pipeline progress |
| `GET` | `/api/signals` | Filterable list of companies with signals & ICP breakdowns |
| `POST` | `/api/companies/import` | Seed custom companies by name and website URL |
| `POST` | `/api/companies/{company_id}/research` | Run Stage 2 research (and optional Stage 3 outbound) for one company |
| `GET` | `/api/accounts` | List researched companies with dossier summaries |
| `GET` | `/api/accounts/{company_id}` | Full Atlas dossier, signals, decision-makers, and sequences |
| `GET` | `/api/outbound` | List outbound sequences with QA scores and grounding refs |
| `POST` | `/api/outbound/{company_id}/generate` | Regenerate sequence for a company (`founder` or `demo_pitch`) |
| `PATCH` | `/api/outbound/{seq_id}` | Save edits (re-evaluates QA score) or update `approval_status` |
| `GET` | `/api/outbound/export` | Download sequences as CSV (`?status=approved` or `?status=all`) |

---

## Environment Configuration (`.env`)

Copy `.env.example` to `.env` if you want to enable a live LLM or raise API rate limits. **No keys are required to run**—when `LLM_PROVIDER=auto` finds no API keys, the system automatically runs in zero-cost `mock` (grounded heuristic) mode.

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `auto` | `auto`, `gemini`, `openai`, `anthropic`, `ollama`, or `mock` |
| `LLM_MODEL` | *(empty)* | Optional model override (defaults: `gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-sonnet-latest`, `llama3.1`) |
| `GEMINI_API_KEY` | *(empty)* | Enables Google Gemini REST JSON generation |
| `OPENAI_API_KEY` | *(empty)* | Enables OpenAI REST JSON generation |
| `ANTHROPIC_API_KEY` | *(empty)* | Enables Anthropic REST JSON generation |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama endpoint |
| `GITHUB_TOKEN` | *(empty)* | Raises GitHub REST API rate limit from `60/hr` to `5,000/hr` |
| `DRY_RUN` | `true` | Keeps outbound strictly in review/export mode |
| `DATABASE_URL` | `sqlite:///./gtm_engine.db` | SQLite database location |

---

## Quick Start

### Prerequisites
- Python `3.12` (managed with [`uv`](https://docs.astral.sh/uv/))
- Node.js `20+` and `npm`

### 1. Backend Setup
```powershell
cd backend
uv sync --python 3.12
```

### 2. Frontend Setup & Production Build
```powershell
cd frontend
npm install
npm run build
```

### 3. Run the Application

**Single-Server Mode (FastAPI serving API + built `frontend/dist`):**
```powershell
cd backend
uv run python -m uvicorn app.main:app --reload --port 8000
```
Open **`http://127.0.0.1:8000`** in your browser (Swagger API docs at `/docs`).

**Two-Terminal Development Mode (Hot-Reload Vite UI):**
- Terminal 1 (`backend/`): `uv run python -m uvicorn app.main:app --reload --port 8000`
- Terminal 2 (`frontend/`): `npm run dev` → open **`http://localhost:5173`**

> **Windows Smart App Control Notes:**
> - Backend commands use `uv run python -m uvicorn` / `uv run python -m pytest` (invoking signed `python.exe` directly instead of unsigned `.venv\Scripts\*.exe` shims) and pin `sqlalchemy>=2.0.36,<2.1` to avoid unsigned Cython `.pyd` blocks.
> - Frontend `package.json` maps `"rollup": "npm:@rollup/wasm-node@4.71.0"` and uses pure-JS Tailwind CSS v3 so `vite build` runs without unsigned native `.node` addons.

---

## Testing

Run the backend unit and API integration test suite:
```powershell
cd backend
uv run python -m pytest -v
```

Run TypeScript typechecking and production frontend bundling:
```powershell
cd frontend
npm run build
```

---

## Project Structure

```text
GTM/
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, static frontend mount
│   │   ├── config.py               # Pydantic settings & LLM provider resolution
│   │   ├── db.py                   # SQLite WAL engine & session dependency
│   │   ├── models.py               # SQLModel tables & API schemas
│   │   ├── pipeline/
│   │   │   ├── orchestrator.py     # Chained 1 -> 2 -> 3 runner + SSE event bus + demo seed
│   │   │   ├── signals.py          # Workflow 1: YC, HN, Ashby/Greenhouse/Lever, ICP scorer
│   │   │   ├── research.py         # Workflow 2: Crawler, DNS/tech fingerprinter, GitHub, DMs
│   │   │   ├── outbound.py         # Workflow 3: Grounded sequence generator
│   │   │   └── critic.py           # Anti-slop, brevity & grounding evaluator
│   │   ├── routers/
│   │   │   ├── runs.py             # Overview KPIs, pipeline runs, SSE stream
│   │   │   ├── signals.py          # Buying signals feed, CSV/JSON seed import, on-demand research
│   │   │   ├── accounts.py         # Atlas dossiers & decision-makers
│   │   │   └── outbound.py         # Outbound sequence review, edits, approval, CSV export
│   │   └── services/
│   │       ├── http_client.py      # Polite throttled AsyncClient & domain normalizer
│   │       └── llm.py              # Gemini / OpenAI / Anthropic / Ollama / Mock JSON adapter
│   └── tests/
│       ├── test_signals.py
│       ├── test_research.py
│       └── test_critic.py
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── api/client.ts
        ├── components/Badges.tsx
        └── pages/
            ├── OverviewPage.tsx
            ├── SignalsPage.tsx
            ├── AccountsPage.tsx
            └── OutboundPage.tsx
```
