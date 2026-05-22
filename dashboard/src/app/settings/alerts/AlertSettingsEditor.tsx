'use client';

import { useMemo, useState, useTransition } from 'react';
import { CheckCircle2, Send, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { AlertSetting } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  initialRows: AlertSetting[];
}

interface RuleMeta {
  key: string;
  label: string;
  description: string;
  unit: string; // 主閾値の単位 (例: %)
  unit2?: string; // 副閾値の単位
  threshold2_label?: string;
  category: 'channel' | 'content' | 'goal' | 'lpo' | 'audience';
}

const RULES: RuleMeta[] = [
  {
    key: 'channel_surge',
    label: 'チャネル急増',
    description: '前期比 +N% 以上のチャネル流入を検知',
    unit: '%',
    category: 'channel',
  },
  {
    key: 'channel_drop',
    label: 'チャネル急減',
    description: '前期比 -N% 以下のチャネル流入を検知',
    unit: '%',
    category: 'channel',
  },
  {
    key: 'page_growing',
    label: '伸びているページ',
    description: 'PV が前期比 +N% 以上のページ Top 3',
    unit: '%',
    threshold2_label: '最低 PV',
    unit2: 'pv',
    category: 'content',
  },
  {
    key: 'page_falling',
    label: '落ちているページ',
    description: 'PV が前期比 -N% 以下のページ Top 3',
    unit: '%',
    threshold2_label: '最低 PV (前期)',
    unit2: 'pv',
    category: 'content',
  },
  {
    key: 'problem_lp',
    label: '問題 LP',
    description: 'CVR が全体平均より N% 以下のページ',
    unit: '%',
    threshold2_label: '最低 PV',
    unit2: 'pv',
    category: 'lpo',
  },
  {
    key: 'hero_page',
    label: 'ヒーローページ',
    description: 'CV 貢献の多い Top 3 ページ',
    unit: '',
    category: 'content',
  },
  {
    key: 'new_referrer',
    label: '新規流入元',
    description: '今期初出現の referrer (流入 N 以上)',
    unit: 'sessions',
    category: 'channel',
  },
  {
    key: 'mobile_cvr',
    label: 'モバイル CVR 警告',
    description: 'モバイル CVR がデスクトップに比べて N% 以下',
    unit: '%',
    category: 'audience',
  },
  {
    key: 'goal_underpace',
    label: 'ゴール未達ペース',
    description: '月末予測が目標の N% 未満なら警告',
    unit: '%',
    category: 'goal',
  },
  {
    key: 'cvr_anomaly',
    label: 'CVR 異常検知',
    description: '昨日 CVR が直近 7 日平均より N% 以下',
    unit: '%',
    category: 'lpo',
  },
];

const CATEGORY_LABEL: Record<string, string> = {
  channel: 'チャネル',
  content: 'コンテンツ',
  goal: 'ゴール',
  lpo: 'LPO',
  audience: 'オーディエンス',
};

function pickInitial(initialRows: AlertSetting[]): Record<string, AlertSetting> {
  const map: Record<string, AlertSetting> = {};
  for (const r of initialRows) map[r.rule_key] = r;
  return map;
}

