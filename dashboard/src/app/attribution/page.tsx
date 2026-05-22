import { ArrowLeftRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge } from '@/components/ui/badge';
import { fetchAttribution, fetchAttributionPaths } from '@/lib/api';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import type { AttributionRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function AttributionPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const [attr, paths] = await Promise.all([
    fetchAttribution(period),
    fetchAttributionPaths(period, 30),
  ]);

  const totalFirst = attr.rows.reduce((s, r) => s + r.first_touch, 0);
  const totalLast = attr.rows.reduce((s, r) => s + r.last_touch, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="アトリビューション"
        description="ファーストタッチ vs ラストタッチでチャネルの貢献度の見え方を比較する"
        period={period}
      />

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-foreground">
              <ArrowLeftRight className="h-4 w-4" />
              ファーストタッチ vs ラストタッチ
            </CardTitle>
            <CardDescription>
              チャネルごとに貢献の見え方を比較。ギャップが大きいチャネルが意外な貢献者
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FirstVsLastTable rows={attr.rows} totalFirst={totalFirst} totalLast={totalLast} />
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">頻出パス</CardTitle>
            <CardDescription>
              CV に至る前のチャネル経路 (visitor_id ベース)。直近のセッションをまたいで集計
            </CardDescription>
          </CardHeader>
          <CardContent>
            {paths.rows.length === 0 ? (
              <div className="rounded border border-dashed py-10 text-center text-sm text-muted-foreground">
                まだ十分なパスデータがありません
              </div>
            ) : (
              <ul className="divide-y">
                {paths.rows.map((p, i) => (
                  <li key={p.path + i} className="flex items-center justify-between py-2 text-sm">
                    <PathBadges path={p.path} />
                    <span className="ml-3 tabular text-xs text-muted-foreground">
                      {formatNumber(p.count)} 件
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function FirstVsLastTable({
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

function PathBadges({ path }: { path: string }) {
  const parts = path.split(' > ').filter(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {parts.map((part, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span
            className={cn(
              'rounded-md border px-2 py-0.5 text-[11px] font-mono',
              i === parts.length - 1 ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-background',
            )}
          >
            {part}
          </span>
          {i < parts.length - 1 && <span className="text-muted-foreground">→</span>}
        </span>
      ))}
    </div>
  );
}
