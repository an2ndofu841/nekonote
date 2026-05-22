import type { Env } from './types';

/**
 * `Authorization: Bearer <token>` を env.DASHBOARD_TOKEN と比較する。
 * 定数時間比較で簡易タイミング攻撃対策をしておく。
 */
export function isAuthorized(request: Request, env: Env): boolean {
  const header = request.headers.get('Authorization');
  if (!header || !header.startsWith('Bearer ')) return false;

  const token = header.slice('Bearer '.length).trim();
  if (!token) return false;

  return safeEquals(token, env.DASHBOARD_TOKEN ?? '');
}

function safeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * IP を SHA-256 + ソルトでハッシュ化（個人情報の保存を避ける）。
 * 結果の先頭 16 文字（hex）を返す。十分な衝突耐性を保ちつつサイズを抑える。
 */
export async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  const arr = Array.from(new Uint8Array(buf));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
