/**
 * 全 SQL をこのファイルに集約する。
 *  - プリペアドステートメント徹底
 *  - 複雑な集計は CTE 付きのクエリを関数として切り出す
 *  - 戻り値は API レスポンスに直接渡せる形式に整える
 */
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import type { Goal, Period } from './types';

// =============================================================================
// 共通ユーティリティ
// =============================================================================

/**
 * D1 で IN 句に動的な配列を渡すためのプレースホルダ展開
 */
function placeholders(n: number): string {
  return Array.from({ length: n }, () => '?').join(',');
}

/**
 * 複数の D1 prepared を 1 トランザクション扱いで batch 実行する。
 *  - D1 の batch は内部的にシリアライズされ、ロールバックは保証されないが
 *    順序保証とラウンドトリップ削減目的では十分。
 */
export async function runBatch(
  db: D1Database,
  statements: D1PreparedStatement[],
): Promise<void> {
  if (statements.length === 0) return;
  await db.batch(statements);
}

// =============================================================================
// events への INSERT
// =============================================================================

export interface InsertEventRow {
  event: string;
  session_id: string;
  visitor_id: string;
  is_new_visitor: number;
  url: string | null;
  path: string | null;
  title: string | null;
  referrer: string | null;
  referrer_domain: string | null;
  channel: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  props: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string;
  browser: string;
  os: string;
  screen_width: number | null;
  screen_height: number | null;
  viewport_width: number | null;
  viewport_height: number | null;
  ip_hash: string | null;
  ua: string | null;
  ts: number;
}

