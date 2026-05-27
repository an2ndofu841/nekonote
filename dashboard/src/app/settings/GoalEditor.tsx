'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Goal } from '@/lib/types';

interface Props {
  goals: Goal[];
}

/**
 * ゴール作成 UI。
 *  - フォーム入力 → /api/goals (Next の API route) 経由で Worker に POST
 *  - props_filter は JSON 文字列を入力（空でも可）
 *  - 作成成功後、router.refresh() で一覧を再フェッチ
 */
export function GoalEditor({ goals }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [eventName, setEventName] = useState('conversion');
  const [propsFilter, setPropsFilter] = useState('');
  const [valueField, setValueField] = useState('');
  const [target, setTarget] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propsFilterError = (() => {
    const v = propsFilter.trim();
    if (!v) return null;
    try {
      const parsed = JSON.parse(v);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return 'オブジェクト形式の JSON を入力してください (例: {"type":"contact_form_submit"})';
      }
      return null;
    } catch {
      return 'JSON として解釈できません';
    }
  })();

  const reset = () => {
    setName('');
    setEventName('conversion');
    setPropsFilter('');
    setValueField('');
    setTarget(0);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!name.trim() || !eventName.trim()) {
      setError('表示名とイベント名は必須です');
      return;
    }
    if (propsFilterError) {
      setError(propsFilterError);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        event_name: eventName.trim(),
        target_per_period: target,
        is_active: true,
      };
      const pf = propsFilter.trim();
      if (pf) payload.props_filter = JSON.parse(pf);
      const vf = valueField.trim();
      if (vf) payload.value_field = vf;

      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(`登録に失敗しました (HTTP ${res.status}): ${data?.error ?? ''}`);
        return;
      }
      setOpen(false);
      reset();
      router.refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const previewPayload = (() => {
    const out: Record<string, unknown> = {
      name: name || '資料請求',
      event_name: eventName || 'conversion',
      target_per_period: target,
      is_active: true,
    };
    const pf = propsFilter.trim();
    if (pf) {
      try {
        out.props_filter = JSON.parse(pf);
      } catch {
        out.props_filter = '<<invalid JSON>>';
      }
    }
    const vf = valueField.trim();
    if (vf) out.value_field = vf;
    return JSON.stringify(out, null, 2);
  })();

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base text-foreground">ゴール作成</CardTitle>
          <CardDescription>
            event_name と props_filter (任意) を指定。フォームを送信すると Worker の{' '}
            <code>/api/goals</code> に登録されます
          </CardDescription>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) reset();
          }}
        >
          <DialogTrigger asChild>
            <Button size="sm" className="gap-1">
              <Plus className="h-3.5 w-3.5" />
              新規ゴール
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>新しいゴール</DialogTitle>
              <DialogDescription>
                event_name と props_filter (任意) でカウント対象を絞り込みます。
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label htmlFor="name">表示名</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="メール本CV"
                />
              </div>
              <div>
                <Label htmlFor="event">イベント名</Label>
                <Input
                  id="event"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="conversion"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  例: <code>conversion</code> (window.trackConversion で発火), <code>form_submit</code> 等
                </p>
              </div>
              <div>
                <Label htmlFor="props_filter">props_filter (任意, JSON)</Label>
                <Input
                  id="props_filter"
                  value={propsFilter}
                  onChange={(e) => setPropsFilter(e.target.value)}
                  placeholder='{"type":"contact_form_submit"}'
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  events.props の中身で絞り込み。空ならイベント名一致のみ。例: <code>{`{"type":"phone_click"}`}</code>
                </p>
                {propsFilterError && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    {propsFilterError}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="value">value_field (任意, JSONPath)</Label>
                <Input
                  id="value"
                  value={valueField}
                  onChange={(e) => setValueField(e.target.value)}
                  placeholder="$.value"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  CV 金額を集計したいときだけ。例: <code>$.value</code>
                </p>
              </div>
              <div>
                <Label htmlFor="target">月次目標数</Label>
                <Input
                  id="target"
                  type="number"
                  value={target}
                  onChange={(e) => setTarget(Number(e.target.value))}
                />
              </div>
              <div className="rounded-md border bg-muted/40 p-3 text-xs">
                <div className="mb-1 font-medium">送信ペイロード (プレビュー)</div>
                <pre className="whitespace-pre-wrap font-mono text-[10px] leading-relaxed">{previewPayload}</pre>
              </div>
              {error && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {error}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
                disabled={submitting}
              >
                キャンセル
              </Button>
              <Button onClick={handleSubmit} disabled={submitting || !!propsFilterError}>
                {submitting ? '登録中…' : '登録'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <div className="text-xs text-muted-foreground">
          現在 {goals.length} 件のゴール ({goals.filter((g) => g.is_active).length} 件有効)
        </div>
      </CardContent>
    </Card>
  );
}
