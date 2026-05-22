import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchAlertSettings } from '@/lib/api';
import { resolvePeriod } from '@/lib/period';
import { AlertSettingsEditor } from './AlertSettingsEditor';

export const revalidate = 0;
export const dynamic = 'force-dynamic';

export default async function AlertsSettingsPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const period = resolvePeriod(searchParams);
  const settings = await fetchAlertSettings();

  return (
    <div className="space-y-6">
      <PageHeader
        title="アラート設定"
        description="自動インサイトの種別ごとに、ダッシュボード表示と Slack 通知の ON/OFF / 閾値を編集"
        period={period}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base text-foreground">Slack 通知</CardTitle>
          <CardDescription>
            毎朝 9:00 (JST) に過去 24 時間のインサイトを Slack へダイジェスト送信します。
            送信先は Worker の <code className="font-mono">SLACK_WEBHOOK_URL</code> シークレット。
            未設定でもダッシュボードは正常に動作します。
          </CardDescription>
        </CardHeader>
      </Card>

      <AlertSettingsEditor initialRows={settings.rows} />
    </div>
  );
}
