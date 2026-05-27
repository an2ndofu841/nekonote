import { ArrowLeftRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchAttribution, fetchAttributionPaths } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { resolvePeriod } from '@/lib/period';
import { cn } from '@/lib/utils';
import { FirstVsLastTable } from './FirstVsLastTable';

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
