'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  BarChart3,
  Beaker,
  Compass,
  FileText,
  Globe2,
  LayoutDashboard,
  Settings,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV: { href: string; label: string; description: string; icon: React.ElementType }[] = [
  { href: '/', label: 'ダッシュボード', description: '今週のハイライト', icon: LayoutDashboard },
  { href: '/insights', label: 'インサイト', description: '検知シグナル一覧', icon: Sparkles },
  { href: '/channels', label: 'チャネル分析', description: '流入経路の比較', icon: BarChart3 },
  { href: '/content', label: 'コンテンツ分析', description: 'SEO ランディング', icon: FileText },
  { href: '/lpo', label: 'LPO分析', description: 'CVR改善', icon: Target },
  { href: '/audience', label: 'オーディエンス', description: 'ユーザー特性', icon: Users },
  { href: '/attribution', label: 'アトリビューション', description: '貢献度の可視化', icon: Compass },
  { href: '/experiments', label: 'A/Bテスト', description: '実験ダッシュボード', icon: Beaker },
  { href: '/settings', label: '設定', description: 'ゴール / ルール / アラート', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <aside className="hidden w-60 shrink-0 border-r bg-background/60 lg:block">
      <div className="sticky top-0 flex h-screen flex-col">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-emerald-400 to-blue-500 text-sm font-bold text-white shadow-sm">
            CT
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Conversion Tracker</div>
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Globe2 className="h-3 w-3" /> JST
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          <ul className="space-y-1">
            {NAV.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              const href = queryString ? `${item.href}?${queryString}` : item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={href}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-transform',
                        active ? 'text-primary' : 'text-muted-foreground/70',
                      )}
                    />
                    <div className="leading-tight">
                      <div className="font-medium">{item.label}</div>
                      <div className="text-[11px] text-muted-foreground/70">{item.description}</div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t px-5 py-3 text-[11px] text-muted-foreground/80">
          <div>v0.0.0 (phase 4)</div>
          <div className="mt-1">© Conversion Tracker</div>
        </div>
      </div>
    </aside>
  );
}
