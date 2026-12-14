import React from "react";

export function ScorePill({ score, label }: { score: number; label?: string }) {
  const tone =
    score >= 80
      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
      : score >= 60
        ? "border-[#0070F3]/35 bg-[#0070F3]/10 text-[#3291FF]"
        : "border-amber-500/25 bg-amber-500/10 text-amber-400";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${tone}`}
    >
      {label ? <span className="opacity-70">{label}</span> : null}
      {score}
    </span>
  );
}

const CATEGORY_MAP: Record<string, { label: string; cls: string }> = {
  OPS_REVOPS_EA: {
    label: "Ops / RevOps",
    cls: "border-[#333333] bg-[#141414] text-[#EDEDED]",
  },
  GTM_SDR_GROWTH: {
    label: "GTM / SDR",
    cls: "border-[#0070F3]/30 bg-[#0070F3]/10 text-[#3291FF]",
  },
  ENG_JUNIOR_QA_SUPPORT: {
    label: "Eng / QA / Support",
    cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
  },
  LEAN_BATCH_SIGNAL: {
    label: "Lean Batch",
    cls: "border-[#2A2A2A] bg-[#0F0F0F] text-[#A1A1A1]",
  },
};

export function CategoryBadge({ category }: { category: string }) {
  const cfg = CATEGORY_MAP[category] || {
    label: category,
    cls: "border-[#2A2A2A] bg-[#0F0F0F] text-[#A1A1A1]",
  };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const dotColors: Record<string, string> = {
    approved: "bg-emerald-400",
    exported: "bg-emerald-400",
    completed: "bg-emerald-400",
    draft: "bg-amber-400",
    drafted: "bg-[#3291FF]",
    researched: "bg-[#3291FF]",
    discovered: "bg-[#737373]",
    running: "bg-[#3291FF] animate-pulse",
    rejected: "bg-rose-500",
    failed: "bg-rose-500",
  };
  const labels: Record<string, string> = {
    completed: "Ready",
    running: "Building",
    failed: "Error",
  };

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#0A0A0A] px-2.5 py-0.5 text-[11px] font-medium text-[#D4D4D4]">
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[status] || "bg-[#737373]"}`} />
      <span className="capitalize">{labels[status] || status}</span>
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-[#242424] bg-[#0A0A0A] ${className}`}>
      {children}
    </div>
  );
}
