import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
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
  onMetricsChange?: () => void;
  onOpenProfileModal?: () => void;
}

const STAGES = [
  { key: "signals", label: "Buying Signals", icon: Radar },
  { key: "research", label: "Account Research", icon: Sparkles },
  { key: "outbound", label: "Outbound & QA", icon: Send },
];

export function OverviewPage({ onNavigate, onMetricsChange, onOpenProfileModal }: OverviewPageProps) {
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
  const [llmPingMsg, setLlmPingMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingLlm, setTestingLlm] = useState(false);

  const loadData = async () => {
    try {
      const [ov, runList] = await Promise.all([api.getOverview(), api.getRuns()]);
      setOverview(ov);
      setRuns(runList);
      onMetricsChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load metrics");
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTestLlm = async () => {
    setTestingLlm(true);
    setLlmPingMsg(null);
    try {
      const res = await api.testLlm();
      setLlmPingMsg({
        ok: res.ok,
        text: res.ok
          ? `Connected to ${res.provider} (${res.model || "default"})`
          : `Connection failed (${res.provider}): ${res.error || "check key"}`,
      });
    } catch (err) {
      setLlmPingMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Test failed",
      });
    } finally {
      setTestingLlm(false);
    }
  };

  const handleLaunchRun = async () => {
    setError(null);
    setRunning(true);
    setActiveStage("signals");
    setLogs([`${new Date().toLocaleTimeString()}  Launching chained GTM pipeline...`]);

    try {
      const created = await api.startRun({
        source,
        batch_filter: batchFilter.trim() || null,
        limit_accounts: limitAccounts,
        min_icp_score: 45,
        sender_mode: senderMode,
        profile_id: overview?.active_profile?.id ?? null,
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
              `${new Date().toLocaleTimeString()}  ${data.message}`,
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
      sub: `${overview?.high_fit_companies ?? 0} high-fit (>=50)`,
      onClick: () => onNavigate("signals"),
    },
    {
      label: "Buying Signals",
      value: overview?.total_signals ?? 0,
      sub: "YC, HN & ATS jobs",
      onClick: () => onNavigate("signals"),
    },
    {
      label: "Account Dossiers",
      value: overview?.researched_accounts ?? 0,
      sub: "Stack, DNS & GitHub",
      onClick: () => onNavigate("accounts"),
    },
    {
      label: "Outbound Sequences",
      value: overview?.total_drafts ?? 0,
      sub: `${overview?.approved_drafts ?? 0} approved`,
      onClick: () => onNavigate("outbound"),
    },
    {
      label: "Mean QA Score",
      value: overview?.avg_qa_score ? `${overview.avg_qa_score}` : "—",
      sub: "Anti-slop audit /100",
      onClick: () => onNavigate("outbound"),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Vercel Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F1F1F] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Overview</h1>
          <p className="mt-1 text-sm text-[#888888]">
            Active Pitch:{" "}
            <span className="font-medium text-[#EDEDED]">
              {overview?.active_profile?.product_name || "Your Product"}
            </span>{" "}
            {overview?.active_profile?.product_domain ? (
              <span className="font-mono text-[#A1A1A1]">
                ({overview.active_profile.product_domain})
              </span>
            ) : null}{" "}
            — configure any product or client pitch in{" "}
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="underline decoration-[#404040] underline-offset-4 hover:text-white"
            >
              Pitch Profiles
            </button>
            .
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenProfileModal}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
          >
            Configure Pitch
          </button>
          <button
            type="button"
            onClick={() => void handleTestLlm()}
            disabled={testingLlm}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414] disabled:opacity-50"
          >
            {testingLlm ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {testingLlm ? "Testing Key..." : "Test LLM Key"}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("outbound")}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
          >
            Review Drafts
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {llmPingMsg ? (
        <div
          className={`rounded-md border px-3.5 py-2.5 font-mono text-xs ${
            llmPingMsg.ok
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/25 bg-rose-500/10 text-rose-300"
          }`}
        >
          {llmPingMsg.text}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-md border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Seamless Hairline-Divided Vercel Analytics Metric Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#242424] bg-[#1F1F1F] lg:grid-cols-5">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="group flex flex-col justify-between bg-[#0A0A0A] p-4 text-left transition hover:bg-[#111111]"
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#888888] group-hover:text-[#D4D4D4]">
              <span>{kpi.label}</span>
              <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-white">
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] text-[#666666]">{kpi.sub}</div>
          </button>
        ))}
      </div>

      {/* Pipeline Launcher + Build-Log Style Stream */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-white">
              Deploy Pipeline Run
            </h2>
            <span className="font-mono text-[11px] text-[#737373]">1 → 2 → 3</span>
          </div>
          <p className="mt-1 text-xs text-[#888888]">
            Scans live hiring sources, enriches web/DNS/GitHub dossiers, and runs Anti-Slop QA.
          </p>

          <div className="mt-5 space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A1A1A1]">
                Signal Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                disabled={running}
                className="h-9 w-full rounded-md border border-[#262626] bg-black px-3 text-xs text-[#EDEDED] outline-none transition focus:border-white"
              >
                <option value="all">All Live Sources (YC Directory + HN Who's Hiring)</option>
                <option value="yc">YC Directory Only (yc-oss API)</option>
                <option value="hn">HN "Who is hiring?" Only (Firebase API)</option>
                <option value="demo">Instant Sample Dataset (Offline / Fast Demo)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A1A1A1]">
                  YC Batch Filter
                </label>
                <input
                  type="text"
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  disabled={running || source === "hn" || source === "demo"}
                  placeholder="fall-2026"
                  className="h-9 w-full rounded-md border border-[#262626] bg-black px-3 font-mono text-xs text-[#EDEDED] placeholder:text-[#525252] outline-none transition focus:border-white disabled:opacity-40"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A1A1A1]">
                  Accounts Limit
                </label>
                <select
                  value={limitAccounts}
                  onChange={(e) => setLimitAccounts(Number(e.target.value))}
                  disabled={running}
                  className="h-9 w-full rounded-md border border-[#262626] bg-black px-3 text-xs text-[#EDEDED] outline-none transition focus:border-white"
                >
                  <option value={3}>3 accounts (fast)</option>
                  <option value={5}>5 accounts</option>
                  <option value={8}>8 accounts</option>
                  <option value={12}>12 accounts</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A1A1A1]">
                Outbound Voice
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-[#242424] bg-black p-1">
                <button
                  type="button"
                  onClick={() => setSenderMode("founder")}
                  disabled={running}
                  className={`rounded px-2.5 py-1.5 text-left text-xs transition ${
                    senderMode === "founder"
                      ? "bg-[#1A1A1A] text-white"
                      : "text-[#888888] hover:text-[#D4D4D4]"
                  }`}
                >
                  <div className="font-medium">Direct Pitch</div>
                  <div className="text-[10px] text-[#737373]">Sender → Prospect</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSenderMode("demo_pitch")}
                  disabled={running}
                  className={`rounded px-2.5 py-1.5 text-left text-xs transition ${
                    senderMode === "demo_pitch"
                      ? "bg-[#1A1A1A] text-white"
                      : "text-[#888888] hover:text-[#D4D4D4]"
                  }`}
                >
                  <div className="font-medium">Audit / Demo</div>
                  <div className="text-[10px] text-[#737373]">Teardown → Buyer</div>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchRun}
              disabled={running}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-white px-4 text-xs font-medium text-black transition hover:bg-[#E5E5E5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-black" />
              )}
              {running ? "Running Pipeline..." : "Run Chained Pipeline"}
            </button>
          </div>
        </Card>

        {/* Vercel Build Logs Card */}
        <Card className="flex flex-col overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#1F1F1F] px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
              <Terminal className="h-4 w-4 text-[#888888]" />
              Build & Execution Logs
            </div>
            {activeStage === "done" ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Ready
              </span>
            ) : running ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#3291FF]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Building
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#666666]">Idle</span>
            )}
          </div>

          {/* Stage Stepper Bar */}
          <div className="grid grid-cols-3 divide-x divide-[#1F1F1F] border-b border-[#1F1F1F] bg-[#060606]">
            {STAGES.map((st, idx) => {
              const Icon = st.icon;
              const isActive = activeStage === st.key;
              const stageOrder = ["signals", "research", "outbound", "done"];
              const currentIdx = stageOrder.indexOf(activeStage);
              const myIdx = stageOrder.indexOf(st.key);
              const isDone = currentIdx > myIdx;

              return (
                <div
                  key={st.key}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs ${
                    isActive
                      ? "bg-[#0070F3]/10 text-[#3291FF]"
                      : isDone
                        ? "text-emerald-400"
                        : "text-[#666666]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate font-medium">
                    {idx + 1}. {st.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto bg-black p-4 font-mono text-xs text-[#D4D4D4] min-h-[210px] max-h-[270px]">
            {logs.length === 0 ? (
              <div className="text-[#525252]">
                Waiting for deployment trigger. Click "Run Chained Pipeline" to stream live SSE events.
              </div>
            ) : (
              logs.map((line, i) => (
                <div key={i} className="flex gap-3 leading-6">
                  <span className="select-none text-[#404040] w-5 text-right">{i + 1}</span>
                  <span className="break-all">{line}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Vercel Deployments-Style Recent Runs */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1F1F1F] px-5 py-3.5">
          <h2 className="text-sm font-semibold tracking-tight text-white">Recent Pipeline Runs</h2>
          <span className="font-mono text-[11px] text-[#666666]">{runs.length} recorded</span>
        </div>
        <div className="divide-y divide-[#1F1F1F]">
          {runs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#666666]">
              No pipeline runs yet. Trigger your first run above.
            </div>
          ) : (
            runs.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 text-xs transition hover:bg-[#111111]"
              >
                <div className="flex items-center gap-3 min-w-[200px]">
                  <StatusBadge status={r.status} />
                  <span className="font-mono font-medium text-white">run-{r.id}</span>
                  <span className="rounded border border-[#262626] bg-[#141414] px-2 py-0.5 font-mono text-[11px] text-[#A1A1A1]">
                    {r.source}
                    {r.batch_filter ? `:${r.batch_filter}` : ""}
                  </span>
                  <span className="text-[#737373]">{r.sender_mode}</span>
                </div>

                <div className="font-mono text-[#A1A1A1]">
                  {r.stats?.discovered !== undefined
                    ? `${r.stats.discovered} signals → ${r.stats.researched} dossiers → ${r.stats.drafted} drafts (QA ${r.stats.avg_qa_score})`
                    : r.error_message || r.current_stage}
                </div>

                <div className="font-mono text-[11px] text-[#666666]">
                  {new Date(r.started_at).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
