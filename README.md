<p align="center">
  <img src="media/logo.svg" width="110" alt="GTM Pitch Engine Logo" />
</p>

<h1 align="center">GTM Pitch Engine</h1>

<p align="center">
  <strong>A reusable buying-signal, account research, and anti-slop outbound workbench for any B2B GTM pitch.</strong><br/>
  Configure your product, value prop, pricing rules, and persona — then turn live hiring intent into citation-grounded outreach.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/FastAPI-SQLite%20WAL-009688?logo=fastapi&logoColor=white" alt="FastAPI + SQLite" />
  <img src="https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black" alt="React 19 + Vite" />
  <img src="https://img.shields.io/badge/Gemini-4%20Hydrogen%20Free-4285F4?logo=googlegemini&logoColor=white" alt="Gemini 4 Hydrogen" />
  <img src="https://img.shields.io/badge/Multi--Pitch-Profiles-10B981" alt="Multi-Pitch Profiles" />
</p>

---

## Why GTM Pitch Engine?

Generic outbound templates fail because they ignore **timing**, **stack context**, and **real buyer friction**:

```text
Generic cold spray -> zero context on open roles or stack -> ignored or rejected
```

**GTM Pitch Engine** is a company-agnostic, multi-profile outbound workstation you can reuse across **any SaaS product, startup launch, or GTM consulting pitch**. Switch or create a **Pitch Profile** in the top header (`Product`, `Value Prop`, `Pricing Rules`, `Sender Persona`, `CTA`), then chain three automated workflows end-to-end:

1. **Detect live buying signals** as startups post Ops, SDR/GTM, or Engineering roles (`yc-oss`, Hacker News, Ashby, Greenhouse, Lever).
2. **Build evidence-backed Account Dossiers** from live websites, DNS MX/TXT records, GitHub activity, and leadership pages.
3. **Draft & QA-audit personalized outreach** aligned to your Pitch Profile's pricing rules and value proposition.

---

## ✨ How the 3 Workflows Chain Together

```mermaid
flowchart LR
    PROF["Pitch Profile\nProduct • Value Prop • Pricing • CTA"] --> S2
    PROF --> S3
    S1["1. Buying Signal Engine\nYC • HN • Ashby • Greenhouse • Lever"] -->|"ICP Score 0-100"| S2["2. AI Account Research Agent\nWeb • DNS • GitHub • Decision-Makers"]
    S2 -->|"AccountDossier + Citations"| S3["3. Outbound & Anti-Slop Critic\n3-Touch Email • DM • QA Audit"]
    S3 -->|"Human Review"| EXP["Approved CSV Export"]
```

---

## 🚀 Features

### 🧩 0. Reusable Pitch Profiles (`profiles.py`)

Run multiple GTM campaigns or client pitches from one dashboard without editing code:

- **Configurable Offer Context:** Store `name`, `product_name`, `product_domain`, `sender_name`, `sender_role`, `value_prop`, `pricing_summary`, `has_free_tier`, and `cta_prompt` (with `{domain}`, `{company}`, `{product}` placeholders).
- **1-Click Profile Switching:** Create, edit, and switch active Pitch Profiles directly from the top breadcrumb bar (`▲ / gtm-engine / <active-profile>`).
- **Dynamic Critic Rules:** Automatically enforces paid-only pricing guardrails when `has_free_tier=false`, or allows free-tier offers when `has_free_tier=true`.

---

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
| **Multi-Role & Live ATS** | `+15` | `+10` for `>= 2` high-intent openings + `+5` for verified live ATS board |

---

### 🔍 2. AI Account Research Agent (`research.py`)

Constructs a citation-backed `AccountDossier` tailored to your active Pitch Profile:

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
  - **`Direct Pitch` *(default)*:** Written peer-to-peer from your Pitch Profile's `sender_name` (`product_name`) to the target decision-maker.
  - **`Audit / Demo Pitch`:** Written as a GTM teardown / proof-of-work brief showing how your solution solves the prospect's signal and stack bottlenecks.
