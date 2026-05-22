'use client';

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDate } from '@/lib/format';

export interface TimeseriesPoint {
  date: string;
  sessions: number;
  conversions: number;
  prev_sessions?: number | null;
  prev_conversions?: number | null;
}

interface Props {
  data: TimeseriesPoint[];
  height?: number;
}

export function TimeseriesChart({ data, height = 320 }: Props) {
  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="rounded-md border border-dashed text-sm text-muted-foreground grid place-items-center"
      >
        期間内のデータがありません
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 16, right: 24, left: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis
          dataKey="date"
          tickFormatter={(d) => formatDate(d)}
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          axisLine={{ stroke: 'hsl(var(--border))' }}
        />
        <YAxis
          yAxisId="left"
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          axisLine={{ stroke: 'hsl(var(--border))' }}
          width={48}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          axisLine={{ stroke: 'hsl(var(--border))' }}
          width={36}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'hsl(var(--popover))',
            border: '1px solid hsl(var(--border))',
            borderRadius: 8,
            fontSize: 12,
          }}
          labelFormatter={(d) => formatDate(d as string)}
        />
        <Legend
          wrapperStyle={{ fontSize: 11 }}
          iconType="line"
          iconSize={12}
          align="right"
          verticalAlign="top"
          height={20}
        />
        <Line
          yAxisId="left"
          type="monotone"
          dataKey="sessions"
          name="セッション (今期)"
          stroke="#3b82f6"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="conversions"
          name="CV (今期)"
          stroke="#10b981"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        {data.some((d) => d.prev_sessions != null) && (
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="prev_sessions"
            name="セッション (前期)"
            stroke="#3b82f6"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
            strokeWidth={1.4}
            dot={false}
            isAnimationActive={false}
          />
        )}
        {data.some((d) => d.prev_conversions != null) && (
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="prev_conversions"
            name="CV (前期)"
            stroke="#10b981"
            strokeOpacity={0.5}
            strokeDasharray="3 3"
            strokeWidth={1.4}
            dot={false}
            isAnimationActive={false}
          />
        )}
      </LineChart>
    </ResponsiveContainer>
  );
}
