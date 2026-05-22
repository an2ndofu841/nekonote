import type { Env } from './types';

/**
 * 計測タグからの POST を受け付けるために CORS ヘッダを付与する。
 * ALLOWED_ORIGINS にカンマ区切りで列挙する。'*' なら全許可。
 */
export function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowAll = allowed.includes('*');
  const isAllowed = allowAll || (origin !== null && allowed.includes(origin));

  return {
    'Access-Control-Allow-Origin': isAllowed && origin ? origin : allowAll ? '*' : 'null',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/**
 * 計測の Origin チェック。'*' なら常に許可。
 */
export function isAllowedTrackingOrigin(origin: string | null, env: Env): boolean {
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.includes('*')) return true;
  if (!origin) return false;
  return allowed.includes(origin);
}