export function AlertSettingsEditor({ initialRows }: Props) {
  const [rows, setRows] = useState<Record<string, AlertSetting>>(() => pickInitial(initialRows));
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [testStatus, setTestStatus] = useState<{ kind: 'simple' | 'digest'; ok: boolean; msg: string } | null>(null);

  const update = (key: string, patch: Partial<AlertSetting>) => {
    setRows((prev) => {
      const cur =
        prev[key] ??
        ({
          rule_key: key,
          enabled: 1,
          notify_slack: 0,
          threshold: null,
          threshold2: null,
          updated_at: '',
        } as AlertSetting);
      return { ...prev, [key]: { ...cur, ...patch } };
    });
  };

  const onSave = () => {
    setError(null);
    startTransition(async () => {
      const payload = {
        rows: RULES.map((r) => {
          const cur = rows[r.key];
          return {
            rule_key: r.key,
            enabled: cur ? cur.enabled === 1 : true,
            notify_slack: cur ? cur.notify_slack === 1 : false,
            threshold: cur?.threshold ?? null,
            threshold2: cur?.threshold2 ?? null,
          };
        }),
      };
      try {
        const res = await fetch('/api/alerts/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
        }
        setSavedAt(Date.now());
      } catch (err) {
        setError(String((err as Error).message ?? err));
      }
    });
  };

  const onTest = (kind: 'simple' | 'digest') => {
    setTestStatus(null);
    startTransition(async () => {
      try {
        const res = await fetch('/api/alerts/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: kind === 'digest' ? 'digest' : 'simple' }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          delivered?: boolean;
          reason?: string;
          notified?: number;
        };
        const ok = !!data.delivered;
        const msg = ok
          ? kind === 'digest'
            ? `ダイジェスト送信成功 (${data.notified ?? 0} 件)`
            : 'テスト通知送信成功'
          : data.reason ?? '送信失敗';
        setTestStatus({ kind, ok, msg });
      } catch (err) {
        setTestStatus({ kind, ok: false, msg: String(err) });
      }
    });
  };

  const grouped = useMemo(() => {
    const out: Record<string, RuleMeta[]> = {};
    for (const r of RULES) (out[r.category] ??= []).push(r);
    return out;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div className="text-sm">
          <div className="font-medium">変更を保存して反映</div>
          <div className="text-xs text-muted-foreground">
            保存すると次回の <code>/api/insights</code> から反映されます。
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {error && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">
              <AlertCircle className="h-3 w-3" />
              {error}
            </span>
          )}
          {savedAt && !error && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              保存しました
            </span>
          )}
          <Button onClick={onSave} disabled={pending}>
            {pending ? '保存中…' : '変更を保存'}
          </Button>
        </div>
      </div>

      {Object.entries(grouped).map(([cat, rules]) => (
        <Card key={cat}>
          <CardHeader>
            <CardTitle className="text-base text-foreground">
              {CATEGORY_LABEL[cat] ?? cat}
            </CardTitle>
            <CardDescription>{rules.length} 種別</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rules.map((rule) => {
              const cur = rows[rule.key];
              const enabled = cur ? cur.enabled === 1 : true;
              const slack = cur ? cur.notify_slack === 1 : false;
              return (
                <div
                  key={rule.key}
                  className={cn(
                    'rounded-md border p-3 transition-opacity',
                    !enabled && 'opacity-60',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {rule.key}
                        </span>
                        <span className="font-medium">{rule.label}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{rule.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <ToggleField
                        label="表示"
                        checked={enabled}
                        onChange={(v) => update(rule.key, { enabled: v ? 1 : 0 })}
                      />
                      <ToggleField
                        label="Slack 通知"
                        checked={slack}
                        onChange={(v) => update(rule.key, { notify_slack: v ? 1 : 0 })}
                      />
                    </div>
                  </div>
                  {(rule.unit || rule.threshold2_label) && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {rule.unit && (
                        <NumberField
                          label="主閾値"
                          unit={rule.unit}
                          value={cur?.threshold}
                          onChange={(v) => update(rule.key, { threshold: v })}
                          disabled={!enabled}
                        />
                      )}
                      {rule.threshold2_label && (
                        <NumberField
                          label={rule.threshold2_label}
                          unit={rule.unit2 ?? ''}
                          value={cur?.threshold2}
                          onChange={(v) => update(rule.key, { threshold2: v })}
                          disabled={!enabled}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle className="text-base text-foreground">テスト送信</CardTitle>
          <CardDescription>
            Worker の <code className="font-mono">SLACK_WEBHOOK_URL</code> に対して送信します。
            未設定の場合は &quot;SLACK_WEBHOOK_URL not set&quot; が返ります。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => onTest('simple')} disabled={pending}>
            <Send className="mr-1.5 h-3.5 w-3.5" /> シンプルテスト送信
          </Button>
          <Button variant="outline" onClick={() => onTest('digest')} disabled={pending}>
            <Send className="mr-1.5 h-3.5 w-3.5" /> 朝ダイジェスト送信
          </Button>
          {testStatus && (
            <Badge
              variant={testStatus.ok ? 'good' : 'bad'}
              className="ml-1 max-w-md truncate"
              title={testStatus.msg}
            >
              {testStatus.ok ? '成功: ' : '失敗: '}
              {testStatus.msg}
            </Badge>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 select-none text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onClick={() => onChange(!checked)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            onChange(!checked);
          }
        }}
        className={cn(
          'inline-flex h-5 w-9 items-center rounded-full transition-colors',
          checked ? 'bg-emerald-500' : 'bg-muted',
        )}
      >
        <span
          className={cn(
            'h-4 w-4 transform rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0.5',
          )}
        />
      </span>
    </label>
  );
}

function NumberField({
  label,
  unit,
  value,
  onChange,
  disabled,
}: {
  label: string;
  unit: string;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          step="any"
          value={value ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === '' ? null : Number(v));
          }}
          disabled={disabled}
          className="h-9"
        />
        {unit && <span className="font-mono text-muted-foreground">{unit}</span>}
      </div>
    </label>
  );
}
