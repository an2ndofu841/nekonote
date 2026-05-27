/**
 * Conversion Tracker Worker - エントリーポイント
 * --------------------------------------------------------------------------
 * - POST /collect   : 計測タグからのイベント受信
 * - GET  /health    : ヘルスチェック
 * - GET  /api/*     : ダッシュボード向けの集計 API（Authorization 必須）
 * - scheduled       : 30 分ごとのセッション集約
 * --------------------------------------------------------------------------
 */
import { Hono } from 'hono';
import type { Context } from 'hono';

import { hashIp, isAuthorized } from './auth';
import { classifyChannel, loadChannelRules } from './channel';
import { corsHeaders, isAllowedTrackingOrigin } from './cors';
import { runMorningAlert, runSessionAggregation } from './cron';
import {
  deleteGoal,
  getActiveGoals,
  getAttributionPaths,
  getAudienceBy,
  getChannelBreakdown,
  getChannelLandingMatrix,
  getDayHourHeatmap,
  getExperimentResults,
  getFirstVsLastAttribution,
  getFormFunnel,
  getFunnel,
  getGoalProgress,
  getLandingPages,
  getNewVsReturning,
  getPageBreakdown,
  getPageTrends,
  getScrollDistribution,
  getSummary,
  getUtmBreakdown,
  insertGoal,
  listAlertSettings,
  listGoals,
  prepareInsertEvent,
  updateGoal,
  upsertAlertSetting,
  type InsertEventRow,
} from './db';
import { buildInsights } from './insights';
import { sendSlackTestMessage } from './notify';
import { changePct, parsePeriod, previousPeriod } from './time';
import type { Env, IncomingEvent } from './types';
import { extractDomain, normalizePath, parseUserAgent } from './ua';

type AppContext = { Bindings: Env };
const app = new Hono<AppContext>();

// ---------------------------------------------------------------------------
// CORS（計測 + API 共通）
// ---------------------------------------------------------------------------
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin') ?? null;
  const headers = corsHeaders(origin, c.env);
  if (c.req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  await next();
  for (const [k, v] of Object.entries(headers)) c.res.headers.set(k, v);
});

// ---------------------------------------------------------------------------
// /health
// ---------------------------------------------------------------------------
app.get('/health', (c) => c.text('OK'));

// ---------------------------------------------------------------------------
// /collect (POST)
// ---------------------------------------------------------------------------
app.post('/collect', async (c) => {
  const origin = c.req.header('Origin') ?? null;
  if (!isAllowedTrackingOrigin(origin, c.env)) {
    return c.text('forbidden origin', 403);
  }

  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return c.text('invalid json', 400);
  }
  // 単一イベントでも配列でも受け付ける（計測タグの 100ms バッチ送信に対応）
  const events: IncomingEvent[] = Array.isArray(raw)
    ? (raw as IncomingEvent[])
    : [raw as IncomingEvent];
  if (events.length === 0) return new Response(null, { status: 204 });
  if (events.length > 50) {
    // バッチ上限。多すぎるリクエストは弾く
    return c.text('batch too large', 413);
  }

  const ua = c.req.header('User-Agent') ?? '';
  const cf = (c.req.raw as unknown as { cf?: IncomingRequestCfProperties }).cf;
  const ipHdr = c.req.header('CF-Connecting-IP') ?? c.req.header('x-forwarded-for') ?? '';
  const ipHash = ipHdr ? await hashIp(ipHdr.split(',')[0].trim(), c.env.IP_SALT ?? '') : null;
  const requestHost = origin ? extractDomain(origin) : null;
  const uaInfo = parseUserAgent(ua);
  const rules = await loadChannelRules(c.env);
  const country = (cf?.country as string | undefined) ?? null;
  const region = (cf?.region as string | undefined) ?? null;
  const city = (cf?.city as string | undefined) ?? null;

  const stmts = [];
  for (const body of events) {
    if (
      !body ||
      typeof body !== 'object' ||
      !body.event ||
      !body.session_id ||
      !body.visitor_id
    ) {
      continue;
    }
    const url = body.url ?? null;
    const path = normalizePath(body.url) ?? body.path ?? null;
    const referrerDomain = extractDomain(body.referrer);
    const channel = classifyChannel(
      {
        utm_source: body.utm_source ?? null,
        utm_medium: body.utm_medium ?? null,
        referrer_domain: referrerDomain,
        request_host: requestHost,
      },
      rules,
    );

    const row: InsertEventRow = {
      event: body.event,
      session_id: body.session_id,
      visitor_id: body.visitor_id,
      is_new_visitor: body.is_new_visitor ? 1 : 0,
      url,
      path,
      title: body.title ?? null,
      referrer: body.referrer ?? null,
      referrer_domain: referrerDomain,
      channel,
      utm_source: body.utm_source ?? null,
      utm_medium: body.utm_medium ?? null,
      utm_campaign: body.utm_campaign ?? null,
      utm_content: body.utm_content ?? null,
      utm_term: body.utm_term ?? null,
      props: body.props ? JSON.stringify(body.props) : null,
      country,
      region,
      city,
      device: uaInfo.device,
      browser: uaInfo.browser,
      os: uaInfo.os,
      screen_width: body.screen_width ?? null,
      screen_height: body.screen_height ?? null,
      viewport_width: body.viewport_width ?? null,
      viewport_height: body.viewport_height ?? null,
      ip_hash: ipHash,
      ua,
      ts: body.ts ?? Date.now(),
    };
    stmts.push(prepareInsertEvent(c.env.DB, row));
  }

  if (stmts.length > 0) {
    // waitUntil で非同期化、レスポンスは即時 204
    c.executionCtx.waitUntil(
      c.env.DB.batch(stmts)
        .then(() => undefined)
        .catch(() => undefined),
    );
  }

  return new Response(null, { status: 204 });
});

