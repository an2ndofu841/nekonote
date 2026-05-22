import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Flame,
  Lightbulb,
  Rocket,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { InsightCard as InsightCardType, InsightSeverity } from '@/lib/types';
import { cn } from '@/lib/utils';

const VARIANTS: Record<
  InsightSeverity,
  { label: string; icon: LucideIcon; border: string; badge: string; bar: string }
> = {
  positive: {
    label: '改善',
    icon: Rocket,
    border: 'border-emerald-200/60 dark:border-emerald-500/20',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
    bar: 'bg-emerald-500',
  },
  warning: {
    label: '警告',
    icon: AlertTriangle,
    border: 'border-amber-200/60 dark:border-amber-500/20',
    badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
    bar: 'bg-amber-500',
  },
  critical: {
    label: '緊急',
    icon: Flame,
    border: 'border-rose-200/60 dark:border-rose-500/20',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400',
    bar: 'bg-rose-500',
  },
  info: {
    label: 'お知らせ',
    icon: Lightbulb,
    border: 'border-blue-200/60 dark:border-blue-500/20',
    badge: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400',
    bar: 'bg-blue-500',
  },
};

const CATEGORY_LABEL: Record<string, string> = {
  channel: 'チャネル',
  content: 'コンテンツ',
  goal: 'ゴール',
  lpo: 'LPO',
  audience: 'オーディエンス',
};

interface Props {
  card: InsightCardType;
}

export function InsightCardView({ card }: Props) {
  const variant = VARIANTS[card.severity] ?? VARIANTS.info;
  const Icon = variant.icon;
  const inner = (
    <Card
      className={cn(
        'relative h-full overflow-hidden border transition-shadow hover:shadow-md',
        variant.border,
      )}
    >
      <span className={cn('absolute inset-x-0 top-0 h-0.5', variant.bar)} />
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between gap-2">
          <div
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-md',
              variant.badge,
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="flex items-center gap-1">
            <Badge
              variant="outline"
              className="text-[10px] uppercase tracking-wider text-muted-foreground"
            >
              {CATEGORY_LABEL[card.category] ?? card.category}
            </Badge>
            <Badge variant="outline" className={cn('text-[10px]', variant.badge, 'border-0')}>
              {variant.label}
            </Badge>
          </div>
        </div>
        <div>
          <div className="text-sm font-semibold leading-snug">{card.title}</div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{card.description}</p>
        </div>
        {card.link && (
          <div className="flex items-center gap-1 text-xs font-medium text-primary">
            詳しく見る <ArrowRight className="h-3 w-3" />
          </div>
        )}
      </CardContent>
    </Card>
  );
  if (!card.link) return inner;
  return <Link href={card.link}>{inner}</Link>;
}
