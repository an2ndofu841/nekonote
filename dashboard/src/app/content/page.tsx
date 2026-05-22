import Link from 'next/link';
import { Activity, ArrowDownRight, ArrowUpRight, Globe2, MousePointerClick, Target, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { KpiCard } from '@/components/KpiCard';
import { TrendBadge } from '@/components/TrendBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/DataTable';
import { fetchPages, fetchPageTrends, fetchSummary } from '@/lib/api';
import { formatNumber, formatPercent, formatPercentRaw } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import type { PageRow, PageTrendRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const channelFilter = (searchParams.contentChannel as string) || 'organic';

  const [summary, pages, trendsPv] = await Promise.all([
    fetchSummary(period),
    fetchPages(period, channelFilter, 'pv'),
    fetchPageTrends(period, 'pv'),
  ]);

  const growing = trendsPv.rows.filter((r) => (r.change_pct ?? 0) > 0).slice(0, 10);
  const declining = trendsPv.rows.filter((r) => (r.change_pct ?? 0) < 0).slice(-10).reverse();
  const indexedUrls = new Set(pages.rows.map((r) => r.path)).size;

  return (
    <div className="space-y-8">
      <PageHeader
        title="コンテンツ分析 (SEO)"
        description="オーガニック流入のページパフォーマンスと、伸びている/落ちているページを把握する。"
        period={period}
      />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="インデックス済み URL" value={formatNumber(indexedUrls)} icon={Globe2} />
        <KpiCard
          label="オーガニックセッション (期間内)"
          value={formatNumber(summary.sessions.current)}
          delta={summary.sessions.change_pct}
          icon={Activity}
        />
        <KpiCard
          label="ページビュー"
          value={formatNumber(summary.pv.current)}
          delta={summary.pv.change_pct}
          icon={MousePointerClick}
        />
        <KpiCard
          label="CVR"
          value={formatPercent(summary.cvr.current)}
          delta={summary.cvr.change_pct}
          icon={TrendingUp}
          lowerIsBetter={false}
        />
      </section>

      <section>
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-base text-foreground">ランディングページパフォーマンス</CardTitle>
              <CardDescription>
                チャネル: <span className="font-mono">{channelFilter}</span>
                {' '}(チャネルは URL クエリ <code className="text-muted-foreground">?contentChannel=</code> で切替)
              </CardDescription>
            </div>
            <div className="flex items-center gap-1 text-xs">
              <FilterTab href="?contentChannel=organic" active={channelFilter === 'organic'}>
                organic
              </FilterTab>
              <FilterTab href="?contentChannel=direct" active={channelFilter === 'direct'}>
                direct
              </FilterTab>
              <FilterTab href="?contentChannel=referral" active={channelFilter === 'referral'}>
                referral
              </FilterTab>
              <FilterTab href="?" active={!channelFilter}>
                すべて
              </FilterTab>
            </div>
          </CardHeader>
          <CardContent>
            <PagesTable rows={pages.rows} />
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TrendCard
          title="最も伸びているページ"
          icon={<ArrowUpRight className="h-4 w-4 text-emerald-500" />}
          rows={growing}
          accent="good"
        />
        <TrendCard
          title="最も落ちているページ"
          icon={<ArrowDownRight className="h-4 w-4 text-rose-500" />}
          rows={declining}
          accent="bad"
        />
      </section>
    </div>
  );
}

function FilterTab({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded-md px-2 py-1 text-xs transition-colors',
        active ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-muted',
      )}
    >
      {children}
    </Link>
  );
}

function PagesTable({ rows }: { rows: PageRow[] }) {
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

function TrendCard({
  title,
  icon,
  rows,
  accent,
}: {
  title: string;
  icon: React.ReactNode;
  rows: PageTrendRow[];
  accent: 'good' | 'bad';
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-foreground">
          {icon}
          {title}
        </CardTitle>
        <CardDescription>{rows.length} 件 (前期比)</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            該当するページがありません
          </div>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.path} className="flex items-center justify-between py-2 text-sm">
                <span className="truncate font-mono text-xs">{r.path}</span>
                <span className="ml-3 flex items-center gap-2">
                  <span className="tabular text-xs text-muted-foreground">
                    {formatNumber(r.previous)} → {formatNumber(r.current)}
                  </span>
                  <TrendBadge
                    delta={r.change_pct}
                    size="sm"
                    lowerIsBetter={accent === 'bad' ? false : false}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
