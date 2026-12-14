import { useEffect, useState } from "react";
import { ExternalLink, Plus, Search, Sparkles } from "lucide-react";
import { api, CompanySignalRow } from "../api/client";
import { Card, CategoryBadge, ScorePill, StatusBadge } from "../components/Badges";

interface SignalsPageProps {
  onOpenAccount: (companyId: number) => void;
}

export function SignalsPage({ onOpenAccount }: SignalsPageProps) {
  const [rows, setRows] = useState<CompanySignalRow[]>([]);
  const [selected, setSelected] = useState<CompanySignalRow | null>(null);
  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [category, setCategory] = useState("all");
  const [minScore, setMinScore] = useState("0");
  const [loading, setLoading] = useState(false);
  const [researchingId, setResearchingId] = useState<number | null>(null);

  // Quick manual seed state
  const [showImport, setShowImport] = useState(false);
  const [seedName, setSeedName] = useState("");
  const [seedUrl, setSeedUrl] = useState("");
  const [seedNote, setSeedNote] = useState("Hiring Ops Coordinator / SDR");

  const fetchSignals = async () => {
    setLoading(true);
    try {
      const data = await api.getSignals({
        q,
        source,
        category,
        min_score: minScore,
      });
      setRows(data);
      if (data.length > 0 && (!selected || !data.some((d) => d.id === selected.id))) {
        setSelected(data[0]);
      } else if (data.length === 0) {
        setSelected(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSignals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, category, minScore]);

  const handleResearchNow = async (companyId: number) => {
    setResearchingId(companyId);
    try {
      await api.researchCompany(companyId, "founder");
      await fetchSignals();
      onOpenAccount(companyId);
    } finally {
      setResearchingId(null);
    }
  };

  const handleImportSeed = async () => {
    if (!seedName.trim() || !seedUrl.trim()) return;
    await api.importCompanies([
      {
        name: seedName.trim(),
        website_url: seedUrl.trim(),
        note: seedNote.trim() || "Manual target import",
      },
    ]);
    setSeedName("");
    setSeedUrl("");
    setShowImport(false);
    await fetchSignals();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Buying Signal Engine</h1>
          <p className="mt-1 text-sm text-slate-400">
            Companies ranked by hiring urgency, YC recency, and agent-replaceable roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImport((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-indigo-500"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Custom Target
        </button>
      </div>

      {showImport ? (
        <Card className="p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <input
              type="text"
              placeholder="Company name (e.g. Linear)"
              value={seedName}
              onChange={(e) => setSeedName(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              placeholder="Domain or URL (e.g. https://linear.app)"
              value={seedUrl}
              onChange={(e) => setSeedUrl(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              placeholder="Signal note"
              value={seedNote}
              onChange={(e) => setSeedNote(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={handleImportSeed}
              className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              Import Target
            </button>
          </div>
        </Card>
      ) : null}

      {/* Filters */}
      <Card className="flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void fetchSignals()}
            placeholder="Search company, domain, or role..."
            className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] py-2 pl-9 pr-3 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Sources</option>
          <option value="yc_oss">YC Directory</option>
          <option value="hn_whoishiring">HN Who's Hiring</option>
          <option value="ashby">Ashby ATS</option>
          <option value="greenhouse">Greenhouse ATS</option>
          <option value="lever">Lever ATS</option>
          <option value="manual">Manual Seed</option>
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Signal Types</option>
          <option value="OPS_REVOPS_EA">Ops / RevOps / EA</option>
          <option value="GTM_SDR_GROWTH">GTM / SDR / Growth</option>
          <option value="ENG_JUNIOR_QA_SUPPORT">Junior Eng / QA / Support</option>
          <option value="LEAN_BATCH_SIGNAL">Lean Batch Signal</option>
        </select>
        <select
          value={minScore}
          onChange={(e) => setMinScore(e.target.value)}
          className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
        >
          <option value="0">Any ICP Score</option>
          <option value="50">ICP &gt;= 50</option>
          <option value="70">ICP &gt;= 70</option>
        </select>
        <button
          type="button"
          onClick={() => void fetchSignals()}
          className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          {loading ? "Loading..." : "Search"}
        </button>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Table */}
        <Card className="overflow-hidden lg:col-span-7">
          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-800/70">
            {rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No buying signals match your filters yet. Run the pipeline from Overview or add a custom target.
              </div>
            ) : (
              rows.map((row) => {
                const isSelected = selected?.id === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelected(row)}
                    className={`flex w-full items-start justify-between gap-3 p-4 text-left transition ${
                      isSelected ? "bg-indigo-500/10" : "hover:bg-slate-900/60"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-white">{row.name}</span>
                        <span className="font-mono text-xs text-slate-400">{row.domain}</span>
                        {row.yc_batch ? (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                            {row.yc_batch}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                        {row.one_liner || row.signals[0]?.title || "Active hiring signal detected"}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {Array.from(new Set(row.signals.map((s) => s.category))).map((cat) => (
                          <CategoryBadge key={cat} category={cat} />
                        ))}
                        <StatusBadge status={row.status} />
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <ScorePill score={row.icp_score} label="ICP" />
                      <span className="font-mono text-[11px] text-slate-500">
                        {row.team_size ? `${row.team_size} ppl` : "size ?"}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Inspector */}
        <Card className="p-5 lg:col-span-5">
          {!selected ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select an account on the left to inspect its buying signals and ICP score breakdown.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">{selected.name}</h2>
                  <a
                    href={selected.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-indigo-400 hover:underline"
                  >
                    {selected.domain}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <ScorePill score={selected.icp_score} label="ICP" />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleResearchNow(selected.id)}
                  disabled={researchingId === selected.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {researchingId === selected.id
                    ? "Running Atlas Research..."
                    : "Run Atlas Research & Draft"}
                </button>
                {selected.status !== "discovered" ? (
                  <button
                    type="button"
                    onClick={() => onOpenAccount(selected.id)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
                  >
                    Open Dossier →
                  </button>
                ) : null}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  ICP Score Breakdown
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-300">
                  {selected.score_reasons.map((reason, idx) => (
                    <li key={idx} className="rounded bg-[#0B0E14] px-2.5 py-1.5 font-mono text-[11px]">
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Detected Signals ({selected.signals.length})
                </h3>
                <div className="mt-2 space-y-2 max-h-[260px] overflow-y-auto">
                  {selected.signals.map((sig) => (
                    <div
                      key={sig.id}
                      className="rounded-lg border border-slate-800/80 bg-[#0B0E14] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-100">{sig.title}</span>
                        <span className="font-mono text-[10px] text-slate-500">{sig.source}</span>
                      </div>
                      <p className="mt-1.5 text-slate-400 leading-relaxed">{sig.raw_snippet}</p>
                      {sig.evidence_url ? (
                        <a
                          href={sig.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-indigo-400 hover:underline"
                        >
                          View Source
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
