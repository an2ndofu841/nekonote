import { Activity, Banknote, Target, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { KpiCard } from '@/components/KpiCard';
import { TrendBadge } from '@/components/TrendBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, type Column } from '@/components/DataTable';
import { fetchChannels, fetchSummary, fetchUtm } from '@/lib/api';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber, formatPercent } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import type { ChannelRow, UtmRow } from '@/lib/types';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function ChannelsPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const groupBy = (searchParams.groupby as 'campaign' | 'source' | 'medium') || 'campaign';

  const [summary, channels, utmCampaign, utmSource, utmMedium] = await Promise.all([
    fetchSummary(period),
    fetchChannels(period),
    fetchUtm(period, 'campaign'),
    fetchUtm(period, 'source'),
    fetchUtm(period, 'medium'),
  ]);

  void groupBy;

  return (
    <div className="space-y-8">
      <PageHeader
        title="チャネル分析"
        description="流入経路ごとのパフォーマンスを比較し、配分を意思決定する。"
        period={period}
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          label="セッション"
          value={formatNumber(summary.sessions.current)}
          delta={summary.sessions.change_pct}
          icon={Activity}
        />
        <KpiCard
          label="コンバージョン"
          value={formatNumber(summary.conversions.current)}
          delta={summary.conversions.change_pct}
          icon={Target}
        />
        <KpiCard
          label="CVR"
          value={formatPercent(summary.cvr.current)}
          delta={summary.cvr.change_pct}
          icon={TrendingUp}
        />
        <KpiCard
          label="価値合計"
          value={formatNumber(channels.channels.reduce((s, c) => s + c.value_sum, 0))}
          icon={Banknote}
        />
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">チャネル別パフォーマンス</CardTitle>
            <CardDescription>セッション → CV → CVR で絞り込んで判断</CardDescription>
          </CardHeader>
          <CardContent>
            <ChannelTable rows={channels.channels} />
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">UTM キャンペーン分析</CardTitle>
            <CardDescription>Campaign / Source / Medium で集計</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="campaign">
              <TabsList>
                <TabsTrigger value="campaign">Campaign</TabsTrigger>
                <TabsTrigger value="source">Source</TabsTrigger>
                <TabsTrigger value="medium">Medium</TabsTrigger>
              </TabsList>
              <TabsContent value="campaign">
                <UtmTable rows={utmCampaign.rows} keyLabel="Campaign" />
              </TabsContent>
              <TabsContent value="source">
                <UtmTable rows={utmSource.rows} keyLabel="Source" />
              </TabsContent>
              <TabsContent value="medium">
                <UtmTable rows={utmMedium.rows} keyLabel="Medium" />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function ChannelTable({ rows }: { rows: ChannelRow[] }) {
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

function UtmTable({ rows, keyLabel }: { rows: UtmRow[]; keyLabel: string }) {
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