export function prepareInsertEvent(db: D1Database, row: InsertEventRow): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO events (
        event, session_id, visitor_id, is_new_visitor,
        url, path, title, referrer, referrer_domain, channel,
        utm_source, utm_medium, utm_campaign, utm_content, utm_term,
        props, country, region, city, device, browser, os,
        screen_width, screen_height, viewport_width, viewport_height,
        ip_hash, ua, ts
      ) VALUES (?,?,?,?, ?,?,?,?,?,?, ?,?,?,?,?, ?,?,?,?,?,?,?, ?,?,?,?, ?,?,?)`,
    )
    .bind(
      row.event,
      row.session_id,
      row.visitor_id,
      row.is_new_visitor,
      row.url,
      row.path,
      row.title,
      row.referrer,
      row.referrer_domain,
      row.channel,
      row.utm_source,
      row.utm_medium,
      row.utm_campaign,
      row.utm_content,
      row.utm_term,
      row.props,
      row.country,
      row.region,
      row.city,
      row.device,
      row.browser,
      row.os,
      row.screen_width,
      row.screen_height,
      row.viewport_width,
      row.viewport_height,
      row.ip_hash,
      row.ua,
      row.ts,
    );
}

// =============================================================================
// /api/summary
// =============================================================================

export interface SummaryRow {
  pv: number;
  sessions: number;
  unique_visitors: number;
  conversions: number;
  cvr: number;
  avg_session_duration: number;
  bounce_rate: number;
}

/**
 * 期間内のサマリーメトリクスを 1 行で返す。
 * sessions テーブルが集約済みであることを前提にしている。
 */
export async function getSummary(db: D1Database, period: Period): Promise<SummaryRow> {
  const row = await db
    .prepare(
      `WITH sess AS (
         SELECT * FROM sessions
         WHERE started_at >= ? AND started_at < ?
       ),
       pv AS (
         SELECT COUNT(*) AS c FROM events
         WHERE event = 'pageview' AND ts >= ? AND ts < ?
       )
       SELECT
         (SELECT c FROM pv) AS pv,
         COUNT(*) AS sessions,
         COUNT(DISTINCT visitor_id) AS unique_visitors,
         COALESCE(SUM(converted), 0) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr,
         COALESCE(ROUND(AVG(duration_sec), 1), 0) AS avg_session_duration,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(CASE WHEN pageviews <= 1 THEN 1 ELSE 0 END) * 1.0 / COUNT(*), 4)
         END AS bounce_rate
       FROM sess`,
    )
    .bind(period.from, period.to, period.from, period.to)
    .first<SummaryRow>();

  return (
    row ?? {
      pv: 0,
      sessions: 0,
      unique_visitors: 0,
      conversions: 0,
      cvr: 0,
      avg_session_duration: 0,
      bounce_rate: 0,
    }
  );
}

// =============================================================================
// /api/channels
// =============================================================================

export interface ChannelRow {
  channel: string;
  sessions: number;
  conversions: number;
  cvr: number;
  value_sum: number;
}

export async function getChannelBreakdown(
  db: D1Database,
  period: Period,
): Promise<ChannelRow[]> {
  const result = await db
    .prepare(
      `SELECT
         COALESCE(channel, 'unknown') AS channel,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr,
         COALESCE(SUM(conversion_value), 0) AS value_sum
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY channel
       ORDER BY sessions DESC`,
    )
    .bind(period.from, period.to)
    .all<ChannelRow>();
  return (result.results ?? []) as ChannelRow[];
}

export interface ChannelMatrixRow {
  channel: string;
  entry_path: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export async function getChannelLandingMatrix(
  db: D1Database,
  period: Period,
): Promise<ChannelMatrixRow[]> {
  const result = await db
    .prepare(
      `SELECT
         COALESCE(channel, 'unknown') AS channel,
         COALESCE(entry_path, '/') AS entry_path,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY channel, entry_path
       HAVING sessions >= 1
       ORDER BY sessions DESC
       LIMIT 200`,
    )
    .bind(period.from, period.to)
    .all<ChannelMatrixRow>();
  return (result.results ?? []) as ChannelMatrixRow[];
}

export interface UtmRow {
  key: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export async function getUtmBreakdown(
  db: D1Database,
  period: Period,
  groupBy: 'campaign' | 'source' | 'medium',
): Promise<UtmRow[]> {
  const col =
    groupBy === 'campaign'
      ? 'utm_campaign'
      : groupBy === 'source'
        ? 'utm_source'
        : 'utm_medium';

  const result = await db
    .prepare(
      `SELECT
         COALESCE(${col}, '(none)') AS key,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY key
       ORDER BY sessions DESC
       LIMIT 100`,
    )
    .bind(period.from, period.to)
    .all<UtmRow>();
  return (result.results ?? []) as UtmRow[];
}

// =============================================================================
// /api/pages
// =============================================================================

export interface PageRow {
  path: string;
  pv: number;
  unique_visitors: number;
  avg_duration_sec: number;
  avg_scroll_depth: number;
  conversions: number;
  cvr: number;
}

/**
 * ページ別パフォーマンス。
 *  - PV / ユニーク / 平均スクロール深度 / CV / CVR を 1 クエリで返す。
 *  - 平均滞在は events の同一 path 内の最大/最小 ts 差をセッションごとに見るのが理想だが
 *    ここではセッション単位の duration 平均にとどめる（簡易）。
 */
export async function getPageBreakdown(
  db: D1Database,
  period: Period,
  channel: string | null,
  sortBy: 'cvr' | 'pv' | 'cv',
): Promise<PageRow[]> {
  const orderBy =
    sortBy === 'cvr' ? 'cvr DESC, pv DESC' : sortBy === 'cv' ? 'conversions DESC' : 'pv DESC';

  const channelFilter = channel ? 'AND channel = ?' : '';

  const sql = `
    WITH page_pv AS (
      SELECT path,
             COUNT(*) AS pv,
             COUNT(DISTINCT visitor_id) AS unique_visitors
      FROM events
      WHERE event = 'pageview'
        AND ts >= ? AND ts < ?
        ${channel ? 'AND channel = ?' : ''}
      GROUP BY path
    ),
    page_scroll AS (
      SELECT path,
             AVG(CAST(json_extract(props, '$.depth') AS REAL)) AS avg_scroll
      FROM events
      WHERE event = 'scroll_depth'
        AND ts >= ? AND ts < ?
      GROUP BY path
    ),
    page_cv AS (
      SELECT e.path,
             COUNT(*) AS cv,
             SUM(s.duration_sec) AS dur_sum,
             COUNT(s.session_id) AS dur_n
      FROM events e
      LEFT JOIN sessions s ON s.session_id = e.session_id
      WHERE e.event = 'conversion'
        AND e.ts >= ? AND e.ts < ?
      GROUP BY e.path
    )
    SELECT
      COALESCE(p.path, '/') AS path,
      p.pv AS pv,
      p.unique_visitors AS unique_visitors,
      COALESCE((SELECT AVG(s2.duration_sec)
                FROM sessions s2
                WHERE s2.entry_path = p.path
                  AND s2.started_at >= ? AND s2.started_at < ?), 0) AS avg_duration_sec,
      COALESCE(ROUND(ps.avg_scroll, 1), 0) AS avg_scroll_depth,
      COALESCE(pc.cv, 0) AS conversions,
      CASE WHEN p.pv = 0 THEN 0
           ELSE ROUND(COALESCE(pc.cv, 0) * 1.0 / p.pv, 4)
      END AS cvr
    FROM page_pv p
    LEFT JOIN page_scroll ps ON ps.path = p.path
    LEFT JOIN page_cv pc ON pc.path = p.path
    ORDER BY ${orderBy}
    LIMIT 200
  `;

  const params: unknown[] = [period.from, period.to];
  if (channel) params.push(channel);
  // page_scroll
  params.push(period.from, period.to);
  // page_cv
  params.push(period.from, period.to);
  // avg_duration sub-query
  params.push(period.from, period.to);

  void channelFilter;
  const result = await db
    .prepare(sql)
    .bind(...params)
    .all<PageRow>();
  return (result.results ?? []) as PageRow[];
}

export interface PageTrendRow {
  path: string;
  current: number;
  previous: number;
  change_pct: number | null;
}

export async function getPageTrends(
  db: D1Database,
  current: Period,
  previous: Period,
  metric: 'pv' | 'cv' | 'cvr',
): Promise<PageTrendRow[]> {
  const evt = metric === 'cv' ? 'conversion' : 'pageview';

  if (metric === 'cvr') {
    const result = await db
      .prepare(
        `WITH cur AS (
           SELECT path,
                  SUM(CASE WHEN event='pageview' THEN 1 ELSE 0 END) AS pv,
                  SUM(CASE WHEN event='conversion' THEN 1 ELSE 0 END) AS cv
           FROM events
           WHERE ts >= ? AND ts < ?
           GROUP BY path
         ),
         prev AS (
           SELECT path,
                  SUM(CASE WHEN event='pageview' THEN 1 ELSE 0 END) AS pv,
                  SUM(CASE WHEN event='conversion' THEN 1 ELSE 0 END) AS cv
           FROM events
           WHERE ts >= ? AND ts < ?
           GROUP BY path
         )
         SELECT
           COALESCE(c.path, p.path) AS path,
           CASE WHEN COALESCE(c.pv, 0) = 0 THEN 0 ELSE ROUND(c.cv * 1.0 / c.pv, 4) END AS current,
           CASE WHEN COALESCE(p.pv, 0) = 0 THEN 0 ELSE ROUND(p.cv * 1.0 / p.pv, 4) END AS previous,
           CASE WHEN COALESCE(p.pv, 0) = 0 OR p.cv = 0 THEN NULL
                ELSE ROUND(((c.cv * 1.0 / NULLIF(c.pv, 0)) - (p.cv * 1.0 / NULLIF(p.pv, 0)))
                            / (p.cv * 1.0 / NULLIF(p.pv, 0)) * 100, 1)
           END AS change_pct
         FROM cur c
         LEFT JOIN prev p ON p.path = c.path
         WHERE c.pv >= 10
         ORDER BY change_pct ASC
         LIMIT 100`,
      )
      .bind(current.from, current.to, previous.from, previous.to)
      .all<PageTrendRow>();
    return (result.results ?? []) as PageTrendRow[];
  }

  const result = await db
    .prepare(
      `WITH cur AS (
         SELECT path, COUNT(*) AS c FROM events
         WHERE event = ? AND ts >= ? AND ts < ?
         GROUP BY path
       ),
       prev AS (
         SELECT path, COUNT(*) AS c FROM events
         WHERE event = ? AND ts >= ? AND ts < ?
         GROUP BY path
       )
       SELECT
         COALESCE(c.path, p.path) AS path,
         COALESCE(c.c, 0) AS current,
         COALESCE(p.c, 0) AS previous,
         CASE WHEN COALESCE(p.c, 0) = 0 THEN NULL
              ELSE ROUND((c.c - p.c) * 100.0 / p.c, 1)
         END AS change_pct
       FROM cur c
       LEFT JOIN prev p ON p.path = c.path
       ORDER BY change_pct DESC
       LIMIT 100`,
    )
    .bind(evt, current.from, current.to, evt, previous.from, previous.to)
    .all<PageTrendRow>();
  return (result.results ?? []) as PageTrendRow[];
}

export interface LandingPageRow {
  entry_path: string;
  sessions: number;
  conversions: number;
  cvr: number;
  bounce_rate: number;
  avg_duration_sec: number;
}

export async function getLandingPages(
  db: D1Database,
  period: Period,
  channel: string | null,
): Promise<LandingPageRow[]> {
  const channelFilter = channel ? 'AND channel = ?' : '';
  const sql = `
    SELECT
      COALESCE(entry_path, '/') AS entry_path,
      COUNT(*) AS sessions,
      SUM(converted) AS conversions,
      CASE WHEN COUNT(*) = 0 THEN 0
           ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
      END AS cvr,
      CASE WHEN COUNT(*) = 0 THEN 0
           ELSE ROUND(SUM(CASE WHEN pageviews <= 1 THEN 1 ELSE 0 END) * 1.0 / COUNT(*), 4)
      END AS bounce_rate,
      COALESCE(ROUND(AVG(duration_sec), 1), 0) AS avg_duration_sec
    FROM sessions
    WHERE started_at >= ? AND started_at < ?
      ${channelFilter}
    GROUP BY entry_path
    ORDER BY sessions DESC
    LIMIT 100
  `;
  const stmt = channel
    ? db.prepare(sql).bind(period.from, period.to, channel)
    : db.prepare(sql).bind(period.from, period.to);
  const result = await stmt.all<LandingPageRow>();
  return (result.results ?? []) as LandingPageRow[];
}

// =============================================================================
// /api/funnel
// =============================================================================

export interface FunnelStep {
  step: number;
  path: string;
  sessions: number;
  drop_off_pct: number | null;
}

/**
 * 任意のパスシーケンスを通過するセッション数を、各ステップで返す。
 *  - 各ステップの sessions は「ステップ 1〜N までを順序通り訪問したセッション数」
 *  - パフォーマンス重視で、各ステップを 1 クエリずつ呼ぶ
 */
export async function getFunnel(
  db: D1Database,
  steps: string[],
  period: Period,
): Promise<FunnelStep[]> {
  if (steps.length === 0) return [];
  const out: FunnelStep[] = [];

  // 累積で session_id を絞り込んでいく。
  let prevCount: number | null = null;
  let cteSessions: string[] | null = null; // null = まだ絞り込み未開始

  for (let i = 0; i < steps.length; i++) {
    const path = steps[i];

    if (cteSessions === null) {
      const r = await db
        .prepare(
          `SELECT DISTINCT session_id, MIN(ts) AS first_ts FROM events
           WHERE event = 'pageview' AND path = ? AND ts >= ? AND ts < ?
           GROUP BY session_id`,
        )
        .bind(path, period.from, period.to)
        .all<{ session_id: string; first_ts: number }>();
      cteSessions = (r.results ?? []).map((x) => x.session_id);
    } else {
      if (cteSessions.length === 0) {
        out.push({ step: i + 1, path, sessions: 0, drop_off_pct: 100 });
        continue;
      }
      // SQLite (D1) のパラメータは 100 個程度まで安全。多すぎる場合はチャンク分割。
      const chunks = chunk(cteSessions, 100);
      const next: string[] = [];
      for (const c of chunks) {
        const r = await db
          .prepare(
            `SELECT DISTINCT session_id FROM events
             WHERE event = 'pageview' AND path = ? AND ts >= ? AND ts < ?
               AND session_id IN (${placeholders(c.length)})`,
          )
          .bind(path, period.from, period.to, ...c)
          .all<{ session_id: string }>();
        for (const row of r.results ?? []) next.push(row.session_id);
      }
      cteSessions = next;
    }

    const current = cteSessions.length;
    const drop =
      prevCount === null || prevCount === 0
        ? null
        : Math.round(((prevCount - current) / prevCount) * 1000) / 10;
    out.push({ step: i + 1, path, sessions: current, drop_off_pct: drop });
    prevCount = current;
  }
  return out;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// =============================================================================
// /api/scroll
// =============================================================================

export interface ScrollDistribution {
  bucket: '0-25' | '25-50' | '50-75' | '75-100';
  sessions: number;
  pct: number;
}

export async function getScrollDistribution(
  db: D1Database,
  path: string,
  period: Period,
): Promise<ScrollDistribution[]> {
  const result = await db
    .prepare(
      `WITH per_session AS (
         SELECT session_id,
                MAX(CAST(json_extract(props, '$.depth') AS INTEGER)) AS max_depth
         FROM events
         WHERE event = 'scroll_depth' AND path = ?
           AND ts >= ? AND ts < ?
         GROUP BY session_id
       )
       SELECT
         SUM(CASE WHEN max_depth <  25 THEN 1 ELSE 0 END) AS b1,
         SUM(CASE WHEN max_depth >= 25 AND max_depth < 50 THEN 1 ELSE 0 END) AS b2,
         SUM(CASE WHEN max_depth >= 50 AND max_depth < 75 THEN 1 ELSE 0 END) AS b3,
         SUM(CASE WHEN max_depth >= 75 THEN 1 ELSE 0 END) AS b4,
         COUNT(*) AS total
       FROM per_session`,
    )
    .bind(path, period.from, period.to)
    .first<{ b1: number; b2: number; b3: number; b4: number; total: number }>();

  const total = (result?.total as number | null) ?? 0;
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 10);

  return [
    { bucket: '0-25', sessions: result?.b1 ?? 0, pct: pct(result?.b1 ?? 0) },
    { bucket: '25-50', sessions: result?.b2 ?? 0, pct: pct(result?.b2 ?? 0) },
    { bucket: '50-75', sessions: result?.b3 ?? 0, pct: pct(result?.b3 ?? 0) },
    { bucket: '75-100', sessions: result?.b4 ?? 0, pct: pct(result?.b4 ?? 0) },
  ];
}

// =============================================================================
// /api/form
// =============================================================================

export interface FormFunnel {
  form_id: string;
  starts: number;
  submits: number;
  abandons: number;
  completion_rate: number;
}

export interface FormFieldDrop {
  field: string;
  abandons: number;
}

export async function getFormFunnel(
  db: D1Database,
  formId: string,
  period: Period,
): Promise<{ funnel: FormFunnel; drops: FormFieldDrop[] }> {
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN event='form_start'   THEN 1 ELSE 0 END) AS starts,
         SUM(CASE WHEN event='form_submit'  THEN 1 ELSE 0 END) AS submits,
         SUM(CASE WHEN event='form_abandon' THEN 1 ELSE 0 END) AS abandons
       FROM events
       WHERE json_extract(props, '$.form_id') = ?
         AND ts >= ? AND ts < ?`,
    )
    .bind(formId, period.from, period.to)
    .first<{ starts: number; submits: number; abandons: number }>();

  const starts = row?.starts ?? 0;
  const submits = row?.submits ?? 0;
  const abandons = row?.abandons ?? 0;

  const drops = await db
    .prepare(
      `SELECT
         COALESCE(json_extract(props, '$.last_focused_field'), '(unknown)') AS field,
         COUNT(*) AS abandons
       FROM events
       WHERE event = 'form_abandon'
         AND json_extract(props, '$.form_id') = ?
         AND ts >= ? AND ts < ?
       GROUP BY field
       ORDER BY abandons DESC
       LIMIT 20`,
    )
    .bind(formId, period.from, period.to)
    .all<FormFieldDrop>();

  return {
    funnel: {
      form_id: formId,
      starts,
      submits,
      abandons,
      completion_rate: starts === 0 ? 0 : Math.round((submits / starts) * 1000) / 10,
    },
    drops: (drops.results ?? []) as FormFieldDrop[],
  };
}

