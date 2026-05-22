/**
 * Phase 5: 自動インサイト生成エンジン
 * --------------------------------------------------------------------------
 *  - 共通スキーマ:
 *      id           : 種別 + キー (例 'channel_surge:organic')
 *      severity     : 'positive' | 'warning' | 'critical' | 'info'
 *      category     : 'channel' | 'content' | 'goal' | 'lpo' | 'audience'
 *      title        : 1 行サマリー
 *      description  : 詳細
 *      metric_before / metric_after : 比較対象の値
 *      change_pct   : 変化率 % (整数 1 桁丸め)
 *      link         : ダッシュボードのパス (?from= などはダッシュボード側で付与)
 *  - alert_settings テーブルから種別ごとの enabled / threshold を読み出す
 *  - threshold は「条件を満たしたら出す」境界 (例 channel_surge=30 → +30% 以上)
 *  - severity と alert_settings.notify_slack は別管理 (重要度はロジックで決定する)
 * --------------------------------------------------------------------------
 */
import {
  getActiveGoals,
  getChannelBreakdown,
  getDailyCvr,
  getDeviceCvr,
  getGoalProgress,
  getHeroPages,
  getNewReferrers,
  getPageTrends,
  getProblemPages,
  listAlertSettings,
  type AlertSettingRow,
  type ProblemPage,
} from './db';
import type { Env, Period } from './types';

export type InsightSeverity = 'positive' | 'warning' | 'critical' | 'info';
export type InsightCategory = 'channel' | 'content' | 'goal' | 'lpo' | 'audience';

export interface InsightCard {
  id: string;
  rule_key: string;
  severity: InsightSeverity;
  category: InsightCategory;
  title: string;
  description: string;
  metric_before: number;
  metric_after: number;
  change_pct: number;
  link: string;
}

// 既知のルール一覧 (alert_settings 行が無い場合のフォールバック)
const DEFAULT_SETTINGS: Record<string, AlertSettingRow> = {
  channel_surge:  { rule_key: 'channel_surge',  enabled: 1, notify_slack: 1, threshold:  30, threshold2: null, updated_at: '' },
  channel_drop:   { rule_key: 'channel_drop',   enabled: 1, notify_slack: 1, threshold: -30, threshold2: null, updated_at: '' },
  page_growing:   { rule_key: 'page_growing',   enabled: 1, notify_slack: 0, threshold:  50, threshold2: 100,  updated_at: '' },
  page_falling:   { rule_key: 'page_falling',   enabled: 1, notify_slack: 1, threshold: -30, threshold2: 100,  updated_at: '' },
  problem_lp:     { rule_key: 'problem_lp',     enabled: 1, notify_slack: 1, threshold: -50, threshold2: 100,  updated_at: '' },
  hero_page:      { rule_key: 'hero_page',      enabled: 1, notify_slack: 0, threshold: null, threshold2: null, updated_at: '' },
  new_referrer:   { rule_key: 'new_referrer',   enabled: 1, notify_slack: 0, threshold:   5, threshold2: null, updated_at: '' },
  mobile_cvr:     { rule_key: 'mobile_cvr',     enabled: 1, notify_slack: 1, threshold: -30, threshold2: null, updated_at: '' },
  goal_underpace: { rule_key: 'goal_underpace', enabled: 1, notify_slack: 1, threshold:  80, threshold2: null, updated_at: '' },
  cvr_anomaly:    { rule_key: 'cvr_anomaly',    enabled: 1, notify_slack: 1, threshold: -30, threshold2: null, updated_at: '' },
};

export async function loadSettings(env: Env): Promise<Record<string, AlertSettingRow>> {
  const rows = await listAlertSettings(env.DB);
  const map: Record<string, AlertSettingRow> = { ...DEFAULT_SETTINGS };
  for (const r of rows) map[r.rule_key] = r;
  return map;
}

/**
 * 期間内のインサイトを構築する。
 *  - settings が enabled=0 のものはスキップ
 *  - 各カテゴリ上位 3 件まで
 *  - 戻り値は severity の重み (critical→warning→positive→info) で並べ替え済
 */
