'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Calendar, ChevronDown, Smartphone, Layers } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CHANNEL_KEYS, CHANNEL_LABELS } from '@/lib/colors';
import { resolvePeriod, presetLabel, type PresetKey, type CompareKey } from '@/lib/period';
import { cn } from '@/lib/utils';

const PRESETS: PresetKey[] = ['today', 'yesterday', 'last7', 'last28', 'last90', 'custom'];
const COMPARES: CompareKey[] = ['prev_period', 'prev_year', 'none'];
const COMPARE_LABEL: Record<CompareKey, string> = {
  prev_period: '前期間と比較',
  prev_year: '前年同期間と比較',
  none: '比較なし',
};

const DEVICES = ['all', 'desktop', 'mobile', 'tablet'] as const;
type DeviceKey = (typeof DEVICES)[number];
const DEVICE_LABEL: Record<DeviceKey, string> = {
  all: 'すべて',
  desktop: 'デスクトップ',
  mobile: 'モバイル',
  tablet: 'タブレット',
};

export function GlobalFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const period = resolvePeriod(Object.fromEntries(searchParams.entries()));

  const [customOpen, setCustomOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState(period.from);
  const [customTo, setCustomTo] = useState(period.to);

  const channels = useMemo(() => {
    const raw = searchParams.get('channels');
    if (!raw) return new Set<string>();
    return new Set(raw.split(',').filter(Boolean));
  }, [searchParams]);

  const device = (searchParams.get('device') as DeviceKey) || 'all';

  const updateParam = useCallback(
    (mut: (sp: URLSearchParams) => void) => {
      const sp = new URLSearchParams(searchParams.toString());
      mut(sp);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const onPreset = (v: string) => {
    if (v === 'custom') {
      setCustomOpen(true);
      return;
    }
    updateParam((sp) => {
      sp.set('preset', v);
      sp.delete('from');
      sp.delete('to');
    });
  };

  const onCompare = (v: string) => updateParam((sp) => sp.set('compare', v));

  const onDevice = (v: string) =>
    updateParam((sp) => {
      if (v === 'all') sp.delete('device');
      else sp.set('device', v);
    });

  const onChannelToggle = (key: string) =>
    updateParam((sp) => {
      const next = new Set(channels);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      if (next.size === 0) sp.delete('channels');
      else sp.set('channels', [...next].join(','));
    });

  const onClearChannels = () =>
    updateParam((sp) => {
      sp.delete('channels');
    });

  const applyCustom = () => {
    updateParam((sp) => {
      sp.set('preset', 'custom');
      sp.set('from', customFrom);
      sp.set('to', customTo);
    });
    setCustomOpen(false);
  };

  return (
    <div className="container max-w-[1400px] flex flex-wrap items-center gap-3 px-4 py-3 lg:px-8">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Calendar className="h-3.5 w-3.5" />
        期間
      </div>
      <Select value={period.preset} onValueChange={onPreset}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder="期間" />
        </SelectTrigger>
        <SelectContent>
          {PRESETS.map((p) => (
            <SelectItem key={p} value={p}>
              {presetLabel(p)}
              {p === 'custom' && <span className="ml-1 text-muted-foreground">…</span>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {period.preset === 'custom' && (
        <Badge variant="outline" className="font-mono">
          {period.from} → {period.to}
        </Badge>
      )}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="text-xs">
            カスタム編集
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>カスタム期間</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="from">開始日</Label>
              <Input
                id="from"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="to">終了日</Label>
              <Input
                id="to"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomOpen(false)}>
              キャンセル
            </Button>
            <Button onClick={applyCustom}>適用</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Select value={period.compare} onValueChange={onCompare}>
        <SelectTrigger className="w-44">
          <SelectValue placeholder="比較" />
        </SelectTrigger>
        <SelectContent>
          {COMPARES.map((c) => (
            <SelectItem key={c} value={c}>
              {COMPARE_LABEL[c]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="flex items-center gap-2 text-xs text-muted-foreground ml-2">
        <Smartphone className="h-3.5 w-3.5" />
        デバイス
      </div>
      <Select value={device} onValueChange={onDevice}>
        <SelectTrigger className="w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DEVICES.map((d) => (
            <SelectItem key={d} value={d}>
              {DEVICE_LABEL[d]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="ml-auto h-9 gap-1.5 text-xs">
            <Layers className="h-3.5 w-3.5" />
            チャネル{channels.size > 0 && <span className="ml-1 font-mono">({channels.size})</span>}
            <ChevronDown className="h-3 w-3" />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>チャネルフィルタ</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {CHANNEL_KEYS.map((key) => {
              const checked = channels.has(key);
              return (
                <button
                  key={key}
                  onClick={() => onChannelToggle(key)}
                  className={cn(
                    'flex items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors',
                    checked
                      ? 'border-primary/30 bg-primary/5 text-primary'
                      : 'hover:bg-muted',
                  )}
                >
                  <span>{CHANNEL_LABELS[key]}</span>
                  <span className="font-mono text-xs text-muted-foreground">{key}</span>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={onClearChannels}>
              クリア
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