// =============================================================================
// /api/audience/*
// =============================================================================

export interface KeyValueRow {
  key: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export async function getAudienceBy(
  db: D1Database,
  period: Period,
  field: 'device' | 'country',
): Promise<KeyValueRow[]> {
  const result = await db
    .prepare(
      `SELECT
         COALESCE(${field}, '(unknown)') AS key,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY key
       ORDER BY sessions DESC
       LIMIT 50`,
    )
    .bind(period.from, period.to)
    .all<KeyValueRow>();
  return (result.results ?? []) as KeyValueRow[];
}

export interface NewVsReturningRow {
  segment: 'new' | 'returning';
  sessions: number;
  conversions: number;
  cvr: number;
}

export async function getNewVsReturning(
  db: D1Database,
  period: Period,
): Promise<NewVsReturningRow[]> {
  const result = await db
    .prepare(
      `SELECT
         CASE WHEN is_new_visitor = 1 THEN 'new' ELSE 'returning' END AS segment,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY segment`,
    )
    .bind(period.from, period.to)
    .all<NewVsReturningRow>();
  return (result.results ?? []) as NewVsReturningRow[];
}

export interface HeatmapCell {
  dow: number; // 0 = 日曜
  hour: number;
  sessions: number;
  conversions: number;
}

export async function getDayHourHeatmap(
  db: D1Database,
  period: Period,
): Promise<HeatmapCell[]> {
  // SQLite の strftime: %w = 日曜 0 〜 土曜 6, %H = 0-23
  const result = await db
    .prepare(
      `SELECT
         CAST(strftime('%w', datetime(started_at/1000, 'unixepoch')) AS INTEGER) AS dow,
         CAST(strftime('%H', datetime(started_at/1000, 'unixepoch')) AS INTEGER) AS hour,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY dow, hour
       ORDER BY dow, hour`,
    )
    .bind(period.from, period.to)
    .all<HeatmapCell>();
  return (result.results ?? []) as HeatmapCell[];
}

// =============================================================================
// /api/attribution/*
// =============================================================================

export interface AttributionRow {
  channel: string;
  first_touch: number;
  last_touch: number;
  diff: number;
}

/**
 * ファーストタッチ vs ラストタッチ。
 * sessions テーブルから converted=1 の visitor_id を抽出し、
 * その visitor_id の「初出セッション」のチャネルと「CV発生セッション」のチャネルを比較。
 */
export async function getFirstVsLastAttribution(
  db: D1Database,
  period: Period,
): Promise<AttributionRow[]> {
  const result = await db
    .prepare(
      `WITH cv AS (
         SELECT visitor_id, MIN(started_at) AS first_at, MAX(started_at) AS last_at
         FROM sessions
         WHERE converted = 1 AND started_at >= ? AND started_at < ?
         GROUP BY visitor_id
       ),
       first_touch AS (
         SELECT cv.visitor_id, s.channel AS ch
         FROM cv
         JOIN sessions s ON s.visitor_id = cv.visitor_id
         WHERE s.started_at = (
           SELECT MIN(started_at) FROM sessions ss WHERE ss.visitor_id = cv.visitor_id
         )
       ),
       last_touch AS (
         SELECT cv.visitor_id, s.channel AS ch
         FROM cv
         JOIN sessions s ON s.visitor_id = cv.visitor_id
         WHERE s.started_at = cv.last_at
       )
       SELECT
         COALESCE(channels.ch, 'unknown') AS channel,
         SUM(CASE WHEN channels.kind = 'first' THEN 1 ELSE 0 END) AS first_touch,
         SUM(CASE WHEN channels.kind = 'last'  THEN 1 ELSE 0 END) AS last_touch,
         SUM(CASE WHEN channels.kind = 'last'  THEN 1 ELSE 0 END)
           - SUM(CASE WHEN channels.kind = 'first' THEN 1 ELSE 0 END) AS diff
       FROM (
         SELECT ch, 'first' AS kind FROM first_touch
         UNION ALL
         SELECT ch, 'last'  AS kind FROM last_touch
       ) channels
       GROUP BY channels.ch
       ORDER BY (first_touch + last_touch) DESC`,
    )
    .bind(period.from, period.to)
    .all<AttributionRow>();
  return (result.results ?? []) as AttributionRow[];
}

export interface AttributionPath {
  path: string; // "organic > direct > paid"
  count: number;
  conversions: number;
}

export async function getAttributionPaths(
  db: D1Database,
  period: Period,
  limit: number,
): Promise<AttributionPath[]> {
  // CV した visitor の、 CV 直前までのセッション系列を集約する。
  const cvVisitors = await db
    .prepare(
      `SELECT DISTINCT visitor_id, MAX(started_at) AS cv_at
       FROM sessions
       WHERE converted = 1 AND started_at >= ? AND started_at < ?
       GROUP BY visitor_id
       LIMIT 1000`,
    )
    .bind(period.from, period.to)
    .all<{ visitor_id: string; cv_at: number }>();

  const visitors = (cvVisitors.results ?? []) as { visitor_id: string; cv_at: number }[];
  const paths = new Map<string, { count: number; conversions: number }>();

  for (const v of visitors) {
    const r = await db
      .prepare(
        `SELECT channel FROM sessions
         WHERE visitor_id = ? AND started_at <= ?
         ORDER BY started_at ASC
         LIMIT 10`,
      )
      .bind(v.visitor_id, v.cv_at)
      .all<{ channel: string | null }>();
    const seq = (r.results ?? [])
      .map((x) => x.channel ?? 'unknown')
      .reduce<string[]>((acc, ch) => {
        if (acc[acc.length - 1] !== ch) acc.push(ch);
        return acc;
      }, []);
    const key = seq.join(' > ');
    const cur = paths.get(key) ?? { count: 0, conversions: 0 };
    cur.count += 1;
    cur.conversions += 1;
    paths.set(key, cur);
  }

  return [...paths.entries()]
    .map(([path, v]) => ({ path, count: v.count, conversions: v.conversions }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// =============================================================================
// /api/experiments/:id/results
// =============================================================================

export interface ExperimentVariant {
  variant: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export async function getExperimentResults(
  db: D1Database,
  experimentId: number,
  period: Period,
): Promise<{ variants: ExperimentVariant[]; chi_square: number | null; significant: boolean }> {
  const meta = await db
    .prepare(`SELECT variant_key FROM experiments WHERE id = ?`)
    .bind(experimentId)
    .first<{ variant_key: string }>();
  if (!meta) return { variants: [], chi_square: null, significant: false };

  const r = await db
    .prepare(
      `WITH variant_sessions AS (
         SELECT session_id,
                json_extract(props, '$.' || ?) AS variant
         FROM events
         WHERE json_extract(props, '$.' || ?) IS NOT NULL
           AND ts >= ? AND ts < ?
         GROUP BY session_id, variant
       )
       SELECT
         COALESCE(vs.variant, '(none)') AS variant,
         COUNT(DISTINCT vs.session_id) AS sessions,
         SUM(CASE WHEN s.converted = 1 THEN 1 ELSE 0 END) AS conversions,
         CASE WHEN COUNT(DISTINCT vs.session_id) = 0 THEN 0
              ELSE ROUND(SUM(CASE WHEN s.converted = 1 THEN 1 ELSE 0 END) * 1.0
                         / COUNT(DISTINCT vs.session_id), 4)
         END AS cvr
       FROM variant_sessions vs
       LEFT JOIN sessions s ON s.session_id = vs.session_id
       GROUP BY variant
       ORDER BY sessions DESC`,
    )
    .bind(meta.variant_key, meta.variant_key, period.from, period.to)
    .all<ExperimentVariant>();

  const variants = (r.results ?? []) as ExperimentVariant[];
  const stat = chiSquare2x2(variants);
  return { variants, chi_square: stat?.chi ?? null, significant: stat?.significant ?? false };
}

/**
 * 上位 2 variant に対するカイ二乗統計量（自由度 1）。
 * 3.841 を超えれば p < 0.05 で有意とみなす（簡易判定）。
 */
function chiSquare2x2(variants: ExperimentVariant[]): { chi: number; significant: boolean } | null {
  if (variants.length < 2) return null;
  const [a, b] = variants;
  const a1 = a.conversions;
  const a0 = a.sessions - a.conversions;
  const b1 = b.conversions;
  const b0 = b.sessions - b.conversions;
  const total = a1 + a0 + b1 + b0;
  if (total === 0) return null;

  const rowA = a1 + a0;
  const rowB = b1 + b0;
  const colCv = a1 + b1;
  const colNo = a0 + b0;

  const exp = (r: number, c: number) => (r * c) / total;
  const cells = [
    { o: a1, e: exp(rowA, colCv) },
    { o: a0, e: exp(rowA, colNo) },
    { o: b1, e: exp(rowB, colCv) },
    { o: b0, e: exp(rowB, colNo) },
  ];

  let chi = 0;
  for (const { o, e } of cells) {
    if (e > 0) chi += ((o - e) ** 2) / e;
  }
  chi = Math.round(chi * 1000) / 1000;
  return { chi, significant: chi >= 3.841 };
}

// =============================================================================
// goals CRUD
// =============================================================================

export async function listGoals(db: D1Database): Promise<Goal[]> {
  const r = await db
    .prepare(
      `SELECT id, name, event_name, props_filter, value_field, target_per_period, is_active, created_at
       FROM goals
       ORDER BY id ASC`,
    )
    .all<Goal>();
  return (r.results ?? []) as Goal[];
}

export async function getActiveGoals(db: D1Database): Promise<Goal[]> {
  const r = await db
    .prepare(
      `SELECT id, name, event_name, props_filter, value_field, target_per_period, is_active, created_at
       FROM goals
       WHERE is_active = 1
       ORDER BY id ASC`,
    )
    .all<Goal>();
  return (r.results ?? []) as Goal[];
}

export async function insertGoal(db: D1Database, g: Omit<Goal, 'id' | 'created_at'>): Promise<Goal> {
  const r = await db
    .prepare(
      `INSERT INTO goals (name, event_name, props_filter, value_field, target_per_period, is_active)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id, name, event_name, props_filter, value_field, target_per_period, is_active, created_at`,
    )
    .bind(
      g.name,
      g.event_name,
      g.props_filter,
      g.value_field,
      g.target_per_period,
      g.is_active,
    )
    .first<Goal>();
  if (!r) throw new Error('insertGoal failed');
  return r;
}

export async function updateGoal(
  db: D1Database,
  id: number,
  patch: Partial<Omit<Goal, 'id' | 'created_at'>>,
): Promise<Goal | null> {
  const cur = await db.prepare(`SELECT * FROM goals WHERE id = ?`).bind(id).first<Goal>();
  if (!cur) return null;
  const next: Goal = { ...cur, ...patch } as Goal;
  await db
    .prepare(
      `UPDATE goals
         SET name = ?, event_name = ?, props_filter = ?, value_field = ?,
             target_per_period = ?, is_active = ?
       WHERE id = ?`,
    )
    .bind(
      next.name,
      next.event_name,
      next.props_filter,
      next.value_field,
      next.target_per_period,
      next.is_active,
      id,
    )
    .run();
  return next;
}

export async function deleteGoal(db: D1Database, id: number): Promise<boolean> {
  const r = await db.prepare(`DELETE FROM goals WHERE id = ?`).bind(id).run();
  return (r.meta?.changes ?? 0) > 0;
}

// =============================================================================
// ゴール達成数（goal_id ごと）
// =============================================================================

export interface GoalProgress {
  goal_id: number;
  name: string;
  conversions: number;
  target_per_period: number;
  progress_pct: number | null;
  value_sum: number;
}

export async function getGoalProgress(
  db: D1Database,
  period: Period,
  goals: Goal[],
): Promise<GoalProgress[]> {
  const out: GoalProgress[] = [];
  for (const g of goals) {
    const r = await db
      .prepare(
        `SELECT
           COUNT(*) AS c,
           COALESCE(SUM(${g.value_field ? `CAST(json_extract(props, '${escapeJsonPath(g.value_field)}') AS REAL)` : '0'}), 0) AS v
         FROM events
         WHERE event = ?
           AND ts >= ? AND ts < ?`,
      )
      .bind(g.event_name, period.from, period.to)
      .first<{ c: number; v: number }>();

    const c = r?.c ?? 0;
    const v = r?.v ?? 0;
    out.push({
      goal_id: g.id,
      name: g.name,
      conversions: c,
      target_per_period: g.target_per_period,
      progress_pct: g.target_per_period > 0 ? Math.round((c / g.target_per_period) * 1000) / 10 : null,
      value_sum: v,
    });
  }
  return out;
}

/**
 * SQL 文字列に goals.value_field を直接埋め込むためのサニタイズ。
 * `$.foo.bar` のような JSONPath だけ許可する。
 */
function escapeJsonPath(p: string): string {
  if (!/^\$[\w.\[\]]*$/.test(p)) return '$.__invalid__';
  return p.replace(/'/g, '');
}

// =============================================================================
// セッション集約 cron 用
// =============================================================================

export interface SessionAggregateInput {
  session_id: string;
  visitor_id: string;
  is_new_visitor: number;
  entry_path: string | null;
  exit_path: string | null;
  channel: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  referrer_domain: string | null;
  country: string | null;
  device: string | null;
  pageviews: number;
  events_count: number;
  duration_sec: number;
  max_scroll_depth: number;
  converted: number;
  conversion_value: number;
  started_at: number;
  ended_at: number;
}

/**
 * 「直近の event の ts < threshold」かつ sessions テーブルに未登録のセッション ID を取得。
 */
export async function findEndedSessions(
  db: D1Database,
  thresholdMs: number,
  limit: number,
): Promise<string[]> {
  const r = await db
    .prepare(
      `SELECT e.session_id, MAX(e.ts) AS last_ts
       FROM events e
       LEFT JOIN sessions s ON s.session_id = e.session_id
       WHERE s.session_id IS NULL
       GROUP BY e.session_id
       HAVING last_ts < ?
       LIMIT ?`,
    )
    .bind(thresholdMs, limit)
    .all<{ session_id: string; last_ts: number }>();
  return (r.results ?? []).map((x) => x.session_id);
}

/**
 * 1 セッション分の events を集約してオブジェクトに。
 */
export async function aggregateSession(
  db: D1Database,
  sessionId: string,
  goals: Goal[],
): Promise<SessionAggregateInput | null> {
  const head = await db
    .prepare(
      `SELECT visitor_id, is_new_visitor, channel,
              utm_source, utm_medium, utm_campaign, referrer_domain,
              country, device,
              MIN(ts) AS started_at, MAX(ts) AS ended_at,
              COUNT(*) AS events_count
       FROM events
       WHERE session_id = ?
       GROUP BY session_id`,
    )
    .bind(sessionId)
    .first<{
      visitor_id: string;
      is_new_visitor: number;
      channel: string | null;
      utm_source: string | null;
      utm_medium: string | null;
      utm_campaign: string | null;
      referrer_domain: string | null;
      country: string | null;
      device: string | null;
      started_at: number;
      ended_at: number;
      events_count: number;
    }>();
  if (!head) return null;

  const entry = await db
    .prepare(
      `SELECT path FROM events
       WHERE session_id = ? AND event = 'pageview'
       ORDER BY ts ASC LIMIT 1`,
    )
    .bind(sessionId)
    .first<{ path: string | null }>();

  const exit = await db
    .prepare(
      `SELECT path FROM events
       WHERE session_id = ? AND event = 'pageview'
       ORDER BY ts DESC LIMIT 1`,
    )
    .bind(sessionId)
    .first<{ path: string | null }>();

  const pv = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM events
       WHERE session_id = ? AND event = 'pageview'`,
    )
    .bind(sessionId)
    .first<{ c: number }>();

  const scroll = await db
    .prepare(
      `SELECT COALESCE(MAX(CAST(json_extract(props, '$.depth') AS INTEGER)), 0) AS d
       FROM events
       WHERE session_id = ? AND event = 'scroll_depth'`,
    )
    .bind(sessionId)
    .first<{ d: number }>();

  // CV 判定: アクティブな goals の event_name がこのセッションに存在するか。
  let converted = 0;
  let value = 0;
  for (const g of goals) {
    const r = await db
      .prepare(
        `SELECT COUNT(*) AS c,
                COALESCE(SUM(${g.value_field ? `CAST(json_extract(props, '${escapeJsonPath(g.value_field)}') AS REAL)` : '0'}), 0) AS v
         FROM events
         WHERE session_id = ? AND event = ?`,
      )
      .bind(sessionId, g.event_name)
      .first<{ c: number; v: number }>();
    if ((r?.c ?? 0) > 0) {
      converted = 1;
      value += r?.v ?? 0;
    }
  }

  return {
    session_id: sessionId,
    visitor_id: head.visitor_id,
    is_new_visitor: head.is_new_visitor,
    entry_path: entry?.path ?? null,
    exit_path: exit?.path ?? null,
    channel: head.channel,
    utm_source: head.utm_source,
    utm_medium: head.utm_medium,
    utm_campaign: head.utm_campaign,
    referrer_domain: head.referrer_domain,
    country: head.country,
    device: head.device,
    pageviews: pv?.c ?? 0,
    events_count: head.events_count,
    duration_sec: Math.max(0, Math.round((head.ended_at - head.started_at) / 1000)),
    max_scroll_depth: scroll?.d ?? 0,
    converted,
    conversion_value: value,
    started_at: head.started_at,
    ended_at: head.ended_at,
  };
}

export function prepareInsertSession(
  db: D1Database,
  s: SessionAggregateInput,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO sessions (
         session_id, visitor_id, is_new_visitor,
         entry_path, exit_path, channel,
         utm_source, utm_medium, utm_campaign, referrer_domain,
         country, device,
         pageviews, events_count, duration_sec, max_scroll_depth,
         converted, conversion_value,
         started_at, ended_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         visitor_id      = excluded.visitor_id,
         is_new_visitor  = excluded.is_new_visitor,
         entry_path      = excluded.entry_path,
         exit_path       = excluded.exit_path,
         channel         = excluded.channel,
         utm_source      = excluded.utm_source,
         utm_medium      = excluded.utm_medium,
         utm_campaign    = excluded.utm_campaign,
         referrer_domain = excluded.referrer_domain,
         country         = excluded.country,
         device          = excluded.device,
         pageviews       = excluded.pageviews,
         events_count    = excluded.events_count,
         duration_sec    = excluded.duration_sec,
         max_scroll_depth = excluded.max_scroll_depth,
         converted       = excluded.converted,
         conversion_value = excluded.conversion_value,
         started_at      = excluded.started_at,
         ended_at        = excluded.ended_at`,
    )
    .bind(
      s.session_id,
      s.visitor_id,
      s.is_new_visitor,
      s.entry_path,
      s.exit_path,
      s.channel,
      s.utm_source,
      s.utm_medium,
      s.utm_campaign,
      s.referrer_domain,
      s.country,
      s.device,
      s.pageviews,
      s.events_count,
      s.duration_sec,
      s.max_scroll_depth,
      s.converted,
      s.conversion_value,
      s.started_at,
      s.ended_at,
    );
}

// =============================================================================
// インサイト用の補助クエリ
// =============================================================================

export async function getNewReferrers(
  db: D1Database,
  current: Period,
  previous: Period,
): Promise<{ referrer_domain: string; sessions: number }[]> {
  const r = await db
    .prepare(
      `SELECT referrer_domain, COUNT(*) AS sessions
       FROM events
       WHERE event = 'pageview'
         AND referrer_domain IS NOT NULL AND referrer_domain != ''
         AND ts >= ? AND ts < ?
         AND referrer_domain NOT IN (
           SELECT DISTINCT referrer_domain FROM events
           WHERE referrer_domain IS NOT NULL
             AND ts >= ? AND ts < ?
         )
       GROUP BY referrer_domain
       ORDER BY sessions DESC
       LIMIT 10`,
    )
    .bind(current.from, current.to, previous.from, previous.to)
    .all<{ referrer_domain: string; sessions: number }>();
  return (r.results ?? []) as { referrer_domain: string; sessions: number }[];
}

export async function getHeroPages(
  db: D1Database,
  period: Period,
  limit: number,
): Promise<{ path: string; conversions: number }[]> {
  const r = await db
    .prepare(
      `SELECT path, COUNT(*) AS conversions
       FROM events
       WHERE event = 'conversion'
         AND ts >= ? AND ts < ?
       GROUP BY path
       ORDER BY conversions DESC
       LIMIT ?`,
    )
    .bind(period.from, period.to, limit)
    .all<{ path: string; conversions: number }>();
  return (r.results ?? []) as { path: string; conversions: number }[];
}

export interface ProblemPage {
  path: string;
  pv: number;
  cvr: number;
  avg_cvr: number;
  delta_pct: number;
}

export async function getProblemPages(
  db: D1Database,
  period: Period,
  minPv = 50,
): Promise<ProblemPage[]> {
  const r = await db
    .prepare(
      `WITH agg AS (
         SELECT path,
                SUM(CASE WHEN event='pageview' THEN 1 ELSE 0 END) AS pv,
                SUM(CASE WHEN event='conversion' THEN 1 ELSE 0 END) AS cv
         FROM events
         WHERE ts >= ? AND ts < ?
         GROUP BY path
       ),
       averaged AS (
         SELECT
           CASE WHEN SUM(pv) = 0 THEN 0
                ELSE SUM(cv) * 1.0 / SUM(pv)
           END AS avg_cvr
         FROM agg
       )
       SELECT
         a.path AS path,
         a.pv AS pv,
         CASE WHEN a.pv = 0 THEN 0 ELSE ROUND(a.cv * 1.0 / a.pv, 4) END AS cvr,
         ROUND((SELECT avg_cvr FROM averaged), 4) AS avg_cvr,
         CASE WHEN (SELECT avg_cvr FROM averaged) = 0 THEN NULL
              ELSE ROUND(((a.cv * 1.0 / NULLIF(a.pv, 0)) - (SELECT avg_cvr FROM averaged))
                          / (SELECT avg_cvr FROM averaged) * 100, 1)
         END AS delta_pct
       FROM agg a
       WHERE a.pv >= ?
       ORDER BY delta_pct ASC
       LIMIT 20`,
    )
    .bind(period.from, period.to, minPv)
    .all<ProblemPage>();
  return (r.results ?? []) as ProblemPage[];
}

// =============================================================================
// CVR 異常検知 / モバイル CVR 比較
// =============================================================================

export interface DeviceCvrRow {
  device: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

/**
 * 期間内のデバイス別 CVR を返す。
 * モバイル vs デスクトップの比較警告に使う。
 */
export async function getDeviceCvr(db: D1Database, period: Period): Promise<DeviceCvrRow[]> {
  const r = await db
    .prepare(
      `SELECT
         COALESCE(device, 'unknown') AS device,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM sessions
       WHERE started_at >= ? AND started_at < ?
       GROUP BY device`,
    )
    .bind(period.from, period.to)
    .all<DeviceCvrRow>();
  return (r.results ?? []) as DeviceCvrRow[];
}

export interface DailyCvrPoint {
  date: string; // YYYY-MM-DD (UTC ベース。簡易)
  sessions: number;
  conversions: number;
  cvr: number;
}

/**
 * 過去 N 日の日次 CVR を返す。
 * 異常検知に使うので JST で日次に丸めたい → strftime に Asia/Tokyo 補正を入れる。
 *  D1 (SQLite) では TZ 関数がないので, started_at(ms) に JST オフセット (+9h) を加える。
 */
export async function getDailyCvr(db: D1Database, days: number): Promise<DailyCvrPoint[]> {
  const r = await db
    .prepare(
      `WITH src AS (
         SELECT
           strftime('%Y-%m-%d', datetime((started_at + 9*3600*1000)/1000, 'unixepoch')) AS date,
           converted
         FROM sessions
         WHERE started_at >= ?
       )
       SELECT
         date,
         COUNT(*) AS sessions,
         SUM(converted) AS conversions,
         CASE WHEN COUNT(*) = 0 THEN 0
              ELSE ROUND(SUM(converted) * 1.0 / COUNT(*), 4)
         END AS cvr
       FROM src
       GROUP BY date
       ORDER BY date ASC`,
    )
    .bind(Date.now() - days * 86400000)
    .all<DailyCvrPoint>();
  return (r.results ?? []) as DailyCvrPoint[];
}

// =============================================================================
// alert_settings (Phase 5)
// =============================================================================

export interface AlertSettingRow {
  rule_key: string;
  enabled: number;
  notify_slack: number;
  threshold: number | null;
  threshold2: number | null;
  updated_at: string;
}

export async function listAlertSettings(db: D1Database): Promise<AlertSettingRow[]> {
  const r = await db
    .prepare(
      `SELECT rule_key, enabled, notify_slack, threshold, threshold2, updated_at
       FROM alert_settings
       ORDER BY rule_key ASC`,
    )
    .all<AlertSettingRow>();
  return (r.results ?? []) as AlertSettingRow[];
}

/**
 * rule_key を主キーとして UPSERT。アプリ初回起動時のフォールバックでも使う。
 */
export async function upsertAlertSetting(
  db: D1Database,
  row: Omit<AlertSettingRow, 'updated_at'>,
): Promise<AlertSettingRow> {
  const r = await db
    .prepare(
      `INSERT INTO alert_settings (rule_key, enabled, notify_slack, threshold, threshold2, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(rule_key) DO UPDATE SET
         enabled = excluded.enabled,
         notify_slack = excluded.notify_slack,
         threshold = excluded.threshold,
         threshold2 = excluded.threshold2,
         updated_at = excluded.updated_at
       RETURNING rule_key, enabled, notify_slack, threshold, threshold2, updated_at`,
    )
    .bind(row.rule_key, row.enabled, row.notify_slack, row.threshold, row.threshold2)
    .first<AlertSettingRow>();
  if (!r) throw new Error('upsertAlertSetting failed');
  return r;
}
