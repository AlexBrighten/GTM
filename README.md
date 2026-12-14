<p align="center">
  <img src="media/logo.svg" width="110" alt="TCC GTM Engine Logo" />
</p>

<h1 align="center">TCC GTM Engine</h1>

<p align="center">
  <strong>Chained buying signals, Atlas-style account research, and anti-slop outbound for lean startup teams.</strong><br/>
  Built for <a href="https://www.thecompany.company">The Company Company</a> — turning live hiring intent into citation-grounded founder outreach.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/FastAPI-SQLite%20WAL-009688?logo=fastapi&logoColor=white" alt="FastAPI + SQLite" />
  <img src="https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black" alt="React 19 + Vite" />
  <img src="https://img.shields.io/badge/Gemini-4%20Hydrogen%20Free-4285F4?logo=googlegemini&logoColor=white" alt="Gemini 4 Hydrogen" />
  <img src="https://img.shields.io/badge/Tests-13%20Passing-10B981" alt="13 Tests Passing" />
</p>

---

## Why TCC GTM Engine?

Generic cold emails hit a brick wall when a product has **no free plan**:

```text
Cold prospect lands on thecompany.company -> sees $40–$200/mo paid checkout -> bounces
```

For a lean technical founder like **Julius Lipp** at **The Company Company** (`thecompany.company`, YC Fall 2026), spraying generic templates wastes time and burns high-fit founder attention. **TCC GTM Engine chains three automated workflows into one Command Center** so every single message starts with a live operational bottleneck and verified stack proof:

1. **Catch startups right as they try to hire** Ops Coordinators, SDRs, or Junior Engineers (`yc-oss`, Hacker News, Ashby, Greenhouse, Lever).
2. **Run Atlas-style account intelligence** across their live site, DNS MX/TXT records, GitHub velocity, and founder profiles.
3. **Draft & QA-audit personalized outreach** showing how 24/7 autonomous agents in Linux sandboxes replace or defer that hire for `$40–$200/mo` (with a 7-day Pro trial).

---

## ✨ What's Inside (3 Chained Workflows)

```mermaid
flowchart LR
    S1["1. Buying Signal Engine\nYC • HN • Ashby • Greenhouse • Lever"] -->|"ICP Score 0-100"| S2["2. Atlas Research Agent\nWeb • DNS • GitHub • Founders"]
    S2 -->|"AccountDossier + Citations"| S3["3. Outbound & Anti-Slop Critic\n3-Touch Email • DM • QA Audit"]
    S3 -->|"Human Review"| EXP["Approved CSV Export"]
```

---

## 🚀 Features

### 📡 1. Buying Signal Engine (`signals.py`)

Continuously discovers early-stage startups scaling headcount without requiring paid enrichment seats:

- **Zero-Auth Live Ingestion:** Pulls daily-synced YC startups (`yc-oss` `hiring.json` & batch JSONs), Hacker News `"Ask HN: Who is hiring?"` comments (Official Firebase API), and live career boards.
- **Public ATS Auto-Discovery:** Detects and fetches open jobs directly from **Ashby**, **Greenhouse**, and **Lever** public JSON endpoints.
- **Balanced Multi-Source Sampling:** Combines YC cohorts and HN hiring threads cleanly when running `All Live Sources`.
- **Deterministic ICP Scorer (`0–100`):** Itemizes every point so you always know *why* an account ranked high:

| Signal Bucket | Weight | Target Roles & Triggers |
| :--- | :---: | :--- |
| **`OPS_REVOPS_EA`** | `+30` | Operations Coordinator, Business Ops, RevOps, Chief of Staff, EA, Finance/People Ops |
| **`GTM_SDR_GROWTH`** | `+25` | SDR, BDR, Outbound Lead, Growth, Demand Gen, Founding Sales |
| **`ENG_JUNIOR_QA_SUPPORT`** | `+20` | Junior / Full-Stack / Founding Engineer, QA Engineer, Support / Solutions Engineer |
| **`LEAN_BATCH_SIGNAL`** | `+15` | Recent YC cohorts (`2025–2027`) or Early/Seed stage teams (`2–25` people `+25`) |
| **Multi-Role & Live ATS** | `+15` | `+10` for `>= 2` agent-replaceable openings + `+5` for verified live ATS board |

---

### 🔍 2. Atlas-Style AI Research Agent (`research.py`)

Mirrors The Company Company's **Atlas ("Account research")** agent to build a citation-backed `AccountDossier`:

