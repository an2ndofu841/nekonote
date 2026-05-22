import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <div className="text-6xl font-bold tracking-tight text-muted-foreground/40">404</div>
      <p className="text-sm text-muted-foreground">指定されたページは存在しません。</p>
      <Link href="/" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        ダッシュボードへ戻る
      </Link>
    </div>
  );
}
