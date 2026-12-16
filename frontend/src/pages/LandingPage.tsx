import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Code2,
  Database,
  Layers,
  Radar,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
} from "lucide-react";
import { OverviewMetrics } from "../api/client";

type DashboardTab = "overview" | "signals" | "accounts" | "outbound";

interface LandingPageProps {
  overview: OverviewMetrics | null;
  onEnterDashboard: (tab?: DashboardTab, openProfileModal?: boolean) => void;
}

const PREVIEW_TABS = [
  { id: "signals", label: "01 · Buying Signal", icon: Radar },
  { id: "research", label: "02 · Account Dossier", icon: Sparkles },
  { id: "outbound", label: "03 · Outbound & QA", icon: Send },
] as const;

const SAMPLE_PROFILES = [
  {
    name: "DevTools SaaS",
    product: "TraceFlow",
    pricing: "$79/mo · No free tier",
    hook: "Detects teams hiring QA / Junior Full-Stack Engineers with active TypeScript GitHub repos.",
    cta: "Open to a 3-min CI triage walkthrough for {domain}?",
  },
  {
    name: "RevOps & AI Ops",
    product: "OpsPilot",
    pricing: "$199/mo · 14-day pilot",
    hook: "Flags seed startups hiring Ops Coordinators or SDRs on Ashby & HN Who's Hiring.",
    cta: "Worth showing how {product} automates that ops queue?",
  },
  {
    name: "Outbound Agency",
    product: "SignalStudio",
    pricing: "Custom retainer · Free audit",
    hook: "Builds evidence-backed account teardowns to pitch founders with a live proof-of-work brief.",
    cta: "Want the full signal + stack teardown for {company}?",
  },
];

