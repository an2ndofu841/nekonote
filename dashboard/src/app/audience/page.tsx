import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DonutChart } from '@/components/charts/DonutChart';
import { HeatmapChart } from '@/components/charts/HeatmapChart';
import { DataTable, type Column } from '@/components/DataTable';
import { fetchAudienceDevices, fetchAudienceGeo, fetchHeatmap, fetchNewVsReturning } from '@/lib/api';
import { resolvePeriod } from '@/lib/period';
import { formatNumber, formatPercent } from '@/lib/format';
import type { KeyValueRow } from '@/lib/types';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function AudiencePage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);

  const [nvr, devices, geo, heatmap] = await Promise.all([
    fetchNewVsReturning(period),
    fetchAudienceDevices(period),
    fetchAudienceGeo(period),
    fetchHeatmap(period),
  ]);

  const newRow = nvr.rows.find((r) => r.segment === 'new');
  const retRow = nvr.rows.find((r) => r.segment === 'returning');
  const totalSessions = (newRow?.sessions ?? 0) + (retRow?.sessions ?? 0);
  const newPct = totalSessions === 0 ? 0 : ((newRow?.sessions ?? 0) / totalSessions) * 100;

  return (
    <div className="space-y-8">
      <PageHeader
        title="オーディエンス"
        description="どんな人がアクセスし、どこでコンバージョンしているか"
        period={period}
      />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">新規 vs リピート</CardTitle>
            <CardDescription>セッション比率と CVR の比較</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <DonutChart
              slices={[
                { name: '新規', value: newRow?.sessions ?? 0, color: '#3b82f6' },
                { name: 'リピート', value: retRow?.sessions ?? 0, color: '#10b981' },
              ]}
              centerLabel="新規セッション"
              centerValue={`${newPct.toFixed(0)}%`}
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md border p-2">
                <div className="text-muted-foreground">新規 CVR</div>
                <div className="text-sm font-bold tabular">
                  {newRow ? formatPercent(newRow.cvr) : '—'}
                </div>
              </div>
              <div className="rounded-md border p-2">
                <div className="text-muted-foreground">リピート CVR</div>
                <div className="text-sm font-bold tabular">
                  {retRow ? formatPercent(retRow.cvr) : '—'}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base text-foreground">デバイス内訳</CardTitle>
            <CardDescription>セッション数と CVR を比較</CardDescription>
          </CardHeader>
          <CardContent>
            <KeyValueTable rows={devices.rows} keyLabel="デバイス" />
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">地域内訳</CardTitle>
            <CardDescription>国別セッション (上位 50)</CardDescription>
          </CardHeader>
          <CardContent>
            <KeyValueTable rows={geo.rows} keyLabel="国" />
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">曜日 × 時間帯ヒートマップ</CardTitle>
            <CardDescription>
              濃いほど数値が大きい。タブで指標を切替
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="sessions">
              <TabsList>
                <TabsTrigger value="sessions">セッション</TabsTrigger>
                <TabsTrigger value="conversions">コンバージョン</TabsTrigger>
                <TabsTrigger value="cvr">CVR</TabsTrigger>
              </TabsList>
              <TabsContent value="sessions">
                <HeatmapChart cells={heatmap.cells} metric="sessions" />
              </TabsContent>
              <TabsContent value="conversions">
                <HeatmapChart cells={heatmap.cells} metric="conversions" />
              </TabsContent>
              <TabsContent value="cvr">
                <HeatmapChart cells={heatmap.cells} metric="cvr" />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function KeyValueTable({ rows, keyLabel }: { rows: KeyValueRow[]; keyLabel: string }) {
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
