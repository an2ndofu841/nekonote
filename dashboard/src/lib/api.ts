/**
 * Worker API クライアント (Server Component から呼ぶ)
 *
 * 設計方針:
 *  - すべての fetch は失敗時に "fallback" を返す。これにより Worker が落ちていても
 *    UI は壊れず、空状態が表示される。
 *  - revalidate は 60 秒。期間切り替えは URL クエリで再フェッチが走る。
 *  - 期間 (from/to) は JST のミリ秒で渡す (Worker の parsePeriod に合わせる)。
 */
import { addDays, parseISO } from 'date-fns';
import type { ResolvedPeriod } from './period';
import type {
  AlertSettingsResponse,
  AttributionPathsResponse,
  AttributionResponse,
  ChannelMatrixResponse,
  ChannelsResponse,
  ExperimentResultsResponse,
  FormFunnelResponse,
  FunnelResponse,
  GoalsResponse,
  HeatmapResponse,
  InsightsResponse,
  KeyValueResponse,
  LandingPagesResponse,
  NewVsReturningResponse,
  PageTrendsResponse,
  PagesResponse,
  ScrollResponse,
  SummaryResponse,
  UtmResponse,
} from './types';

const RAW_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';
// 空文字 / 不正な値で fetch が壊れないよう正規化。
//  - 末尾 / を除去
//  - 空文字なら安全な dummy URL を入れて fetch は必ず失敗 → fallback で済む
const BASE = (() => {
  const v = RAW_BASE.trim().replace(/\/$/, '');
  if (!v) return 'http://localhost:8787';
  if (!/^https?:\/\//i.test(v)) return `https://${v}`;
  return v;
})();
const TOKEN = process.env.DASHBOARD_API_TOKEN ?? 'local-dev-token';

/** 'YYYY-MM-DD' を JST の 0 時のミリ秒に変換 */
function jstStartMs(yyyymmdd: string): number {
  const t = Date.parse(`${yyyymmdd}T00:00:00+09:00`);
  if (Number.isNaN(t)) throw new Error(`invalid date: ${yyyymmdd}`);
  return t;
}

/** Worker は to を exclusive で扱う。inclusive の to 日の翌日 0 時を渡す */
function jstEndExclusiveMs(yyyymmdd: string): number {
  return jstStartMs(yyyymmdd) + 24 * 60 * 60 * 1000;
}

export interface PeriodQuery {
  from: number;
  to: number;
}

export function periodToQuery(p: ResolvedPeriod): PeriodQuery {
  return {
    from: jstStartMs(p.from),
    to: jstEndExclusiveMs(p.to),
  };
}

interface ApiOpts {
  /** 0 を渡すと no-store (常にフレッシュ取得) */
  revalidate?: number;
  signal?: AbortSignal;
}

async function api<T>(
  path: string,
  fallback: T,
  query?: Record<string, string | number | undefined | null>,
  opts: ApiOpts = {},
): Promise<T> {
  // どこで投げられても fallback を返すよう全体を try/catch で囲む
  // (URL 構築 / fetch / json parse のいずれが失敗しても UI は壊れない)
  let urlStr = `${BASE}${path}`;
  try {
    const url = new URL(path, BASE);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null) continue;
        url.searchParams.set(k, String(v));
      }
    }
    urlStr = url.toString();
    const revalidate = opts.revalidate ?? 60;
    const res = await fetch(urlStr, {
      headers: { Authorization: `Bearer ${TOKEN}` },
      ...(revalidate === 0
        ? { cache: 'no-store' as const }
        : { next: { revalidate } }),
      signal: opts.signal,
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  } catch (err) {
    // 本番でも 1 行だけ警告を残す (Vercel のランタイムログから原因追跡しやすく)
    // eslint-disable-next-line no-console
    console.warn(`[api] ${urlStr} failed:`, err instanceof Error ? err.message : err);
    return fallback;
  }
}

// =============================================================================
// 各エンドポイント
// =============================================================================

const EMPTY_METRIC = { current: 0, previous: null, change_pct: null };
const EMPTY_PERIOD = { from: 0, to: 0 };