- **Polite Async Site Crawler:** Inspects the homepage plus up to 4 high-signal internal pages (`/about`, `/team`, `/careers`, `/pricing`, `/changelog`, `/blog`), feeding newly discovered ATS boards back into Stage 1.
- **Pricing Posture Detector:** Classifies `paid_only`, `freemium`, `demo_only`, or `unknown` with negation awareness (`"no free plan"` / `"no free tier"`).
- **18 Web & SaaS Fingerprints + DNS Inspector:**

| Layer | Detected Signals |
| :--- | :--- |
| **Frontend & Infra** | Next.js, React, Vite, Tailwind CSS, Vercel, Cloudflare, Sentry |
| **Auth, Billing & Data** | Clerk, Auth0, Supabase, Stripe, PostHog, Segment, Mixpanel, Plausible |
| **GTM & Support** | HubSpot, Intercom, Crisp |
| **DNS Email MX** | Google Workspace, Microsoft 365, Proton Mail, Fastmail |
| **DNS TXT Verification** | Stripe, HubSpot, Atlassian / Jira, Notion, Slack, PostHog, Resend, Zendesk |

- **GitHub Velocity & Contributor Mining:** Resolves company GitHub orgs, primary languages, top active repos (stars, open issues, latest push), and top human contributors (filtering out `[bot]` accounts).
- **Decision-Maker Extraction:** Combines JSON-LD `Person` schemas, `/about` & `/team` leadership text, and GitHub maintainers with confidence labels (`high`, `medium`, `candidate`).

---

### ✍️ 3. Personalised Outbound & Anti-Slop Critic (`outbound.py` + `critic.py`)

Generates crisp, plain-text sequences backed by stored citations—and gates every draft with an automated **0–100 Critic**:

- **Dual Voice Modes:**
  - **`Founder Outbound` *(default)*:** Written peer-to-peer from **Julius Lipp** directly to the target startup's founder/leader.
  - **`Demo Pitch Mode`:** Proof-of-work outreach from a GTM Engineer to **Julius Lipp** demonstrating the live pipeline on target accounts.
- **4-Part Sequence:** `Touch 1 (Day 0 Email)`, `Touch 2 (Day 3 Stack Blueprint)`, `Touch 3 (Day 6 Bump)`, plus an `X / LinkedIn DM`.
- **100-Point Anti-Slop QA Gate:**
  - **Brevity (`25 pts`):** Enforces `35–110` word cold-email discipline on Touch 1.
  - **Cliché Guard (`25 pts`):** Rejects AI slop (*"hope this finds you"*, *"delve"*, *"supercharge"*, *"game-changer"*, *"revolutionize"*, *"synergy"*).
  - **Entity Grounding (`35 pts`):** Cross-checks cited tools, repos, and `evidence_refs` against stored `AccountDossier` & `BuyingSignal` JSON to catch hallucinations.
  - **Paywall Alignment (`15 pts`):** Requires a low-friction CTA question and blocks false `"free plan"` promises.
  - **Auto-Revision:** Under a live LLM, drafts scoring `< 80` get 1 automatic rewrite with exact failure feedback.

---

### 🎴 4. Command Center UI (`frontend/`)

Built in **React 19 + TypeScript + Tailwind CSS** in a pure-black **Vercel Dashboard (Geist)** aesthetic with a sticky breadcrumb header, underline sub-navigation tabs, hairline-divided analytics strip, and monochrome action controls:

```text
+----------------------------------------------------------------------------------+
| ▲ / thecompany.company / gtm-engine [YC F26]   [● gemini] [● Dry-Run] [API ↗]    |
| Overview [ ]   Buying Signals [5]   Atlas Dossiers [3]   Outbound Studio [3]     |
+----------------------------------------------------------------------------------+
| Overview                                          [Test LLM Key] [Review Drafts↗]|
| +--------------+ +--------------+ +--------------+ +--------------+ +----------+ |
| | Discovered   | | Buying       | | Atlas        | | Outbound     | | Mean QA  | |
| | Accounts     | | Signals      | | Dossiers     | | Sequences    | | Score    | |
| +--------------+ +--------------+ +--------------+ +--------------+ +----------+ |
| +-----------------------------------+ +----------------------------------------+ |
| | Deploy Pipeline Run       1 -> 2 -> 3| | Build & Execution Logs         ● Ready | |
| | Signal Source / YC Batch / Limit  | | [1.Buying] | [2.Atlas] | [3.Outbound]  | |
| | Voice: [Founder] [Demo Pitch]     | | 1  02:10:01 Launching chained run...   | |
| | [    ▶ Run Chained Pipeline     ] | | 2  02:10:15 Drafted sequence (QA 100)  | |
| +-----------------------------------+ +----------------------------------------+ |
+----------------------------------------------------------------------------------+
```

