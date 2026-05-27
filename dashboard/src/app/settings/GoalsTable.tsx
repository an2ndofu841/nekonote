'use client';

import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/DataTable';
import { formatNumber } from '@/lib/format';
import type { Goal } from '@/lib/types';

export function GoalsTable({ rows }: { rows: Goal[] }) {
  const columns: Column<Goal>[] = [
    { key: 'id', header: 'ID', sortValue: (r) => r.id, render: (r) => <span className="font-mono">{r.id}</span> },
    { key: 'name', header: '名前', sortValue: (r) => r.name, render: (r) => r.name },
    {
      key: 'event',
      header: 'イベント',
      sortValue: (r) => r.event_name,
      render: (r) => <span className="font-mono text-xs">{r.event_name}</span>,
    },
    {
      key: 'props_filter',
      header: 'props_filter',
      render: (r) => (
        <span
          className="font-mono text-[11px] text-muted-foreground break-all"
          title={r.props_filter ?? ''}
        >
          {r.props_filter ?? '—'}
        </span>
      ),
    },
    {
      key: 'value',
      header: '価値フィールド',
      render: (r) => (
        <span className="font-mono text-xs text-muted-foreground">{r.value_field ?? '—'}</span>
      ),
    },
    {
      key: 'target',
      header: '月次目標',
      align: 'right',
      sortValue: (r) => r.target_per_period,
      render: (r) => formatNumber(r.target_per_period),
    },
    {
      key: 'active',
      header: '状態',
      render: (r) =>
        r.is_active ? (
          <Badge variant="good">有効</Badge>
        ) : (
          <Badge variant="outline">無効</Badge>
        ),
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      initialSortKey="id"
      initialSortDir="asc"
      empty="まだゴールが登録されていません"
    />
  );
}
