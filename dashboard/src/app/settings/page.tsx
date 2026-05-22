import Link from 'next/link';
import { Bell, ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/DataTable';
import { fetchGoals } from '@/lib/api';
import { resolvePeriod } from '@/lib/period';
import { formatNumber } from '@/lib/format';
import type { Goal } from '@/lib/types';
import { GoalEditor } from './GoalEditor';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const goals = await fetchGoals();

  return (
    <div className="space-y-8">
      <PageHeader
        title="設定"
        description="ゴール定義とチャネル分類ルールを管理"
        period={period}
      />

      <Link
        href="/settings/alerts"
        className="block rounded-lg border bg-card p-4 transition-colors hover:bg-muted"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-md bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <div className="font-medium">アラート設定</div>
              <div className="text-xs text-muted-foreground">
                自動インサイト 10 種別の表示 ON/OFF・閾値・Slack 通知を編集
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground" />
        </div>
      </Link>

      <Tabs defaultValue="goals">
        <TabsList>
          <TabsTrigger value="goals">ゴール管理</TabsTrigger>
          <TabsTrigger value="channels">チャネルルール</TabsTrigger>
          <TabsTrigger value="users">ユーザー管理</TabsTrigger>
        </TabsList>

        <TabsContent value="goals" className="mt-4 space-y-4">
          <GoalEditor goals={goals.rows} />
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-foreground">登録済みゴール</CardTitle>
              <CardDescription>{goals.rows.length} 件</CardDescription>
            </CardHeader>
            <CardContent>
              <GoalsTable rows={goals.rows} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="channels" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-foreground">チャネル分類ルール</CardTitle>
              <CardDescription>
                Worker 起動時に <code className="text-muted-foreground">channel_rules</code> テーブルから読み込まれます。
                編集 UI は次フェーズで追加予定。現状はマイグレーションファイルおよび直接 SQL で管理してください。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                例: <code>UPDATE channel_rules SET enabled = 0 WHERE id = 5;</code>
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-foreground">ユーザー管理</CardTitle>
              <CardDescription>
                現状は環境変数による Basic 認証のみ (DASHBOARD_USER / DASHBOARD_PASS)。
                マルチユーザー対応は次フェーズで予定。
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function GoalsTable({ rows }: { rows: Goal[] }) {
  const columns: Column<Goal>[] = [
    { key: 'id', header: 'ID', sortValue: (r) => r.id, render: (r) => <span className="font-mono">{r.id}</span> },
    { key: 'name', header: '名前', sortValue: (r) => r.name, render: (r) => r.name },
    {
      key: 'event',
      header: 'イベント',
      sortValue: (r) => r.event_name,
      render: (r) => <span className="font-mono text-xs">{r.event_name}</span>,
    },
    {
      key: 'value',
      header: '価値フィールド',
      render: (r) => (
        <span className="font-mono text-xs text-muted-foreground">{r.value_field ?? '—'}</span>
      ),
    },
    {
      key: 'target',
      header: '月次目標',
      align: 'right',
      sortValue: (r) => r.target_per_period,
      render: (r) => formatNumber(r.target_per_period),
    },
    {
      key: 'active',
      header: '状態',
      render: (r) =>
        r.is_active ? (
          <Badge variant="good">有効</Badge>
        ) : (
          <Badge variant="outline">無効</Badge>
        ),
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      initialSortKey="id"
      initialSortDir="asc"
      empty="まだゴールが登録されていません"
    />
  );
}
