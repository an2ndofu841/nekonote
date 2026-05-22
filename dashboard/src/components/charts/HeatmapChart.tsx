'use client';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Cell {
  dow: number;
  hour: number;
  sessions: number;
  conversions: number;
}

interface Props {
  cells: Cell[];
  /** 'sessions' | 'conversions' | 'cvr' */
  metric?: 'sessions' | 'conversions' | 'cvr';
}

const DOW_LABEL = ['日', '月', '火', '水', '木', '金', '土'];

export function HeatmapChart({ cells, metric = 'sessions' }: Props) {
  // 7 (DOW) x 24 (hour) のマトリクス
  const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const c of cells) {
    if (c.dow < 0 || c.dow > 6 || c.hour < 0 || c.hour > 23) continue;
    const v =
      metric === 'sessions'
        ? c.sessions
        : metric === 'conversions'
          ? c.conversions
          : c.sessions === 0
            ? 0
            : c.conversions / c.sessions;
    grid[c.dow][c.hour] = v;
  }

  let max = 0;
  for (const row of grid) for (const v of row) if (v > max) max = v;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-[2.5rem_repeat(24,1fr)] gap-px text-[10px]">
          <div />
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="text-center text-muted-foreground">
              {h % 3 === 0 ? h : ''}
            </div>
          ))}
          {grid.map((row, dow) => (
            <DayRow key={dow} dow={dow} row={row} max={max} metric={metric} />
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 text-[10px] text-muted-foreground">
          <span>少</span>
          <div className="flex h-2 w-40 overflow-hidden rounded-full">
            {[0.05, 0.2, 0.4, 0.6, 0.8, 1].map((s, i) => (
              <div
                key={i}
                className="flex-1"
                style={{ background: heatColor(s, metric) }}
              />
            ))}
          </div>
          <span>多</span>
        </div>
      </div>
    </div>
  );
}

function DayRow({
  dow,
  row,
  max,
  metric,
}: {
  dow: number;
  row: number[];
  max: number;
  metric: 'sessions' | 'conversions' | 'cvr';
}) {
  return (
    <>
      <div className="pr-1 text-right font-medium text-muted-foreground">{DOW_LABEL[dow]}</div>
      {row.map((v, h) => {
        const ratio = max > 0 ? v / max : 0;
        return (
          <Tooltip key={h}>
            <TooltipTrigger asChild>
              <div
                className={cn('h-7 rounded-sm transition-colors')}
                style={{
                  background: heatColor(ratio, metric),
                }}
                aria-label={`${DOW_LABEL[dow]} ${h}時 ${v}`}
              />
            </TooltipTrigger>
            <TooltipContent>
              <div className="text-xs">
                <div className="font-semibold">
                  {DOW_LABEL[dow]}曜 {h}:00 - {h + 1}:00
                </div>
                <div className="mt-0.5 tabular">
                  {metric === 'cvr' ? formatPercent(v) : formatNumber(v)}
                </div>
              </div>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </>
  );
}

function heatColor(ratio: number, metric: string): string {
  // 強度に応じたパステル → 濃いオレンジ。0 のときはとても薄い。
  if (ratio <= 0) return 'hsl(220 14% 92%)';
  const hue = metric === 'cvr' ? 152 : metric === 'conversions' ? 200 : 220; // 緑/青/紫系
  const lightness = 92 - ratio * 50;
  const saturation = 30 + ratio * 50;
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}
