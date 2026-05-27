'use client';

import { DataTable, type Column } from '@/components/DataTable';
import { TrendBadge } from '@/components/TrendBadge';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber, formatPercent } from '@/lib/format';
import type { ChannelRow } from '@/lib/types';

export function ChannelMiniTable({ rows }: { rows: ChannelRow[] }) {
  const columns: Column<ChannelRow>[] = [
    {
      key: 'channel',
      header: 'チャネル',
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: CHANNEL_COLORS[(r.channel as ChannelKey) ?? 'unknown'] }}
          />
          <span>{channelLabel(r.channel)}</span>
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
      key: 'cvr',
      header: 'CVR',
      align: 'right',
      sortValue: (r) => r.cvr,
      render: (r) => formatPercent(r.cvr),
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
    <DataTable
      rows={rows}
      columns={columns}
      initialSortKey="sessions"
      rowKey={(r) => r.channel}
      empty="まだチャネルデータがありません"
    />
  );
}