export async function buildInsights(
  env: Env,
  current: Period,
  previous: Period,
): Promise<InsightCard[]> {
  const settings = await loadSettings(env);
  const cards: InsightCard[] = [];

  // ---------- 1. 急増 / 急減チャネル ----------
  const [curCh, prevCh] = await Promise.all([
    getChannelBreakdown(env.DB, current),
    getChannelBreakdown(env.DB, previous),
  ]);
  const prevMap = new Map(prevCh.map((c) => [c.channel, c]));
  for (const c of curCh) {
    const p = prevMap.get(c.channel)?.sessions ?? 0;
    if (p === 0) continue;
    const delta = ((c.sessions - p) / p) * 100;
    const surge = settings.channel_surge;
    const drop = settings.channel_drop;
    if (surge.enabled && surge.threshold !== null && delta >= surge.threshold) {
      cards.push({
        id: `channel_surge:${c.channel}`,
        rule_key: 'channel_surge',
        severity: 'positive',
        category: 'channel',
        title: `${c.channel} 流入が前期比 +${delta.toFixed(0)}%`,
        description: `${c.channel} のセッションが ${p} → ${c.sessions} に増加。続伸要因の調査と予算配分の見直しを検討。`,
        metric_before: p,
        metric_after: c.sessions,
        change_pct: roundPct(delta),
        link: `/channels`,
      });
    } else if (drop.enabled && drop.threshold !== null && delta <= drop.threshold) {
      cards.push({
        id: `channel_drop:${c.channel}`,
        rule_key: 'channel_drop',
        severity: delta <= -50 ? 'critical' : 'warning',
        category: 'channel',
        title: `${c.channel} 流入が前期比 ${delta.toFixed(0)}%`,
        description: `${c.channel} のセッションが ${p} → ${c.sessions} に減少。原因特定が必要。`,
        metric_before: p,
        metric_after: c.sessions,
        change_pct: roundPct(delta),
        link: `/channels`,
      });
    }
  }

  // ---------- 2. ヒーローページ (CV 貢献 Top 3) ----------
  if (settings.hero_page.enabled) {
    const heroes = await getHeroPages(env.DB, current, 3);
    for (const h of heroes) {
      cards.push({
        id: `hero_page:${h.path}`,
        rule_key: 'hero_page',
        severity: 'positive',
        category: 'content',
        title: `${h.path} が CV に最も貢献 (${h.conversions} 件)`,
        description: `期間内で ${h.conversions} 件の CV を生んでいるヒーローページ。LP 体験の維持と類似ページの強化を。`,
        metric_before: 0,
        metric_after: h.conversions,
        change_pct: 0,
        link: `/content`,
      });
    }
  }

  // ---------- 3. 問題 LP (CVR が平均より低い) ----------
  if (settings.problem_lp.enabled && settings.problem_lp.threshold !== null) {
    const minPv = settings.problem_lp.threshold2 ?? 100;
    const problems = await getProblemPages(env.DB, current, minPv);
    for (const p of problems
      .filter((p) => p.delta_pct !== null && p.delta_pct <= settings.problem_lp.threshold!)
      .slice(0, 3)) {
      cards.push(problemCard(p));
    }
  }

  // ---------- 4. トレンドページ ----------
  const pvTrend = await getPageTrends(env.DB, current, previous, 'pv');
  if (settings.page_growing.enabled && settings.page_growing.threshold !== null) {
    const minCurrent = settings.page_growing.threshold2 ?? 100;
    for (const t of pvTrend
      .filter(
        (t) =>
          (t.change_pct ?? -1) >= settings.page_growing.threshold! &&
          (t.current ?? 0) >= minCurrent,
      )
      .slice(0, 3)) {
      cards.push({
        id: `page_growing:${t.path}`,
        rule_key: 'page_growing',
        severity: 'positive',
        category: 'content',
        title: `${t.path} の PV が +${t.change_pct?.toFixed(0)}%`,
        description: `${t.previous} → ${t.current} PV。流入経路を確認して横展開の余地を検討。`,
        metric_before: t.previous,
        metric_after: t.current,
        change_pct: roundPct(t.change_pct ?? 0),
        link: `/content`,
      });
    }
  }
  if (settings.page_falling.enabled && settings.page_falling.threshold !== null) {
    const minPrev = settings.page_falling.threshold2 ?? 100;
    for (const t of pvTrend
      .filter(
        (t) =>
          (t.change_pct ?? 0) <= settings.page_falling.threshold! &&
          (t.previous ?? 0) >= minPrev,
      )
      .slice(0, 3)) {
      cards.push({
        id: `page_falling:${t.path}`,
        rule_key: 'page_falling',
        severity: (t.change_pct ?? 0) <= -50 ? 'critical' : 'warning',
        category: 'content',
        title: `${t.path} の PV が ${t.change_pct?.toFixed(0)}%`,
        description: `${t.previous} → ${t.current} PV に低下。順位下落・流入元喪失などの原因調査を。`,
        metric_before: t.previous,
        metric_after: t.current,
        change_pct: roundPct(t.change_pct ?? 0),
        link: `/content`,
      });
    }
  }

  // ---------- 5. 新規流入元 ----------
  if (settings.new_referrer.enabled && settings.new_referrer.threshold !== null) {
    const newRefs = await getNewReferrers(env.DB, current, previous);
    for (const r of newRefs
      .filter((r) => r.sessions >= settings.new_referrer.threshold!)
      .slice(0, 3)) {
      cards.push({
        id: `new_referrer:${r.referrer_domain}`,
        rule_key: 'new_referrer',
        severity: 'info',
        category: 'channel',
        title: `新規 referrer: ${r.referrer_domain}`,
        description: `${r.referrer_domain} から今期初めて ${r.sessions} セッション流入。継続するか観察。`,
        metric_before: 0,
        metric_after: r.sessions,
        change_pct: 0,
        link: `/channels`,
      });
    }
  }

  // ---------- 6. ゴール進捗アラート ----------
  if (settings.goal_underpace.enabled && settings.goal_underpace.threshold !== null) {
    const goalCards = await goalUnderpaceCards(env, settings.goal_underpace.threshold);
    cards.push(...goalCards);
  }

  // ---------- 7. モバイル CVR 警告 ----------
  if (settings.mobile_cvr.enabled && settings.mobile_cvr.threshold !== null) {
    const mc = await mobileCvrCard(env, current, settings.mobile_cvr.threshold);
    if (mc) cards.push(mc);
  }

  // ---------- 8. CVR 異常検知 (前日 vs 直近 7 日平均) ----------
  if (settings.cvr_anomaly.enabled && settings.cvr_anomaly.threshold !== null) {
    const an = await cvrAnomalyCard(env, settings.cvr_anomaly.threshold);
    if (an) cards.push(an);
  }

  return sortCards(cards);
}