- **4-Part Sequence:** `Touch 1 (Day 0 Email)`, `Touch 2 (Day 3 Stack Blueprint)`, `Touch 3 (Day 6 Bump)`, plus an `X / LinkedIn DM`.
- **100-Point Anti-Slop QA Gate:**
  - **Brevity (`25 pts`):** Enforces `35–110` word cold-email discipline on Touch 1.
  - **Cliché Guard (`25 pts`):** Rejects AI slop (*"hope this finds you"*, *"delve"*, *"supercharge"*, *"game-changer"*, *"revolutionize"*, *"synergy"*).
  - **Entity Grounding (`35 pts`):** Cross-checks cited tools, repos, and `evidence_refs` against stored `AccountDossier` & `BuyingSignal` JSON to catch hallucinations.
  - **CTA & Pricing Alignment (`15 pts`):** Requires a direct question CTA and enforces `PitchProfile.has_free_tier`.
  - **Auto-Revision:** Under a live LLM, drafts scoring `< 80` get 1 automatic rewrite with exact failure feedback.

---

### 🎴 4. Vercel-Style Landing Page & Command Center UI (`frontend/`)

Built in **React 19 + TypeScript + Tailwind CSS** in a pure-black **Vercel Dashboard (Geist)** aesthetic with:
- **Landing Page (`/`):** Hero spotlight, interactive 3-stage pipeline preview (`Buying Signal` / `Account Dossier` / `Outbound & QA`), 3-column workflow bento grid, interactive **Pitch Profiles** preview tabs, and one-click entry to the dashboard (`#/overview`) or **Create Pitch Profile** modal.
- **Command Center Dashboard (`#/overview` – `#/outbound`):** Sticky breadcrumb header, underline sub-navigation tabs, hairline-divided analytics strip, and monochrome action controls:

```text
+----------------------------------------------------------------------------------+
| ▲ / gtm-engine / [● Default Pitch ⚙]          [● gemini] [● Dry-Run] [API ↗]     |
| Overview [ ]   Buying Signals [5]   Account Dossiers [3]   Outbound Studio [3]   |
+----------------------------------------------------------------------------------+
| Overview                             [Configure Pitch] [Test LLM Key] [Drafts ↗] |
| +--------------+ +--------------+ +--------------+ +--------------+ +----------+ |
| | Discovered   | | Buying       | | Account      | | Outbound     | | Mean QA  | |
| | Accounts     | | Signals      | | Dossiers     | | Sequences    | | Score    | |
| +--------------+ +--------------+ +--------------+ +--------------+ +----------+ |
| +-----------------------------------+ +----------------------------------------+ |
| | Deploy Pipeline Run       1 -> 2 -> 3| | Build & Execution Logs         ● Ready | |
| | Signal Source / YC Batch / Limit  | | [1.Buying] | [2.Research] | [3.Outbound] |
| | Voice: [Direct Pitch] [Audit/Demo]| | 1  02:10:01 Launching chained run...   | |
| | [    ▶ Run Chained Pipeline     ] | | 2  02:10:15 Drafted sequence (QA 100)  | |
| +-----------------------------------+ +----------------------------------------+ |
+----------------------------------------------------------------------------------+
```

| View | Key Capabilities |
| :--- | :--- |
| **📊 Overview** | Switch/edit **Pitch Profiles**, run one-click **Test LLM Key**, inspect 5 clickable funnel KPI cards, launch chained runs (`All Live`, `YC`, `HN`, `Demo`), watch **SSE** build logs, and review run history |
| **📡 Buying Signals** | Filter by source, category, and ICP score; **Add Target** inline importer; itemized ICP breakdown drawer; **Run Research & Draft** per account |
| **🧠 Account Dossiers** | Researched account rail, Recommended Tier (`Starter` / `Growth` / `Scale`), Tech Stack + DNS MX card, GitHub repo pulse, Decision-Maker cards, and Pain Points vs Solution Fit |
| **✉️ Outbound Studio** | Split-pane **Anti-Slop QA Audit** + **Verified Evidence Citations** alongside a 4-tab editable composer (`Touch 1–3` + `DM`), live QA re-scoring on **Save**, **Approve / Reject**, and `gtm_outbound_sequences.csv` export |

