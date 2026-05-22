/**
 * Slack Incoming Webhook 経由の通知。
 *  - SLACK_WEBHOOK_URL 未設定の環境では no-op
 *  - Block Kit のシンプルなフォーマット (header + section + context)
 */
import type { Env } from './types';
import type { InsightCard, InsightSeverity } from './insights';

const SEVERITY_EMOJI: Record<InsightSeverity, string> = {
  positive: ':rocket:',
  warning: ':warning:',
  critical: ':rotating_light:',
  info: ':bulb:',
};

const SEVERITY_COLOR: Record<InsightSeverity, string> = {
  positive: '#10b981',
  warning: '#f59e0b',
  critical: '#ef4444',
  info: '#3b82f6',
};

interface SlackBlock {
  type: string;
  [key: string]: unknown;
}

export interface NotifyOptions {
  /** タイトル冒頭 (例: "今朝のアラート") */
  heading: string;
  /** 投稿の説明 (省略可) */
  subhead?: string;
}

export async function sendSlackInsightDigest(
  env: Env,
  cards: InsightCard[],
  opts: NotifyOptions,
): Promise<{ delivered: boolean; reason?: string; status?: number }> {
  if (!env.SLACK_WEBHOOK_URL) return { delivered: false, reason: 'SLACK_WEBHOOK_URL not set' };
  if (cards.length === 0) return { delivered: false, reason: 'no cards' };

  const base = (env.DASHBOARD_BASE_URL ?? '').replace(/\/$/, '');
  const sevSummary = cards.reduce<Record<InsightSeverity, number>>(
    (acc, c) => {
      acc[c.severity] = (acc[c.severity] ?? 0) + 1;
      return acc;
    },
    { critical: 0, warning: 0, positive: 0, info: 0 },
  );

  const summaryText = [
    sevSummary.critical && `:rotating_light: ${sevSummary.critical} critical`,
    sevSummary.warning && `:warning: ${sevSummary.warning} warning`,
    sevSummary.positive && `:rocket: ${sevSummary.positive} positive`,
    sevSummary.info && `:bulb: ${sevSummary.info} info`,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const blocks: SlackBlock[] = [
    { type: 'header', text: { type: 'plain_text', text: opts.heading } },
  ];
  if (opts.subhead || summaryText) {
    blocks.push({
      type: 'context',
      elements: [{ type: 'mrkdwn', text: [opts.subhead, summaryText].filter(Boolean).join('  ·  ') }],
    });
  }

  for (const c of cards.slice(0, 10)) {
    const link = base ? `${base}${c.link}` : c.link;
    const emoji = SEVERITY_EMOJI[c.severity];
    const titleMd = `${emoji} *${escapeMd(c.title)}*`;
    const descMd = escapeMd(c.description);
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `${titleMd}\n${descMd}\n<${link}|ダッシュボードで確認 →>`,
      },
    });
  }

  if (cards.length > 10) {
    blocks.push({
      type: 'context',
      elements: [{ type: 'mrkdwn', text: `他 ${cards.length - 10} 件のインサイトあり` }],
    });
  }

  const payload = {
    text: `${opts.heading} (${cards.length} 件)`,
    attachments: [
      {
        color: SEVERITY_COLOR[topSeverity(cards)],
        blocks,
      },
    ],
  };

  try {
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { delivered: false, reason: `slack ${res.status}`, status: res.status };
    }
    return { delivered: true, status: res.status };
  } catch (err) {
    return { delivered: false, reason: String(err) };
  }
}

/**
 * 接続テスト用のシンプルメッセージ。
 */
export async function sendSlackTestMessage(
  env: Env,
): Promise<{ delivered: boolean; reason?: string; status?: number }> {
  if (!env.SLACK_WEBHOOK_URL) return { delivered: false, reason: 'SLACK_WEBHOOK_URL not set' };
  try {
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text:
          ':white_check_mark: *Conversion Tracker テスト通知*\n' +
          'Slack Webhook の疎通確認です。これが届いていれば設定は正常です。',
      }),
    });
    if (!res.ok) return { delivered: false, reason: `slack ${res.status}`, status: res.status };
    return { delivered: true, status: res.status };
  } catch (err) {
    return { delivered: false, reason: String(err) };
  }
}

function topSeverity(cards: InsightCard[]): InsightSeverity {
  if (cards.some((c) => c.severity === 'critical')) return 'critical';
  if (cards.some((c) => c.severity === 'warning')) return 'warning';
  if (cards.some((c) => c.severity === 'positive')) return 'positive';
  return 'info';
}

function escapeMd(s: string): string {
  // Slack mrkdwn の特殊文字は最低限だけエスケープ
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
