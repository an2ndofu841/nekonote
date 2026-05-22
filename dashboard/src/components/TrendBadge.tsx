import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { signalForDelta, type Signal } from '@/lib/colors';
import { formatDelta } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Props {
  delta: number | null | undefined;
  /** "lowerIsBetter" な指標 (bounce rate, abandon rate など) は下がったらgood扱い */
  lowerIsBetter?: boolean;
  size?: 'sm' | 'default';
  hideZero?: boolean;
  className?: string;
}

const ICON: Record<Signal, typeof ArrowUpRight> = {
  good: ArrowUpRight,
  warn: ArrowRight,
  bad: ArrowDownRight,
};

export function TrendBadge({ delta, lowerIsBetter, size = 'default', hideZero, className }: Props) {
  if (delta === null || delta === undefined) {
    return (
      <Badge variant="outline" className={cn('font-mono tabular text-[10px]', className)}>
        —
      </Badge>
    );
  }
  if (hideZero && delta === 0) return null;
  const sig = signalForDelta(delta, { lowerIsBetter });
  // 信号機色の意味付け: good = 改善 (上向き) / bad = 悪化 (下向き)。
  // ただし「lowerIsBetter」かつ実際の値がマイナスでも矢印は下向きにすべき。
  const arrowSig: Signal = delta > 0 ? 'good' : delta < 0 ? 'bad' : 'warn';
  const Icon = ICON[arrowSig];
  return (
    <Badge
      variant={sig === 'good' ? 'good' : sig === 'bad' ? 'bad' : 'warn'}
      className={cn(
        'font-mono tabular',
        size === 'sm' ? 'px-1.5 py-0 text-[10px]' : 'text-xs',
        className,
      )}
    >
      <Icon className={cn(size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5', '-ml-0.5')} />
      {formatDelta(delta)}
    </Badge>
  );
}
