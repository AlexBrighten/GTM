import { useEffect, useState } from "react";
import {
  Bot,
  Code2,
  ExternalLink,
  GitBranch,
  Globe,
  Mail,
  Send,
  Users,
} from "lucide-react";
import { AccountDetail, AccountSummary, api } from "../api/client";
import { Card, ScorePill, StatusBadge } from "../components/Badges";

interface AccountsPageProps {
  selectedCompanyId: number | null;
  onSelectCompany: (id: number) => void;
  onOpenOutbound: (companyId: number) => void;
}

export function AccountsPage({
  selectedCompanyId,
  onSelectCompany,
  onOpenOutbound,
}: AccountsPageProps) {
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [detail, setDetail] = useState<AccountDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadList = async () => {
    const list = await api.getAccounts();
    setAccounts(list);
    if (list.length > 0 && !selectedCompanyId) {
      onSelectCompany(list[0].id);
    }
  };

  useEffect(() => {
    void loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedCompanyId) return;
    setLoadingDetail(true);
    api
      .getAccountDetail(selectedCompanyId)
      .then((d) => setDetail(d))
      .finally(() => setLoadingDetail(false));
  }, [selectedCompanyId]);

  const dossier = detail?.dossier;
  const gh = dossier?.github_metrics;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-white">Atlas Account Dossiers</h1>
        <p className="mt-1 text-sm text-slate-400">
          Deep account intelligence: crawled tech stacks, DNS posture, GitHub velocity, decision-makers, and agent workflow fits.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Account Rail */}
        <Card className="overflow-hidden lg:col-span-4">
          <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Researched Accounts ({accounts.length})
          </div>
          <div className="max-h-[650px] overflow-y-auto divide-y divide-slate-800/70">
            {accounts.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No researched dossiers yet. Run the pipeline from Overview or research an account from Buying Signals.
              </div>
            ) : (
              accounts.map((acc) => {
                const active = selectedCompanyId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectCompany(acc.id)}
                    className={`w-full p-4 text-left transition ${
                      active ? "bg-indigo-500/12" : "hover:bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">{acc.name}</span>
                      <ScorePill score={acc.icp_score} />
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-xs text-slate-400">
                      <span>{acc.domain}</span>
                      <span>•</span>
                      <span className="text-emerald-300">{acc.recommended_tier}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {acc.tech_stack.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Dossier Canvas */}
        <div className="space-y-4 lg:col-span-8">
          {!detail || !dossier ? (
            <Card className="p-10 text-center text-sm text-slate-500">
              {loadingDetail ? "Loading Atlas dossier..." : "Select a researched company to view its dossier."}
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-semibold text-white">{detail.company.name}</h2>
                      <a
                        href={detail.company.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-indigo-400 hover:underline"
                      >
                        {detail.company.domain}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {detail.company.yc_batch ? (
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs text-amber-300">
                          {detail.company.yc_batch}
                        </span>
                      ) : null}
                      <StatusBadge status={detail.company.status} />
                    </div>
                    <p className="mt-2 text-sm text-slate-300 leading-relaxed">{dossier.summary}</p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-right">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-400">
                        Recommended TCC Tier
                      </div>
                      <div className="font-mono text-sm font-semibold text-emerald-200">
                        {dossier.recommended_tier}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenOutbound(detail.company.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Open Outbound Draft →
                    </button>
                  </div>
                </div>

                {/* Stack & DNS */}
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Code2 className="h-3.5 w-3.5 text-indigo-400" />
                      Detected Tech Stack & DNS
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {dossier.tech_stack.length === 0 ? (
                        <span className="text-xs text-slate-500">No stack fingerprints exposed</span>
                      ) : (
                        dossier.tech_stack.map((tech) => (
                          <span
                            key={tech}
                            className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-slate-200"
                          >
                            {tech}
                          </span>
                        ))
                      )}
                    </div>
                    <div className="mt-3 text-[11px] font-mono text-slate-400">
                      Email MX: {dossier.dns_info.email_provider || "Unknown"} • Pricing:{" "}
                      {dossier.pricing_model}
                    </div>
                  </div>

                  {/* GitHub Pulse */}
                  <div className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                        <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
                        GitHub Activity
                      </div>
                      {gh?.found && gh.org_url ? (
                        <a
                          href={gh.org_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[11px] text-indigo-400 hover:underline"
                        >
                          github.com/{gh.org}
                        </a>
                      ) : null}
                    </div>
                    {!gh?.found ? (
                      <div className="mt-2.5 text-xs text-slate-500">
                        No public GitHub org detected from homepage links.
                      </div>
                    ) : (
                      <div className="mt-2 space-y-1.5 text-xs">
                        <div className="font-mono text-[11px] text-slate-400">
                          {gh.public_repos} public repos • Languages:{" "}
                          {(gh.top_languages || []).join(", ") || "N/A"}
                        </div>
                        {(gh.top_repos || []).slice(0, 2).map((repo) => (
                          <a
                            key={repo.name}
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded border border-slate-800/80 bg-[#11151E] px-2.5 py-1.5 hover:border-slate-700"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px] text-slate-200">
                              <span>{repo.name}</span>
                              <span className="text-slate-400">
                                ★ {repo.stars} • {repo.open_issues} issues
                              </span>
                            </div>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>

              {/* Decision Makers */}
              <Card className="p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Users className="h-4 w-4 text-cyan-400" />
                  Decision-Makers ({detail.decision_makers.length})
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {detail.decision_makers.map((dm) => (
                    <div
                      key={dm.id}
                      className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{dm.full_name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {dm.confidence} ({dm.source})
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-400">{dm.role}</div>
                      <div className="mt-2.5 flex flex-wrap gap-2 font-mono text-[11px]">
                        {dm.email_candidate ? (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-slate-300">
                            <Mail className="h-3 w-3 text-slate-400" />
                            {dm.email_candidate}
                          </span>
                        ) : null}
                        {dm.github_url ? (
                          <a
                            href={dm.github_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-400 hover:underline"
                          >
                            GitHub ↗
                          </a>
                        ) : null}
                        {dm.x_url ? (
                          <a
                            href={dm.x_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-400 hover:underline"
                          >
                            X ↗
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Pain Points & TCC Agent Matches */}
              <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Globe className="h-4 w-4 text-amber-400" />
                    Observed Pain Points
                  </div>
                  <div className="mt-3 space-y-3">
                    {dossier.pain_points.map((pp, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3 text-xs"
                      >
                        <div className="font-medium text-slate-100">{pp.title}</div>
                        <div className="mt-1 text-slate-400">Evidence: {pp.evidence}</div>
                        <div className="mt-1 text-amber-300/90">Impact: {pp.impact}</div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Bot className="h-4 w-4 text-emerald-400" />
                    The Company Company Workflow Fit
                  </div>
                  <div className="mt-3 space-y-3">
                    {dossier.tcc_workflow_matches.map((wf, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs"
                      >
                        <div className="font-medium text-emerald-300">{wf.agent_role}</div>
                        <div className="mt-1 text-slate-200">{wf.workflow_pitch}</div>
                        <div className="mt-1 font-mono text-[11px] text-emerald-400/90">
                          ROI: {wf.replaces_or_defers}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