**Badge Legend:** `ScorePill` (`>=80` emerald · `60–79` Geist blue · `<60` amber) · `StatusBadge` (`Ready`/`approved` emerald dot · `Building`/`drafted` blue dot · `draft` amber dot · `Error`/`rejected` rose dot).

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
| `GET` | `/api/overview` | Funnel metrics, active Pitch Profile, active LLM provider, latest run |
| `GET` / `POST` | `/api/profiles` | List pitch profiles or create a new pitch campaign |
| `PATCH` / `POST` | `/api/profiles/{id}` & `.../activate` | Edit a pitch profile or switch the active campaign |
| `POST` | `/api/llm/test` | Live JSON ping check for your configured LLM key |
| `POST` / `GET` | `/api/runs` | Launch a chained `1 → 2 → 3` run or list run history |
| `GET` | `/api/runs/{run_id}/events` | Server-Sent Events (SSE) live stage & log stream |
| `GET` | `/api/signals` | Query discovered companies, signals, and ICP score breakdowns |
| `POST` | `/api/companies/import` | Seed custom target domains |
| `POST` | `/api/companies/{company_id}/research` | Trigger Stage 2 research + Stage 3 outbound for one company |
| `GET` | `/api/accounts` & `/api/accounts/{id}` | List researched accounts or fetch full Account Dossier |
| `GET` | `/api/outbound` | List drafted sequences with QA breakdowns & evidence refs |
| `POST` | `/api/outbound/{company_id}/generate` | Regenerate sequence (`founder` or `demo_pitch` mode) |
| `PATCH` | `/api/outbound/{seq_id}` | Edit copy (auto-recalculates QA score) or approve/reject |
| `GET` | `/api/outbound/export` | Export `gtm_outbound_sequences.csv` (`?status=approved` or `all`) |

---

## 🧪 Testing

```powershell
# Backend unit & API integration tests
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
│   │   ├── db.py                   # SQLite WAL engine, migrations & default PitchProfile
│   │   ├── models.py               # SQLModel tables (incl. PitchProfile) & Pydantic schemas
│   │   ├── pipeline/
│   │   │   ├── orchestrator.py     # Chained 1 -> 2 -> 3 runner + SSE event bus
│   │   │   ├── signals.py          # Workflow 1: YC, HN, Ashby/Greenhouse/Lever, ICP scorer
│   │   │   ├── research.py         # Workflow 2: Crawler, DNS/tech fingerprinter, GitHub, DMs
│   │   │   ├── outbound.py         # Workflow 3: Profile-aware grounded sequence writer
│   │   │   └── critic.py           # Anti-slop, brevity & entity-grounding critic
│   │   ├── routers/
│   │   │   ├── profiles.py         # Pitch Profile CRUD & activation endpoints
│   │   │   ├── runs.py             # Overview, pipeline runs, SSE stream, /api/llm/test
│   │   │   ├── signals.py          # Buying signals feed, seed import, single research
│   │   │   ├── accounts.py         # Account dossiers & decision-makers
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
        ├── App.tsx                 # Vercel-style top header, breadcrumb & underline tabs
        ├── api/client.ts           # Typed API client
        ├── components/
        │   ├── Badges.tsx          # Geist score pills, status dots & hairline cards
        │   └── ProfileModal.tsx    # Pitch Profile switcher & editor modal
        └── pages/
            ├── LandingPage.tsx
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
  Built for repeatable, signal-driven GTM pitches.
</p>
