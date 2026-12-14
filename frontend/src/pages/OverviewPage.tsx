import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Play,
  Radar,
  Send,
  Sparkles,
  Terminal,
} from "lucide-react";
import { api, OverviewMetrics, PipelineRun } from "../api/client";
import { Card, StatusBadge } from "../components/Badges";

interface OverviewPageProps {
  onNavigate: (tab: "overview" | "signals" | "accounts" | "outbound") => void;
}

const STAGES = [
  { key: "signals", label: "1. Buying Signals", icon: Radar },
  { key: "research", label: "2. Atlas Research", icon: Sparkles },
  { key: "outbound", label: "3. Outbound & QA", icon: Send },
];

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [source, setSource] = useState("all");
  const [batchFilter, setBatchFilter] = useState("");
  const [limitAccounts, setLimitAccounts] = useState(5);
  const [senderMode, setSenderMode] = useState("founder");
  const [running, setRunning] = useState(false);
  const [activeStage, setActiveStage] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [llmPingMsg, setLlmPingMsg] = useState<string | null>(null);
  const [testingLlm, setTestingLlm] = useState(false);

  const handleTestLlm = async () => {
    setTestingLlm(true);
    setLlmPingMsg(null);
    try {
      const res = await api.testLlm();
      setLlmPingMsg(
        res.ok
          ? `Connected: ${res.provider} (${res.model || "default"})`
          : `Failed (${res.provider}): ${res.error || "check key"}`
      );
    } catch (err) {
      setLlmPingMsg(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTestingLlm(false);
    }
  };

  const loadData = async () => {
    try {
      const [ov, runList] = await Promise.all([api.getOverview(), api.getRuns()]);
      setOverview(ov);
      setRuns(runList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load metrics");
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleLaunchRun = async () => {
    setError(null);
    setRunning(true);
    setActiveStage("signals");
    setLogs([`[${new Date().toLocaleTimeString()}] Launching chained GTM pipeline...`]);

    try {
      const created = await api.startRun({
        source,
        batch_filter: batchFilter.trim() || null,
        limit_accounts: limitAccounts,
        min_icp_score: 45,
        sender_mode: senderMode,
        use_demo_fallback: true,
      });

      const es = new EventSource(`/api/runs/${created.id}/events`);
      es.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data) as {
            type: string;
            stage?: string;
            message?: string;
          };
          if (data.type === "heartbeat") return;
          if (data.stage) setActiveStage(data.stage);
          if (data.message) {
            setLogs((prev) => [
              ...prev.slice(-40),
              `[${new Date().toLocaleTimeString()}] ${data.message}`,
            ]);
          }
          if (data.type === "done" || data.type === "error") {
            es.close();
            setRunning(false);
            setActiveStage(data.type === "done" ? "done" : "");
            void loadData();
          }
        } catch {
          // ignore malformed heartbeat
        }
      };
      es.onerror = () => {
        es.close();
        setRunning(false);
        void loadData();
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch run");
      setRunning(false);
    }
  };

  const kpis = [
    {
      label: "Discovered Accounts",
      value: overview?.total_companies ?? 0,
      sub: `${overview?.high_fit_companies ?? 0} high-fit ICP (>=50)`,
      onClick: () => onNavigate("signals"),
    },
    {
      label: "Live Buying Signals",
      value: overview?.total_signals ?? 0,
      sub: "YC, HN, & ATS job postings",
      onClick: () => onNavigate("signals"),
    },
    {
      label: "Atlas Dossiers",
      value: overview?.researched_accounts ?? 0,
      sub: "Stack, GitHub, DNS & team",
      onClick: () => onNavigate("accounts"),
    },
    {
      label: "Outbound Sequences",
      value: overview?.total_drafts ?? 0,
      sub: `${overview?.approved_drafts ?? 0} approved for export`,
      onClick: () => onNavigate("outbound"),
    },
    {
      label: "Mean Anti-Slop QA",
      value: overview?.avg_qa_score ? `${overview.avg_qa_score}` : "—",
      sub: "Grounding + brevity score /100",
      onClick: () => onNavigate("outbound"),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            GTM Pipeline Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Chain live startup hiring signals into Atlas-style research dossiers and grounded outbound for{" "}
            <span className="font-mono text-slate-200">thecompany.company</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-slate-300">
            LLM: {overview?.active_llm_provider ?? "loading"}
          </span>
          <button
            type="button"
            onClick={() => void handleTestLlm()}
            disabled={testingLlm}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-slate-200 hover:border-indigo-500 disabled:opacity-50"
          >
            {testingLlm ? "Testing..." : "Test LLM"}
          </button>
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-300">
            {overview?.dry_run ? "SAFE DRY-RUN" : "LIVE SEND"}
          </span>
        </div>
      </div>

      {llmPingMsg ? (
        <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 font-mono text-xs text-indigo-200">
          {llmPingMsg}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {/* KPI Funnel */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="group rounded-xl border border-slate-800/80 bg-[#11151E] p-4 text-left transition hover:border-indigo-500/50 hover:bg-[#141A26]"
          >
            <div className="text-xs font-medium text-slate-400 group-hover:text-slate-300">
              {kpi.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white">{kpi.value}</div>
            <div className="mt-1 text-[11px] text-slate-500">{kpi.sub}</div>
          </button>
        ))}
      </div>

      {/* Pipeline Runner + Live Stream */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-indigo-400" />
            Launch Chained Pipeline (1 → 2 → 3)
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Scans live hiring signals, crawls company sites + GitHub + DNS, and writes QA-checked sequences.
          </p>

          <div className="mt-4 space-y-3.5 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Signal Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                disabled={running}
                className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value="all">All Live Sources (YC Directory + HN Who's Hiring)</option>
                <option value="yc">YC Directory Only (yc-oss API)</option>
                <option value="hn">HN "Who is hiring?" Only (Firebase API)</option>
                <option value="demo">Instant Sample Dataset (Offline / Fast Demo)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  YC Batch Filter (optional)
                </label>
                <input
                  type="text"
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  disabled={running || source === "hn" || source === "demo"}
                  placeholder="e.g. fall-2026"
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 outline-none focus:border-indigo-500 disabled:opacity-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Accounts Limit
                </label>
                <select
                  value={limitAccounts}
                  onChange={(e) => setLimitAccounts(Number(e.target.value))}
                  disabled={running}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
                >
                  <option value={3}>3 accounts (fast)</option>
                  <option value={5}>5 accounts</option>
                  <option value={8}>8 accounts</option>
                  <option value={12}>12 accounts</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Outbound Voice Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSenderMode("founder")}
                  disabled={running}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                    senderMode === "founder"
                      ? "border-indigo-500 bg-indigo-500/15 text-indigo-200"
                      : "border-slate-800 bg-[#0B0E14] text-slate-400 hover:border-slate-700"
                  }`}
                >
                  <div className="font-medium">Founder Outbound</div>
                  <div className="mt-0.5 text-[11px] opacity-75">Julius → Target Founders</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSenderMode("demo_pitch")}
                  disabled={running}
                  className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                    senderMode === "demo_pitch"
                      ? "border-indigo-500 bg-indigo-500/15 text-indigo-200"
                      : "border-slate-800 bg-[#0B0E14] text-slate-400 hover:border-slate-700"
                  }`}
                >
                  <div className="font-medium">Demo Pitch Mode</div>
                  <div className="mt-0.5 text-[11px] opacity-75">Proof-of-Work → Julius</div>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchRun}
              disabled={running}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {running ? "Pipeline Running..." : "Run Chained Pipeline"}
            </button>
          </div>
        </Card>

        <Card className="flex flex-col p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Live Agent Execution Stream
            </div>
            {activeStage === "done" ? (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Run Complete
              </span>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {STAGES.map((st) => {
              const Icon = st.icon;
              const isActive = activeStage === st.key;
              const stageOrder = ["signals", "research", "outbound", "done"];
              const currentIdx = stageOrder.indexOf(activeStage);
              const myIdx = stageOrder.indexOf(st.key);
              const isDone = currentIdx > myIdx;

              return (
                <div
                  key={st.key}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    isActive
                      ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-200"
                      : isDone
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-slate-800 bg-[#0B0E14] text-slate-500"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate font-medium">{st.label}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex-1 overflow-y-auto rounded-lg border border-slate-800/80 bg-[#080A0F] p-3 font-mono text-xs text-slate-300 min-h-[190px] max-h-[260px]">
            {logs.length === 0 ? (
              <div className="text-slate-600">
                Ready. Launch a pipeline run to stream live signal ingestion, website/GitHub research, and Critic QA scoring.
              </div>
            ) : (
              logs.map((line, i) => (
                <div key={i} className="leading-5">
                  {line}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Recent Runs */}
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-white">Recent Pipeline Runs</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4 font-medium">Run</th>
                <th className="py-2 pr-4 font-medium">Source</th>
                <th className="py-2 pr-4 font-medium">Voice Mode</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Results</th>
                <th className="py-2 font-medium">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No runs recorded yet. Launch your first run above.
                  </td>
                </tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.id} className="text-slate-300">
                    <td className="py-2.5 pr-4 font-mono">#{r.id}</td>
                    <td className="py-2.5 pr-4 font-mono">
                      {r.source}
                      {r.batch_filter ? ` (${r.batch_filter})` : ""}
                    </td>
                    <td className="py-2.5 pr-4">{r.sender_mode}</td>
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-400">
                      {r.stats?.discovered !== undefined
                        ? `${r.stats.discovered} sig → ${r.stats.researched} res → ${r.stats.drafted} drafts (QA ${r.stats.avg_qa_score})`
                        : r.error_message || r.current_stage}
                    </td>
                    <td className="py-2.5 font-mono text-slate-500">
                      {new Date(r.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
