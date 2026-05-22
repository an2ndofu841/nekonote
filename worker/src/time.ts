import type { Period } from './types';

/**
 * クエリの from / to を ms (Unix epoch) で取り出す。
 * 指定がない場合は「直近 7 日」を返す。
 */
export function parsePeriod(url: URL): Period {
  const now = Date.now();
  const fromStr = url.searchParams.get('from');
  const toStr = url.searchParams.get('to');

  const to = toStr ? toEpochMs(toStr) : now;
  const from = fromStr ? toEpochMs(fromStr) : to - 7 * 24 * 60 * 60 * 1000;

  return { from, to };
}

/**
 * 前期間（同じ長さの期間を 1 つ前にシフト）を返す。
 */
export function previousPeriod(period: Period): Period {
  const len = period.to - period.from;
  return {
    from: period.from - len,
    to: period.from,
  };
}

/**
 * 文字列 / 数値を Unix epoch ms に正規化。
 *   - 数字のみなら ms / 秒の自動判定
 *   - ISO 8601 文字列は Date.parse
 */
export function toEpochMs(input: string): number {
  if (/^\d+$/.test(input)) {
    const n = Number(input);
    return n < 1e12 ? n * 1000 : n;
  }
  const t = Date.parse(input);
  if (Number.isNaN(t)) {
    throw new Error(`Invalid date: ${input}`);
  }
  return t;
}

/**
 * 前期比（変化率%）。前期 0 のときは null を返して UI 側で「-」表示にする。
 */
export function changePct(current: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * 30 分（ms）
 */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
