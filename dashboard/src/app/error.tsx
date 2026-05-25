'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error('[dashboard]', error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-lg border border-rose-200 bg-rose-50/40 p-6 dark:border-rose-500/30 dark:bg-rose-500/5">
      <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
        <AlertTriangle className="h-5 w-5" />
        <h2 className="text-base font-semibold">画面の描画に失敗しました</h2>
      </div>
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>
          サーバ側で予期しない例外が発生しました。最も多い原因は <strong>Worker への接続失敗</strong> です。
          Vercel の環境変数を以下の通り確認してください。
        </p>
        <ul className="ml-4 list-disc space-y-1 text-xs">
          <li>
            <code className="font-mono">NEXT_PUBLIC_API_BASE_URL</code> が
            Worker の URL（例: <code className="font-mono">https://tracker.example.workers.dev</code>）に設定されているか
          </li>
          <li>
            <code className="font-mono">DASHBOARD_API_TOKEN</code> が Worker 側の <code className="font-mono">DASHBOARD_TOKEN</code> と一致しているか
          </li>
          <li>
            Worker 側の <code className="font-mono">ALLOWED_ORIGINS</code> にダッシュボードの URL が入っているか
          </li>
        </ul>
        {error.digest && (
          <p className="rounded-md bg-muted px-2 py-1 font-mono text-xs">
            Digest: {error.digest}
          </p>
        )}
        {error.message && (
          <p className="rounded-md bg-muted px-2 py-1 font-mono text-xs whitespace-pre-wrap break-all">
            {error.message}
          </p>
        )}
      </div>
      <button
        onClick={reset}
        className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background hover:bg-foreground/90"
      >
        再試行
      </button>
    </div>
  );
}
