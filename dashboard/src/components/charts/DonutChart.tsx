'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

interface Slice {
  name: string;
  value: number;
  color: string;
}

interface Props {
  slices: Slice[];
  height?: number;
  centerLabel?: string;
  centerValue?: string;
}

export function DonutChart({ slices, height = 220, centerLabel, centerValue }: Props) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  const safe = total === 0 ? [{ name: '—', value: 1, color: '#e5e7eb' }] : slices;

  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={safe}
            dataKey="value"
            nameKey="name"
            innerRadius="60%"
            outerRadius="90%"
            paddingAngle={1.2}
            stroke="hsl(var(--card))"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {safe.map((s, i) => (
              <Cell key={i} fill={s.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: 'hsl(var(--popover))',
              border: '1px solid hsl(var(--border))',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      {(centerLabel || centerValue) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerValue && (
            <div className="text-xl font-bold tabular tracking-tight">{centerValue}</div>
          )}
          {centerLabel && <div className="text-[11px] text-muted-foreground">{centerLabel}</div>}
        </div>
      )}
    </div>
  );
}
