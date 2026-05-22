import { Badge } from '@/components/ui/badge';
import type { ResolvedPeriod } from '@/lib/period';
import { compareLabel, periodLabel } from '@/lib/period';

interface Props {
  title: string;
  description?: string;
  period?: ResolvedPeriod;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, period, actions }: Props) {
  return (
    <div className="mb-6 flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        {period && (
          <>
            <Badge variant="outline" className="font-mono">
              {periodLabel(period)}
            </Badge>
            <Badge variant="secondary" className="text-[11px]">
              {compareLabel(period.compare)}
            </Badge>
          </>
        )}
        {actions}
      </div>
    </div>
  );
}
