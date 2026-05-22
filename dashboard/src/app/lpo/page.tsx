import { AlertTriangle, Smartphone, ArrowDownRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/DataTable';
import { FunnelChart } from '@/components/charts/FunnelChart';
import { TrendBadge } from '@/components/TrendBadge';
import {
  fetchAudienceDevices,
  fetchForm,
  fetchFunnel,
  fetchLandingPages,
  fetchScroll,
} from '@/lib/api';
import { formatNumber, formatPercent, formatPercentRaw } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import type { LandingPageRow } from '@/lib/types';
import { cn } from '@/lib/utils';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function LpoPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const minSessions = Math.max(0, Number(searchParams.min ?? '50'));
  const scrollPath = (searchParams.scrollPath as string) || '/';
  const formId = (searchParams.formId as string) || 'contact';
  const funnelStepsRaw = (searchParams.funnelSteps as string) || '/,/pricing,/signup,/thank-you';
  const funnelSteps = funnelStepsRaw.split(',').map((s) => s.trim()).filter(Boolean);

  const [landings, scroll, form, devices, funnel] = await Promise.all([
    fetchLandingPages(period),
    fetchScroll(period, scrollPath),
    fetchForm(period, formId),
    fetchAudienceDevices(period),
    fetchFunnel(period, funnelSteps),
  ]);

  const filtered = landings.rows.filter((r) => r.sessions >= minSessions);
  const avgCvr =
    filtered.length === 0
      ? 0
      : filtered.reduce((s, r) => s + r.cvr * r.sessions, 0) /
        Math.max(1, filtered.reduce((s, r) => s + r.sessions, 0));

  // モバイル CVR 警告
  const mobile = devices.rows.find((r) => r.key === 'mobile');
  const desktop = devices.rows.find((r) => r.key === 'desktop');
  const mobileWarn =
    mobile && desktop && desktop.cvr > 0 && mobile.cvr / desktop.cvr < 0.7
      ? Math.round((1 - mobile.cvr / desktop.cvr) * 1000) / 10
      : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="LPO 分析"
        description="ランディングページの CVR を改善するための切り口を提示"
        period={period}
      />

      {mobileWarn !== null && (
        <div className="flex items-start gap-3 rounded-lg border border-rose-200/70 bg-rose-50 p-4 text-sm dark:border-rose-500/20 dark:bg-rose-500/10">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-600 dark:text-rose-400" />
          <div>
            <div className="font-semibold text-rose-700 dark:text-rose-400">
              モバイル CVR が低下しています
            </div>
            <div className="mt-0.5 text-rose-700/80 dark:text-rose-300/90">
              モバイルの CVR はデスクトップに比べて -{formatPercentRaw(mobileWarn)} 低い水準です。
              モバイル UX 改善を最優先候補に。
            </div>
          </div>
        </div>
      )}

      {/* LP ランキング */}
      <section>
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-base text-foreground">LP パフォーマンスランキング</CardTitle>
              <CardDescription>
                平均 CVR との差分でハイライト。最低セッション数 ?min= で絞り込み。
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono">
              最小 {minSessions} sessions
            </Badge>
          </CardHeader>
          <CardContent>
            <LpTable rows={filtered} avgCvr={avgCvr} />
          </CardContent>
        </Card>
      </section>

      {/* ファネル */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">ファネル可視化</CardTitle>
            <CardDescription>
              ステップは ?funnelSteps=/, /pricing, /signup, /thank-you の形式で指定
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FunnelChart steps={funnel.steps} />
          </CardContent>
        </Card>
      </section>

      {/* スクロール深度 */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">スクロール深度</CardTitle>
            <CardDescription>
              対象ページ: <span className="font-mono">{scrollPath}</span> (?scrollPath= で変更)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollBars distribution={scroll.distribution} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base text-foreground">フォーム分析</CardTitle>
            <CardDescription>
              フォーム: <span className="font-mono">{formId}</span> (?formId= で変更)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-sm">
              <Cell label="開始" value={formatNumber(form.funnel.starts)} />
              <Cell label="完了" value={formatNumber(form.funnel.submits)} />
              <Cell
                label="完了率"
                value={`${form.funnel.completion_rate.toFixed(1)}%`}
                accent={form.funnel.completion_rate >= 40 ? 'good' : 'warn'}
              />
            </div>
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                どのフィールドで離脱しているか
              </div>
              {form.drops.length === 0 ? (
                <div className="rounded border bg-muted/30 px-3 py-4 text-center text-sm text-muted-foreground">
                  離脱データがありません
                </div>
              ) : (
                <ul className="space-y-1">
                  {form.drops.map((d) => (
                    <li
                      key={d.field}
                      className="flex items-center justify-between rounded bg-muted/40 px-3 py-1.5 text-sm"
                    >
                      <span className="font-mono">{d.field}</span>
                      <span className="tabular text-muted-foreground">
                        {formatNumber(d.abandons)} 件離脱
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* デバイス別 CVR */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-foreground">
              <Smartphone className="h-4 w-4" />
              デバイス別 CVR
            </CardTitle>
            <CardDescription>mobile / tablet / desktop 比較</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {(['desktop', 'mobile', 'tablet'] as const).map((d) => {
                const row = devices.rows.find((r) => r.key === d);
                return (
                  <div key={d} className="rounded-md border p-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{d}</span>
                      <span>{row ? formatNumber(row.sessions) : 0} sessions</span>
                    </div>
                    <div className="mt-1 text-2xl font-bold tabular tracking-tight">
                      {row ? formatPercent(row.cvr) : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function LpTable({ rows, avgCvr }: { rows: LandingPageRow[]; avgCvr: number }) {
  const columns: Column<LandingPageRow>[] = [
    {
      key: 'path',
      header: 'Entry Path',
      sortValue: (r) => r.entry_path,
      render: (r) => <span className="font-mono text-xs">{r.entry_path}</span>,
    },
    {
      key: 'sessions',
      header: 'セッション',
      align: 'right',
      sortValue: (r) => r.sessions,
      render: (r) => formatNumber(r.sessions),
    },
    {
      key: 'bounce',
      header: '直帰率',
      align: 'right',
      sortValue: (r) => r.bounce_rate,
      render: (r) => formatPercent(r.bounce_rate),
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
      render: (r) => {
        const diff = avgCvr === 0 ? null : ((r.cvr - avgCvr) / avgCvr) * 100;
        return (
          <span className="inline-flex items-center justify-end gap-2">
            <span className="font-mono">{formatPercent(r.cvr)}</span>
            {diff !== null && (
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                  diff >= 5
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                    : diff <= -5
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                平均比 {diff > 0 ? '+' : ''}
                {diff.toFixed(0)}%
              </span>
            )}
          </span>
        );
      },
    },
  ];
  return <DataTable rows={rows} columns={columns} initialSortKey="sessions" pageSize={20} />;
}

function ScrollBars({
  distribution,
}: {
  distribution: { bucket: string; sessions: number; pct: number }[];
}) {
  if (distribution.length === 0) {
    return (
      <div className="rounded border border-dashed py-10 text-center text-sm text-muted-foreground">
        該当するスクロールデータがありません
      </div>
    );
  }
  const max = Math.max(...distribution.map((d) => d.sessions), 1);
  return (
    <div className="space-y-3">
      {distribution.map((d) => (
        <div key={d.bucket}>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-mono">{d.bucket}%</span>
            <span className="tabular">
              {formatNumber(d.sessions)} sessions ({formatPercentRaw(d.pct)})
            </span>
          </div>
          <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-muted/40">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-emerald-500"
              style={{ width: `${(d.sessions / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Cell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'good' | 'warn' | 'bad';
}) {
  const colors = {
    good: 'text-emerald-700 dark:text-emerald-400',
    warn: 'text-amber-700 dark:text-amber-400',
    bad: 'text-rose-700 dark:text-rose-400',
  };
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn('mt-1 text-xl font-bold tabular tracking-tight', accent && colors[accent])}
      >
        {value}
      </div>
    </div>
  );
}

void ArrowDownRight;
