import React from "react";

export function ScorePill({ score, label }: { score: number; label?: string }) {
  const tone =
    score >= 80
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : score >= 60
        ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
        : "bg-amber-500/15 text-amber-300 border-amber-500/30";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${tone}`}
    >
      {label ? <span className="text-slate-400">{label}</span> : null}
      {score}
    </span>
  );
}

const CATEGORY_MAP: Record<string, { label: string; cls: string }> = {
  OPS_REVOPS_EA: {
    label: "Ops / RevOps",
    cls: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  },
  GTM_SDR_GROWTH: {
    label: "GTM / SDR",
    cls: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  },
  ENG_JUNIOR_QA_SUPPORT: {
    label: "Eng / QA / Support",
    cls: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  },
  LEAN_BATCH_SIGNAL: {
    label: "Lean Batch",
    cls: "bg-slate-700/40 text-slate-300 border-slate-600/50",
  },
};

export function CategoryBadge({ category }: { category: string }) {
  const cfg = CATEGORY_MAP[category] || {
    label: category,
    cls: "bg-slate-800 text-slate-300 border-slate-700",
  };
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    exported: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    completed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    draft: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    drafted: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    researched: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    discovered: "bg-slate-800 text-slate-300 border-slate-700",
    running: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    failed: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${
        styles[status] || "bg-slate-800 text-slate-300 border-slate-700"
      }`}
    >
      {status}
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
    <div className={`rounded-xl border border-slate-800/80 bg-[#11151E] ${className}`}>
      {children}
    </div>
  );
}
