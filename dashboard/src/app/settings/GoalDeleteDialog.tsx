'use client';

import { useState } from 'react';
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
import type { Goal } from '@/lib/types';

interface Props {
  goal: Goal;
  trigger: React.ReactNode;
}

/**
 * ゴール削除確認ダイアログ。
 *  - DELETE /api/goals/{id} を叩く
 *  - 削除は events や sessions など他テーブルに影響しないが、CV 集計から外れる旨を注記
 */
export function GoalDeleteDialog({ goal, trigger }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/goals/${goal.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(`削除に失敗しました (HTTP ${res.status}): ${data?.error ?? ''}`);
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ゴールを削除しますか？</DialogTitle>
          <DialogDescription>
            この操作は取り消せません。ゴールに紐づく events は残りますが、ダッシュボードの CV 集計から外れます。
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-md border bg-muted/40 p-3 text-xs">
          <div className="mb-1 font-medium">対象</div>
          <dl className="grid grid-cols-[120px_1fr] gap-y-1">
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono">{goal.id}</dd>
            <dt className="text-muted-foreground">名前</dt>
            <dd>{goal.name}</dd>
            <dt className="text-muted-foreground">event_name</dt>
            <dd className="font-mono">{goal.event_name}</dd>
            <dt className="text-muted-foreground">props_filter</dt>
            <dd className="font-mono break-all">{goal.props_filter ?? '—'}</dd>
          </dl>
        </div>
        {error && (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={submitting}>
            キャンセル
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={submitting}>
            {submitting ? '削除中…' : '削除する'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
