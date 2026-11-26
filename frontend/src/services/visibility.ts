// frontend/src/services/visibility.ts
import { apiService } from './api';

export type Sentiment = 'positive' | 'neutral' | 'negative' | 'not_mentioned';
export type Role = 'admin' | 'analyst' | 'viewer';

export interface Me {
  id: string;
  email: string;
  role: Role;
}

export interface BrandRef {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface ProviderStats {
  runs: number;
  mentioned: number;
  mention_rate: number | null;
}

export interface Summary {
  brand_id: string;
  period_days: number;
  runs: number;
  mention_rate: number | null;
  previous_mention_rate: number | null;
  recommendation_rate: number | null;
  avg_list_rank: number | null;
  sentiment: Partial<Record<Sentiment, number>>;
  avg_sentiment_score: number | null;
  by_provider: Record<string, ProviderStats>;
  share_of_voice: Record<string, number | null>;
  top_sources: { url: string; count: number }[];
}

export interface TrendWeek {
  week: string;
  overall: number | null;
  by_provider: Record<string, number | null>;
}

export interface Trend {
  providers: string[];
  weeks: TrendWeek[];
}

export interface MatrixCell {
  runs: number;
  mention_rate: number | null;
  last_run_id: string;
  last_mentioned: boolean;
  last_list_rank: number | null;
  last_sentiment: Sentiment | null;
}

export interface MatrixRow {
  prompt_id: string;
  text: string;
  cells: Record<string, MatrixCell | null>;
}

export interface Matrix {
  providers: string[];
  rows: MatrixRow[];
}

export interface Run {
  id: string;
  prompt_id: string;
  provider: string;
  model: string;
  created_at: string;
  brand_mentioned: boolean;
  mention_order: number | null;
  list_rank: number | null;
  recommended: boolean | null;
  sentiment: Sentiment | null;
  sentiment_score: number | null;
  competitors_mentioned: string[];
  claims: string[];
  summary: string | null;
  sources: { url: string; title: string }[];
  answer_text: string | null;
  error: string | null;
}

export interface VisibilityConfig {
  brand_id: string;
  aliases: string[];
  competitors: string[];
}

export interface Question {
  id: string;
  text: string;
  is_active: boolean;
  created_at: string | null;
}

export interface ImportResult {
  id: string;
  provider: string;
  brand_mentioned: boolean;
  list_rank: number | null;
  competitors_mentioned: string[];
  sources: number;
}

export interface UserAccount {
  id: string;
  email: string;
  role: Role;
  is_active: boolean;
}

/* ---- Transport ---- */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** FastAPI errors: {"detail": "text"} or {"detail": [{"msg": "...", "loc": [...]}]} */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail) && body.detail.length) {
      return body.detail.map((d: { msg?: string }) => (d.msg ?? '').replace(/^Value error, /, '')).join(' · ');
    }
  } catch {
    /* not JSON */
  }
  return `Request failed (${response.status})`;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiService.request(path, init);
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const enc = encodeURIComponent;
const vb = (brandId: string) => `/visibility/brands/${enc(brandId)}`;

export const api = {
  me: () => call<Me>('/auth/me'),

  brands: () => call<BrandRef[]>('/brands'),
  createBrand: (b: { name: string; industry?: string | null; website?: string | null }) =>
    call<BrandRef>('/brands', json('POST', b)),
  updateBrand: (id: string, b: { name?: string; industry?: string | null; website?: string | null }) =>
    call<BrandRef>(`/brands/${enc(id)}`, json('PATCH', b)),
  archiveBrand: (id: string) => call<void>(`/brands/${enc(id)}`, { method: 'DELETE' }),

  config: (brandId: string) => call<VisibilityConfig>(`${vb(brandId)}/config`),
  saveConfig: (brandId: string, c: { aliases: string[]; competitors: string[] }) =>
    call<VisibilityConfig>(`${vb(brandId)}/config`, json('PUT', c)),

  questions: (brandId: string) => call<Question[]>(`${vb(brandId)}/prompts`),
  addQuestion: (brandId: string, text: string) => call<Question>(`${vb(brandId)}/prompts`, json('POST', { text })),
  updateQuestion: (brandId: string, id: string, patch: { text?: string; is_active?: boolean }) =>
    call<Question>(`${vb(brandId)}/prompts/${enc(id)}`, json('PATCH', patch)),
  removeQuestion: (brandId: string, id: string) =>
    call<void>(`${vb(brandId)}/prompts/${enc(id)}`, { method: 'DELETE' }),

  importAnswers: (
    brandId: string,
    body: { prompt_id: string; asked_at?: string; answers: { provider: string; text: string }[] },
  ) => call<ImportResult[]>(`${vb(brandId)}/import`, json('POST', body)),
  deleteRun: (brandId: string, runId: string) => call<void>(`${vb(brandId)}/runs/${enc(runId)}`, { method: 'DELETE' }),

  summary: (brandId: string, days: number) => call<Summary>(`${vb(brandId)}/summary?days=${days}`),
  trend: (brandId: string, days: number) => call<Trend>(`${vb(brandId)}/trend?days=${days}`),
  matrix: (brandId: string, days: number) => call<Matrix>(`${vb(brandId)}/matrix?days=${days}`),
  runs: (brandId: string, opts: { promptId?: string; provider?: string; limit?: number } = {}) => {
    const q = new URLSearchParams({ limit: String(opts.limit ?? 50) });
    if (opts.promptId) q.set('prompt_id', opts.promptId);
    if (opts.provider) q.set('provider', opts.provider);
    return call<Run[]>(`${vb(brandId)}/runs?${q}`);
  },

  users: () => call<UserAccount[]>('/auth/users'),
  createUser: (u: { email: string; password: string; role: Role }) => call<UserAccount>('/auth/users', json('POST', u)),
  deactivateUser: (id: string) => call<UserAccount>(`/auth/users/${enc(id)}/deactivate`, { method: 'POST' }),
};

/* ---- Presentation helpers shared by the components ---- */

export const KNOWN_PROVIDERS = ['chatgpt', 'claude', 'gemini', 'perplexity'] as const;

export const PROVIDER_LABEL: Record<string, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  perplexity: 'Perplexity',
};

/** Where to ask each assistant for free, for the paste-in flow */
export const PROVIDER_URL: Record<string, string> = {
  chatgpt: 'https://chatgpt.com/',
  claude: 'https://claude.ai/new',
  gemini: 'https://gemini.google.com/app',
  perplexity: 'https://www.perplexity.ai/',
};

/** Fixed colour per assistant (never by rank) - CSS variables defined in globals.css */
export const providerColor = (p: string) =>
  (KNOWN_PROVIDERS as readonly string[]).includes(p) ? `var(--s-${p})` : 'var(--ink-3)';

export const providerLabel = (p: string) => PROVIDER_LABEL[p] ?? p.replace(/\b\w/g, (c) => c.toUpperCase());

export const pct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '–' : `${(v * 100).toFixed(digits)}%`;

export const fmtDate = (iso: string, withYear = false) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });

export const hostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export const urlPath = (url: string) => {
  try {
    return new URL(url).pathname;
  } catch {
    return '';
  }
};

/** Source URLs come from AI output (untrusted): only ever link to http(s). */
export const safeHref = (url: string): string | undefined => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
};
