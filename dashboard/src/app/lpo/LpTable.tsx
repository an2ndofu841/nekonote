'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { formatNumber, formatPercent } from '@/lib/format';
import type { LandingPageRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export function LpTable({ rows, avgCvr }: { rows: LandingPageRow[]; avgCvr: number }) {
  const columns: Column<LandingPageRow>[] = [
    {
      key: 'path',
      header: 'Entry Path',
      sortValue: (r) => r.entry_path,
      render: (r) => <span className="font-mono text-xs">{r.entry_path}</span>,
    },
    {
      key: 'sessions',
      header: 'セッション',
      align: 'right',
      sortValue: (r) => r.sessions,
      render: (r) => formatNumber(r.sessions),
    },
    {
      key: 'bounce',
      header: '直帰率',
      align: 'right',
      sortValue: (r) => r.bounce_rate,
      render: (r) => formatPercent(r.bounce_rate),
    },
    {
      key: 'cv',
      header: 'CV',
      align: 'right',
      sortValue: (r) => r.conversions,
      render: (r) => formatNumber(r.conversions),
    },
    {
      key: 'cvr',
      header: 'CVR',
      align: 'right',
      sortValue: (r) => r.cvr,
      render: (r) => {
        const diff = avgCvr === 0 ? null : ((r.cvr - avgCvr) / avgCvr) * 100;
        return (
          <span className="inline-flex items-center justify-end gap-2">
            <span className="font-mono">{formatPercent(r.cvr)}</span>
            {diff !== null && (
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                  diff >= 5
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                    : diff <= -5
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                平均比 {diff > 0 ? '+' : ''}
                {diff.toFixed(0)}%
              </span>
            )}
          </span>
        );
      },
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="sessions" pageSize={20} />;
}
