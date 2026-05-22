'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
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
 * シンプルなゴール作成 UI。
 * 将来的に Worker /api/goals POST へ送信するが、現状はサーバ書き込み API ルートが
 * Next 側にないため、このフォームは「サーバへのリクエスト方法を示すヒント」を表示する。
 */
export function GoalEditor({ goals }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [eventName, setEventName] = useState('conversion');
  const [target, setTarget] = useState(100);
  const [valueField, setValueField] = useState('$.value');

  const curl = `curl -X POST $WORKER/api/goals \\
  -H 'Authorization: Bearer $TOKEN' \\
  -H 'Content-Type: application/json' \\
  -d '${JSON.stringify(
    {
      name: name || '資料請求',
      event_name: eventName,
      value_field: valueField || null,
      target_per_period: target,
      is_active: true,
    },
    null,
    2,
  )}'`;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base text-foreground">ゴール作成</CardTitle>
          <CardDescription>
            event_name と任意の value_field, 月次目標を指定。Worker の <code>/api/goals</code> に POST されます
          </CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-1">
              <Plus className="h-3.5 w-3.5" />
              新規ゴール
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>新しいゴール</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label htmlFor="name">表示名</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="資料請求" />
              </div>
              <div>
                <Label htmlFor="event">イベント名</Label>
                <Input
                  id="event"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="conversion"
                />
              </div>
              <div>
                <Label htmlFor="value">価値フィールド (任意, JSONPath)</Label>
                <Input
                  id="value"
                  value={valueField}
                  onChange={(e) => setValueField(e.target.value)}
                  placeholder="$.value"
                />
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
                <div className="mb-1 font-medium">送信コマンド (curl)</div>
                <pre className="whitespace-pre-wrap font-mono text-[10px] leading-relaxed">{curl}</pre>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                閉じる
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
