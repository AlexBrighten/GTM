import { useState } from "react";
import { Building2, LayoutDashboard, Radar, Send, TerminalSquare } from "lucide-react";
import { AccountsPage } from "./pages/AccountsPage";
import { OutboundPage } from "./pages/OutboundPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SignalsPage } from "./pages/SignalsPage";

type TabKey = "overview" | "signals" | "accounts" | "outbound";

export function App() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [outboundCompanyId, setOutboundCompanyId] = useState<number | null>(null);

  const navItems: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { key: "overview", label: "Overview & Runner", icon: LayoutDashboard },
    { key: "signals", label: "Buying Signals", icon: Radar },
    { key: "accounts", label: "Atlas Dossiers", icon: Building2 },
    { key: "outbound", label: "Outbound Studio", icon: Send },
  ];

  const handleOpenAccount = (companyId: number) => {
    setSelectedAccountId(companyId);
    setTab("accounts");
  };

  const handleOpenOutbound = (companyId: number) => {
    setOutboundCompanyId(companyId);
    setTab("outbound");
  };

  return (
    <div className="flex min-h-screen bg-[#090B10] text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800/80 bg-[#0C0F16] p-4 md:flex">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <TerminalSquare className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white leading-tight">TCC GTM Engine</div>
            <div className="font-mono text-[10px] text-slate-400">Signals → Atlas → Outbound</div>
          </div>
        </div>

        <nav className="mt-6 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-600/15 text-indigo-300 border border-indigo-500/30"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-200 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="rounded-lg border border-slate-800 bg-[#090B10] p-3 text-[11px] text-slate-400">
          <div className="font-medium text-slate-200">Target Wedge</div>
          <div className="mt-1 leading-relaxed">
            Built for <span className="font-mono text-slate-200">thecompany.company</span> ($40–$200/mo paid plans, no free tier).
          </div>
        </div>
      </aside>

      {/* Mobile Top Nav */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#0C0F16] px-4 py-3 md:hidden">
          <span className="font-semibold text-white">TCC GTM Engine</span>
          <div className="flex gap-1">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded px-2 py-1 text-xs ${
                  tab === item.key ? "bg-indigo-600 text-white" : "text-slate-400"
                }`}
              >
                {item.label.split(" ")[0]}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 p-5 md:p-7 max-w-[1440px] w-full mx-auto">
          {tab === "overview" ? <OverviewPage onNavigate={setTab} /> : null}
          {tab === "signals" ? <SignalsPage onOpenAccount={handleOpenAccount} /> : null}
          {tab === "accounts" ? (
            <AccountsPage
              selectedCompanyId={selectedAccountId}
              onSelectCompany={setSelectedAccountId}
              onOpenOutbound={handleOpenOutbound}
            />
          ) : null}
          {tab === "outbound" ? <OutboundPage preferredCompanyId={outboundCompanyId} /> : null}
        </main>
      </div>
    </div>
  );
}

export default App;
