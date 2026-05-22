import Link from 'next/link';
import { Beaker } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/DataTable';
import { fetchExperiment } from '@/lib/api';
import { resolvePeriod } from '@/lib/period';
import { formatNumber, formatPercent } from '@/lib/format';
import type { ExperimentVariant } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function ExperimentsPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const expIdRaw = searchParams.id;
  const id = expIdRaw ? Number(expIdRaw) : null;
  const experiment = id ? await fetchExperiment(period, id) : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="A/B テスト"
        description="実験の進行状況と統計的有意性を確認"
        period={period}
      />

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-foreground">
              <Beaker className="h-4 w-4" />
              実験リスト
            </CardTitle>
            <CardDescription>
              実験 ID を URL クエリ ?id=&lt;数値&gt; で指定してください (worker の experiments テーブルに登録済みのもの)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {[1, 2, 3].map((n) => (
                <Link
                  key={n}
                  href={`?id=${n}`}
                  className={cn(
                    'rounded-md border px-3 py-1.5 transition-colors hover:bg-muted',
                    id === n && 'border-primary/40 bg-primary/5 font-medium text-primary',
                  )}
                >
                  実験 #{n}
                </Link>
              ))}
              <span className="text-xs text-muted-foreground">
                ※ 実験管理 UI は今後追加予定。現状は ID を直指定
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      {experiment && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="text-base text-foreground">
                実験 #{experiment.experiment_id} の variant 比較
              </CardTitle>
              <CardDescription>各 variant のセッション数 / CV / CVR</CardDescription>
            </CardHeader>
            <CardContent>
              <ExperimentTable rows={experiment.variants} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base text-foreground">統計的有意性</CardTitle>
              <CardDescription>カイ二乗検定 (自由度 1)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Stat
                label="χ²"
                value={experiment.chi_square === null ? '—' : experiment.chi_square.toFixed(3)}
              />
              <Stat
                label="閾値 (p&lt;0.05)"
                value="3.841"
              />
              <Stat
                label="判定"
                value={experiment.significant ? '有意' : '判定保留'}
                accent={experiment.significant ? 'good' : 'warn'}
              />
              {experiment.variants.length >= 2 && (
                <WinnerBanner variants={experiment.variants} significant={experiment.significant} />
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {!experiment && (
        <div className="rounded-md border border-dashed bg-card/50 px-4 py-10 text-center text-sm text-muted-foreground">
          実験 ID を選択するとサマリーが表示されます
        </div>
      )}
    </div>
  );
}

function ExperimentTable({ rows }: { rows: ExperimentVariant[] }) {
  const columns: Column<ExperimentVariant>[] = [
    {
      key: 'variant',
      header: 'Variant',
      sortValue: (r) => r.variant,
      render: (r) => <span className="font-mono text-sm font-semibold">{r.variant}</span>,
    },
    {
      key: 'sessions',
      header: 'Sessions',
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
      render: (r) => <span className="font-bold tabular">{formatPercent(r.cvr)}</span>,
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="cvr" />;
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'good' | 'warn' | 'bad';
}) {
  const palette = {
    good: 'text-emerald-700 dark:text-emerald-400',
    warn: 'text-amber-700 dark:text-amber-400',
    bad: 'text-rose-700 dark:text-rose-400',
  };
  return (
    <div className="flex items-center justify-between rounded-md border bg-card/50 p-3">
      <span className="text-xs text-muted-foreground" dangerouslySetInnerHTML={{ __html: label }} />
      <span className={cn('font-mono text-sm font-semibold', accent && palette[accent])}>{value}</span>
    </div>
  );
}

function WinnerBanner({
  variants,
  significant,
}: {
  variants: ExperimentVariant[];
  significant: boolean;
}) {
  const sorted = [...variants].sort((a, b) => b.cvr - a.cvr);
  const winner = sorted[0];
  const loser = sorted[1];
  if (!winner || !loser) return null;
  const lift = loser.cvr === 0 ? null : Math.round(((winner.cvr - loser.cvr) / loser.cvr) * 1000) / 10;
  return (
    <div
      className={cn(
        'rounded-md border p-3 text-sm',
        significant
          ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400'
          : 'border-amber-200/70 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400',
      )}
    >
      <div className="font-semibold">
        勝者の可能性: {significant ? '高い' : 'まだ判定保留'} <Badge variant="outline" className="ml-2">{winner.variant}</Badge>
      </div>
      <div className="mt-1 text-xs">
        {lift === null
          ? '対照との比較ができません'
          : `${winner.variant} の CVR は ${loser.variant} と比べて +${lift}%`}
      </div>
    </div>
  );
}