// ===========================================================================
// 各カテゴリのヘルパー
// ===========================================================================

function problemCard(p: ProblemPage): InsightCard {
  const pct = p.delta_pct ?? 0;
  return {
    id: `problem_lp:${p.path}`,
    rule_key: 'problem_lp',
    severity: pct <= -70 ? 'critical' : 'warning',
    category: 'lpo',
    title: `${p.path} の CVR が平均より ${pct.toFixed(0)}%`,
    description:
      `PV ${p.pv}、CVR ${(p.cvr * 100).toFixed(2)}%（全体平均 ${(p.avg_cvr * 100).toFixed(2)}%）。` +
      ` LPO 改善の優先候補。`,
    metric_before: p.avg_cvr,
    metric_after: p.cvr,
    change_pct: roundPct(pct),
    link: `/lpo`,
  };
}

async function goalUnderpaceCards(
  env: Env,
  thresholdPct: number,
): Promise<InsightCard[]> {
  // 当月 (JST) を計算
  const now = new Date();
  const jstNow = new Date(now.getTime() + 9 * 3600 * 1000);
  const monthStartJst = Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), 1) - 9 * 3600 * 1000;
  const monthEndJst =
    Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth() + 1, 1) - 9 * 3600 * 1000;
  const monthPeriod: Period = { from: monthStartJst, to: monthEndJst };
  const totalDays = new Date(jstNow.getUTCFullYear(), jstNow.getUTCMonth() + 1, 0).getDate();
  const elapsedDays = Math.max(1, jstNow.getUTCDate());

  const goals = await getActiveGoals(env.DB);
  const progress = await getGoalProgress(env.DB, monthPeriod, goals);

  const out: InsightCard[] = [];
  for (const g of progress) {
    if (g.target_per_period <= 0) continue;
    const pace = Math.round((g.conversions / elapsedDays) * totalDays);
    const paceRatio = (pace / g.target_per_period) * 100;
    if (paceRatio >= thresholdPct) continue;

    const sev: InsightSeverity = paceRatio < 50 ? 'critical' : 'warning';
    out.push({
      id: `goal_underpace:${g.goal_id}`,
      rule_key: 'goal_underpace',
      severity: sev,
      category: 'goal',
      title: `『${g.name}』ゴール、月末予測 ${pace} 件 / 目標 ${g.target_per_period} 件`,
      description:
        `現在 ${g.conversions} 件 (経過 ${elapsedDays}/${totalDays} 日)。` +
        `このペースだと達成率 ${paceRatio.toFixed(0)}%。施策の追加投入を検討。`,
      metric_before: g.target_per_period,
      metric_after: pace,
      change_pct: roundPct(paceRatio - 100),
      link: `/`,
    });
  }
  return out;
}

