import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bot,
  Code2,
  ExternalLink,
  GitBranch,
  Globe,
  Mail,
  Users,
} from "lucide-react";
import { AccountDetail, AccountSummary, api } from "../api/client";
import { Card, ScorePill, StatusBadge } from "../components/Badges";

interface AccountsPageProps {
  selectedCompanyId: number | null;
  onSelectCompany: (id: number) => void;
  onOpenOutbound: (companyId: number) => void;
  activeProductName?: string;
}

export function AccountsPage({
  selectedCompanyId,
  onSelectCompany,
  onOpenOutbound,
  activeProductName,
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
      <div className="border-b border-[#1F1F1F] pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Account Dossiers</h1>
        <p className="mt-1 text-sm text-[#888888]">
          Crawled tech stacks, DNS posture, GitHub velocity, decision-makers, and pitch fit.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Account Rail */}
        <Card className="overflow-hidden lg:col-span-4">
          <div className="border-b border-[#1F1F1F] px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-[#737373]">
            Researched Accounts ({accounts.length})
          </div>
          <div className="max-h-[680px] overflow-y-auto divide-y divide-[#1F1F1F]">
            {accounts.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#666666]">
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
                      active ? "bg-[#141414]" : "hover:bg-[#0F0F0F]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">{acc.name}</span>
                      <ScorePill score={acc.icp_score} />
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-xs text-[#737373]">
                      <span>{acc.domain}</span>
                      <span>·</span>
                      <span className="text-emerald-400">{acc.recommended_tier}</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {acc.tech_stack.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="rounded border border-[#242424] bg-black px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1A1]"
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
            <Card className="p-12 text-center text-xs text-[#666666]">
              {loadingDetail ? "Loading account dossier..." : "Select a researched company to view its dossier."}
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-semibold tracking-tight text-white">
                        {detail.company.name}
                      </h2>
                      <a
                        href={detail.company.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#888888] transition hover:text-white"
                      >
                        {detail.company.domain}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {detail.company.yc_batch ? (
                        <span className="rounded border border-[#2A2A2A] bg-[#141414] px-2 py-0.5 font-mono text-[11px] text-[#D4D4D4]">
                          {detail.company.yc_batch}
                        </span>
                      ) : null}
                      <StatusBadge status={detail.company.status} />
                    </div>
                    <p className="mt-2 text-sm text-[#A1A1A1] leading-relaxed">{dossier.summary}</p>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="rounded-md border border-[#262626] bg-black px-3 py-1.5 text-right">
                      <div className="text-[10px] uppercase tracking-wider text-[#737373]">
                        Recommended Tier
                      </div>
                      <div className="font-mono text-sm font-semibold text-emerald-400">
                        {dossier.recommended_tier}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenOutbound(detail.company.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
                    >
                      Open Outbound Draft
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Tech Stack & GitHub Hairline Grid */}
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-md border border-[#1F1F1F] bg-black p-4">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#D4D4D4]">
                      <Code2 className="h-3.5 w-3.5 text-[#888888]" />
                      Tech Stack & DNS Posture
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {dossier.tech_stack.length === 0 ? (
                        <span className="text-xs text-[#666666]">No stack fingerprints exposed</span>
                      ) : (
                        dossier.tech_stack.map((tech) => (
                          <span
                            key={tech}
                            className="rounded border border-[#262626] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[11px] text-[#EDEDED]"
                          >
                            {tech}
                          </span>
                        ))
                      )}
                    </div>
                    <div className="mt-3 border-t border-[#1F1F1F] pt-2.5 font-mono text-[11px] text-[#737373]">
                      MX: {dossier.dns_info.email_provider || "Unknown"} · Pricing:{" "}
                      {dossier.pricing_model}
                    </div>
                  </div>

                  <div className="rounded-md border border-[#1F1F1F] bg-black p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#D4D4D4]">
                        <GitBranch className="h-3.5 w-3.5 text-[#888888]" />
                        GitHub Activity
                      </div>
                      {gh?.found && gh.org_url ? (
                        <a
                          href={gh.org_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[11px] text-[#A1A1A1] transition hover:text-white"
                        >
                          github.com/{gh.org} ↗
                        </a>
                      ) : null}
                    </div>
                    {!gh?.found ? (
                      <div className="mt-3 text-xs text-[#666666]">
                        No public GitHub org linked on homepage.
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2 text-xs">
                        <div className="font-mono text-[11px] text-[#737373]">
                          {gh.public_repos} repos · {(gh.top_languages || []).join(", ") || "N/A"}
                        </div>
                        {(gh.top_repos || []).slice(0, 2).map((repo) => (
                          <a
                            key={repo.name}
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded border border-[#242424] bg-[#0A0A0A] px-2.5 py-1.5 transition hover:border-[#404040]"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px] text-[#EDEDED]">
                              <span>{repo.name}</span>
                              <span className="text-[#737373]">
                                ★ {repo.stars} · {repo.open_issues} issues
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
                <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
                  <Users className="h-4 w-4 text-[#888888]" />
                  Decision-Makers ({detail.decision_makers.length})
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {detail.decision_makers.map((dm) => (
                    <div
                      key={dm.id}
                      className="rounded-md border border-[#1F1F1F] bg-black p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{dm.full_name}</span>
                        <span className="rounded border border-[#262626] bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1A1]">
                          {dm.confidence} · {dm.source}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[#888888]">{dm.role}</div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                        {dm.email_candidate ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#242424] bg-[#0A0A0A] px-2 py-0.5 text-[#D4D4D4]">
                            <Mail className="h-3 w-3 text-[#737373]" />
                            {dm.email_candidate}
                          </span>
                        ) : null}
                        {dm.github_url ? (
                          <a
                            href={dm.github_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#A1A1A1] hover:text-white"
                          >
                            GitHub ↗
                          </a>
                        ) : null}
                        {dm.x_url ? (
                          <a
                            href={dm.x_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#A1A1A1] hover:text-white"
                          >
                            X ↗
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Pain Points & Solution Fit */}
              <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
                    <Globe className="h-4 w-4 text-[#888888]" />
                    Observed Pain Points
                  </div>
                  <div className="mt-3 space-y-3">
                    {dossier.pain_points.map((pp, i) => (
                      <div
                        key={i}
                        className="rounded-md border border-[#1F1F1F] bg-black p-3 text-xs"
                      >
                        <div className="font-medium text-white">{pp.title}</div>
                        <div className="mt-1 text-[#888888]">Evidence: {pp.evidence}</div>
                        <div className="mt-1 text-amber-400/90">Impact: {pp.impact}</div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
                    <Bot className="h-4 w-4 text-emerald-400" />
                    {activeProductName ? `${activeProductName} Fit` : "Solution Fit"}
                  </div>
                  <div className="mt-3 space-y-3">
                    {dossier.workflow_matches.map((wf, i) => (
                      <div
                        key={i}
                        className="rounded-md border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs"
                      >
                        <div className="font-medium text-emerald-400">{wf.agent_role}</div>
                        <div className="mt-1 text-[#EDEDED]">{wf.workflow_pitch}</div>
                        <div className="mt-1.5 font-mono text-[11px] text-emerald-400/80">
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
