import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { TrendBadge } from './TrendBadge';
import { Sparkline } from './Sparkline';
import { signalForDelta, type Signal } from '@/lib/colors';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  value: string;
  delta?: number | null;
  lowerIsBetter?: boolean;
  spark?: number[];
  description?: string;
  icon?: LucideIcon;
  /** ホバーで詳細情報。省略可 */
  hint?: React.ReactNode;
  className?: string;
}

const SIG_BAR: Record<Signal, string> = {
  good: 'bg-emerald-500',
  warn: 'bg-amber-500',
  bad: 'bg-rose-500',
};
const SIG_SPARK: Record<Signal, string> = {
  good: '#10b981',
  warn: '#f59e0b',
  bad: '#f43f5e',
};

export function KpiCard({
  label,
  value,
  delta = null,
  lowerIsBetter,
  spark,
  description,
  icon: Icon,
  hint,
  className,
}: Props) {
  const sig = signalForDelta(delta, { lowerIsBetter });
  const card = (
    <Card className={cn('relative overflow-hidden hover:shadow-md', className)}>
      <span className={cn('absolute inset-x-0 top-0 h-0.5', SIG_BAR[sig])} />
      <CardContent className="space-y-2 pt-5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {label}
          </span>
          {delta !== null && delta !== undefined && (
            <TrendBadge delta={delta} lowerIsBetter={lowerIsBetter} size="sm" />
          )}
        </div>
        <div className="text-2xl font-bold tabular tracking-tight">{value}</div>
        {description && <div className="text-[11px] text-muted-foreground">{description}</div>}
        {spark && spark.length > 1 && (
          <div className="-mx-1 -mb-1 mt-2">
            <Sparkline data={spark} color={SIG_SPARK[sig]} height={32} />
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (!hint) return card;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{card}</TooltipTrigger>
      <TooltipContent className="max-w-xs">{hint}</TooltipContent>
    </Tooltip>
  );
}
