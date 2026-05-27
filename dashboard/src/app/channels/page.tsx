import { Activity, Banknote, Target, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { KpiCard } from '@/components/KpiCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fetchChannels, fetchSummary, fetchUtm } from '@/lib/api';
import { formatNumber, formatPercent } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import { ChannelTable, UtmTable } from './ChannelTables';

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

