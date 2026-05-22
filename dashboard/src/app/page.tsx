import { Activity, MousePointerClick, Target, Timer, TrendingUp, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { KpiCard } from '@/components/KpiCard';
import { TrendBadge } from '@/components/TrendBadge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { InsightCardView } from '@/components/insights/InsightCard';
import { TimeseriesChart, type TimeseriesPoint } from '@/components/charts/TimeseriesChart';
import { ScatterMatrix } from '@/components/charts/ScatterMatrix';
import { DataTable, type Column } from '@/components/DataTable';
import {
  fetchChannels,
  fetchDailyTimeseries,
  fetchInsights,
  fetchSummary,
} from '@/lib/api';
import { resolvePeriod, previousPeriod, dayCount } from '@/lib/period';
import {
  formatDuration,
  formatNumber,
  formatPercent,
  formatPercentRaw,
} from '@/lib/format';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import type { ChannelRow, SummaryGoalProgress } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Record<string, string | string[] | undefined>;
}

export default async function HomePage({ searchParams }: PageProps) {
  const period = resolvePeriod(searchParams);
  const prev = previousPeriod(period);

  const [summary, insights, channels, currentSeries, prevSeries] = await Promise.all([
    fetchSummary(period),
    fetchInsights(period),
    fetchChannels(period),
    fetchDailyTimeseries(period),
    prev ? fetchDailyTimeseries(prev) : Promise.resolve([]),
  ]);

  // KPI スパークライン用に各指標の系列を抽出
  const sparkSessions = currentSeries.map((p) => p.sessions);
  const sparkConversions = currentSeries.map((p) => p.conversions);
  const sparkPv = currentSeries.map((p) => p.pv);
  const sparkUniqVisitors = sparkSessions; // ユニークの日次は近似 (当面 sessions と同形)
  const sparkCvr = currentSeries.map((p) => (p.sessions === 0 ? 0 : p.conversions / p.sessions));
  const sparkAvgDur = currentSeries.map(() => summary.avg_session_duration.current);

  // 前期オーバーレイ用に index を揃える
  const prevPaddedSessions: (number | null)[] = currentSeries.map((_, i) => prevSeries[i]?.sessions ?? null);
  const prevPaddedCv: (number | null)[] = currentSeries.map((_, i) => prevSeries[i]?.conversions ?? null);

  const trendData: TimeseriesPoint[] = currentSeries.map((p, i) => ({
    date: p.date,
    sessions: p.sessions,
    conversions: p.conversions,
    prev_sessions: prevPaddedSessions[i],
    prev_conversions: prevPaddedCv[i],
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="エグゼクティブダッシュボード"
        description="重要指標と意思決定材料を 1 画面で。"
        period={period}
      />

      {/* セクション1: 今週のハイライト */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight">今週のハイライト</h2>
            <p className="text-xs text-muted-foreground">
              {insights.total} 件のインサイトを検出 (上位 {insights.cards.length} 件を表示)
            </p>
          </div>
          {insights.total > insights.cards.length && (
            <a
              href="/insights"
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              すべてのインサイトを見る →
            </a>
          )}
        </div>
        {insights.cards.length === 0 ? (
          <EmptyHint>
            まだインサイトを表示できるほどデータがありません。期間を広げてみてください。
          </EmptyHint>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {insights.cards.slice(0, 6).map((card) => (
              <InsightCardView key={card.id} card={card} />
            ))}
          </div>
        )}
      </section>

      {/* セクション2: KPI サマリー */}
      <section>
        <SectionTitle title="KPI サマリー" description={`${dayCount(period)} 日間 (前期と比較)`} />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            label="ページビュー"
            value={formatNumber(summary.pv.current)}
            delta={summary.pv.change_pct}
            spark={sparkPv}
            icon={MousePointerClick}
          />
          <KpiCard
            label="セッション"
            value={formatNumber(summary.sessions.current)}
            delta={summary.sessions.change_pct}
            spark={sparkSessions}
            icon={Activity}
          />
          <KpiCard
            label="ユニーク訪問者"
            value={formatNumber(summary.unique_visitors.current)}
            delta={summary.unique_visitors.change_pct}
            spark={sparkUniqVisitors}
            icon={Users}
          />
          <KpiCard
            label="コンバージョン"
            value={formatNumber(summary.conversions.current)}
            delta={summary.conversions.change_pct}
            spark={sparkConversions}
            icon={Target}
          />
          <KpiCard
            label="CVR"
            value={formatPercent(summary.cvr.current)}
            delta={summary.cvr.change_pct}
            spark={sparkCvr}
            icon={TrendingUp}
          />
          <KpiCard
            label="平均セッション時間"
            value={formatDuration(summary.avg_session_duration.current)}
            delta={summary.avg_session_duration.change_pct}
            spark={sparkAvgDur}
            icon={Timer}
          />
        </div>
      </section>

      {/* セクション3: トレンド */}
      <section>
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-base text-foreground">トレンド</CardTitle>
              <CardDescription>
                セッション (左軸) / コンバージョン (右軸) を日次で表示。前期は破線。
              </CardDescription>
            </div>
            <Tabs defaultValue="day">
              <TabsList>
                <TabsTrigger value="day">日次</TabsTrigger>
                <TabsTrigger value="week" disabled>
                  週次
                </TabsTrigger>
                <TabsTrigger value="month" disabled>
                  月次
                </TabsTrigger>
              </TabsList>
              <TabsContent value="day" className="hidden" />
            </Tabs>
          </CardHeader>
          <CardContent>
            <TimeseriesChart data={trendData} />
          </CardContent>
        </Card>
      </section>

      {/* セクション4: チャネル別パフォーマンスマトリクス */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base text-foreground">
              チャネル別パフォーマンスマトリクス
            </CardTitle>
            <CardDescription>
              x: セッション数 / y: CVR / 円の大きさ: CV 数。中央線は中央値。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ScatterMatrix
              points={channels.channels.map((c) => ({
                channel: c.channel,
                sessions: c.sessions,
                cvr: c.cvr,
                conversions: c.conversions,
              }))}
            />
            <QuadrantLegend />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">チャネル一覧</CardTitle>
            <CardDescription>セッション数の多い順</CardDescription>
          </CardHeader>
          <CardContent>
            <ChannelMiniTable rows={channels.channels} />
          </CardContent>
        </Card>
      </section>

      {/* セクション5: ゴール進捗 */}
      <section>
        <SectionTitle title="ゴール進捗" description="登録済みゴールの月次目標達成状況" />
        {summary.goals.length === 0 ? (
          <EmptyHint>
            まだゴールが登録されていません。設定 → ゴール管理 から追加してください。
          </EmptyHint>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {summary.goals.map((g) => (
              <GoalCard key={g.goal_id} goal={g} dayCount={dayCount(period)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

function EmptyHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-dashed bg-card/50 px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function QuadrantLegend() {
  const items = [
    { key: 'right-top', title: 'スター', desc: '多流入・高 CVR。維持しつつ拡張', color: 'good' },
    { key: 'left-top', title: '育てる候補', desc: '少流入・高 CVR。広告投下候補', color: 'info' },
    { key: 'right-bottom', title: '改善必要', desc: '多流入・低 CVR。LPO 対象', color: 'warn' },
    { key: 'left-bottom', title: 'テコ入れ or 切る', desc: '少流入・低 CVR。判断対象', color: 'bad' },
  ] as const;
  const palette: Record<(typeof items)[number]['color'], string> = {
    good: 'border-emerald-200/70 text-emerald-700 dark:border-emerald-500/20 dark:text-emerald-400',
    warn: 'border-amber-200/70 text-amber-700 dark:border-amber-500/20 dark:text-amber-400',
    bad: 'border-rose-200/70 text-rose-700 dark:border-rose-500/20 dark:text-rose-400',
    info: 'border-blue-200/70 text-blue-700 dark:border-blue-500/20 dark:text-blue-400',
  };
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((it) => (
        <div
          key={it.key}
          className={cn('rounded-md border bg-background p-2 text-xs leading-tight', palette[it.color])}
        >
          <div className="font-semibold">{it.title}</div>
          <div className="text-muted-foreground">{it.desc}</div>
        </div>
      ))}
    </div>
  );
}

function ChannelMiniTable({ rows }: { rows: ChannelRow[] }) {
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

function GoalCard({ goal, dayCount }: { goal: SummaryGoalProgress; dayCount: number }) {
  const progress = goal.progress_pct ?? 0;
  // 着地予測: 期間の経過率を仮に "現在/全期間" として計算 (簡易)
  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const totalDaysInMonth = endOfMonth.getDate();
  const elapsedDays = today.getDate();
  const paceForecast =
    elapsedDays === 0 ? 0 : Math.round((goal.conversions / elapsedDays) * totalDaysInMonth);
  const remainingDays = Math.max(0, totalDaysInMonth - elapsedDays);
  const businessDays = remainingDays;

  const sig =
    progress >= 100 ? 'good' : progress >= 60 ? 'good' : progress >= 30 ? 'warn' : 'bad';
  const palette = {
    good: 'bg-emerald-500',
    warn: 'bg-amber-500',
    bad: 'bg-rose-500',
  } as const;

  void startOfMonth;
  void dayCount;

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{goal.name}</span>
            <span className="font-mono tabular">
              {formatNumber(goal.conversions)} / {formatNumber(goal.target_per_period)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular tracking-tight">
              {progress >= 0 ? formatPercentRaw(progress) : '—'}
            </span>
            <TrendBadge delta={null} />
          </div>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full transition-all', palette[sig])}
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
          <div>
            <div>着地予測</div>
            <div className="text-foreground font-mono tabular">
              {formatNumber(paceForecast)} 件
            </div>
          </div>
          <div>
            <div>残り営業日 (概算)</div>
            <div className="text-foreground font-mono tabular">{businessDays} 日</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
