export type ChannelKey =
  | 'organic'
  | 'paid'
  | 'social'
  | 'email'
  | 'direct'
  | 'referral'
  | 'internal'
  | 'unknown';

export const CHANNEL_LABELS: Record<ChannelKey, string> = {
  organic: 'オーガニック検索',
  paid: '有料広告',
  social: 'SNS',
  email: 'メール',
  direct: 'ダイレクト',
  referral: '参照',
  internal: '内部',
  unknown: '不明',
};

export const CHANNEL_SHORT: Record<ChannelKey, string> = {
  organic: 'organic',
  paid: 'paid',
  social: 'social',
  email: 'email',
  direct: 'direct',
  referral: 'referral',
  internal: 'internal',
  unknown: 'unknown',
};

export const CHANNEL_COLORS: Record<ChannelKey, string> = {
  organic: '#10b981', // emerald-500
  paid: '#3b82f6', // blue-500
  social: '#a855f7', // violet-500
  email: '#f59e0b', // amber-500
  direct: '#64748b', // slate-500
  referral: '#f97316', // orange-500
  internal: '#94a3b8', // slate-400
  unknown: '#6b7280', // gray-500
};

export const CHANNEL_KEYS: ChannelKey[] = [
  'organic',
  'paid',
  'social',
  'email',
  'direct',
  'referral',
  'internal',
  'unknown',
];

export function channelLabel(key: string): string {
  return CHANNEL_LABELS[(key as ChannelKey) ?? 'unknown'] ?? key;
}

export function channelColor(key: string): string {
  return CHANNEL_COLORS[(key as ChannelKey) ?? 'unknown'] ?? '#6b7280';
}

/** 信号機判定 (前期比 % が prev に対してどう動いたか) */
export type Signal = 'good' | 'warn' | 'bad';

export function signalForDelta(delta: number | null | undefined, opts?: { lowerIsBetter?: boolean }): Signal {
  if (delta === null || delta === undefined || Number.isNaN(delta)) return 'warn';
  const inverted = opts?.lowerIsBetter ? -delta : delta;
  if (inverted >= 5) return 'good';
  if (inverted <= -5) return 'bad';
  return 'warn';
}

export function signalClasses(sig: Signal): string {
  switch (sig) {
    case 'good':
      return 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-500/10 border-emerald-200/60 dark:border-emerald-500/20';
    case 'bad':
      return 'text-rose-600 bg-rose-50 dark:text-rose-400 dark:bg-rose-500/10 border-rose-200/60 dark:border-rose-500/20';
    case 'warn':
    default:
      return 'text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-500/10 border-amber-200/60 dark:border-amber-500/20';
  }
}
