import { addDays, format, startOfDay, subDays, parseISO } from 'date-fns';

export type PresetKey = 'today' | 'yesterday' | 'last7' | 'last28' | 'last90' | 'custom';
export type CompareKey = 'prev_period' | 'prev_year' | 'none';
export type Granularity = 'day' | 'week' | 'month';

export interface ResolvedPeriod {
  preset: PresetKey;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD (inclusive)
  compare: CompareKey;
}

const tzNow = () => {
  // サーバ側でも JST の "今日" を返す。簡易版。
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + 9 * 60 * 60 * 1000);
};

export function fmtDate(d: Date): string {
  return format(startOfDay(d), 'yyyy-MM-dd');
}

export function resolvePeriod(searchParams: Record<string, string | string[] | undefined>): ResolvedPeriod {
  const presetRaw = (searchParams.preset as string) || 'last28';
  const preset = (['today', 'yesterday', 'last7', 'last28', 'last90', 'custom'].includes(presetRaw)
    ? presetRaw
    : 'last28') as PresetKey;
  const compareRaw = (searchParams.compare as string) || 'prev_period';
  const compare = (['prev_period', 'prev_year', 'none'].includes(compareRaw)
    ? compareRaw
    : 'prev_period') as CompareKey;

  const today = tzNow();
  const yesterday = subDays(today, 1);

  let from: Date;
  let to: Date;

  switch (preset) {
    case 'today':
      from = today;
      to = today;
      break;
    case 'yesterday':
      from = yesterday;
      to = yesterday;
      break;
    case 'last7':
      to = yesterday;
      from = subDays(yesterday, 6);
      break;
    case 'last90':
      to = yesterday;
      from = subDays(yesterday, 89);
      break;
    case 'custom': {
      const fromStr = (searchParams.from as string) || fmtDate(subDays(yesterday, 27));
      const toStr = (searchParams.to as string) || fmtDate(yesterday);
      return { preset, from: fromStr, to: toStr, compare };
    }
    case 'last28':
    default:
      to = yesterday;
      from = subDays(yesterday, 27);
      break;
  }

  return { preset, from: fmtDate(from), to: fmtDate(to), compare };
}

export function periodLabel(p: ResolvedPeriod): string {
  switch (p.preset) {
    case 'today':
      return '今日';
    case 'yesterday':
      return '昨日';
    case 'last7':
      return '過去7日間';
    case 'last28':
      return '過去28日間';
    case 'last90':
      return '過去90日間';
    case 'custom':
      return `${p.from} - ${p.to}`;
  }
}

export function compareLabel(c: CompareKey): string {
  switch (c) {
    case 'prev_period':
      return '前期間と比較';
    case 'prev_year':
      return '前年同期間と比較';
    case 'none':
      return '比較なし';
  }
}

export function presetLabel(k: PresetKey): string {
  return periodLabel({ preset: k, from: '', to: '', compare: 'none' });
}

export function dayCount(p: ResolvedPeriod): number {
  return Math.round((parseISO(p.to).getTime() - parseISO(p.from).getTime()) / 86400000) + 1;
}

export function shiftedRange(p: ResolvedPeriod, offsetDays: number): { from: string; to: string } {
  return { from: fmtDate(addDays(parseISO(p.from), offsetDays)), to: fmtDate(addDays(parseISO(p.to), offsetDays)) };
}

/** 前期間 (同じ長さを 1 期分前にシフト)。compare='prev_year' の場合は -365 日 */
export function previousPeriod(p: ResolvedPeriod): ResolvedPeriod | null {
  if (p.compare === 'none') return null;
  const days = dayCount(p);
  const offset = p.compare === 'prev_year' ? -365 : -days;
  const range = shiftedRange(p, offset);
  return { preset: 'custom', from: range.from, to: range.to, compare: 'none' };
}