export function LandingPage({ overview, onEnterDashboard }: LandingPageProps) {
  const [previewTab, setPreviewTab] = useState<"signals" | "research" | "outbound">("signals");
  const [sampleIdx, setSampleIdx] = useState(0);
  const activeSample = SAMPLE_PROFILES[sampleIdx];

  return (
    <div className="min-h-screen bg-black text-[#EDEDED]">
      {/* Sticky Minimal Vercel-Style Marketing Header */}
      <header className="sticky top-0 z-30 border-b border-[#1F1F1F] bg-black/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <a href="#top" className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white">
              <svg width="18" height="16" viewBox="0 0 76 65" fill="currentColor">
                <path d="M37.5274 0L75.0548 65H0L37.5274 0Z" />
              </svg>
              <span>GTM Pitch Engine</span>
            </a>

            <nav className="hidden items-center gap-5 text-xs font-medium text-[#888888] md:flex">
              <a href="#workflows" className="transition hover:text-white">
                Workflows
              </a>
              <a href="#profiles" className="transition hover:text-white">
                Pitch Profiles
              </a>
              <a href="#architecture" className="transition hover:text-white">
                Architecture
              </a>
              <a href="/docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 transition hover:text-white">
                API Docs
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterDashboard("overview", true)}
              className="hidden h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs font-medium text-[#D4D4D4] transition hover:border-[#404040] hover:text-white sm:inline-flex"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Configure Pitch
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard("overview")}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3.5 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Subtle Radial Grid */}
      <section id="top" className="relative overflow-hidden border-b border-[#1F1F1F]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(255,255,255,0.10),transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, #1f1f1f 1px, transparent 1px), linear-gradient(to bottom, #1f1f1f 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 20%, black 30%, transparent 100%)",
          }}
        />

        <div className="relative mx-auto max-w-[1200px] px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#262626] bg-[#0A0A0A] px-3 py-1 font-mono text-[11px] text-[#A1A1A1]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>Multi-Pitch GTM Workbench · Zero-Key &amp; Gemini 4 Ready</span>
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-6xl sm:leading-[1.08]">
              Turn live hiring signals into grounded outbound.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#888888] sm:text-lg">
              Configure a Pitch Profile for any product or client, ingest real startup hiring signals,
              synthesize citation-backed Account Dossiers, and ship anti-slop sequences from one
              local-first dashboard.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnterDashboard("overview")}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-5 text-sm font-medium text-black transition hover:bg-[#E5E5E5]"
              >
                Open Command Center
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onEnterDashboard("overview", true)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-[#262626] bg-[#0A0A0A] px-5 text-sm font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#888888]" />
                Create Pitch Profile
              </button>
            </div>

            {/* Live Local DB Status Bar */}
            {overview ? (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 font-mono text-[11px] text-[#737373]">
                <span>
                  Active Pitch:{" "}
                  <span className="text-[#D4D4D4]">
                    {overview.active_profile?.product_name || "Default"}
                  </span>
                </span>
                <span>·</span>
                <span>
                  Accounts: <span className="text-[#D4D4D4]">{overview.total_companies}</span>
                </span>
                <span>·</span>
                <span>
                  Dossiers: <span className="text-[#D4D4D4]">{overview.researched_accounts}</span>
                </span>
                <span>·</span>
                <span>
                  LLM: <span className="text-emerald-400">{overview.active_llm_provider}</span>
                </span>
              </div>
            ) : null}
          </div>

          {/* Interactive 3-Stage Live Output Preview */}
          <div className="mx-auto mt-14 max-w-4xl overflow-hidden rounded-xl border border-[#262626] bg-[#0A0A0A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F1F1F] bg-[#050505] px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                {PREVIEW_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = previewTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewTab(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "bg-[#1A1A1A] text-white"
                          : "text-[#737373] hover:text-[#D4D4D4]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() =>
                  onEnterDashboard(
                    previewTab === "signals"
                      ? "signals"
                      : previewTab === "research"
                        ? "accounts"
                        : "outbound"
                  )
                }
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#888888] transition hover:text-white"
              >
                Open in App
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>

            <div className="p-5 font-mono text-xs leading-relaxed">
              {previewTab === "signals" ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 rounded-lg border border-[#1F1F1F] bg-black p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-sm font-semibold text-white">Acme Ops</span>
                      <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                        ICP 90
                      </span>
                    </div>
                    <div className="text-[#737373]">acmeops.ai · YC Fall 2026 · 7 people</div>
                    <div className="pt-2 text-[#D4D4D4]">
                      Signal: <span className="text-white">Hiring Operations Coordinator (Ashby)</span>
                    </div>
                  </div>
                  <div className="space-y-1.5 rounded-lg border border-[#1F1F1F] bg-black p-4 text-[11px] text-[#A1A1A1]">
                    <div className="text-[#737373] uppercase tracking-wider">Score Breakdown</div>
                    <div>+25 Lean founding team (7 people)</div>
                    <div>+15 Early-stage / recent batch (Fall 2026)</div>
                    <div>+30 Signal match: OPS_REVOPS_EA</div>
                    <div>+15 Multi-role + verified Ashby ATS board</div>
                  </div>
                </div>
              ) : null}

              {previewTab === "research" ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2.5 rounded-lg border border-[#1F1F1F] bg-black p-4">
                    <div className="text-[#737373] uppercase tracking-wider text-[11px]">
                      Fingerprinted Stack &amp; DNS
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {["Next.js", "Clerk", "PostHog", "Stripe", "Google Workspace"].map((s) => (
                        <span
                          key={s}
                          className="rounded border border-[#262626] bg-[#0A0A0A] px-2 py-0.5 text-[11px] text-[#EDEDED]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="pt-1 text-[#A1A1A1]">
                      GitHub: <span className="text-white">acme-ops/core</span> (TypeScript · active 2d ago)
                    </div>
                  </div>
                  <div className="space-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
                    <div className="text-emerald-400 font-sans text-xs font-semibold">
                      Decision-Maker &amp; Solution Fit
                    </div>
                    <div className="text-[#EDEDED]">Sam Patel · Co-Founder &amp; CTO (about_page)</div>
                    <div className="text-[#A1A1A1]">
                      Pitch Angle: Automate repetitive onboarding &amp; CRM triage across Google Workspace
                      before adding a full-time ops hire.
                    </div>
                  </div>
                </div>
              ) : null}

              {previewTab === "outbound" ? (
                <div className="grid gap-4 md:grid-cols-12">
                  <div className="space-y-2 rounded-lg border border-[#1F1F1F] bg-black p-4 md:col-span-8">
                    <div className="text-[#737373]">
                      Subject: <span className="text-white">Acme Ops / operations coordinator</span>
                    </div>
                    <div className="whitespace-pre-line font-sans text-xs text-[#D4D4D4] leading-6">
                      Hey Sam,{"\n\n"}
                      Saw Acme Ops is hiring an Operations Coordinator (Fall 2026), and noticed you
                      are running on Next.js, Clerk, and PostHog (core on GitHub).{"\n\n"}
                      Before adding full-time headcount, teams use your configured Pitch Profile
                      workflow to automate onboarding queues. Open to a 3-minute walkthrough tailored
                      to acmeops.ai?
                    </div>
                  </div>
                  <div className="space-y-2 rounded-lg border border-[#1F1F1F] bg-black p-4 md:col-span-4 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#A1A1A1]">Anti-Slop QA</span>
                      <span className="text-emerald-400 font-semibold">100 / 100</span>
                    </div>
                    <div className="text-[#D4D4D4]">Touch 1: 68 words (25/25)</div>
                    <div className="text-[#D4D4D4]">Zero clichés (25/25)</div>
                    <div className="text-[#D4D4D4]">Citations verified (35/35)</div>
                    <div className="text-[#D4D4D4]">Pricing &amp; CTA aligned (15/15)</div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Bento Grid: 3 Chained Workflows */}
      <section id="workflows" className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <div className="max-w-2xl">
          <div className="font-mono text-xs uppercase tracking-wider text-[#737373]">
            Chained Automation
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Three workflows. One evidence graph.
          </h2>
          <p className="mt-2 text-sm text-[#888888]">
            Every downstream claim in your outbound copy is traceable to a live hiring signal, DNS
            record, crawled page, or GitHub repository.
          </p>
        </div>

        <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-[#242424] bg-[#1F1F1F] md:grid-cols-3">
          <div className="flex flex-col justify-between bg-[#0A0A0A] p-6">
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#262626] bg-black text-white">
                <Radar className="h-4 w-4" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-white">1. Buying Signal Engine</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#888888]">
                Ingests YC hiring startups, Hacker News &ldquo;Who is hiring?&rdquo; threads, and live
                Ashby, Greenhouse, and Lever boards with deterministic 0–100 ICP scoring.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard("signals")}
              className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-white hover:underline"
            >
              Inspect Signals
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-col justify-between bg-[#0A0A0A] p-6">
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#262626] bg-black text-white">
                <Bot className="h-4 w-4" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-white">2. Account Research Agent</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#888888]">
                Crawls target sites, detects 18 frameworks and SaaS tools, inspects DNS MX/TXT
                records, analyzes GitHub org commit velocity, and extracts decision-makers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard("accounts")}
              className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-white hover:underline"
            >
              Browse Dossiers
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-col justify-between bg-[#0A0A0A] p-6">
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#262626] bg-black text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-white">3. Outbound &amp; Critic QA</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#888888]">
                Writes 3-touch email + social DM sequences in Direct Pitch or Audit/Demo voice, then
                verifies word count, banned clichés, and citations before CSV export.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard("outbound")}
              className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-white hover:underline"
            >
              Open Outbound Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Reusable Pitch Profiles Section */}
      <section id="profiles" className="border-y border-[#1F1F1F] bg-[#050505]">
        <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="font-mono text-xs uppercase tracking-wider text-[#737373]">
                Reusable Across Every Client &amp; Offer
              </div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                One engine. Any pitch profile.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#888888]">
                Switch campaigns in one click without touching code. Each Pitch Profile dynamically
                configures your product positioning, pricing rules, free-tier guardrails, sender
                persona, and CTA.
              </p>
              <button
                type="button"
                onClick={() => onEnterDashboard("overview", true)}
                className="mt-6 inline-flex h-9 items-center gap-2 rounded-md bg-white px-4 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
              >
                <Layers className="h-3.5 w-3.5" />
                Create a Pitch Profile
              </button>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-[#242424] bg-[#0A0A0A]">
                <div className="flex border-b border-[#1F1F1F] px-3">
                  {SAMPLE_PROFILES.map((sp, i) => (
                    <button
                      key={sp.name}
                      type="button"
                      onClick={() => setSampleIdx(i)}
                      className={`relative px-3.5 py-2.5 text-xs font-medium transition ${
                        sampleIdx === i ? "text-white" : "text-[#737373] hover:text-[#D4D4D4]"
                      }`}
                    >
                      {sp.name}
                      {sampleIdx === i ? (
                        <span className="absolute inset-x-2 bottom-0 h-[2px] bg-white" />
                      ) : null}
                    </button>
                  ))}
                </div>
                <div className="space-y-3 p-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-white">{activeSample.product}</div>
                    <span className="rounded-full border border-[#262626] bg-black px-2.5 py-0.5 font-mono text-[11px] text-emerald-400">
                      {activeSample.pricing}
                    </span>
                  </div>
                  <div className="rounded-md border border-[#1F1F1F] bg-black p-3 text-[#A1A1A1]">
                    <span className="text-[#737373]">Signal Focus: </span>
                    {activeSample.hook}
                  </div>
                  <div className="rounded-md border border-[#1F1F1F] bg-black p-3 font-mono text-[11px] text-[#D4D4D4]">
                    CTA: {activeSample.cta}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Strip */}
      <section id="architecture" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <div className="grid gap-px overflow-hidden rounded-xl border border-[#242424] bg-[#1F1F1F] sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Database,
              title: "Local SQLite WAL",
              desc: "Durable state for runs, signals, dossiers, and outbound drafts with zero external DB setup.",
            },
            {
              icon: Terminal,
              title: "SSE Live Streaming",
              desc: "Watch signal ingestion, crawling, and Critic scoring stream live in real time.",
            },
            {
              icon: Code2,
              title: "Gemini 4 Free Tier Ready",
              desc: "Auto-probes gemini-4-hydrogen with 4s pacing & fallback, or runs zero-key heuristic mode.",
            },
            {
              icon: CheckCircle2,
              title: "Human-in-the-Loop Safe",
              desc: "Dry-run enabled by default—edit, QA-rescore, approve, and export CSVs on your terms.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="bg-[#0A0A0A] p-5">
                <Icon className="h-4 w-4 text-[#A1A1A1]" />
                <div className="mt-3 text-sm font-semibold text-white">{item.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#737373]">{item.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 rounded-xl border border-[#242424] bg-[#0A0A0A] p-8 text-center sm:flex-row sm:text-left">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-white">
              Ready to launch your next GTM campaign?
            </h3>
            <p className="mt-1 text-xs text-[#888888]">
              Run a 3-account live signal scan in under 30 seconds or import your own target list.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onEnterDashboard("overview")}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-white px-5 text-sm font-medium text-black transition hover:bg-[#E5E5E5]"
          >
            Enter Command Center
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <footer className="border-t border-[#1F1F1F] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#666666] sm:px-6">
          <div className="flex items-center gap-2">
            <svg width="14" height="12" viewBox="0 0 76 65" fill="currentColor" className="text-white">
              <path d="M37.5274 0L75.0548 65H0L37.5274 0Z" />
            </svg>
            <span>GTM Pitch Engine</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onEnterDashboard("overview")} className="hover:text-white">
              Dashboard
            </button>
            <a href="/docs" target="_blank" rel="noreferrer" className="hover:text-white">
              OpenAPI Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
