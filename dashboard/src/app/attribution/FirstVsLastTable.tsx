'use client';

import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/DataTable';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber } from '@/lib/format';
import type { AttributionRow } from '@/lib/types';

export function FirstVsLastTable({
  rows,
  totalFirst,
  totalLast,
}: {
  rows: AttributionRow[];
  totalFirst: number;
  totalLast: number;
}) {
  const columns: Column<AttributionRow>[] = [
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
        </span>
      ),
    },
    {
      key: 'first',
      header: 'First Touch',
      align: 'right',
      sortValue: (r) => r.first_touch,
      render: (r) => (
        <Bar value={r.first_touch} max={totalFirst} color="#3b82f6" label={formatNumber(r.first_touch)} />
      ),
    },
    {
      key: 'last',
      header: 'Last Touch',
      align: 'right',
      sortValue: (r) => r.last_touch,
      render: (r) => (
        <Bar value={r.last_touch} max={totalLast} color="#10b981" label={formatNumber(r.last_touch)} />
      ),
    },
    {
      key: 'gap',
      header: 'ギャップ',
      align: 'right',
      sortValue: (r) => r.diff,
      render: (r) => {
        const sig = r.diff < -3 ? 'good' : r.diff > 3 ? 'bad' : 'warn';
        return (
          <Badge variant={sig === 'good' ? 'good' : sig === 'bad' ? 'bad' : 'warn'} className="font-mono">
            {r.diff > 0 ? '+' : ''}
            {r.diff}
          </Badge>
        );
      },
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="last" />;
}

function Bar({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
}) {
  const pct = max === 0 ? 0 : Math.round((value / max) * 1000) / 10;
  return (
    <div className="ml-auto flex w-40 items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="font-mono tabular text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
