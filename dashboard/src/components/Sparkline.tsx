'use client';

import { Area, AreaChart, ResponsiveContainer } from 'recharts';

interface Props {
  data: number[];
  color?: string;
  height?: number;
  fillOpacity?: number;
}

export function Sparkline({ data, color = '#10b981', height = 36, fillOpacity = 0.18 }: Props) {
  if (!data || data.length === 0) {
    return <div style={{ height }} className="rounded bg-muted/40" />;
  }
  const id = `spark-grad-${Math.random().toString(36).slice(2, 7)}`;
  const series = data.map((v, i) => ({ x: i, v }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={series} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={fillOpacity} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="v"
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#${id})`}
          isAnimationActive={false}
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
