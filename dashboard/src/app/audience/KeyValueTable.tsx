'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { formatNumber, formatPercent } from '@/lib/format';
import type { KeyValueRow } from '@/lib/types';

export function KeyValueTable({ rows, keyLabel }: { rows: KeyValueRow[]; keyLabel: string }) {
  const columns: Column<KeyValueRow>[] = [
    {
      key: 'key',
      header: keyLabel,
      sortValue: (r) => r.key,
      render: (r) => <span className="font-mono text-xs">{r.key}</span>,
    },
    {
      key: 'sessions',
      header: 'セッション',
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
      render: (r) => formatPercent(r.cvr),
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="sessions" pageSize={20} />;
}
