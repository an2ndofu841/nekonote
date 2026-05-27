'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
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

type Mode = 'create' | 'edit';

interface Props {
  mode: Mode;
  goal?: Goal;
  trigger: React.ReactNode;
}

/**
 * ゴール作成 / 編集 兼用ダイアログ。
 *  - mode = 'create'  → POST /api/goals
 *  - mode = 'edit'    → PUT  /api/goals/{id}
 *  - props_filter は JSON テキストとして入力。空文字なら null として送信。
 *  - 完了後は router.refresh() で /settings の Server Component を再評価
 *    （API ルート側で revalidatePath('/settings') も呼ぶ）。
 */
export function GoalFormDialog({ mode, goal, trigger }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [eventName, setEventName] = useState('conversion');
  const [propsFilter, setPropsFilter] = useState('');
  const [valueField, setValueField] = useState('');
  const [target, setTarget] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** ダイアログを開いた瞬間に初期値を入れる (edit 時のみ意味あり) */
  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && goal) {
      setName(goal.name);
      setEventName(goal.event_name);
      setPropsFilter(goal.props_filter ?? '');
      setValueField(goal.value_field ?? '');
      setTarget(goal.target_per_period);
      setIsActive(goal.is_active === 1);
    } else {
      setName('');
      setEventName('conversion');
      setPropsFilter('');
      setValueField('');
      setTarget(0);
      setIsActive(true);
    }
    setError(null);
  }, [open, mode, goal]);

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
        is_active: isActive,
      };
      const pf = propsFilter.trim();
      payload.props_filter = pf ? JSON.parse(pf) : null;
      const vf = valueField.trim();
      payload.value_field = vf || null;

      const url = mode === 'edit' && goal ? `/api/goals/${goal.id}` : '/api/goals';
      const method = mode === 'edit' ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(`保存に失敗しました (HTTP ${res.status}): ${data?.error ?? ''}`);
        return;
      }
      setOpen(false);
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
      is_active: isActive,
    };
    const pf = propsFilter.trim();
    if (pf) {
      try {
        out.props_filter = JSON.parse(pf);
      } catch {
        out.props_filter = '<<invalid JSON>>';
      }
    } else {
      out.props_filter = null;
    }
    const vf = valueField.trim();
    out.value_field = vf || null;
    return JSON.stringify(out, null, 2);
  })();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'edit' ? 'ゴールを編集' : '新しいゴール'}</DialogTitle>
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
          <div className="flex items-center gap-2">
            <input
              id="is_active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 cursor-pointer rounded border-input"
            />
            <Label htmlFor="is_active" className="cursor-pointer text-sm">
              有効
            </Label>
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
            onClick={() => setOpen(false)}
            disabled={submitting}
          >
            キャンセル
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || !!propsFilterError}>
            {submitting ? '保存中…' : mode === 'edit' ? '更新' : '登録'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