| View | Key Capabilities |
| :--- | :--- |
| **📊 Overview & Runner** | One-click **Test LLM** key check, 5 clickable funnel KPI cards, pipeline launcher (`All Live`, `YC`, `HN`, `Demo`), real-time **SSE** log console, and run history table |
| **📡 Buying Signals** | Filter by source, category, and ICP score; **Add Custom Target** inline importer; itemized ICP breakdown drawer; **Run Atlas Research & Draft** per account |
| **🧠 Atlas Dossiers** | Researched account rail, **Recommended TCC Tier** (`$40` / `$100` / `$200/mo`), Tech Stack + DNS MX card, GitHub repo pulse, Decision-Maker cards, and Pain Points vs TCC Workflow Fit |
| **✉️ Outbound Studio** | Split-pane **Anti-Slop QA Audit** + **Verified Evidence Citations** alongside a 4-tab editable composer (`Touch 1–3` + `DM`), live QA re-scoring on **Save**, **Approve / Reject**, and CSV export |

**Badge Legend:** `ScorePill` (`>=80` emerald · `60–79` indigo · `<60` amber) · `StatusBadge` (`approved`/`completed` emerald · `drafted`/`researched` indigo/cyan · `draft` amber · `rejected`/`failed` rose).

---

## 🤖 Gemini Free Tier Ready (Zero Paid APIs Needed)

Every data source in this pipeline is free/public, and `LLMClient` is tuned specifically for a **Google AI Studio Free Tier key** (`https://aistudio.google.com/apikey`):

- **Gemini 4 Hydrogen First:** Automatically probes free-tier models in order:  
  `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.1-flash-lite` → `gemini-flash-latest`
- **Built-In RPM Pacing & `429` Recovery:** Spaces requests (`GEMINI_MIN_INTERVAL_SECONDS=4.0`, ≈ 15 RPM max) with `Retry-After` backoff and automatic fallback on `429`/`404`.
- **Zero-Key Heuristic Fallback:** If no API key is configured (`LLM_PROVIDER=auto`), runs deterministically in `mock` heuristic mode so you can still crawl live data, build dossiers, and test the UI.

---

## 📦 Installation & Quick Start

