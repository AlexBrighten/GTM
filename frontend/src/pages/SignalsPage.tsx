import { useEffect, useState } from "react";
import { ArrowUpRight, ExternalLink, Loader2, Plus, Search, Sparkles } from "lucide-react";
import { api, CompanySignalRow } from "../api/client";
import { Card, CategoryBadge, ScorePill, StatusBadge } from "../components/Badges";

interface SignalsPageProps {
  onOpenAccount: (companyId: number) => void;
  onDataChange?: () => void;
}

export function SignalsPage({ onOpenAccount, onDataChange }: SignalsPageProps) {
  const [rows, setRows] = useState<CompanySignalRow[]>([]);
  const [selected, setSelected] = useState<CompanySignalRow | null>(null);
  const [q, setQ] = useState("");
  const [source, setSource] = useState("all");
  const [category, setCategory] = useState("all");
  const [minScore, setMinScore] = useState("0");
  const [loading, setLoading] = useState(false);
  const [researchingId, setResearchingId] = useState<number | null>(null);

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
      onDataChange?.();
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F1F1F] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Buying Signals</h1>
          <p className="mt-1 text-sm text-[#888888]">
            Startups ranked by hiring intent, YC recency, and agent-replaceable roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowImport((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Target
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
              className="h-9 rounded-md border border-[#262626] bg-black px-3 text-xs text-white placeholder:text-[#525252] outline-none focus:border-white"
            />
            <input
              type="text"
              placeholder="Domain or URL (e.g. https://linear.app)"
              value={seedUrl}
              onChange={(e) => setSeedUrl(e.target.value)}
              className="h-9 rounded-md border border-[#262626] bg-black px-3 font-mono text-xs text-white placeholder:text-[#525252] outline-none focus:border-white"
            />
            <input
              type="text"
              placeholder="Signal note"
              value={seedNote}
              onChange={(e) => setSeedNote(e.target.value)}
              className="h-9 rounded-md border border-[#262626] bg-black px-3 text-xs text-white placeholder:text-[#525252] outline-none focus:border-white"
            />
            <button
              type="button"
              onClick={handleImportSeed}
              className="h-9 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
            >
              Import Target
            </button>
          </div>
        </Card>
      ) : null}

      {/* Uniform Height Vercel Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void fetchSignals()}
            placeholder="Search companies, domains, or roles..."
            className="h-9 w-full rounded-md border border-[#262626] bg-[#0A0A0A] pl-9 pr-3 text-xs text-white placeholder:text-[#666666] outline-none transition focus:border-[#525252]"
          />
        </div>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-9 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs text-[#D4D4D4] outline-none focus:border-[#525252]"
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
          className="h-9 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs text-[#D4D4D4] outline-none focus:border-[#525252]"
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
          className="h-9 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs text-[#D4D4D4] outline-none focus:border-[#525252]"
        >
          <option value="0">Any ICP Score</option>
          <option value="50">ICP &gt;= 50</option>
          <option value="70">ICP &gt;= 70</option>
        </select>
        <button
          type="button"
          onClick={() => void fetchSignals()}
          className="h-9 rounded-md border border-[#262626] bg-[#0A0A0A] px-3.5 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
        >
          {loading ? "Searching..." : "Filter"}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Deployment-row List */}
        <Card className="overflow-hidden lg:col-span-7">
          <div className="max-h-[600px] overflow-y-auto divide-y divide-[#1F1F1F]">
            {rows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#666666]">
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
                    className={`flex w-full items-start justify-between gap-4 p-4 text-left transition ${
                      isSelected ? "bg-[#141414]" : "hover:bg-[#0F0F0F]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-white">{row.name}</span>
                        <span className="font-mono text-xs text-[#737373]">{row.domain}</span>
                        {row.yc_batch ? (
                          <span className="rounded border border-[#2A2A2A] bg-[#141414] px-1.5 py-0.5 font-mono text-[10px] text-[#D4D4D4]">
                            {row.yc_batch}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-[#888888]">
                        {row.one_liner || row.signals[0]?.title || "Active hiring signal detected"}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {Array.from(new Set(row.signals.map((s) => s.category))).map((cat) => (
                          <CategoryBadge key={cat} category={cat} />
                        ))}
                        <StatusBadge status={row.status} />
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <ScorePill score={row.icp_score} label="ICP" />
                      <span className="font-mono text-[11px] text-[#666666]">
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
            <div className="py-16 text-center text-xs text-[#666666]">
              Select an account on the left to inspect its ICP score breakdown and hiring snippets.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-[#1F1F1F] pb-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-white">
                    {selected.name}
                  </h2>
                  <a
                    href={selected.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-[#888888] transition hover:text-white"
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5] disabled:opacity-50"
                >
                  {researchingId === selected.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {researchingId === selected.id
                    ? "Running Atlas Research..."
                    : "Run Atlas Research & Draft"}
                </button>
                {selected.status !== "discovered" ? (
                  <button
                    type="button"
                    onClick={() => onOpenAccount(selected.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[#262626] bg-black px-3 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
                  >
                    Open Dossier
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div>
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  ICP Score Breakdown
                </h3>
                <ul className="mt-2 space-y-1.5">
                  {selected.score_reasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="rounded-md border border-[#1F1F1F] bg-black px-2.5 py-1.5 font-mono text-[11px] text-[#D4D4D4]"
                    >
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                  Detected Signals ({selected.signals.length})
                </h3>
                <div className="mt-2 space-y-2 max-h-[250px] overflow-y-auto">
                  {selected.signals.map((sig) => (
                    <div
                      key={sig.id}
                      className="rounded-md border border-[#1F1F1F] bg-black p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{sig.title}</span>
                        <span className="font-mono text-[10px] text-[#737373]">{sig.source}</span>
                      </div>
                      <p className="mt-1.5 text-[#888888] leading-relaxed">{sig.raw_snippet}</p>
                      {sig.evidence_url ? (
                        <a
                          href={sig.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-[#A1A1A1] transition hover:text-white"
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