// ---------------------------------------------------------------------------
// 認証ミドルウェア (/api/* 全体)
// ---------------------------------------------------------------------------
app.use('/api/*', async (c, next) => {
  if (!isAuthorized(c.req.raw, c.env)) {
    return c.text('unauthorized', 401);
  }
  await next();
});

// ---------------------------------------------------------------------------
// /api/summary
// ---------------------------------------------------------------------------
app.get('/api/summary', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const compare = c.req.query('compare') === 'prev_period';
  const prev = compare ? previousPeriod(period) : null;

  const [cur, prevSummary, goals] = await Promise.all([
    getSummary(c.env.DB, period),
    prev ? getSummary(c.env.DB, prev) : Promise.resolve(null),
    getActiveGoals(c.env.DB),
  ]);
  const progress = await getGoalProgress(c.env.DB, period, goals);

  const wrap = (key: keyof typeof cur) => ({
    current: cur[key],
    previous: prevSummary ? prevSummary[key] : null,
    change_pct: prevSummary ? changePct(cur[key] as number, prevSummary[key] as number) : null,
  });

  return c.json({
    period,
    pv: wrap('pv'),
    sessions: wrap('sessions'),
    unique_visitors: wrap('unique_visitors'),
    conversions: wrap('conversions'),
    cvr: wrap('cvr'),
    avg_session_duration: wrap('avg_session_duration'),
    bounce_rate: wrap('bounce_rate'),
    goals: progress,
  });
});

// ---------------------------------------------------------------------------
// /api/channels
// ---------------------------------------------------------------------------
app.get('/api/channels', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const compare = c.req.query('compare') === 'prev_period';
  const prev = compare ? previousPeriod(period) : null;

  const [cur, prevRows] = await Promise.all([
    getChannelBreakdown(c.env.DB, period),
    prev ? getChannelBreakdown(c.env.DB, prev) : Promise.resolve([]),
  ]);
  const prevMap = new Map(prevRows.map((r) => [r.channel, r]));
  const enriched = cur.map((r) => ({
    ...r,
    previous: prevMap.get(r.channel) ?? null,
    change_pct: prevMap.get(r.channel)
      ? changePct(r.sessions, prevMap.get(r.channel)!.sessions)
      : null,
  }));
  return c.json({ period, channels: enriched });
});

app.get('/api/channels/matrix', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const matrix = await getChannelLandingMatrix(c.env.DB, period);
  return c.json({ period, matrix });
});

// ---------------------------------------------------------------------------
// /api/utm
// ---------------------------------------------------------------------------
app.get('/api/utm', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const groupByRaw = c.req.query('groupby') ?? 'campaign';
  const groupBy =
    groupByRaw === 'source' ? 'source' : groupByRaw === 'medium' ? 'medium' : 'campaign';
  const rows = await getUtmBreakdown(c.env.DB, period, groupBy);
  return c.json({ period, group_by: groupBy, rows });
});

// ---------------------------------------------------------------------------
// /api/pages
// ---------------------------------------------------------------------------
app.get('/api/pages', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const channel = c.req.query('channel') ?? null;
  const sortByRaw = c.req.query('sortby') ?? 'pv';
  const sortBy = sortByRaw === 'cvr' ? 'cvr' : sortByRaw === 'cv' ? 'cv' : 'pv';
  const rows = await getPageBreakdown(c.env.DB, period, channel, sortBy);
  return c.json({ period, channel, sort_by: sortBy, rows });
});