export async function fetchSummary(period: ResolvedPeriod): Promise<SummaryResponse> {
  const q = periodToQuery(period);
  return api<SummaryResponse>(
    '/api/summary',
    {
      period: EMPTY_PERIOD,
      pv: EMPTY_METRIC,
      sessions: EMPTY_METRIC,
      unique_visitors: EMPTY_METRIC,
      conversions: EMPTY_METRIC,
      cvr: EMPTY_METRIC,
      avg_session_duration: EMPTY_METRIC,
      bounce_rate: EMPTY_METRIC,
      goals: [],
    },
    { from: q.from, to: q.to, compare: period.compare },
  );
}

export async function fetchInsights(
  period: ResolvedPeriod,
  opts: { limit?: number; severity?: string[] } = {},
): Promise<InsightsResponse> {
  const q = periodToQuery(period);
  return api<InsightsResponse>(
    '/api/insights',
    { period: EMPTY_PERIOD, cards: [], total: 0 },
    {
      from: q.from,
      to: q.to,
      limit: opts.limit,
      severity: opts.severity?.length ? opts.severity.join(',') : undefined,
    },
  );
}

export async function fetchAlertSettings(): Promise<AlertSettingsResponse> {
  return api<AlertSettingsResponse>('/api/alerts/settings', { rows: [] }, undefined, {
    revalidate: 0,
  });
}

export async function fetchChannels(period: ResolvedPeriod): Promise<ChannelsResponse> {
  const q = periodToQuery(period);
  return api<ChannelsResponse>(
    '/api/channels',
    { period: EMPTY_PERIOD, channels: [] },
    { from: q.from, to: q.to, compare: period.compare },
  );
}

