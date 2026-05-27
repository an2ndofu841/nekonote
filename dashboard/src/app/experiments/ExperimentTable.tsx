'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { formatNumber, formatPercent } from '@/lib/format';
import type { ExperimentVariant } from '@/lib/types';

export function ExperimentTable({ rows }: { rows: ExperimentVariant[] }) {
  const columns: Column<ExperimentVariant>[] = [
    {
      key: 'variant',
      header: 'Variant',
      sortValue: (r) => r.variant,
      render: (r) => <span className="font-mono text-sm font-semibold">{r.variant}</span>,
    },
    {
      key: 'sessions',
      header: 'Sessions',
      align: 'right',
      sortValue: (r) => r.sessions,
      render: (r) => formatNumber(r.sessions),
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
      render: (r) => <span className="font-bold tabular">{formatPercent(r.cvr)}</span>,
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="cvr" />;
}
