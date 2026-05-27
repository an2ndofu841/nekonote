'use client';

import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Goal } from '@/lib/types';
import { GoalFormDialog } from './GoalFormDialog';

interface Props {
  goals: Goal[];
}

/**
 * ゴール作成エントリポイント (新規作成ボタンの置き場).
 * 実フォームは GoalFormDialog で共通化されている (編集と兼用).
 */
export function GoalEditor({ goals }: Props) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base text-foreground">ゴール作成</CardTitle>
          <CardDescription>
            event_name と props_filter (任意) を指定。Worker の <code>/api/goals</code> に登録されます
          </CardDescription>
        </div>
        <GoalFormDialog
          mode="create"
          trigger={
            <Button size="sm" className="gap-1">
              <Plus className="h-3.5 w-3.5" />
              新規ゴール
            </Button>
          }
        />
      </CardHeader>
      <CardContent>
        <div className="text-xs text-muted-foreground">
          現在 {goals.length} 件のゴール ({goals.filter((g) => g.is_active).length} 件有効)
        </div>
      </CardContent>
    </Card>
  );
}
