import { useEffect, useState } from "react";
import {
  Check,
  Download,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, OutboundSequenceRow } from "../api/client";
import { Card, ScorePill, StatusBadge } from "../components/Badges";

interface OutboundPageProps {
  preferredCompanyId: number | null;
}

type TouchTab = "body_1" | "body_2" | "body_3" | "social_dm";

export function OutboundPage({ preferredCompanyId }: OutboundPageProps) {
  const [sequences, setSequences] = useState<OutboundSequenceRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<OutboundSequenceRow | null>(null);
  const [touchTab, setTouchTab] = useState<TouchTab>("body_1");

  const [subject, setSubject] = useState("");
  const [body1, setBody1] = useState("");
  const [body2, setBody2] = useState("");
  const [body3, setBody3] = useState("");
  const [socialDm, setSocialDm] = useState("");
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const syncEditor = (seq: OutboundSequenceRow | null) => {
    setSelected(seq);
    if (!seq) return;
    setSubject(seq.subject_1);
    setBody1(seq.body_1);
    setBody2(seq.body_2);
    setBody3(seq.body_3);
    setSocialDm(seq.social_dm);
  };

  const loadSequences = async () => {
    const list = await api.getOutbound(statusFilter);
    setSequences(list);
    if (list.length === 0) {
      syncEditor(null);
      return;
    }
    if (preferredCompanyId) {
      const hit = list.find((s) => s.company_id === preferredCompanyId);
      if (hit) {
        syncEditor(hit);
        return;
      }
    }
    if (selected) {
      const updated = list.find((s) => s.id === selected.id);
      syncEditor(updated || list[0]);
    } else {
      syncEditor(list[0]);
    }
  };

  useEffect(() => {
    void loadSequences();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, preferredCompanyId]);

  const handleSave = async (nextStatus?: string) => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await api.updateOutbound(selected.id, {
        subject_1: subject,
        body_1: body1,
        body_2: body2,
        body_3: body3,
        social_dm: socialDm,
        approval_status: nextStatus || selected.approval_status,
      });
      syncEditor(updated);
      setSequences((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async (mode: string) => {
    if (!selected) return;
    setRegenerating(true);
    try {
      const updated = await api.regenerateOutbound(selected.company_id, mode);
      syncEditor(updated);
      await loadSequences();
    } finally {
      setRegenerating(false);
    }
  };

  const qaBreakdown = selected?.qa_details?.breakdown;
  const qaFailures = selected?.qa_details?.failures || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Outbound Studio & Anti-Slop QA</h1>
          <p className="mt-1 text-sm text-slate-400">
            Review evidence-backed multi-touch drafts, check grounding scores, approve, and export CSV.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#11151E] px-3 py-2 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Drafts</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <a
            href="/api/outbound/export?status=all"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-indigo-500"
          >
            <Download className="h-3.5 w-3.5" />
            Export All CSV
          </a>
          <a
            href="/api/outbound/export?status=approved"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" />
            Export Approved CSV
          </a>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Queue Rail */}
        <Card className="overflow-hidden lg:col-span-4">
          <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Sequence Queue ({sequences.length})
          </div>
          <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-800/70">
            {sequences.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No outbound drafts yet. Run the chained pipeline from Overview.
              </div>
            ) : (
              sequences.map((seq) => {
                const active = selected?.id === seq.id;
                return (
                  <button
                    key={seq.id}
                    type="button"
                    onClick={() => syncEditor(seq)}
                    className={`w-full p-4 text-left transition ${
                      active ? "bg-indigo-500/12" : "hover:bg-slate-900/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">{seq.company_name}</span>
                      <ScorePill score={seq.qa_score} label="QA" />
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-400">{seq.subject_1}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <StatusBadge status={seq.approval_status} />
                      <span className="font-mono text-[10px] text-slate-500">
                        {seq.sender_mode} • {seq.llm_mode}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Split Editor + Grounding */}
        <div className="space-y-4 lg:col-span-8">
          {!selected ? (
            <Card className="p-10 text-center text-sm text-slate-500">
              Select an outbound sequence to review and edit.
            </Card>
          ) : (
            <>
              {/* Header Bar */}
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-white">{selected.company_name}</h2>
                      <span className="font-mono text-xs text-slate-400">{selected.domain}</span>
                      <StatusBadge status={selected.approval_status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      To: {selected.decision_maker?.full_name || "Founding Team"} (
                      {selected.decision_maker?.role || "Founder"}) •{" "}
                      <span className="font-mono text-slate-300">
                        {selected.decision_maker?.email_candidate || "email pending"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={regenerating}
                      onClick={() =>
                        void handleRegenerate(
                          selected.sender_mode === "founder" ? "demo_pitch" : "founder"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-indigo-500 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Switch to {selected.sender_mode === "founder" ? "Demo Pitch" : "Founder"} Voice
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-slate-500"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave("rejected")}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave("approved")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  </div>
                </div>
              </Card>

              <div className="grid gap-4 md:grid-cols-12">
                {/* Grounding + QA Breakdown */}
                <Card className="space-y-4 p-4 md:col-span-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        Anti-Slop QA Audit
                      </div>
                      <ScorePill score={selected.qa_score} label="/100" />
                    </div>
                    {qaBreakdown ? (
                      <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-[11px]">
                        <div className="rounded bg-[#0B0E14] p-2 text-slate-300">
                          Touch 1: {qaBreakdown.word_count_touch_1}w
                        </div>
                        <div className="rounded bg-[#0B0E14] p-2 text-slate-300">
                          Brevity: {qaBreakdown.brevity_score}/25
                        </div>
                        <div className="rounded bg-[#0B0E14] p-2 text-slate-300">
                          No Cliché: {qaBreakdown.cliche_score}/25
                        </div>
                        <div className="rounded bg-[#0B0E14] p-2 text-slate-300">
                          Grounded: {qaBreakdown.grounding_score}/35
                        </div>
                      </div>
                    ) : null}
                    {qaFailures.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-xs text-amber-300">
                        {qaFailures.map((f, i) => (
                          <li key={i} className="rounded bg-amber-500/10 px-2 py-1">
                            {f}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Verified Evidence Citations
                    </div>
                    <div className="mt-2 space-y-2">
                      {selected.evidence_refs.map((ref, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B0E14] p-2.5 text-xs"
                        >
                          <div className="text-slate-200">{ref.claim}</div>
                          <div className="mt-1 font-mono text-[10px] text-emerald-400">
                            {ref.source_type}: {ref.verified_value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>

                {/* Message Editor */}
                <Card className="p-4 md:col-span-7">
                  <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
                    {(
                      [
                        ["body_1", "Touch 1 (Day 0)"],
                        ["body_2", "Touch 2 (Day 3)"],
                        ["body_3", "Touch 3 (Day 6)"],
                        ["social_dm", "X / LinkedIn DM"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTouchTab(key)}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                          touchTab === key
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-900 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 space-y-3">
                    {touchTab === "body_1" ? (
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-400">
                          Subject Line
                        </label>
                        <input
                          type="text"
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        />
                      </div>
                    ) : null}

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Message Copy (edits auto-rescore QA on Save)
                      </label>
                      <textarea
                        rows={11}
                        value={
                          touchTab === "body_1"
                            ? body1
                            : touchTab === "body_2"
                              ? body2
                              : touchTab === "body_3"
                                ? body3
                                : socialDm
                        }
                        onChange={(e) => {
                          const v = e.target.value;
                          if (touchTab === "body_1") setBody1(v);
                          else if (touchTab === "body_2") setBody2(v);
                          else if (touchTab === "body_3") setBody3(v);
                          else setSocialDm(v);
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] p-3 text-sm leading-relaxed text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </div>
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
