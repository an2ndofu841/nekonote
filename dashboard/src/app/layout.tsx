import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Inter } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/layout/Sidebar';
import { GlobalFilters } from '@/components/layout/GlobalFilters';
import { TooltipProvider } from '@/components/ui/tooltip';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'Conversion Tracker',
  description: 'マーケプロ向け自作コンバージョン計測・分析ダッシュボード',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={inter.variable}>
      <body className="min-h-screen bg-muted/30 antialiased">
        <TooltipProvider delayDuration={120}>
          <div className="flex min-h-screen">
            <Suspense fallback={<aside className="hidden w-60 shrink-0 border-r bg-background/60 lg:block" />}>
              <Sidebar />
            </Suspense>
            <div className="flex min-h-screen flex-1 flex-col">
              <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/70">
                <Suspense fallback={<div className="h-[57px]" />}>
                  <GlobalFilters />
                </Suspense>
              </header>
              <main className="container max-w-[1400px] flex-1 px-4 py-6 lg:px-8">{children}</main>
            </div>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