async function mobileCvrCard(
  env: Env,
  period: Period,
  thresholdPct: number,
): Promise<InsightCard | null> {
  const rows = await getDeviceCvr(env.DB, period);
  const mobile = rows.find((r) => r.device === 'mobile');
  const desktop = rows.find((r) => r.device === 'desktop');
  if (!mobile || !desktop) return null;
  if (desktop.cvr === 0 || mobile.sessions < 50) return null;
  const delta = ((mobile.cvr - desktop.cvr) / desktop.cvr) * 100;
  if (delta > thresholdPct) return null;

  const sev: InsightSeverity = delta <= -45 ? 'critical' : 'warning';
  return {
    id: 'mobile_cvr:current',
    rule_key: 'mobile_cvr',
    severity: sev,
    category: 'audience',
    title: `モバイル CVR がデスクトップより ${delta.toFixed(0)}%`,
    description:
      `mobile CVR ${(mobile.cvr * 100).toFixed(2)}% vs desktop CVR ${(desktop.cvr * 100).toFixed(2)}%。` +
      ` モバイル UX の最適化が最優先。`,
    metric_before: desktop.cvr,
    metric_after: mobile.cvr,
    change_pct: roundPct(delta),
    link: `/lpo`,
  };
}

/**
 * 直近 7 日平均 CVR と「前日 (=昨日) の CVR」を比較して異常検知。
 *  - 7 日平均 = 今日を除く過去 7 日 (= -8〜-1)
 *  - 比較先 = -1 日 (昨日)
 */
async function cvrAnomalyCard(
  env: Env,
  thresholdPct: number,
): Promise<InsightCard | null> {
  const points = await getDailyCvr(env.DB, 9);
  if (points.length < 2) return null;
  // JST 日付の昨日。
  const jstNow = new Date(Date.now() + 9 * 3600 * 1000);
  const yesterday = new Date(jstNow);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yKey = yesterday.toISOString().slice(0, 10);

  const yPoint = points.find((p) => p.date === yKey);
  if (!yPoint || yPoint.sessions < 50) return null;
  const baseline = points.filter((p) => p.date < yKey).slice(-7);
  if (baseline.length < 3) return null;
  const sumS = baseline.reduce((s, p) => s + p.sessions, 0);
  const sumC = baseline.reduce((s, p) => s + p.conversions, 0);
  const avgCvr = sumS === 0 ? 0 : sumC / sumS;
  if (avgCvr === 0) return null;
  const delta = ((yPoint.cvr - avgCvr) / avgCvr) * 100;
  if (delta > thresholdPct) return null;

  return {
    id: `cvr_anomaly:${yKey}`,
    rule_key: 'cvr_anomaly',
    severity: 'critical',
    category: 'lpo',
    title: `昨日 (${yKey}) の CVR が直近 7 日平均より ${delta.toFixed(0)}%`,
    description:
      `${yKey}: CVR ${(yPoint.cvr * 100).toFixed(2)}% (${yPoint.conversions}/${yPoint.sessions} sessions)。` +
      ` 直近 7 日平均 ${(avgCvr * 100).toFixed(2)}% から大きく低下。デプロイ・流入チャネル・LP の確認を。`,
    metric_before: avgCvr,
    metric_after: yPoint.cvr,
    change_pct: roundPct(delta),
    link: `/`,
  };
}

// ===========================================================================
// ユーティリティ
// ===========================================================================

const SEVERITY_WEIGHT: Record<InsightSeverity, number> = {
  critical: 0,
  warning: 1,
  positive: 2,
  info: 3,
};

function sortCards(cards: InsightCard[]): InsightCard[] {
  return [...cards].sort((a, b) => {
    const w = SEVERITY_WEIGHT[a.severity] - SEVERITY_WEIGHT[b.severity];
    if (w !== 0) return w;
    return Math.abs(b.change_pct) - Math.abs(a.change_pct);
  });
}

function roundPct(n: number): number {
  return Math.round(n * 10) / 10;
}