app.get('/api/pages/trends', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const prev = previousPeriod(period);
  const metricRaw = c.req.query('metric') ?? 'pv';
  const metric = metricRaw === 'cv' ? 'cv' : metricRaw === 'cvr' ? 'cvr' : 'pv';
  const rows = await getPageTrends(c.env.DB, period, prev, metric);
  return c.json({ period, metric, rows });
});

app.get('/api/landing-pages', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const channel = c.req.query('channel') ?? null;
  const rows = await getLandingPages(c.env.DB, period, channel);
  return c.json({ period, channel, rows });
});

// ---------------------------------------------------------------------------
// /api/funnel
// ---------------------------------------------------------------------------
app.get('/api/funnel', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const stepsParam = c.req.query('steps') ?? '';
  const steps = stepsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (steps.length === 0) return c.json({ error: 'steps required' }, 400);

  const rows = await getFunnel(c.env.DB, steps, period);
  return c.json({ period, steps: rows });
});

// ---------------------------------------------------------------------------
// /api/scroll
// ---------------------------------------------------------------------------
app.get('/api/scroll', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const path = c.req.query('path');
  if (!path) return c.json({ error: 'path required' }, 400);

  const distribution = await getScrollDistribution(c.env.DB, path, period);
  return c.json({ period, path, distribution });
});

// ---------------------------------------------------------------------------
// /api/form
// ---------------------------------------------------------------------------
app.get('/api/form', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const formId = c.req.query('form_id');
  if (!formId) return c.json({ error: 'form_id required' }, 400);

  const out = await getFormFunnel(c.env.DB, formId, period);
  return c.json({ period, ...out });
});

// ---------------------------------------------------------------------------
// /api/audience/*
// ---------------------------------------------------------------------------
app.get('/api/audience/devices', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const rows = await getAudienceBy(c.env.DB, period, 'device');
  return c.json({ period, rows });
});

app.get('/api/audience/geo', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const rows = await getAudienceBy(c.env.DB, period, 'country');
  return c.json({ period, rows });
});

app.get('/api/audience/new-vs-returning', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const rows = await getNewVsReturning(c.env.DB, period);
  return c.json({ period, rows });
});

app.get('/api/audience/heatmap', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const cells = await getDayHourHeatmap(c.env.DB, period);
  return c.json({ period, cells });
});

// ---------------------------------------------------------------------------
// /api/attribution/*
// ---------------------------------------------------------------------------
app.get('/api/attribution/first-vs-last', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const rows = await getFirstVsLastAttribution(c.env.DB, period);
  return c.json({ period, rows });
});

app.get('/api/attribution/paths', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const limit = clamp(parseInt(c.req.query('limit') ?? '20', 10), 1, 100);
  const rows = await getAttributionPaths(c.env.DB, period, limit);
  return c.json({ period, rows });
});

// ---------------------------------------------------------------------------
// /api/experiments/:id/results
// ---------------------------------------------------------------------------
app.get('/api/experiments/:id/results', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const id = parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) return c.json({ error: 'invalid id' }, 400);
  const result = await getExperimentResults(c.env.DB, id, period);
  return c.json({ period, experiment_id: id, ...result });
});

// ---------------------------------------------------------------------------
// /api/insights
//   - 期間内のインサイトを返す。
//   - ?limit= で件数制限 (デフォルト 6, 0 で全件)
//   - ?severity= で 'critical,warning' のように絞り込み
// ---------------------------------------------------------------------------
app.get('/api/insights', async (c) => {
  const period = parsePeriod(new URL(c.req.url));
  const prev = previousPeriod(period);
  const cards = await buildInsights(c.env, period, prev);

  const url = new URL(c.req.url);
  const limit = parseInt(url.searchParams.get('limit') ?? '6', 10);
  const severityFilter = (url.searchParams.get('severity') ?? '').split(',').filter(Boolean);
  let filtered = cards;
  if (severityFilter.length > 0) {
    filtered = cards.filter((card) => severityFilter.includes(card.severity));
  }
  if (Number.isFinite(limit) && limit > 0) filtered = filtered.slice(0, limit);

  return c.json({ period, cards: filtered, total: cards.length });
});

// ---------------------------------------------------------------------------
// /api/alerts/settings (Phase 5)
// ---------------------------------------------------------------------------
app.get('/api/alerts/settings', async (c) =>
  c.json({ rows: await listAlertSettings(c.env.DB) }),
);

