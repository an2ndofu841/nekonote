'use client';

import { formatNumber, formatPercentRaw } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Step {
  step: number;
  path: string;
  sessions: number;
  drop_off_pct: number | null;
}

interface Props {
  steps: Step[];
}

export function FunnelChart({ steps }: Props) {
  if (!steps.length) {
    return (
      <div className="rounded-md border border-dashed py-10 text-center text-sm text-muted-foreground">
        ファネルを構成するパスを追加してください
      </div>
    );
  }
  const top = steps[0]?.sessions ?? 0;
  // 最大の離脱率を持つステップを赤で強調
  const maxDropIdx = steps.reduce(
    (best, s, i) => ((s.drop_off_pct ?? 0) > ((steps[best].drop_off_pct ?? 0)) ? i : best),
    0,
  );

  return (
    <ol className="space-y-2">
      {steps.map((s, i) => {
        const widthPct = top === 0 ? 0 : Math.round((s.sessions / top) * 1000) / 10;
        const isWorst = i === maxDropIdx && (s.drop_off_pct ?? 0) > 0;
        return (
          <li key={s.step} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-muted-foreground">
                Step {s.step}
                <span className="ml-2 text-foreground">{s.path}</span>
              </span>
              <span className="tabular text-muted-foreground">
                {formatNumber(s.sessions)} sessions
                {s.drop_off_pct !== null && (
                  <span
                    className={cn(
                      'ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium',
                      isWorst
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    -{formatPercentRaw(s.drop_off_pct)}
                  </span>
                )}
              </span>
            </div>
            <div className="h-7 w-full overflow-hidden rounded-md bg-muted/40">
              <div
                className={cn(
                  'h-full rounded-md transition-all',
                  isWorst
                    ? 'bg-gradient-to-r from-rose-500/80 to-rose-400/80'
                    : 'bg-gradient-to-r from-blue-500/80 to-emerald-500/80',
                )}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