### Prerequisites
- **Python 3.12** via [`uv`](https://docs.astral.sh/uv/)
- **Node.js 20+** and **npm**

### 1. Configure Environment (Optional for Live LLM)
Copy `.env.example` to `.env` (loaded from either root `GTM/.env` or `backend/.env`):
```ini
LLM_PROVIDER=auto
LLM_MODEL=gemini-4-hydrogen
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MIN_INTERVAL_SECONDS=4.0
```

### 2. Install & Build
```powershell
# Backend dependencies
cd backend
uv sync --python 3.12

# Frontend dependencies & production bundle
cd ..\frontend
npm install
npm run build
```

### 3. Run the Command Center

**Single-Server Mode (Recommended — serves API + built UI on port `8000`):**
```powershell
cd backend
uv run python -m uvicorn app.main:app --reload --port 8000
```
Open **`http://127.0.0.1:8000`** (interactive OpenAPI docs at **`/docs`**).

**Two-Terminal Dev Mode (Hot-Reload Vite UI):**
- Terminal 1 (`backend/`): `uv run python -m uvicorn app.main:app --reload --port 8000`
- Terminal 2 (`frontend/`): `npm run dev` → open **`http://localhost:5173`**

---

## ⚙️ Settings & Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `auto` | `auto`, `gemini`, `openai`, `anthropic`, `ollama`, or `mock` |
| `LLM_MODEL` | *(empty)* | Optional override (defaults to `gemini-4-hydrogen` chain on Gemini) |
| `GEMINI_API_KEY` | *(empty)* | Google AI Studio Free Tier key |
| `GEMINI_MIN_INTERVAL_SECONDS` | `4.0` | Minimum delay between Gemini requests to stay within free-tier RPM |
| `OPENAI_API_KEY` | *(empty)* | Optional OpenAI JSON mode key (`gpt-4o-mini`) |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional Anthropic JSON mode key (`claude-3-5-sonnet-latest`) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama endpoint (`llama3.1`) |
| `GITHUB_TOKEN` | *(empty)* | Optional PAT raising GitHub REST API limit (`60/hr` → `5,000/hr`) |
| `DRY_RUN` | `true` | Safety lock keeping outbound strictly in review/CSV export mode |
| `DATABASE_URL` | `sqlite:///./gtm_engine.db` | SQLite WAL database path |

---

## 🔌 API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/overview` | Funnel metrics, active LLM provider, `dry_run`, latest run |
| `POST` | `/api/llm/test` | Live JSON ping check for your configured LLM key |
| `POST` / `GET` | `/api/runs` | Launch a chained `1 → 2 → 3` run or list run history |
| `GET` | `/api/runs/{run_id}/events` | Server-Sent Events (SSE) live stage & log stream |
| `GET` | `/api/signals` | Query discovered companies, signals, and ICP score breakdowns |
| `POST` | `/api/companies/import` | Seed custom target domains |
| `POST` | `/api/companies/{company_id}/research` | Trigger Stage 2 research + Stage 3 outbound for one company |
| `GET` | `/api/accounts` & `/api/accounts/{id}` | List researched accounts or fetch full Atlas dossier |
| `GET` | `/api/outbound` | List drafted sequences with QA breakdowns & evidence refs |
| `POST` | `/api/outbound/{company_id}/generate` | Regenerate sequence (`founder` or `demo_pitch` mode) |
| `PATCH` | `/api/outbound/{seq_id}` | Edit copy (auto-recalculates QA score) or approve/reject |
| `GET` | `/api/outbound/export` | Export `tcc_outbound_sequences.csv` (`?status=approved` or `all`) |

---

## 🧪 Testing

```powershell
# Backend unit & API integration tests (13 tests)
cd backend
uv run python -m pytest -v

# Frontend TypeScript check & Vite bundle
cd frontend
npm run build
```

---

## 🏗️ Architecture

```text
GTM/
├── .env.example                    # Environment template (Gemini 4 + optional keys)
├── .gitignore
├── README.md
├── media/
│   └── logo.svg                    # Project emblem
├── backend/
│   ├── pyproject.toml              # Python 3.12 deps (SQLAlchemy 2.0 pinned)
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, static frontend mount
│   │   ├── config.py               # Dual-path .env settings & provider resolution
│   │   ├── db.py                   # SQLite WAL engine & session dependency
│   │   ├── models.py               # SQLModel tables & Pydantic API schemas
│   │   ├── pipeline/
│   │   │   ├── orchestrator.py     # Chained 1 -> 2 -> 3 runner + SSE event bus
│   │   │   ├── signals.py          # Workflow 1: YC, HN, Ashby/Greenhouse/Lever, ICP scorer
│   │   │   ├── research.py         # Workflow 2: Crawler, DNS/tech fingerprinter, GitHub, DMs
│   │   │   ├── outbound.py         # Workflow 3: Grounded sequence writer
│   │   │   └── critic.py           # Anti-slop, brevity & entity-grounding critic
│   │   ├── routers/
│   │   │   ├── runs.py             # Overview, pipeline runs, SSE stream, /api/llm/test
│   │   │   ├── signals.py          # Buying signals feed, seed import, single research
│   │   │   ├── accounts.py         # Atlas account dossiers & decision-makers
│   │   │   └── outbound.py         # Sequence review, edits, approval, CSV export
│   │   └── services/
│   │       ├── http_client.py      # Throttled AsyncClient & canonical domain parser
│   │       └── llm.py              # Gemini 4 free-tier pacer/fallback + multi-LLM adapter
│   └── tests/
│       ├── test_signals.py
│       ├── test_research.py
│       ├── test_critic.py
│       └── test_llm.py
└── frontend/
    ├── package.json                # React 19, Vite 6 (@rollup/wasm-node), Tailwind v3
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

---

## 🖥️ Platform & Windows App Control Compatibility

| Component | Compatibility Measure | Why |
| :--- | :--- | :--- |
| **Backend CLI** | `uv run python -m uvicorn ...` / `pytest` | Invokes signed `python.exe` directly instead of unsigned `.venv\Scripts\*.exe` launchers |
| **ORM / SQLite** | `sqlalchemy>=2.0.36,<2.1` | Avoids unsigned Cython `.pyd` extensions blocked by Windows Smart App Control |
| **Frontend Build** | `@rollup/wasm-node@4.71.0` + Tailwind v3 | Pure JS/WASM bundling without unsigned `.node` native addons |

---

<p align="center">
  Built for lean, signal-driven startup GTM.
</p>
