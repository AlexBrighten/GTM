export interface PitchProfile {
  id: number;
  name: string;
  slug: string;
  product_name: string;
  product_domain: string;
  sender_name: string;
  sender_role: string;
  value_prop: string;
  pricing_summary: string;
  has_free_tier: boolean;
  target_roles: string[];
  cta_prompt: string;
  is_active: boolean;
  updated_at: string;
}

export interface OverviewMetrics {
  total_companies: number;
  high_fit_companies: number;
  total_signals: number;
  researched_accounts: number;
  total_drafts: number;
  approved_drafts: number;
  avg_qa_score: number;
  active_llm_provider: string;
  dry_run: boolean;
  active_profile: PitchProfile | null;
  latest_run: PipelineRun | null;
}

export interface PipelineRun {
  id: number;
  source: string;
  batch_filter: string | null;
  limit_accounts: number;
  sender_mode: string;
  status: string;
  current_stage: string;
  stats: Record<string, number>;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface SignalItem {
  id: number;
  source: string;
  category: string;
  title: string;
  evidence_url: string | null;
  raw_snippet: string;
  weight: number;
}

export interface CompanySignalRow {
  id: number;
  name: string;
  domain: string;
  website_url: string;
  yc_batch: string | null;
  yc_url: string | null;
  one_liner: string | null;
  industries: string[];
  team_size: number | null;
  stage: string | null;
  icp_score: number;
  score_reasons: string[];
  status: string;
  signals: SignalItem[];
}

export interface AccountSummary {
  id: number;
  name: string;
  domain: string;
  website_url: string;
  yc_batch: string | null;
  team_size: number | null;
  icp_score: number;
  status: string;
  summary: string;
  pricing_model: string;
  recommended_tier: string;
  tech_stack: string[];
  github_metrics: Record<string, unknown>;
  decision_maker_count: number;
  llm_mode: string;
  researched_at: string;
}

export interface DecisionMaker {
  id: number;
  full_name: string;
  role: string;
  source: string;
  github_url: string | null;
  linkedin_url: string | null;
  x_url: string | null;
  email_candidate: string | null;
  confidence: string;
}

export interface AccountDetail {
  company: {
    id: number;
    name: string;
    domain: string;
    website_url: string;
    yc_batch: string | null;
    yc_url: string | null;
    one_liner: string | null;
    industries: string[];
    team_size: number | null;
    stage: string | null;
    icp_score: number;
    score_reasons: string[];
    status: string;
  };
  signals: SignalItem[];
  dossier: {
    id: number;
    summary: string;
    pricing_model: string;
    tech_stack: string[];
    dns_info: {
      email_provider?: string;
      mx_hosts?: string[];
      verified_saas_txt?: string[];
    };
    github_metrics: {
      found?: boolean;
      org?: string;
      org_url?: string;
      public_repos?: number;
      top_languages?: string[];
      latest_push_at?: string;
      top_repos?: Array<{
        name: string;
        description: string;
        language: string;
        stars: number;
        open_issues: number;
        pushed_at: string;
        url: string;
      }>;
    };
    pain_points: Array<{ title: string; evidence: string; impact: string }>;
    workflow_matches: Array<{
      agent_role: string;
      workflow_pitch: string;
      replaces_or_defers: string;
    }>;
    recommended_tier: string;
    citations: Array<{ url: string; snippet: string }>;
    llm_mode: string;
    researched_at: string;
  } | null;
  decision_makers: DecisionMaker[];
  sequences: Array<{
    id: number;
    sender_mode: string;
    subject_1: string;
    qa_score: number;
    approval_status: string;
  }>;
}

export interface OutboundSequenceRow {
  id: number;
  company_id: number;
  company_name: string;
  domain: string;
  icp_score: number;
  recommended_tier: string;
  tech_stack: string[];
  decision_maker: {
    id: number;
    full_name: string;
    role: string;
    email_candidate: string | null;
    confidence: string;
  } | null;
  sender_mode: string;
  subject_1: string;
  body_1: string;
  body_2: string;
  body_3: string;
  social_dm: string;
  evidence_refs: Array<{
    claim: string;
    source_type: string;
    verified_value: string;
  }>;
  qa_score: number;
  qa_details: {
    breakdown?: {
      word_count_touch_1?: number;
      brevity_score?: number;
      cliche_score?: number;
      matched_cliches?: string[];
      grounding_score?: number;
      cited_tech?: string[];
      cited_repos?: string[];
      ungrounded_refs?: string[];
      cta_score?: number;
    };
    failures?: string[];
  };
  approval_status: string;
  llm_mode: string;
  updated_at: string;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || `HTTP ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  getOverview: () => apiFetch<OverviewMetrics>("/api/overview"),
  testLlm: () =>
    apiFetch<{ ok: boolean; provider: string; model: string | null; error: string | null }>(
      "/api/llm/test",
      { method: "POST" }
    ),
  listProfiles: () => apiFetch<PitchProfile[]>("/api/profiles"),
  createProfile: (body: {
    name: string;
    product_name: string;
    product_domain: string;
    sender_name: string;
    sender_role: string;
    value_prop: string;
    pricing_summary: string;
    has_free_tier: boolean;
    cta_prompt: string;
    activate?: boolean;
  }) =>
    apiFetch<PitchProfile>("/api/profiles", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateProfile: (
    profileId: number,
    body: Partial<{
      name: string;
      product_name: string;
      product_domain: string;
      sender_name: string;
      sender_role: string;
      value_prop: string;
      pricing_summary: string;
      has_free_tier: boolean;
      cta_prompt: string;
    }>
  ) =>
    apiFetch<PitchProfile>(`/api/profiles/${profileId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  activateProfile: (profileId: number) =>
    apiFetch<PitchProfile>(`/api/profiles/${profileId}/activate`, {
      method: "POST",
    }),
  getRuns: () => apiFetch<PipelineRun[]>("/api/runs"),
  startRun: (body: {
    source: string;
    batch_filter?: string | null;
    limit_accounts: number;
    min_icp_score: number;
    sender_mode: string;
    profile_id?: number | null;
    use_demo_fallback: boolean;
  }) =>
    apiFetch<PipelineRun>("/api/runs", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getSignals: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch<CompanySignalRow[]>(`/api/signals?${qs}`);
  },
  importCompanies: (
    items: Array<{
      name: string;
      website_url: string;
      note: string;
      team_size?: number | null;
      yc_batch?: string | null;
    }>
  ) =>
    apiFetch<{ imported_count: number }>("/api/companies/import", {
      method: "POST",
      body: JSON.stringify(items),
    }),
  researchCompany: (companyId: number, senderMode = "founder") =>
    apiFetch<{ company_id: number; dossier_id: number; sequence_id: number | null }>(
      `/api/companies/${companyId}/research?generate_outbound=true&sender_mode=${encodeURIComponent(
        senderMode
      )}`,
      { method: "POST" }
    ),
  getAccounts: () => apiFetch<AccountSummary[]>("/api/accounts"),
  getAccountDetail: (companyId: number) =>
    apiFetch<AccountDetail>(`/api/accounts/${companyId}`),
  getOutbound: (status = "all") =>
    apiFetch<OutboundSequenceRow[]>(`/api/outbound?status=${encodeURIComponent(status)}`),
  regenerateOutbound: (companyId: number, senderMode: string) =>
    apiFetch<OutboundSequenceRow>(
      `/api/outbound/${companyId}/generate?sender_mode=${encodeURIComponent(senderMode)}`,
      { method: "POST" }
    ),
  updateOutbound: (
    seqId: number,
    payload: Partial<{
      subject_1: string;
      body_1: string;
      body_2: string;
      body_3: string;
      social_dm: string;
      approval_status: string;
    }>
  ) =>
    apiFetch<OutboundSequenceRow>(`/api/outbound/${seqId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
