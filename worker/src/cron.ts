import {
  aggregateSession,
  findEndedSessions,
  getActiveGoals,
  prepareInsertSession,
  runBatch,
} from './db';
import { buildInsights, type InsightCard } from './insights';
import { sendSlackInsightDigest } from './notify';
import { previousPeriod } from './time';
import { SESSION_TIMEOUT_MS } from './time';
import type { Env, Period } from './types';

/**
 * 30 分ごとに走るセッション集約。
 *  1. events に最終 event が SESSION_TIMEOUT_MS 前のセッションのうち、
 *     sessions テーブルに未登録のものを抽出。
 *  2. 各セッションを集約して INSERT。
 *  3. 1 ラウンドで最大 200 セッションまで処理（時間予算内に収めるため）。
 */
export async function runSessionAggregation(env: Env): Promise<{ aggregated: number }> {
  const threshold = Date.now() - SESSION_TIMEOUT_MS;
  const sessionIds = await findEndedSessions(env.DB, threshold, 200);
  if (sessionIds.length === 0) return { aggregated: 0 };

  const goals = await getActiveGoals(env.DB);

  const stmts = [];
  for (const sid of sessionIds) {
    const agg = await aggregateSession(env.DB, sid, goals);
    if (agg) stmts.push(prepareInsertSession(env.DB, agg));
  }

  // batch サイズが大きすぎると D1 が拒否することがあるので 50 件単位で切る
  for (let i = 0; i < stmts.length; i += 50) {
    await runBatch(env.DB, stmts.slice(i, i + 50));
  }
  return { aggregated: stmts.length };
}

/**
 * 朝の Slack ダイジェスト送信 (Phase 5)。
 *  - 過去 24 時間のインサイトを生成
 *  - notify_slack=1 のもののみ抽出
 *  - severity=warning/critical を主としつつ、positive も少量含める
 *  - SLACK_WEBHOOK_URL が無ければ no-op
 */
export async function runMorningAlert(env: Env): Promise<{
  total: number;
  notified: number;
  delivered: boolean;
  reason?: string;
}> {
  const period = last24h();
  const prev = previousPeriod(period);
  const cards = await buildInsights(env, period, prev);
  // 設定で notify_slack=1 になっているもののみ送信対象に
  const settings = await loadNotifyMap(env);
  const targets = cards.filter((c) => settings[c.rule_key] === true);
  // 送信は warning/critical を優先, positive は最大 2 件
  const critical = targets.filter((c) => c.severity === 'critical');
  const warning = targets.filter((c) => c.severity === 'warning');
  const positive = targets.filter((c) => c.severity === 'positive').slice(0, 2);
  const info = targets.filter((c) => c.severity === 'info').slice(0, 1);
  const ordered: InsightCard[] = [...critical, ...warning, ...positive, ...info].slice(0, 10);

  if (ordered.length === 0) {
    return { total: cards.length, notified: 0, delivered: false, reason: 'no actionable cards' };
  }

  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const result = await sendSlackInsightDigest(env, ordered, {
    heading: `今朝のインサイト (${today} JST)`,
    subhead: `直近 24 時間で検知した変化`,
  });
  return {
    total: cards.length,
    notified: ordered.length,
    delivered: result.delivered,
    reason: result.reason,
  };
}

async function loadNotifyMap(env: Env): Promise<Record<string, boolean>> {
  const r = await env.DB.prepare(
    `SELECT rule_key, notify_slack FROM alert_settings`,
  ).all<{ rule_key: string; notify_slack: number }>();
  const map: Record<string, boolean> = {};
  for (const row of r.results ?? []) map[row.rule_key] = row.notify_slack === 1;
  return map;
}

function last24h(): Period {
  const now = Date.now();
  return { from: now - 24 * 3600 * 1000, to: now };
}
