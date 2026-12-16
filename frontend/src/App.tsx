import { useEffect, useState } from "react";
import { Building2, ExternalLink, Home, LayoutGrid, Radar, Send, SlidersHorizontal } from "lucide-react";
import { api, OverviewMetrics } from "./api/client";
import { ProfileModal } from "./components/ProfileModal";
import { AccountsPage } from "./pages/AccountsPage";
import { LandingPage } from "./pages/LandingPage";
import { OutboundPage } from "./pages/OutboundPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SignalsPage } from "./pages/SignalsPage";

type TabKey = "overview" | "signals" | "accounts" | "outbound";

function readInitialMode(): { view: "landing" | "dashboard"; tab: TabKey } {
  const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (hash === "overview" || hash === "signals" || hash === "accounts" || hash === "outbound") {
    return { view: "dashboard", tab: hash };
  }
  if (hash === "dashboard") {
    return { view: "dashboard", tab: "overview" };
  }
  return { view: "landing", tab: "overview" };
}

export function App() {
  const initial = readInitialMode();
  const [view, setView] = useState<"landing" | "dashboard">(initial.view);
  const [tab, setTab] = useState<TabKey>(initial.tab);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [outboundCompanyId, setOutboundCompanyId] = useState<number | null>(null);
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const refreshHeaderMetrics = () => {
    api
      .getOverview()
      .then((ov) => setOverview(ov))
      .catch(() => {
        // handled inside page views
      });
  };

  useEffect(() => {
    refreshHeaderMetrics();
  }, [tab, view]);

  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialMode();
      setView(next.view);
      setTab(next.tab);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigateDashboard = (nextTab: TabKey = "overview", openProfile = false) => {
    setView("dashboard");
    setTab(nextTab);
    window.location.hash = `#/${nextTab}`;
    if (openProfile) {
      setProfileModalOpen(true);
    }
  };

  const navigateLanding = () => {
    setView("landing");
    window.location.hash = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navItems: Array<{ key: TabKey; label: string; count?: number; icon: typeof LayoutGrid }> = [
    { key: "overview", label: "Overview", icon: LayoutGrid },
    { key: "signals", label: "Buying Signals", count: overview?.total_companies, icon: Radar },
    { key: "accounts", label: "Account Dossiers", count: overview?.researched_accounts, icon: Building2 },
    { key: "outbound", label: "Outbound Studio", count: overview?.total_drafts, icon: Send },
  ];

  const handleOpenAccount = (companyId: number) => {
    setSelectedAccountId(companyId);
    navigateDashboard("accounts");
  };

  const handleOpenOutbound = (companyId: number) => {
    setOutboundCompanyId(companyId);
    navigateDashboard("outbound");
  };

  const activeProfile = overview?.active_profile;

  return (
    <>
      {view === "landing" ? (
        <LandingPage overview={overview} onEnterDashboard={navigateDashboard} />
      ) : (
        <div className="min-h-screen bg-black text-[#EDEDED]">
          {/* Vercel-style Sticky Top Header */}
          <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-6">
              {/* Breadcrumb Workspace / Active Pitch Identity */}
              <div className="flex items-center gap-2.5 text-sm">
                <button
                  type="button"
                  onClick={navigateLanding}
                  title="Back to Landing Page"
                  aria-label="Back to Landing Page"
                  className="flex items-center justify-center text-white transition hover:opacity-80"
                >
                  <svg width="20" height="18" viewBox="0 0 76 65" fill="currentColor">
                    <path d="M37.5274 0L75.0548 65H0L37.5274 0Z" />
                  </svg>
                </button>
                <span className="text-[#3A3A3A]">/</span>
                <span className="font-semibold tracking-tight text-white">gtm-engine</span>
                <span className="text-[#3A3A3A]">/</span>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] px-2.5 py-1 text-xs font-medium text-[#EDEDED] transition hover:border-[#404040] hover:bg-[#141414]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="max-w-[180px] truncate">
                    {activeProfile?.name || "Default Pitch"}
                  </span>
                  <SlidersHorizontal className="h-3 w-3 text-[#737373]" />
                </button>
              </div>

              {/* Right Utility Status Strip */}
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={navigateLanding}
                  className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#262626] bg-[#0A0A0A] px-2.5 py-1 text-xs font-medium text-[#A1A1A1] transition hover:border-[#404040] hover:text-white"
                >
                  <Home className="h-3 w-3" />
                  Landing
                </button>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#0A0A0A] px-2.5 py-1 font-mono text-[11px] text-[#A1A1A1]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      overview?.active_llm_provider && overview.active_llm_provider !== "mock"
                        ? "bg-emerald-400"
                        : "bg-amber-400"
                    }`}
                  />
                  {overview?.active_llm_provider || "..."}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#0A0A0A] px-2.5 py-1 font-mono text-[11px] text-[#D4D4D4]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {overview?.dry_run === false ? "Live Send" : "Dry-Run"}
                </span>
                <a
                  href="/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="hidden md:inline-flex items-center gap-1 rounded-md border border-[#262626] bg-[#0A0A0A] px-2.5 py-1 text-xs font-medium text-[#A1A1A1] transition hover:border-[#404040] hover:text-white"
                >
                  API
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Vercel-style Underline Sub-Navigation */}
            <div className="border-b border-[#1F1F1F]">
              <nav className="mx-auto flex max-w-[1280px] items-center gap-1 overflow-x-auto px-4 sm:px-6">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigateDashboard(item.key)}
                      className={`relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-[13px] font-medium transition ${
                        active ? "text-white" : "text-[#888888] hover:text-[#EDEDED]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                      {typeof item.count === "number" ? (
                        <span
                          className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                            active ? "bg-[#262626] text-white" : "bg-[#141414] text-[#888888]"
                          }`}
                        >
                          {item.count}
                        </span>
                      ) : null}
                      {active ? (
                        <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-white" />
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>
          </header>

          {/* Main Centered Container */}
          <main className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6">
            {tab === "overview" ? (
              <OverviewPage
                onNavigate={(next) => navigateDashboard(next)}
                onMetricsChange={refreshHeaderMetrics}
                onOpenProfileModal={() => setProfileModalOpen(true)}
              />
            ) : null}
            {tab === "signals" ? (
              <SignalsPage onOpenAccount={handleOpenAccount} onDataChange={refreshHeaderMetrics} />
            ) : null}
            {tab === "accounts" ? (
              <AccountsPage
                selectedCompanyId={selectedAccountId}
                onSelectCompany={setSelectedAccountId}
                onOpenOutbound={handleOpenOutbound}
                activeProductName={activeProfile?.product_name}
              />
            ) : null}
            {tab === "outbound" ? (
              <OutboundPage preferredCompanyId={outboundCompanyId} onDataChange={refreshHeaderMetrics} />
            ) : null}
          </main>
        </div>
      )}

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onChanged={refreshHeaderMetrics}
      />
    </>
  );
}

export default App;
