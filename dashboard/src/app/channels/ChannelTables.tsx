'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { TrendBadge } from '@/components/TrendBadge';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber, formatPercent } from '@/lib/format';
import type { ChannelRow, UtmRow } from '@/lib/types';

export function ChannelTable({ rows }: { rows: ChannelRow[] }) {
  const columns: Column<ChannelRow>[] = [
    {
      key: 'channel',
      header: 'チャネル',
      sortValue: (r) => r.channel,
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: CHANNEL_COLORS[(r.channel as ChannelKey) ?? 'unknown'] }}
          />
          <span className="font-medium">{channelLabel(r.channel)}</span>
          <span className="text-muted-foreground/70 font-mono text-xs">{r.channel}</span>
        </span>
      ),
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
    {
      key: 'value',
      header: '価値',
      align: 'right',
      sortValue: (r) => r.value_sum,
      render: (r) => formatNumber(r.value_sum),
    },
    {
      key: 'change',
      header: '前期比',
      align: 'right',
      sortValue: (r) => r.change_pct ?? 0,
      render: (r) => <TrendBadge delta={r.change_pct} size="sm" />,
    },
  ];
  return (
    <DataTable rows={rows} columns={columns} initialSortKey="sessions" rowKey={(r) => r.channel} />
  );
}

export function UtmTable({ rows, keyLabel }: { rows: UtmRow[]; keyLabel: string }) {
  const columns: Column<UtmRow>[] = [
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
  return (
    <DataTable
      rows={rows}
      columns={columns}
      initialSortKey="sessions"
      rowKey={(r) => r.key}
      pageSize={20}
    />
  );
}
