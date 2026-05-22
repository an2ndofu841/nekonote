import { format, parseISO } from 'date-fns';
import { ja } from 'date-fns/locale';

const TZ_LABEL = 'Asia/Tokyo';

export function formatNumber(n: number | null | undefined, opts?: { digits?: number }): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const digits = opts?.digits ?? 0;
  return n.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPercent(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${(n * 100).toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatPercentRaw(n: number | null | undefined, digits = 1): string {
  // n が既に % 値 (例: 12.3) の場合
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return `${n.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatDelta(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toLocaleString('ja-JP', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}分${r.toString().padStart(2, '0')}秒`;
}

export function formatDate(iso: string): string {
  try {
    return format(parseISO(iso), 'M/d', { locale: ja });
  } catch {
    return iso;
  }
}

export function formatDateLong(iso: string): string {
  try {
    return format(parseISO(iso), 'yyyy年M月d日(E)', { locale: ja });
  } catch {
    return iso;
  }
}

export function formatRange(from: string, to: string): string {
  return `${formatDate(from)} - ${formatDate(to)}`;
}

export const TZ = TZ_LABEL;
