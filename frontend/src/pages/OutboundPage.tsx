import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, OutboundSequenceRow } from "../api/client";
import { Card, ScorePill, StatusBadge } from "../components/Badges";

interface OutboundPageProps {
  preferredCompanyId: number | null;
  onDataChange?: () => void;
}

type TouchTab = "body_1" | "body_2" | "body_3" | "social_dm";

export function OutboundPage({ preferredCompanyId, onDataChange }: OutboundPageProps) {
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
    onDataChange?.();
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
      onDataChange?.();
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F1F1F] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Outbound Studio</h1>
          <p className="mt-1 text-sm text-[#888888]">
            Review evidence-grounded multi-touch drafts, audit anti-slop scores, approve, and export CSV.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[#242424] bg-[#0A0A0A] p-0.5 text-xs">
            {(
              [
                ["all", "All"],
                ["draft", "Drafts"],
                ["approved", "Approved"],
                ["rejected", "Rejected"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded px-2.5 py-1 font-medium transition ${
                  statusFilter === val
                    ? "bg-[#1F1F1F] text-white"
                    : "text-[#888888] hover:text-[#D4D4D4]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <a
            href="/api/outbound/export?status=all"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] px-3 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
          >
            <Download className="h-3.5 w-3.5" />
            Export All
          </a>
          <a
            href="/api/outbound/export?status=approved"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Approved CSV
          </a>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Queue Rail */}
        <Card className="overflow-hidden lg:col-span-4">
          <div className="border-b border-[#1F1F1F] px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-[#737373]">
            Sequence Queue ({sequences.length})
          </div>
          <div className="max-h-[650px] overflow-y-auto divide-y divide-[#1F1F1F]">
            {sequences.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#666666]">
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
                      active ? "bg-[#141414]" : "hover:bg-[#0F0F0F]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">{seq.company_name}</span>
                      <ScorePill score={seq.qa_score} label="QA" />
                    </div>
                    <div className="mt-1 truncate text-xs text-[#888888]">{seq.subject_1}</div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <StatusBadge status={seq.approval_status} />
                      <span className="font-mono text-[10px] text-[#666666]">
                        {seq.sender_mode} · {seq.llm_mode}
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
            <Card className="p-12 text-center text-xs text-[#666666]">
              Select an outbound sequence to review and edit.
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-base font-semibold tracking-tight text-white">
                        {selected.company_name}
                      </h2>
                      <span className="font-mono text-xs text-[#737373]">{selected.domain}</span>
                      <StatusBadge status={selected.approval_status} />
                    </div>
                    <div className="mt-1 text-xs text-[#888888]">
                      To: {selected.decision_maker?.full_name || "Founding Team"} (
                      {selected.decision_maker?.role || "Founder"}) ·{" "}
                      <span className="font-mono text-[#D4D4D4]">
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262626] bg-black px-2.5 text-xs text-[#D4D4D4] transition hover:border-[#404040] hover:text-white disabled:opacity-50"
                    >
                      {regenerating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {selected.sender_mode === "founder" ? "Audit / Demo" : "Direct Pitch"} Voice
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-[#262626] bg-black px-2.5 text-xs text-[#D4D4D4] transition hover:border-[#404040] hover:text-white"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave("rejected")}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-2.5 text-xs text-rose-400 transition hover:bg-rose-500/20"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave("approved")}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-white px-3 text-xs font-medium text-black transition hover:bg-[#E5E5E5]"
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
                      <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        Anti-Slop QA Audit
                      </div>
                      <ScorePill score={selected.qa_score} label="/100" />
                    </div>
                    {qaBreakdown ? (
                      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#242424] bg-[#1F1F1F] font-mono text-[11px]">
                        <div className="bg-black p-2 text-[#D4D4D4]">
                          Touch 1: {qaBreakdown.word_count_touch_1}w
                        </div>
                        <div className="bg-black p-2 text-[#D4D4D4]">
                          Brevity: {qaBreakdown.brevity_score}/25
                        </div>
                        <div className="bg-black p-2 text-[#D4D4D4]">
                          No Cliché: {qaBreakdown.cliche_score}/25
                        </div>
                        <div className="bg-black p-2 text-[#D4D4D4]">
                          Grounded: {qaBreakdown.grounding_score}/35
                        </div>
                      </div>
                    ) : null}
                    {qaFailures.length > 0 ? (
                      <ul className="mt-2.5 space-y-1 text-xs text-amber-400">
                        {qaFailures.map((f, i) => (
                          <li
                            key={i}
                            className="rounded border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5"
                          >
                            {f}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                      Verified Evidence Citations
                    </div>
                    <div className="mt-2 space-y-2">
                      {selected.evidence_refs.map((ref, idx) => (
                        <div
                          key={idx}
                          className="rounded-md border border-[#1F1F1F] bg-black p-2.5 text-xs"
                        >
                          <div className="text-[#EDEDED]">{ref.claim}</div>
                          <div className="mt-1 font-mono text-[10px] text-emerald-400">
                            {ref.source_type}: {ref.verified_value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>

                {/* Message Composer with Vercel Underline Tabs */}
                <Card className="overflow-hidden md:col-span-7">
                  <div className="flex border-b border-[#1F1F1F] px-3">
                    {(
                      [
                        ["body_1", "Touch 1 (Day 0)"],
                        ["body_2", "Touch 2 (Day 3)"],
                        ["body_3", "Touch 3 (Day 6)"],
                        ["social_dm", "X / LinkedIn DM"],
                      ] as const
                    ).map(([key, label]) => {
                      const active = touchTab === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTouchTab(key)}
                          className={`relative px-3 py-2.5 text-xs font-medium transition ${
                            active ? "text-white" : "text-[#737373] hover:text-[#D4D4D4]"
                          }`}
                        >
                          {label}
                          {active ? (
                            <span className="absolute inset-x-2 bottom-0 h-[2px] bg-white" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3.5 p-4">
                    {touchTab === "body_1" ? (
                      <div>
                        <label className="mb-1.5 block text-[11px] font-medium text-[#737373]">
                          Subject Line
                        </label>
                        <input
                          type="text"
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          className="h-9 w-full rounded-md border border-[#262626] bg-black px-3 text-sm text-white outline-none transition focus:border-[#525252]"
                        />
                      </div>
                    ) : null}

                    <div>
                      <label className="mb-1.5 block text-[11px] font-medium text-[#737373]">
                        Message Copy (saving re-evaluates QA score)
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
                        className="w-full rounded-md border border-[#262626] bg-black p-3 text-sm leading-relaxed text-[#EDEDED] outline-none transition focus:border-[#525252]"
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
