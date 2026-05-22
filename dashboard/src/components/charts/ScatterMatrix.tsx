'use client';

import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  type TooltipProps,
} from 'recharts';
import { CHANNEL_COLORS, channelLabel, type ChannelKey } from '@/lib/colors';
import { formatNumber, formatPercent } from '@/lib/format';

interface Point {
  channel: string;
  sessions: number;
  cvr: number;
  conversions: number;
}

interface Props {
  points: Point[];
  height?: number;
}

function CustomTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Point;
  return (
    <div className="rounded-md border bg-popover p-3 text-xs shadow-md">
      <div className="font-semibold">{channelLabel(p.channel)}</div>
      <div className="mt-1 grid grid-cols-2 gap-x-3">
        <span className="text-muted-foreground">セッション</span>
        <span className="text-right tabular">{formatNumber(p.sessions)}</span>
        <span className="text-muted-foreground">CVR</span>
        <span className="text-right tabular">{formatPercent(p.cvr)}</span>
        <span className="text-muted-foreground">CV</span>
        <span className="text-right tabular">{formatNumber(p.conversions)}</span>
      </div>
    </div>
  );
}

export function ScatterMatrix({ points, height = 360 }: Props) {
  if (!points.length) {
    return (
      <div
        style={{ height }}
        className="rounded-md border border-dashed text-sm text-muted-foreground grid place-items-center"
      >
        マトリクスを表示するデータが不足しています
      </div>
    );
  }
  const medianSessions = median(points.map((p) => p.sessions));
  const medianCvr = median(points.map((p) => p.cvr));
  const maxConversions = Math.max(...points.map((p) => p.conversions), 1);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ top: 24, right: 24, bottom: 24, left: 24 }}>
        <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
        <XAxis
          type="number"
          dataKey="sessions"
          name="セッション"
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          tickFormatter={(v) => formatNumber(v)}
          axisLine={{ stroke: 'hsl(var(--border))' }}
          label={{ value: 'セッション数', position: 'insideBottom', dy: 12, fontSize: 11 }}
        />
        <YAxis
          type="number"
          dataKey="cvr"
          name="CVR"
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          tickFormatter={(v) => formatPercent(v)}
          axisLine={{ stroke: 'hsl(var(--border))' }}
          label={{ value: 'CVR', angle: -90, position: 'insideLeft', dx: -2, fontSize: 11 }}
        />
        <ZAxis type="number" dataKey="conversions" range={[60, 360]} domain={[0, maxConversions]} />
        <ReferenceLine x={medianSessions} stroke="hsl(var(--border))" strokeDasharray="2 2" />
        <ReferenceLine y={medianCvr} stroke="hsl(var(--border))" strokeDasharray="2 2" />
        <Tooltip content={<CustomTooltip />} cursor={{ strokeDasharray: '3 3' }} />
        {points.map((p) => (
          <Scatter
            key={p.channel}
            name={channelLabel(p.channel)}
            data={[p]}
            fill={CHANNEL_COLORS[p.channel as ChannelKey] ?? '#6b7280'}
            isAnimationActive={false}
          />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
