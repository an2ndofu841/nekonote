'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { formatNumber, formatPercent, formatPercentRaw } from '@/lib/format';
import type { PageRow } from '@/lib/types';

export function PagesTable({ rows }: { rows: PageRow[] }) {
  const columns: Column<PageRow>[] = [
    {
      key: 'path',
      header: 'Path',
      sortValue: (r) => r.path,
      render: (r) => <span className="font-mono text-xs">{r.path}</span>,
    },
    {
      key: 'pv',
      header: 'PV',
      align: 'right',
      sortValue: (r) => r.pv,
      render: (r) => formatNumber(r.pv),
    },
    {
      key: 'unique',
      header: 'ユニーク',
      align: 'right',
      sortValue: (r) => r.unique_visitors,
      render: (r) => formatNumber(r.unique_visitors),
    },
    {
      key: 'avg_scroll',
      header: '平均スクロール',
      align: 'right',
      sortValue: (r) => r.avg_scroll_depth,
      render: (r) => formatPercentRaw(r.avg_scroll_depth, 0),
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
  return <DataTable rows={rows} columns={columns} initialSortKey="pv" pageSize={20} />;
}
