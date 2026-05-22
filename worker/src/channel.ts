import type { ChannelInput, ChannelRule, Env } from './types';

/**
 * channel_rules を Worker のメモリにキャッシュ（TTL 5 分）。
 *  - 計測の各リクエストで DB 読みするのは過剰なので。
 *  - ルール変更後 5 分以内に反映されることを許容。
 */
let cache: { rules: ChannelRule[]; loadedAt: number } | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function loadChannelRules(env: Env, force = false): Promise<ChannelRule[]> {
  const now = Date.now();
  if (!force && cache && now - cache.loadedAt < CACHE_TTL_MS) {
    return cache.rules;
  }
  const result = await env.DB.prepare(
    `SELECT id, priority, rule_type, match_value, channel, is_active
     FROM channel_rules
     WHERE is_active = 1
     ORDER BY priority ASC, id ASC`,
  ).all<ChannelRule>();

  const rules = (result.results ?? []) as ChannelRule[];
  cache = { rules, loadedAt: now };
  return rules;
}

export function invalidateChannelCache(): void {
  cache = null;
}

/**
 * チャネル分類メイン。
 * channel_rules テーブルの内容を優先度順に評価し、最初にマッチしたチャネルを返す。
 * どのルールにもマッチしなければ 'referral' を返す。
 */
export function classifyChannel(input: ChannelInput, rules: ChannelRule[]): string {
  const utmSource = (input.utm_source ?? '').toLowerCase();
  const utmMedium = (input.utm_medium ?? '').toLowerCase();
  const referrerDomain = (input.referrer_domain ?? '').toLowerCase();
  const requestHost = (input.request_host ?? '').toLowerCase().replace(/^www\./, '');

  for (const r of rules) {
    const target = (r.match_value ?? '').toLowerCase();

    switch (r.rule_type) {
      case 'utm_medium_equals':
        if (utmMedium && utmMedium === target) return r.channel;
        break;

      case 'utm_medium_in':
        if (utmMedium && csvHas(target, utmMedium)) return r.channel;
        break;

      case 'utm_source_equals':
        if (utmSource && utmSource === target && !utmMedium) return r.channel;
        break;

      case 'utm_source_in':
        // utm_source 系は utm_medium が無いケースを「organic」に寄せたいので medium 未指定で評価
        if (utmSource && csvHas(target, utmSource) && !utmMedium) return r.channel;
        break;

      case 'referrer_domain_contains':
        if (referrerDomain && referrerDomain.includes(target)) return r.channel;
        break;

      case 'referrer_domain_in':
        if (referrerDomain && csvHas(target, referrerDomain)) return r.channel;
        break;

      case 'referrer_self':
        if (referrerDomain && requestHost && referrerDomain === requestHost) return r.channel;
        break;

      case 'referrer_empty':
        if (!referrerDomain) return r.channel;
        break;

      default:
        break;
    }
  }

  return 'referral';
}

function csvHas(csv: string, needle: string): boolean {
  return csv
    .split(',')
    .map((s) => s.trim())
    .some((s) => s !== '' && s === needle);
}