app.put('/api/alerts/settings', async (c) => {
  const body = (await c.req.json().catch(() => null)) as
    | {
        rows?: Array<{
          rule_key: string;
          enabled?: boolean;
          notify_slack?: boolean;
          threshold?: number | null;
          threshold2?: number | null;
        }>;
      }
    | null;
  if (!body || !Array.isArray(body.rows)) {
    return c.json({ error: 'invalid payload' }, 400);
  }
  const out = [];
  for (const row of body.rows) {
    if (typeof row.rule_key !== 'string') continue;
    out.push(
      await upsertAlertSetting(c.env.DB, {
        rule_key: row.rule_key,
        enabled: row.enabled === false ? 0 : 1,
        notify_slack: row.notify_slack === true ? 1 : 0,
        threshold: row.threshold ?? null,
        threshold2: row.threshold2 ?? null,
      }),
    );
  }
  return c.json({ rows: out });
});

app.post('/api/alerts/test', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { kind?: string };
  if (body.kind === 'digest') {
    const result = await runMorningAlert(c.env);
    return c.json(result);
  }
  const result = await sendSlackTestMessage(c.env);
  return c.json(result);
});

// ---------------------------------------------------------------------------
// /api/goals (CRUD)
// ---------------------------------------------------------------------------
app.get('/api/goals', async (c) => c.json({ rows: await listGoals(c.env.DB) }));

app.post('/api/goals', async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return c.json({ error: 'invalid json' }, 400);
  const g = normalizeGoalInput(body);
  if (!g) return c.json({ error: 'invalid payload' }, 400);
  const inserted = await insertGoal(c.env.DB, g);
  return c.json({ row: inserted }, 201);
});

app.put('/api/goals/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) return c.json({ error: 'invalid id' }, 400);
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return c.json({ error: 'invalid json' }, 400);
  const patched = await updateGoal(c.env.DB, id, normalizeGoalPatch(body));
  if (!patched) return c.json({ error: 'not found' }, 404);
  return c.json({ row: patched });
});

app.delete('/api/goals/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  if (Number.isNaN(id)) return c.json({ error: 'invalid id' }, 400);
  const ok = await deleteGoal(c.env.DB, id);
  if (!ok) return c.json({ error: 'not found' }, 404);
  return c.json({ ok: true });
});

function normalizeGoalInput(body: Record<string, unknown>): {
  name: string;
  event_name: string;
  props_filter: string | null;
  value_field: string | null;
  target_per_period: number;
  is_active: number;
} | null {
  const name = typeof body.name === 'string' ? body.name : null;
  const event_name = typeof body.event_name === 'string' ? body.event_name : null;
  if (!name || !event_name) return null;
  return {
    name,
    event_name,
    props_filter:
      typeof body.props_filter === 'string'
        ? body.props_filter
        : body.props_filter
          ? JSON.stringify(body.props_filter)
          : null,
    value_field: typeof body.value_field === 'string' ? body.value_field : null,
    target_per_period:
      typeof body.target_per_period === 'number' ? body.target_per_period : 0,
    is_active: body.is_active === false ? 0 : 1,
  };
}

function normalizeGoalPatch(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body.name === 'string') out.name = body.name;
  if (typeof body.event_name === 'string') out.event_name = body.event_name;
  if (typeof body.props_filter === 'string') out.props_filter = body.props_filter || null;
  else if (body.props_filter !== undefined)
    out.props_filter = body.props_filter ? JSON.stringify(body.props_filter) : null;
  if (typeof body.value_field === 'string') out.value_field = body.value_field || null;
  else if (body.value_field === null) out.value_field = null;
  if (typeof body.target_per_period === 'number') out.target_per_period = body.target_per_period;
  if (typeof body.is_active === 'boolean') out.is_active = body.is_active ? 1 : 0;
  return out;
}

function clamp(n: number, lo: number, hi: number): number {
  if (Number.isNaN(n)) return lo;
  return Math.min(Math.max(n, lo), hi);
}

// ---------------------------------------------------------------------------
// 404
// ---------------------------------------------------------------------------
app.notFound((c: Context) => c.text('not found', 404));

// ---------------------------------------------------------------------------
// Worker export
// ---------------------------------------------------------------------------
//   - "*/30 * * * *"  : セッション集約 (30 分毎)
//   - "0 0 * * *"     : UTC 00:00 = JST 09:00 → 朝の Slack ダイジェスト
// ---------------------------------------------------------------------------
export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    if (event.cron === '0 0 * * *') {
      ctx.waitUntil(runMorningAlert(env).then(() => undefined));
      return;
    }
    // それ以外 (デフォルト 30 分 cron 含む) はセッション集約
    ctx.waitUntil(runSessionAggregation(env).then(() => undefined));
  },
};