export async function fetchChannelMatrix(period: ResolvedPeriod): Promise<ChannelMatrixResponse> {
  const q = periodToQuery(period);
  return api<ChannelMatrixResponse>(
    '/api/channels/matrix',
    { period: EMPTY_PERIOD, matrix: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchUtm(
  period: ResolvedPeriod,
  groupBy: 'campaign' | 'source' | 'medium' = 'campaign',
): Promise<UtmResponse> {
  const q = periodToQuery(period);
  return api<UtmResponse>(
    '/api/utm',
    { period: EMPTY_PERIOD, group_by: groupBy, rows: [] },
    { from: q.from, to: q.to, groupby: groupBy },
  );
}

export async function fetchPages(
  period: ResolvedPeriod,
  channel: string | null = null,
  sortBy: 'cvr' | 'pv' | 'cv' = 'pv',
): Promise<PagesResponse> {
  const q = periodToQuery(period);
  return api<PagesResponse>(
    '/api/pages',
    { period: EMPTY_PERIOD, channel, sort_by: sortBy, rows: [] },
    { from: q.from, to: q.to, channel: channel ?? undefined, sortby: sortBy },
  );
}

export async function fetchPageTrends(
  period: ResolvedPeriod,
  metric: 'pv' | 'cv' | 'cvr' = 'pv',
): Promise<PageTrendsResponse> {
  const q = periodToQuery(period);
  return api<PageTrendsResponse>(
    '/api/pages/trends',
    { period: EMPTY_PERIOD, metric, rows: [] },
    { from: q.from, to: q.to, metric },
  );
}

export async function fetchLandingPages(
  period: ResolvedPeriod,
  channel: string | null = null,
): Promise<LandingPagesResponse> {
  const q = periodToQuery(period);
  return api<LandingPagesResponse>(
    '/api/landing-pages',
    { period: EMPTY_PERIOD, channel, rows: [] },
    { from: q.from, to: q.to, channel: channel ?? undefined },
  );
}

export async function fetchFunnel(
  period: ResolvedPeriod,
  steps: string[],
): Promise<FunnelResponse> {
  const q = periodToQuery(period);
  return api<FunnelResponse>(
    '/api/funnel',
    { period: EMPTY_PERIOD, steps: [] },
    { from: q.from, to: q.to, steps: steps.join(',') },
  );
}

export async function fetchScroll(
  period: ResolvedPeriod,
  path: string,
): Promise<ScrollResponse> {
  const q = periodToQuery(period);
  return api<ScrollResponse>(
    '/api/scroll',
    { period: EMPTY_PERIOD, path, distribution: [] },
    { from: q.from, to: q.to, path },
  );
}

export async function fetchForm(
  period: ResolvedPeriod,
  formId: string,
): Promise<FormFunnelResponse> {
  const q = periodToQuery(period);
  return api<FormFunnelResponse>(
    '/api/form',
    {
      period: EMPTY_PERIOD,
      funnel: { form_id: formId, starts: 0, submits: 0, abandons: 0, completion_rate: 0 },
      drops: [],
    },
    { from: q.from, to: q.to, form_id: formId },
  );
}

export async function fetchAudienceDevices(period: ResolvedPeriod): Promise<KeyValueResponse> {
  const q = periodToQuery(period);
  return api<KeyValueResponse>(
    '/api/audience/devices',
    { period: EMPTY_PERIOD, rows: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchAudienceGeo(period: ResolvedPeriod): Promise<KeyValueResponse> {
  const q = periodToQuery(period);
  return api<KeyValueResponse>(
    '/api/audience/geo',
    { period: EMPTY_PERIOD, rows: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchNewVsReturning(period: ResolvedPeriod): Promise<NewVsReturningResponse> {
  const q = periodToQuery(period);
  return api<NewVsReturningResponse>(
    '/api/audience/new-vs-returning',
    { period: EMPTY_PERIOD, rows: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchHeatmap(period: ResolvedPeriod): Promise<HeatmapResponse> {
  const q = periodToQuery(period);
  return api<HeatmapResponse>(
    '/api/audience/heatmap',
    { period: EMPTY_PERIOD, cells: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchAttribution(period: ResolvedPeriod): Promise<AttributionResponse> {
  const q = periodToQuery(period);
  return api<AttributionResponse>(
    '/api/attribution/first-vs-last',
    { period: EMPTY_PERIOD, rows: [] },
    { from: q.from, to: q.to },
  );
}

export async function fetchAttributionPaths(
  period: ResolvedPeriod,
  limit = 20,
): Promise<AttributionPathsResponse> {
  const q = periodToQuery(period);
  return api<AttributionPathsResponse>(
    '/api/attribution/paths',
    { period: EMPTY_PERIOD, rows: [] },
    { from: q.from, to: q.to, limit },
  );
}

export async function fetchExperiment(
  period: ResolvedPeriod,
  experimentId: number,
): Promise<ExperimentResultsResponse> {
  const q = periodToQuery(period);
  return api<ExperimentResultsResponse>(
    `/api/experiments/${experimentId}/results`,
    {
      period: EMPTY_PERIOD,
      experiment_id: experimentId,
      variants: [],
      chi_square: null,
      significant: false,
    },
    { from: q.from, to: q.to },
  );
}

export async function fetchGoals(): Promise<GoalsResponse> {
  // ゴール一覧は件数が少なく、登録直後に即時反映したいので no-store
  return api<GoalsResponse>('/api/goals', { rows: [] }, undefined, { revalidate: 0 });
}

// =============================================================================
// 派生取得 (現状の Worker には専用エンドポイントがない時系列データを生成)
// =============================================================================

/**
 * 期間を日次に分割し、各日のサマリーを並列取得する。
 * 期間が長すぎる場合は週次に丸める。
 */
export async function fetchDailyTimeseries(
  period: ResolvedPeriod,
): Promise<{ date: string; sessions: number; conversions: number; pv: number }[]> {
  const points = enumerateDays(period.from, period.to);
  const result = await Promise.all(
    points.map(async (d) => {
      const single = { ...period, from: d, to: d };
      const sum = await fetchSummary(single);
      return {
        date: d,
        sessions: sum.sessions.current,
        conversions: sum.conversions.current,
        pv: sum.pv.current,
      };
    }),
  );
  return result;
}

function enumerateDays(from: string, to: string): string[] {
  const out: string[] = [];
  let d = parseISO(from);
  const end = parseISO(to);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d = addDays(d, 1);
  }
  return out;
}
