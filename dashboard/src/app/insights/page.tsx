import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InsightCardView } from '@/components/insights/InsightCard';
import { fetchInsights } from '@/lib/api';
import { resolvePeriod } from '@/lib/period';
import type { InsightSeverity } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

const SEV_FILTERS: { key: InsightSeverity | 'all'; label: string; cls: string }[] = [
  { key: 'all', label: 'すべて', cls: 'border-muted' },
  { key: 'critical', label: '緊急', cls: 'border-rose-200 text-rose-700 dark:border-rose-500/30 dark:text-rose-400' },
  { key: 'warning', label: '警告', cls: 'border-amber-200 text-amber-700 dark:border-amber-500/30 dark:text-amber-400' },
  { key: 'positive', label: '改善', cls: 'border-emerald-200 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-400' },
  { key: 'info', label: 'お知らせ', cls: 'border-blue-200 text-blue-700 dark:border-blue-500/30 dark:text-blue-400' },
];

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const sev = (searchParams.severity as string) || 'all';
  const insights = await fetchInsights(period, {
    limit: 0,
    severity: sev === 'all' ? [] : [sev],
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="自動インサイト"
        description="期間内に検知されたシグナルの一覧。重要度の高い順に表示"
        period={period}
      />

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-base text-foreground">
              {insights.total} 件のインサイト
            </CardTitle>
            <CardDescription>severity でフィルタ</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {SEV_FILTERS.map((f) => {
              const active = (sev || 'all') === f.key;
              const params = new URLSearchParams(
                Object.entries(searchParams as Record<string, string>).filter(
                  ([k]) => k !== 'severity',
                ),
              );
              if (f.key !== 'all') params.set('severity', f.key);
              return (
                <Link
                  key={f.key}
                  href={`/insights${params.toString() ? `?${params}` : ''}`}
                  className={cn(
                    'rounded-md border bg-background px-2.5 py-1 text-xs transition-colors hover:bg-muted',
                    f.cls,
                    active && 'ring-1 ring-primary/30 bg-primary/5',
                  )}
                >
                  {f.label}
                </Link>
              );
            })}
          </div>
        </CardHeader>
        <CardContent>
          {insights.cards.length === 0 ? (
            <div className="rounded-md border border-dashed bg-card/50 px-4 py-10 text-center text-sm text-muted-foreground">
              該当するインサイトはありません
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {insights.cards.map((card) => (
                <InsightCardView key={card.id} card={card} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
