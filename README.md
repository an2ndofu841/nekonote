# Conversion Tracker

> マーケプロ（SEO / LPO / マーケ担当者）が**毎日の意思決定を最短で行う**ための、独自コンバージョン計測・分析システム。

GA4 を使わず、計測タグ・収集エンドポイント・ダッシュボードまでをゼロから構築します。「データはあるが判断に時間がかかる」という GA4 の不満点を解消することをゴールに据えています。

---

## 目次

**プロダクト概要**

- [1. このシステムでできること（マーケ目線）](#1-このシステムでできること)
- [アーキテクチャ図](#アーキテクチャ図)
- [技術スタック / ディレクトリ構成](#技術スタック)

**デプロイ手順書**

- [2. 必要なもの](#2-必要なもの)
- [3. 初期セットアップ](#3-初期セットアップ)
- [4. Cloudflare D1 のセットアップ](#4-cloudflare-d1-のセットアップ)
- [5. Worker のデプロイ](#5-worker-のデプロイ)
- [6. 計測タグの配信](#6-計測タグの配信)
- [7. ダッシュボードのデプロイ](#7-ダッシュボードのデプロイ)
- [8. 初期設定（ダッシュボード起動後）](#8-初期設定)
- [9. 運用シナリオ（マーケ担当向け）](#9-運用シナリオ)
- [10. トラブルシューティング](#10-トラブルシューティング)
- [11. データバックアップ & 保持期間](#11-データバックアップ)
- [12. 機能拡張ガイド](#12-機能拡張ガイド)

**付録**

- [付録A. ダッシュボード画面ガイド（詳細）](#付録a-ダッシュボード画面ガイド)
- [付録B. 自動インサイト & アラート（詳細）](#付録b-自動インサイトとアラート)
- [付録C. ローカル開発（API curl テスト等）](#付録c-ローカル開発)

---

## 1. このシステムでできること

マーケ担当者が「**朝一でダッシュボードを 30 秒見れば、その日に手を打つべき場所が分かる**」状態を作るためのシステムです。GA4 のように生データを並べるのではなく、**判断に必要な前処理をシステム側が肩代わり**します。

### マーケ目線でできること

| やりたいこと | このシステムでの解 |
|--------------|-------------------|
| 「広告費を切るべきチャネル / 育てるチャネル」を即決したい | `/channels` のチャネルパフォーマンステーブル + 散布図マトリクス |
| LP 別 CVR を「平均比」で見て改善優先度をつけたい | `/lpo` の LP ランキング（平均比カラム） |
| ファネルのどのステップで一番落ちるか知りたい | `/lpo` の funnel chart（最大離脱ステップを赤くハイライト） |
| 「ヒーローページ」と「問題 LP」を毎朝自動で受け取りたい | トップの「今週のハイライト」+ 朝 9:00 JST の Slack ダイジェスト |
| 月次目標に対するペース予測を出したい | `/`（トップ）のゴール進捗バー + `goal_underpace` インサイト |
| 新規 vs リピーターで CVR 差を見たい | `/audience` の Donut |
| A/B テストの統計的有意性を毎日チェックしたい | `/experiments`（χ² + 勝者ハイライト） |
| 異常事態（CVR 急落・モバイル CVR 警告など）を Slack で受けたい | フェーズ 5 の Slack 通知（`/settings/alerts` で ON/OFF・閾値編集） |

### GA4 との違い（差別化ポイント）

| # | 原則 | 実装 |
|---|------|------|
| 1 | **比較の標準装備** | すべての数値に前期比 / 目標比を併記。単独の数字は見せない |
| 2 | **シグナルの可視化** | 緑 / 赤 / 黄 + 矢印で良し悪しを 1 秒で判別 |
| 3 | **ストーリー構成** | 概況 → 深掘り → アクション、上から下に読むだけで意思決定 |
| 4 | **自動インサイト** | 10 種別を毎朝自動抽出（チャネル急変動 / 問題 LP / モバイル CVR / CVR 異常 …） |
| 5 | **次のアクション提示** | 「この LP は CVR が平均より 40% 低い、優先改善候補」のように示唆を文章で添える |

### 主要画面のサマリー

| ルート | 画面 | 一言でいうと |
|--------|------|-------------|
| `/` | エグゼクティブダッシュボード | 今週のハイライト + KPI + ゴール進捗を 1 画面に |
| `/insights` | インサイト一覧 | 検知された全シグナルを severity フィルタで一覧 |
| `/channels` | チャネル分析 | 流入別の CV / CVR、UTM キャンペーン分析 |
| `/content` | コンテンツ分析 | SEO 担当向け、伸び/落ちページの一覧 |
| `/lpo` | LPO 分析 | LP ランキング + ファネル + スクロール + フォーム分析 |
| `/audience` | オーディエンス | 新規 vs リピーター、デバイス、地域、ヒートマップ |
| `/attribution` | アトリビューション | First-touch vs Last-touch、頻出パス |
| `/experiments` | A/B テスト | χ² 検定、勝者ハイライト |
| `/settings` | 設定 | ゴール管理、アラート設定 |

詳細レイアウトは [付録A](#付録a-ダッシュボード画面ガイド) を参照。

---

## アーキテクチャ図

```
              ┌──────────────────────┐
              │  サイト訪問者ブラウザ │
              └──────────┬───────────┘
                         │  ① 計測タグ（Vanilla JS, ~4KB）
                         │     pageview / scroll_depth / click /
                         │     form_* / conversion / session_end
                         ▼
              ┌──────────────────────┐
              │ Cloudflare Worker    │  ② 収集 + 集計
              │  /collect (POST)     │     - チャネル分類
              │  /api/* (GET 集計)   │     - UA / IP ハッシュ付与
              └──────────┬───────────┘     - props のバリデーション
                         │
                         │  ③ 永続化
                         ▼
              ┌──────────────────────┐
              │ Cloudflare D1        │  events / sessions /
              │  (SQLite)            │  goals / experiments /
              │                      │  channel_rules / alert_settings
              └──────────┬───────────┘
                         │
                         │  ④ 集計・読み出し
                         ▼
              ┌──────────────────────┐
              │ Next.js 14 Dashboard │  ⑤ マーケプロ向け UI
              │  (Vercel)            │     - 今週のハイライト
              │  Tailwind / shadcn   │     - チャネル / LP / CV ファネル
              │  Recharts            │     - 自動インサイト・アラート
              └──────────────────────┘
                         │
                         │  ⑥ 朝 9:00 JST
                         ▼
              ┌──────────────────────┐
              │ Slack (Incoming WHk) │  Block Kit ダイジェスト
              └──────────────────────┘
```

ジョブ実行：

```
*/30 * * * *  → Worker scheduled() → sessions テーブルへの集約
0    0 * * *  → Worker scheduled() → 朝の Slack ダイジェスト送信
```

---

## 技術スタック

| レイヤ | 技術 |
|--------|------|
| 計測タグ | Vanilla JavaScript（外部依存なし、〜4KB minified） |
| エンドポイント | Cloudflare Workers (TypeScript, Hono) |
| データベース | Cloudflare D1 (SQLite) |
| ダッシュボード | Next.js 14 (App Router) + TypeScript + Tailwind CSS + Recharts + shadcn/ui |
| 通知 | Slack Incoming Webhook |
| デプロイ | Worker → Cloudflare、Dashboard → Vercel |
| パッケージマネージャ | pnpm（workspace 構成） |

### ディレクトリ構成

```
conversion-tracker/
├── tracker/              # 計測タグ (Vanilla JS, esbuild バンドル)
│   ├── src/index.ts      # 全機能を内包する単一ファイル
│   ├── build.mjs         # esbuild + サイズ予算チェック
│   └── test.html         # ローカル動作確認用
├── worker/               # Cloudflare Worker (収集 + 集計 API)
│   ├── src/
│   │   ├── index.ts      # Hono ルータ + scheduled()
│   │   ├── db.ts         # D1 クエリ集
│   │   ├── insights.ts   # 自動インサイト生成エンジン
│   │   ├── notify.ts     # Slack Webhook
│   │   ├── cron.ts       # セッション集約 / 朝のダイジェスト
│   │   ├── channel.ts    # チャネル分類ロジック
│   │   └── ...
│   ├── migrations/       # 0001_init.sql / 0002_alerts.sql
│   ├── scripts/          # generate-seed.mjs（ダミーデータ）
│   └── wrangler.toml
├── dashboard/            # Next.js 管理画面
│   ├── src/
│   │   ├── app/          # 9 ページ + /api ルート
│   │   ├── components/   # shadcn + チャート / KPI カード
│   │   ├── lib/          # API クライアント / 整形ユーティリティ
│   │   └── middleware.ts # Basic 認証
│   └── .env.example
├── pnpm-workspace.yaml
└── README.md
```

---

## 2. 必要なもの

| カテゴリ | 必須 | 任意 |
|----------|------|------|
| アカウント | Cloudflare（Workers + D1）、Vercel（ダッシュボードホスティング） | Slack ワークスペース（朝の通知を使う場合） |
| 開発端末 | Node.js 20 LTS 以上、pnpm 9.x 以上、Git | jq（curl 動作確認に便利） |
| Cloudflare CLI | `wrangler` 3.x（リポジトリにロックされた版を `pnpm` 経由で使う） | – |
| ブラウザ | 動作確認用（最近の Chrome / Firefox / Safari） | – |
| Slack 設定 | – | Incoming Webhook URL |

> **Cloudflare D1 と Workers** は無料枠でも動きます。本番運用では有料の Workers Paid プラン推奨（D1 の rows/day 制限が大幅に緩和されます）。

各種準備：

- **Cloudflare**：[https://dash.cloudflare.com/](https://dash.cloudflare.com/) でサインイン → 左メニュー「Workers & Pages」「D1」が表示されることを確認
- **Vercel**：[https://vercel.com/](https://vercel.com/) でサインイン → GitHub と連携しておく
- **Slack**（任意）：「Apps」→「Incoming Webhooks」を有効化して、通知先チャンネルの Webhook URL を取得

---

## 3. 初期セットアップ

### 3-1. リポジトリのクローン

```bash
git clone <YOUR_REPO_URL> conversion-tracker
cd conversion-tracker
```

### 3-2. 依存インストール

```bash
pnpm install
```

ルートの `pnpm-workspace.yaml` で `tracker` / `worker` / `dashboard` が自動でリンクされます。

### 3-3. 環境変数ファイル

3 ワークスペース + ルートに `.env.example` があります。コピーして埋めましょう。

```bash
# ルート（共通設定）
cp .env.example .env

# 計測タグ（ビルド時 define で値が埋め込まれる）
cp tracker/.env.example tracker/.env

# Worker（ローカル開発用シークレット → wrangler dev が自動で読む）
cp worker/.dev.vars.example worker/.dev.vars

# ダッシュボード（Next.js が読む）
cp dashboard/.env.example dashboard/.env.local
```

### 3-4. 環境変数の意味

| ファイル | キー | 役割 |
|----------|-----|------|
| `worker/.dev.vars` | `IP_SALT` | events.ip_hash 生成のソルト（本番は十分長いランダム文字列） |
| `worker/.dev.vars` | `DASHBOARD_TOKEN` | `/api/*` の Bearer トークン |
| `worker/.dev.vars` | `SLACK_WEBHOOK_URL` | Slack 通知用（任意、未設定なら通知 no-op） |
| `worker/wrangler.toml` `[vars]` | `ALLOWED_ORIGINS` | CORS で許可する Origin（カンマ区切り） |
| `worker/wrangler.toml` `[vars]` | `DASHBOARD_BASE_URL` | Slack メッセージ内のダッシュボード URL |
| `dashboard/.env.local` | `NEXT_PUBLIC_API_BASE_URL` | Worker のベース URL |
| `dashboard/.env.local` | `DASHBOARD_API_TOKEN` | Worker と一致させる Bearer トークン（worker 側 `DASHBOARD_TOKEN` と同じ値） |
| `dashboard/.env.local` | `DASHBOARD_USER` / `DASHBOARD_PASS` | Basic 認証（両方空なら認証なし） |
| `tracker/.env` | `TRACKER_ENDPOINT` | ビルド時に埋め込む `data-endpoint` のデフォルト値 |
| `tracker/.env` | `TRACKER_SITE_ID` | サイト識別子（複数サイト共有時） |

> **重要**: `DASHBOARD_TOKEN`（worker）と `DASHBOARD_API_TOKEN`（dashboard）は **同じ値** に設定する必要があります（変数名は別ですが、同一トークン）。

---

## 4. Cloudflare D1 のセットアップ

### 4-1. D1 データベースの作成（リモート）

Cloudflare 上に D1 を作成します。

```bash
cd worker
pnpm wrangler login          # 初回のみ：ブラウザで Cloudflare 認証
pnpm db:create               # = wrangler d1 create conversion_tracker
```

出力例：

```
✅ Successfully created DB 'conversion_tracker' in region APAC

[[d1_databases]]
binding = "DB"
database_name = "conversion_tracker"
database_id = "abcdef12-3456-7890-abcd-ef1234567890"
```

この `database_id` を `worker/wrangler.toml` の `REPLACE_ME_WITH_ACTUAL_D1_DATABASE_ID` 部分に貼り付けてください。

```toml
[[d1_databases]]
binding = "DB"
database_name = "conversion_tracker"
database_id = "abcdef12-3456-7890-abcd-ef1234567890"
migrations_dir = "migrations"
```

### 4-2. マイグレーションの適用

#### ローカル D1（開発用 = `.wrangler/state/v3/d1` に SQLite ファイルが作られる）

```bash
pnpm db:migrate:local        # 0001_init.sql + 0002_alerts.sql を適用
pnpm db:seed                 # 約 14 日分のダミーデータを投入（任意）
pnpm db:console:local        # SELECT COUNT(*) で件数確認
```

#### リモート D1（本番）

```bash
pnpm db:migrate:remote
# 本番では db:seed を流さないこと（ダミーデータが本番に入ってしまう）
```

### 4-3. マイグレーションの再実行

スキーマ変更時はマイグレーションファイルを `worker/migrations/0003_xxx.sql` のように追加し、`pnpm db:migrate:remote` を再度実行します。`CREATE TABLE IF NOT EXISTS` を使っているため再実行は安全です。

ローカルを完全リセットしたいときは：

```bash
pnpm db:reset:local          # .wrangler/state を削除 → migrate → seed
```

---

## 5. Worker のデプロイ

### 5-1. シークレットの登録（本番）

`wrangler secret put <NAME>` を順番に実行します（インタラクティブに値を入力）。

```bash
cd worker

# IP ハッシュ用ソルト（推奨：openssl rand -hex 32）
pnpm wrangler secret put IP_SALT

# /api/* を保護する Bearer トークン（推奨：openssl rand -hex 32）
# ※この値はダッシュボード側の DASHBOARD_API_TOKEN と一致させること
pnpm wrangler secret put DASHBOARD_TOKEN

# Slack 通知（任意）。未設定なら通知のみ no-op
pnpm wrangler secret put SLACK_WEBHOOK_URL
```

ランダム値の作り方：

```bash
openssl rand -hex 32         # ローカルで生成してコピペ
```

### 5-2. wrangler.toml の編集

```toml
[vars]
# 本番のダッシュボードとサイトの Origin をカンマ区切りで（CORS チェック）
ALLOWED_ORIGINS = "https://dashboard.example.com,https://www.example.com"

# Slack メッセージ内のリンク先になるダッシュボード URL
DASHBOARD_BASE_URL = "https://dashboard.example.com"

[[d1_databases]]
binding = "DB"
database_name = "conversion_tracker"
database_id = "<step 4-1 で取得した値>"
migrations_dir = "migrations"

[triggers]
crons = ["*/30 * * * *", "0 0 * * *"]
```

### 5-3. デプロイ

```bash
pnpm deploy                  # = wrangler deploy
```

成功すると `https://conversion-tracker-worker.<your-account>.workers.dev` のような URL が払い出されます。後で **計測タグ** と **ダッシュボード** から参照する Worker URL です。控えておきましょう。

### 5-4. 動作確認

```bash
WORKER_URL="https://conversion-tracker-worker.<your-account>.workers.dev"
TOKEN="<step 5-1 で登録した DASHBOARD_TOKEN>"

# ヘルスチェック
curl -s "$WORKER_URL/health"

# サマリー API（401 が返らなければ OK）
curl -s -H "Authorization: Bearer $TOKEN" "$WORKER_URL/api/summary" | head -c 500
```

### 5-5. カスタムドメイン（任意）

`*.workers.dev` でも動きますが、本番では独自ドメインを推奨します。

1. Cloudflare ダッシュボード → Workers & Pages → 該当 Worker → Triggers → Custom Domain
2. `tracker.example.com` などを追加
3. `wrangler.toml` の `ALLOWED_ORIGINS` と `DASHBOARD_BASE_URL` も同ドメインに合わせて更新 → `pnpm deploy`

### 5-6. Cron Trigger の確認

`wrangler.toml` で 2 種類の cron が登録されています：

| パターン | 用途 |
|----------|------|
| `*/30 * * * *` | セッション集約（30 分毎） |
| `0 0 * * *` | UTC 0:00 = JST 9:00、Slack ダイジェスト送信 |

Cloudflare ダッシュボードの「Workers & Pages → 該当 Worker → Triggers → Cron Triggers」で実行履歴を確認できます。

---

## 6. 計測タグの配信

### 6-1. ビルド

```bash
cd tracker
pnpm build           # dist/tracker.min.js を生成（4KB minified の予算を超えると失敗）
```

ビルド成果物：

- `tracker/dist/tracker.js`（デバッグ用、未圧縮）
- `tracker/dist/tracker.min.js`（本番用、minified）

### 6-2. 配信方法（3 つから選択）

#### 方法 A: Cloudflare Pages（推奨）

`tracker/dist/` を Cloudflare Pages にデプロイします。

```bash
cd tracker
pnpm wrangler pages deploy dist --project-name=conversion-tracker-cdn
```

→ `https://conversion-tracker-cdn.pages.dev/tracker.min.js` で配信される。

#### 方法 B: Cloudflare R2

R2 バケットを作って公開アクセスを有効化、`tracker.min.js` をアップロード。CDN として利用。

#### 方法 C: 自前 CDN / S3 + CloudFront

長期キャッシュ（`Cache-Control: public, max-age=86400, immutable`）を設定して配信。

### 6-3. サイトへの埋め込み

計測したい全ページの `<head>` か `</body>` 直前に以下を貼り付けます。

```html
<!-- 最小構成 -->
<script
  src="https://your-cdn.example.com/tracker.min.js"
  data-endpoint="https://tracker.example.com/collect"
  data-site="main-site"
  async></script>
```

| 属性 | 必須 | デフォルト | 役割 |
|------|------|-----------|------|
| `data-endpoint` | ○ | – | Worker の `/collect` の URL |
| `data-site` | ○ | – | サイト識別子（複数サイト共有時に分別） |
| `data-auto-pageview` | – | `true` | `false` で自動 pageview を停止 |
| `data-auto-scroll` | – | `true` | `false` でスクロール深度を停止 |
| `data-auto-form` | – | `true` | `false` でフォーム関連イベントを停止 |
| `data-debug` | – | `false` | `true` で `console.log` 出力 |

### 6-4. 要素のマーキング（クリック計測）

`data-track="click"` 属性を付けるだけで、クリックを自動計測します。

```html
<a href="/signup" data-track="click" data-track-label="header_cta">無料登録</a>
<button data-track="click" data-track-label="hero_cta">資料DL</button>
```

| 属性 | 役割 |
|------|------|
| `data-track="click"` | クリックイベントの計測対象に |
| `data-track-label="..."` | 集計時の識別ラベル（任意） |

### 6-5. 手動 API（カスタムイベント / コンバージョン）

```js
// 任意のカスタムイベント
window.track('demo_clicked', { source: 'sidebar' });

// CV シンタックスシュガー（event=conversion で送信、props.type/value がセット）
window.trackConversion('purchase', 1980, { plan: 'starter' });
window.trackConversion('contact');             // 値なしも可

// 識別済みユーザーの紐付け（以降の全イベントの props.user_id にセット）
window.identify('user-42', { plan: 'pro' });
```

### 6-6. プライバシー

- `navigator.doNotTrack === '1'` のブラウザでは計測を完全停止します
- IP は Worker 側で `IP_SALT` と SHA-256 ハッシュ化して保存（生 IP は保持しない）
- Cookie は一切使わず、`localStorage` の `visitor_id` だけ（オプトアウトもブラウザ側で完結）
- `fetch` には `credentials: 'omit'` を指定して Cookie を送信しない

---

## 7. ダッシュボードのデプロイ

### 7-1. Vercel との連携

1. [Vercel](https://vercel.com/) → 「Add New Project」 → GitHub リポジトリを選択
2. **Root Directory** を `dashboard` に設定（モノレポなのでここが重要）
3. **Build Command**: `pnpm build`、**Install Command**: `pnpm install`、**Output Directory**: `.next`（デフォルト）

### 7-2. 環境変数の登録（Vercel ダッシュボード → Settings → Environment Variables）

| キー | 値 | スコープ |
|------|-----|---------|
| `NEXT_PUBLIC_API_BASE_URL` | Worker の URL（例: `https://tracker.example.com`） | Production / Preview / Development |
| `DASHBOARD_API_TOKEN` | Worker の `DASHBOARD_TOKEN` と同じ値 | Production / Preview |
| `DASHBOARD_USER` | Basic 認証ユーザー（例: `marketing`） | Production / Preview |
| `DASHBOARD_PASS` | Basic 認証パスワード | Production / Preview |

> **`DASHBOARD_API_TOKEN` は server-side のみで使われる**（`NEXT_PUBLIC_` プレフィックス無しなので、ブラウザに露出しません）。

### 7-3. デプロイ

GitHub に push すれば Vercel が自動でビルド & デプロイします。
ローカルからもデプロイ可：

```bash
cd dashboard
npx vercel --prod
```

### 7-4. Basic 認証の挙動

`dashboard/src/middleware.ts` で実装。

- `DASHBOARD_USER` と `DASHBOARD_PASS` が **両方とも設定されている** とき、すべてのリクエストに Basic 認証が必要
- どちらかが空文字 / 未設定なら **認証スキップ**
- 認証はブラウザ標準の Basic 認証ダイアログ（cookie レス）

> 社内利用前提なので Basic 認証で十分。SSO が必要なら `middleware.ts` を NextAuth など別 IdP に差し替え。

### 7-5. 動作確認

```
https://your-dashboard.vercel.app
```

を開き、Basic 認証通過後にトップ画面（`/`）の KPI カードや「今週のハイライト」が描画されれば成功。空欄ばかりの場合は **Worker URL / トークン**を再確認してください。

---

## 8. 初期設定

ダッシュボードが起動したら、最初に行う 4 つのセットアップです。

### 8-1. ゴールの登録

`/settings` → 「ゴール管理」タブ → 「新規ゴール」ボタン

例：

| 項目 | 値（例: 資料請求） |
|------|-------------------|
| name | `資料請求` |
| event_name | `conversion` |
| props_filter | `{"type":"contact"}` |
| value_field | （空でも可） |
| target_per_period | `100`（月次目標） |

ゴールを登録すると以下が自動連動します：

- ダッシュボード TOP の「ゴール進捗」バー
- インサイトの `goal_underpace`（月末予測が目標 80% 未満で警告）
- `/api/summary` の `goal_progress` フィールド

API 直接登録：

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"資料請求","event_name":"conversion","props_filter":{"type":"contact"},"target_per_period":100}' \
  "$WORKER_URL/api/goals"
```

### 8-2. チャネル分類ルールの確認

初期マイグレーションで以下のデフォルトルールが入っています（`worker/migrations/0001_init.sql`）：

| 優先度 | rule_type | match | channel |
|--------|-----------|-------|---------|
| 10 | `utm_medium_in` | `cpc,paid,ppc,cpm` | paid |
| 20 | `utm_medium_equals` | `email` | email |
| 30 | `utm_medium_equals` | `social` | social |
| 40 | `utm_source_in` | `google,yahoo,bing,duckduckgo` | organic |
| 50–54 | `referrer_domain_contains` | `google./yahoo./bing./duckduckgo./baidu.` | organic |
| 60 | `referrer_domain_in` | `facebook.com,twitter.com,...` | social |
| 70 | `referrer_self` | – | internal |
| 80 | `referrer_empty` | – | direct |

自社の特殊な流入を分類したい場合は、SQL で追加：

```sql
INSERT INTO channel_rules (priority, rule_type, match_value, channel, is_active)
VALUES (45, 'referrer_domain_contains', 'note.com', 'note', 1);
```

```bash
pnpm wrangler d1 execute conversion_tracker --remote \
  --command "INSERT INTO channel_rules ..."
```

> GUI での編集は次フェーズで予定。現状は SQL 直編集です。

### 8-3. 月次目標の設定

`/` トップ画面のゴール進捗バーには、`goals.target_per_period` の値が使われます。8-1 で設定した値が表示されているはずです。

### 8-4. Slack 通知のセットアップ

#### 1. Slack で Incoming Webhook を作成

1. Slack ワークスペースの管理画面 → 「Apps」→「Incoming Webhooks」をインストール
2. 通知先チャンネル（例: `#marketing-alerts`）を選択
3. 払い出された Webhook URL（`https://hooks.slack.com/services/T000/B000/XXXX`）をコピー

#### 2. Worker にシークレット登録

```bash
cd worker
pnpm wrangler secret put SLACK_WEBHOOK_URL
# 入力プロンプトに上の URL を貼り付け
```

#### 3. テスト送信

ダッシュボードの `/settings/alerts` → 「シンプルテスト送信」ボタン。

または curl で：

```bash
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"kind":"simple"}' \
  "$WORKER_URL/api/alerts/test"
```

→ Slack に「Conversion Tracker テスト通知」が届けば成功。

#### 4. アラート種別の調整

`/settings/alerts` で 10 種別の「Slack 通知 ON/OFF」と「閾値」を編集できます。

例：「+30%」を「+20%」に変更するには `channel_surge` の主閾値欄を `20` に上書き → 「変更を保存」。

#### 5. 朝のダイジェスト

毎朝 9:00 JST（UTC 0:00）に Cron が走り、過去 24 時間のインサイトのうち `notify_slack=1` のものを Slack に送ります。

`/settings/alerts` の「朝ダイジェスト送信」ボタンでいつでも手動実行できます（実装は同じパス `runMorningAlert`）。

---

## 9. 運用シナリオ

### 9-1. 朝、ダッシュボードを開いてやること（5 分）

```
[1] Slack で前夜の朝ダイジェストを確認  (1 分)
       ┗ critical / warning は即対応 or 担当者にメンション

[2] /  トップを開いて「今週のハイライト」を 6 枚見る  (1 分)
       ┗ 急激に変動したチャネルは /channels で深掘り

[3] KPI サマリーで PV / Sessions / CVR の前期比を確認  (1 分)
       ┗ 信号が赤の指標があれば該当画面に飛ぶ

[4] ゴール進捗バーで「月末予測 vs 目標」を確認  (30 秒)
       ┗ ペース不足なら原因分析に着手

[5] /lpo で問題 LP の上位 3 件をチェック  (90 秒)
       ┗ 改善優先順位リストに加える
```

### 9-2. 週次レポートを社内共有する流れ

```
月曜 09:30
[1] 期間フィルタを「先週 (Mon-Sun)」 + 比較「前期」に
[2] / と /channels と /lpo のスクリーンショットを撮る
[3] 「今週のハイライト」一覧を /insights で出して、severity=critical/warning でフィルタ
[4] Notion / Slack に貼って "今週の重要トピック" として送信
```

ダッシュボードの URL は `?from=YYYY-MM-DD&to=YYYY-MM-DD&compare=prev_period` のようにクエリで期間を固定できるので、スクショの代わりに URL を共有しても良い。

### 9-3. LPO 施策の効果検証

```
[1] 改善前: /lpo で対象 LP の CVR / Bounce / 平均比 を控える
[2] 施策実施: 新 LP を本番にデプロイ
[3] 1 週間後: 同 LP を /lpo で見て、CVR が上がっているかを確認
[4] A/B でやる場合: /experiments で variant_key の差分を χ² 検定
[5] 朝のダイジェストの cvr_anomaly が来ないか毎朝確認
```

### 9-4. キャンペーン開始時の UTM 設計

| キー | 入れる値の例 |
|------|--------------|
| `utm_source` | プラットフォーム名（`google`, `meta`, `yahoo`, `note`, `mailmagazine`） |
| `utm_medium` | 媒体タイプ（`cpc`, `email`, `social`, `affiliate`） |
| `utm_campaign` | キャンペーン名（`spring_2026`, `q2_launch`） |
| `utm_content` | クリエイティブ識別子（`banner_a`, `text_b`） |
| `utm_term` | キーワード（広告 SEM 用） |

設計のコツ：

- `utm_medium` は **チャネル分類ルールの優先度 10–30 番台** に対応するので、`paid` / `email` / `social` のいずれかに揃える
- `utm_campaign` は `/channels` の「UTM キャンペーン分析」で集計対象になる
- 短縮 URL（Bitly 等）でも UTM はそのまま付与しておく（短縮先で消えないように）

UTM が乗ったランディング後、`/channels` の **UTM タブ** で `utm_campaign` 別パフォーマンスを比較して、効いているクリエイティブを判定。

---

## 10. トラブルシューティング

### 10-1. CORS エラー（計測タグから `/collect` 呼び出し失敗）

ブラウザコンソールに `CORS policy: No 'Access-Control-Allow-Origin' header` のようなエラー。

| 原因 | 対処 |
|------|------|
| `wrangler.toml` の `ALLOWED_ORIGINS` にサイトの Origin が無い | カンマ区切りで追加 → `pnpm deploy` |
| プロトコル違い（`http` vs `https`） | `https://www.example.com` のように完全一致で書く |
| ポート違い（ローカル `3000` vs `3001`） | `ALLOWED_ORIGINS` に該当 Origin を追加 |
| カスタムドメインに `tracker.example.com` を割り当てたが `ALLOWED_ORIGINS` 未更新 | 反映 → `pnpm deploy` |

確認方法：

```bash
curl -i -X OPTIONS "$WORKER_URL/collect" \
  -H "Origin: https://www.example.com" \
  -H "Access-Control-Request-Method: POST"
# → 200 + Access-Control-Allow-Origin が返ればOK
```

### 10-2. D1 書き込みエラー（`/collect` が 5xx を返す）

| 原因 | 対処 |
|------|------|
| `wrangler.toml` の `database_id` が空 / `REPLACE_ME` | `pnpm db:create` の出力を貼り付ける |
| マイグレーション未適用 | `pnpm db:migrate:remote` |
| D1 クォータ超過（無料枠の `rows written / day`） | Workers Paid プラン or 一旦データ削減 |
| schema 変更後の不整合 | `pnpm db:migrate:remote` で最新マイグレーションまで進める |

確認方法：

```bash
pnpm wrangler d1 execute conversion_tracker --remote \
  --command "SELECT COUNT(*) AS events FROM events;"
```

### 10-3. ダッシュボード認証ループ（Basic 認証ダイアログが何度も出る）

| 原因 | 対処 |
|------|------|
| 入力したパスワードが Vercel 環境変数と不一致 | Vercel ダッシュボードの `DASHBOARD_PASS` を再設定 |
| `DASHBOARD_USER` と `DASHBOARD_PASS` の片方だけ設定 | 両方とも空文字にするか両方とも設定する |
| ブラウザに古い認証情報がキャッシュ | シークレットウィンドウで開く / `Ctrl+Shift+Del` でクリア |
| 環境変数を更新したが再デプロイしていない | Vercel で「Redeploy」 |

### 10-4. イベントが計測されない

ステップ別の切り分け：

1. **ブラウザで DNT が ON ではないか**：DevTools の Network タブで `/collect` 呼び出しが出ているか確認。出ていなければ DNT が ON or アドブロッカー。
2. **タグが `<script>` で読み込めているか**：Network タブで `tracker.min.js` が 200 で取得されているか
3. **`data-debug="true"`** を付けて再読み込み → コンソールにログが出るか確認
4. **Network タブで `/collect` のステータス** を確認：
    - `200` → 成功（D1 で events テーブルを SELECT で確認）
    - `403` → Origin が `ALLOWED_ORIGINS` に無い
    - `5xx` → Worker のログ確認: `pnpm wrangler tail`
5. **D1 でクエリ**：

    ```bash
    pnpm wrangler d1 execute conversion_tracker --remote \
      --command "SELECT event, COUNT(*) FROM events WHERE ts > strftime('%s','now')*1000 - 600000 GROUP BY event;"
    ```

### 10-5. Slack 通知が来ない

| 原因 | 確認 / 対処 |
|------|-------------|
| `SLACK_WEBHOOK_URL` 未登録 | `/api/alerts/test` のレスポンスが `"reason":"SLACK_WEBHOOK_URL not set"` になる → `pnpm wrangler secret put SLACK_WEBHOOK_URL` |
| Webhook URL が無効 | テスト送信のレスポンスが `"slack 404"` 等。Slack 側の Webhook を再発行 |
| 該当時間帯のインサイトが 0 件 | `/api/insights?from=...&to=...` で件数を確認。データ自体が無ければ通知なし |
| すべての種別が `notify_slack=0` | `/settings/alerts` で必要な種別の Slack トグルを ON にする |
| Cron の実行ログ | Cloudflare Dash → Worker → Triggers → Cron で実行履歴を確認 |
| 即時テストしたい | `/settings/alerts` の「朝ダイジェスト送信」ボタン |

### 10-6. ダッシュボードが空っぽ（KPI が 0 のまま）

| 原因 | 対処 |
|------|------|
| Worker URL を間違えている | Vercel `NEXT_PUBLIC_API_BASE_URL` を確認 |
| Bearer トークンが不一致 | Vercel `DASHBOARD_API_TOKEN` を Worker `DASHBOARD_TOKEN` と一致させる |
| 期間内にデータが無い（リリース直後で当然） | 期間フィルタを「Last 28 days」などに広げる |
| Server Component のキャッシュ | 60 秒キャッシュ。`?from=...` を変えてリロード or Vercel で再デプロイ |

---

## 11. データバックアップ

### 11-1. D1 のエクスポート

D1 全体を SQL ファイルに書き出す：

```bash
cd worker

# 本番（リモート）
pnpm wrangler d1 export conversion_tracker --remote --output=backup-$(date +%Y%m%d).sql

# ローカル
pnpm wrangler d1 export conversion_tracker --local  --output=backup-local-$(date +%Y%m%d).sql
```

CSV で個別テーブルだけ書き出したい場合：

```bash
pnpm wrangler d1 execute conversion_tracker --remote \
  --command "SELECT * FROM events WHERE ts > strftime('%s','now')*1000 - 86400000;" \
  --json > events_last_24h.json
```

### 11-2. リストア

```bash
pnpm wrangler d1 execute conversion_tracker --remote --file=backup-20260520.sql
```

> リストア前に `DROP TABLE` 等が必要な場合は手動でクエリを書く。

### 11-3. 推奨される保持期間ポリシー

GDPR / 個人情報保護法対応も視野に入れた目安：

| データ | 推奨保持期間 | 理由 |
|--------|--------------|------|
| `events`（生イベント） | 90 日 | 90 日経過後は集計済み `sessions` から復元できないため、SEO/LPO 月次推移をカバーする最低期間 |
| `sessions`（集約済み） | 24 ヶ月 | 前年比の比較を最低 1 年 + 余裕分 |
| `goals`, `experiments`, `channel_rules`, `alert_settings` | 永続 | 設定データ。手動で不要なら DELETE |

`events` テーブルの古いデータを削除する例（保持期間 90 日）：

```sql
DELETE FROM events
WHERE ts < strftime('%s','now') * 1000 - 90 * 86400 * 1000;
```

定期実行したい場合は `worker/src/cron.ts` に dispatch を増やすか、Cloudflare Triggers で月次の cron を別途設定。

### 11-4. 個人情報の扱い

- IP は **保存していません**（`IP_SALT` でハッシュ化した `ip_hash` のみ）
- Cookie は **使っていません**（`localStorage` の `visitor_id` のみ）
- ユーザー識別子（`identify()` で渡したもの）は `events.props.user_id` に保存されます。GDPR の「忘れられる権利」要求があった場合：

    ```sql
    DELETE FROM events
    WHERE json_extract(props, '$.user_id') = '<user_id>';
    ```

---

## 12. 機能拡張ガイド

### 12-1. 新しいカスタムイベントの追加

サイト側で `window.track(name, props)` を叩くだけで、Worker は任意の `event` 名を受け入れます（スキーマ変更不要）。

```js
window.track('video_played', { video_id: 'intro', duration_sec: 12 });
```

ダッシュボードに **新しい集計ビュー**を出したい場合：

1. `worker/src/db.ts` に集計用のクエリ関数を追加（既存の `getPageBreakdown` などを参考に）
2. `worker/src/index.ts` の `/api/...` ルートを 1 個追加
3. `dashboard/src/lib/types.ts` に response 型を、`api.ts` に fetch 関数を追加
4. `dashboard/src/app/<page>/page.tsx` を新規作成

### 12-2. 新しいレポート画面の追加

```
dashboard/src/app/<your-route>/page.tsx
```

を作るだけで Next.js の App Router が認識します。`PageHeader`、`KpiCard`、`DataTable`、`TimeseriesChart` などの既存コンポーネントを使い回せます。

サイドバーに表示するなら `dashboard/src/components/layout/Sidebar.tsx` の `NAV` 配列に追加。

### 12-3. 新しいインサイトロジックの追加

`worker/src/insights.ts` に追加します。

```ts
// 1. ルールキーを DEFAULT_SETTINGS に登録
const DEFAULT_SETTINGS = {
  ...,
  my_rule: { rule_key: 'my_rule', enabled: 1, notify_slack: 0, threshold: 10, threshold2: null, updated_at: '' },
};

// 2. buildInsights() の中で settings.my_rule を読んでカードを push
if (settings.my_rule.enabled) {
  // 集計クエリを呼び、条件を満たしたら下記の形で push
  cards.push({
    id: `my_rule:${someKey}`,
    rule_key: 'my_rule',
    severity: 'warning',
    category: 'content',
    title: '...',
    description: '...',
    metric_before: 100,
    metric_after: 80,
    change_pct: -20,
    link: '/content',
  });
}
```

3. `worker/migrations/0003_my_rule.sql` で `INSERT OR IGNORE INTO alert_settings (...)` を追加（既存環境でも有効化される）

4. `dashboard/src/app/settings/alerts/AlertSettingsEditor.tsx` の `RULES` 配列に表示メタを追加

### 12-4. よくある追加要望のレシピ（参考）

実装を依頼したい場合の **設計メモ**。実装はまだしていません。

#### A. 広告費の手動アップロード → ROAS 算出

- `worker/migrations/0003_ad_spend.sql`：`ad_spend(date, channel, campaign, source, spend, currency)`
- `POST /api/ad-spend/upload`：CSV を multipart で受け取り、`Date,Channel,Campaign,Source,Spend` カラムを D1 に upsert
- `GET /api/channels` の SELECT に `LEFT JOIN ad_spend ... GROUP BY` を追加し `spend` / `revenue` / `roas` を返す
- `dashboard/src/app/channels/page.tsx` に `Spend` `Revenue` `ROAS` 列を追加

#### B. 週次サマリーをメール配信

- `RESEND_API_KEY` を `wrangler secret put`
- `wrangler.toml` に `0 0 * * 1` cron（毎週月曜 UTC 0:00 = JST 9:00）追加
- `worker/src/cron.ts` に `runWeeklyEmail(env)` 実装。`buildInsights()` + `getSummary()` を呼んで HTML テンプレを Resend で POST
- 受信者リストは別途 `email_recipients` テーブル or env

#### C. コホート分析

- `dashboard/src/app/audience/cohort/page.tsx` 追加
- Worker 側 `GET /api/audience/cohort?weeks=12`：`visitor_id` 別の初訪問週 + その後の各週の re-visit / converted を集計
- セルクリックでフィルタを反映

#### D. Search Console 連携

- OAuth or Service Account（後者推奨、Cloudflare Workers から呼びやすい）
- `worker/src/gsc.ts`：定期 cron で GSC API を叩いて `gsc_queries(date, page, query, clicks, impressions, ctr, position)` に保存
- `/content/queries` で `events.path = gsc_queries.page` で JOIN し、`CV / CTR / 検索順位` を一画面に

#### E. リアルタイムビュー

- `dashboard/src/app/realtime/page.tsx`（クライアント component、10 秒ポーリング）
- Worker 側 `GET /api/realtime/active`：直近 5 分の events を集計（`SELECT path, COUNT(DISTINCT session_id) ...`）
- `revalidate: 0`、`fetch(..., { cache: 'no-store' })`

---

## 付録A. ダッシュボード画面ガイド

> 全画面共通でグローバルフィルタ（期間・比較・チャネル・デバイス）が上部に固定されています。
> シグナル色：emerald（改善 +5% 以上）/ amber（横ばい ±5%）/ rose（悪化 -5% 以下）

### 共通レイアウト

```
┌──────────┬─────────────────────────────────────────────────────────────────┐
│ Sidebar  │ Period | Compare | Device | Channels(N)                          │
│          ├─────────────────────────────────────────────────────────────────┤
│  Dash    │  Page Header                                                     │
│  Insight │                                                                  │
│  Channel │  [ Section 1 ]                                                   │
│  Content │                                                                  │
│  LPO     │  [ Section 2 ]                                                   │
│  Aud.    │                                                                  │
│  Attr.   │  [ Section 3 ]                                                   │
│  A/B     │                                                                  │
│  Setting │                                                                  │
└──────────┴─────────────────────────────────────────────────────────────────┘
```

### A-1. ダッシュボード ( `/` )

```
┌───────────────────────────────────────────────────────────────────────┐
│ エグゼクティブダッシュボード                                          │
├───────────────────────────────────────────────────────────────────────┤
│ 今週のハイライト  16件のインサイト  [すべてのインサイトを見る →]       │
│ ┌────────────┬────────────┬────────────┐                              │
│ │ 🚀 急増 ch │ 🔥 CVR異常 │ 🎯 ゴール  │  最大 6 枚                   │
│ └────────────┴────────────┴────────────┘                              │
├───────────────────────────────────────────────────────────────────────┤
│ KPI サマリー (信号バー + スパークライン + 前期比バッジ)                │
│ [PV] [Sessions] [Uniques] [CV] [CVR] [Avg Session]                    │
├───────────────────────────────────────────────────────────────────────┤
│ トレンド: セッション(左軸) / CV(右軸)、前期は破線オーバーレイ          │
├───────────────────────────────────────────────────────────────────────┤
│ チャネル別パフォーマンスマトリクス + チャネル一覧                      │
├───────────────────────────────────────────────────────────────────────┤
│ ゴール進捗  [ 資料請求 78% ▰▰▰▰▰▰▰▰░ 着地予測 145件 / 目標 200 ]      │
└───────────────────────────────────────────────────────────────────────┘
```

### A-2. インサイト ( `/insights` )

```
┌──────────────────────────────────────────────────────────────────────┐
│ 自動インサイト                            [Apr 1 - Apr 28 / prev]    │
│ 16 件のインサイト   [ すべて | 緊急 | 警告 | 改善 | お知らせ ]         │
├──────────────────────────────────────────────────────────────────────┤
│ severity 順にカードグリッドが並ぶ。クリックで関連ページへ            │
└──────────────────────────────────────────────────────────────────────┘
```

### A-3. チャネル分析 ( `/channels` )

KPI カード → チャネル別パフォーマンステーブル → UTM タブ（Campaign / Source / Medium）。

### A-4. コンテンツ分析 ( `/content` )

Indexed URLs / Organic Sessions / PV / CVR の KPI → ランディングページパフォーマンステーブル → 「伸びている Top 10」「落ちている Top 10」。

### A-5. LPO 分析 ( `/lpo` )

モバイル CVR 警告バナー → LP ランキング（平均比カラム）→ ファネル可視化 → スクロール深度ヒストグラム → フォーム分析 → デバイス別 CVR。

### A-6. オーディエンス ( `/audience` )

新規 vs リピート Donut → デバイス内訳 → 地域内訳 → 曜日 × 時間帯ヒートマップ。

### A-7. アトリビューション ( `/attribution` )

First-touch vs Last-touch のチャネル別比較 → 頻出パス（visitor_id ベース）。

### A-8. A/B テスト ( `/experiments` )

Variant 比較テーブル → χ² 検定 → 勝者ハイライトバナー。

### A-9. 設定 ( `/settings` )

「アラート設定」エントリ → ゴール管理 / チャネルルール / ユーザー管理タブ。

---

## 付録B. 自動インサイトとアラート

「データはあるが、毎朝何を見るべきか分からない」を解消するため、Worker 側で自動的にシグナルを抽出し、ダッシュボードと Slack で配信します。

### B-1. インサイトカードのスキーマ

```ts
{
  id: 'channel_surge:organic',
  rule_key: 'channel_surge',
  severity: 'positive' | 'warning' | 'critical' | 'info',
  category: 'channel' | 'content' | 'goal' | 'lpo' | 'audience',
  title: 'organic 流入が前期比 +34%',
  description: 'organic のセッションが 582 → 780 に増加 …',
  metric_before: 582,
  metric_after: 780,
  change_pct: 34,
  link: '/channels',
}
```

### B-2. 検知ロジック一覧

| rule_key | severity | カテゴリ | 検知ロジック | デフォルト閾値 |
|----------|----------|----------|--------------|----------------|
| `channel_surge` | positive | channel | チャネル別セッションが前期比 ≥ +N% | +30% |
| `channel_drop` | warning / critical | channel | チャネル別セッションが前期比 ≤ -N%（-50% 以下で critical） | -30% |
| `hero_page` | positive | content | last-touch 帰属で CV 貢献 Top 3 | （上位 3） |
| `problem_lp` | warning / critical | lpo | PV ≥ M、CVR が全体平均より ≤ -N%（-70% 以下で critical） | -50% / 100 PV |
| `page_growing` | positive | content | PV 前期比 ≥ +N%（PV ≥ M）の Top 3 | +50% / 100 PV |
| `page_falling` | warning / critical | content | PV 前期比 ≤ -N%（前期 PV ≥ M、-50% 以下で critical）の Top 3 | -30% / 100 PV |
| `new_referrer` | info | channel | 前期に存在せず今期に出現した referrer_domain（流入 ≥ N） | 5 セッション |
| `goal_underpace` | warning / critical | goal | 月次ゴールのペース予測 ÷ 目標 < N%（50% 未満で critical） | 80% |
| `mobile_cvr` | warning / critical | audience | モバイル CVR がデスクトップ比 ≤ -N%（-45% 以下で critical） | -30% |
| `cvr_anomaly` | critical | lpo | 昨日（JST）の CVR が直近 7 日平均より ≤ -N% | -30% |

### B-3. インサイトカード表示例

```
┌──────────────────────────────────────────────────────────────┐
│ 今週のハイライト  16件のインサイト (上位 6 件を表示)  [すべて見る →] │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐ │
│ │ 🔥 critical [LPO]│ │ ⚠️ warning [chan]│ │ 🚀 positive [con]│ │
│ │ 昨日 CVR が       │ │ paid 流入が       │ │ /blog/seo-tips   │ │
│ │ 7日平均より -38%  │ │ 前期比 -34%       │ │ が CV に最も貢献 │ │
│ │ 0.42% → 0.26%    │ │ 1,200 → 792      │ │ 12 件            │ │
│ │ 詳しく見る →      │ │ 詳しく見る →      │ │ 詳しく見る →      │ │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘ │
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐ │
│ │ ⚠️ warning [LPO] │ │ 💡 info [chan]   │ │ 🚀 positive [chan]│ │
│ │ /lp/product-a の │ │ 新規 referrer:    │ │ organic 流入が    │ │
│ │ CVR が平均より-52│ │ note.com         │ │ 前期比 +34%       │ │
│ │ 1.4% → 0.7%      │ │ 12 セッション     │ │ 582 → 780        │ │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### B-4. Slack 通知（朝のダイジェスト）

毎朝 9:00 JST（UTC 0:00）に Cron が実行：

1. 直近 24 時間のインサイトを `buildInsights()` で生成
2. `alert_settings.notify_slack = 1` のものだけ抽出
3. severity 優先順（`critical → warning → positive → info`）で最大 10 件選出
4. Block Kit 形式で `SLACK_WEBHOOK_URL` に POST。各カードはダッシュボードへの URL リンク付き

CVR 異常検知（`cvr_anomaly`）も同パイプラインで毎朝チェックされます。

### B-5. アラート関連の Worker API

| メソッド | パス | 説明 |
|----------|------|------|
| GET  | `/api/insights?from=&to=&limit=&severity=` | インサイト一覧（`limit=0` で全件） |
| GET  | `/api/alerts/settings` | 種別ごとのアラート設定一覧 |
| PUT  | `/api/alerts/settings` | 設定の一括更新 |
| POST | `/api/alerts/test` | Slack テスト送信（`{kind:'simple'}` or `{kind:'digest'}`） |

すべて `Authorization: Bearer <DASHBOARD_TOKEN>` 必須。

---

## 付録C. ローカル開発

### C-1. ローカル起動

```bash
# 別タブ 1: Worker
cd worker && pnpm dev          # http://localhost:8787

# 別タブ 2: ダッシュボード
cd dashboard && pnpm dev       # http://localhost:3000

# 別タブ 3: 計測タグの動作確認用 HTML
cd tracker && pnpm build && pnpm serve   # http://localhost:5173/test.html
```

### C-2. ダミーデータ

```bash
cd worker
pnpm db:migrate:local
pnpm db:seed                   # 約 14 日分、セッション 370 / イベント 2,800
```

### C-3. 主要 API の curl テスト

```bash
TOKEN="local-dev-token"
BASE="http://localhost:8787"
H="Authorization: Bearer ${TOKEN}"

# --- ヘルス ---
curl -s "${BASE}/health"

# --- 計測タグからのイベント送信（Origin 必須）---
curl -s -X POST "${BASE}/collect" \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:3000" \
  -d '{
    "event": "pageview",
    "session_id": "sess_curl_001",
    "visitor_id": "vst_curl_001",
    "is_new_visitor": true,
    "url": "https://example.com/pricing",
    "referrer": "https://www.google.com/search?q=foo",
    "utm_source": "google", "utm_medium": "cpc", "utm_campaign": "spring",
    "screen_width": 1440, "screen_height": 900
  }'

# --- 集計 API ---
curl -s -H "$H" "${BASE}/api/summary?compare=prev_period" | jq .
curl -s -H "$H" "${BASE}/api/channels?compare=prev_period" | jq .
curl -s -H "$H" "${BASE}/api/channels/matrix" | jq .
curl -s -H "$H" "${BASE}/api/utm?groupby=campaign" | jq .
curl -s -H "$H" "${BASE}/api/pages?sortby=cvr" | jq .
curl -s -H "$H" "${BASE}/api/pages/trends?metric=pv" | jq .
curl -s -H "$H" "${BASE}/api/landing-pages?channel=organic" | jq .
curl -s -H "$H" "${BASE}/api/funnel?steps=/,/pricing,/contact" | jq .
curl -s -H "$H" "${BASE}/api/scroll?path=/blog/seo-guide" | jq .
curl -s -H "$H" "${BASE}/api/form?form_id=main_contact" | jq .
curl -s -H "$H" "${BASE}/api/audience/devices" | jq .
curl -s -H "$H" "${BASE}/api/audience/geo" | jq .
curl -s -H "$H" "${BASE}/api/audience/new-vs-returning" | jq .
curl -s -H "$H" "${BASE}/api/audience/heatmap" | jq .
curl -s -H "$H" "${BASE}/api/attribution/first-vs-last" | jq .
curl -s -H "$H" "${BASE}/api/attribution/paths?limit=10" | jq .
curl -s -H "$H" "${BASE}/api/experiments/1/results" | jq .
curl -s -H "$H" "${BASE}/api/insights" | jq .

# --- アラート設定 ---
curl -s -H "$H" "${BASE}/api/alerts/settings" | jq .
curl -s -X PUT -H "$H" -H "Content-Type: application/json" \
  -d '{"rows":[{"rule_key":"channel_surge","enabled":true,"notify_slack":true,"threshold":20}]}' \
  "${BASE}/api/alerts/settings" | jq .
curl -s -X POST -H "$H" -H "Content-Type: application/json" \
  -d '{"kind":"simple"}' \
  "${BASE}/api/alerts/test" | jq .

# --- ゴール CRUD ---
curl -s -H "$H" "${BASE}/api/goals" | jq .
curl -s -X POST -H "$H" -H "Content-Type: application/json" \
  -d '{"name":"無料トライアル","event_name":"conversion","props_filter":{"type":"trial"},"target_per_period":50}' \
  "${BASE}/api/goals" | jq .
```

### C-4. tracker 単体テスト

`tracker/test.html` をブラウザで開き、各ボタンをクリック。`pnpm dev` の Worker タブで `/collect` への POST を確認。`data-debug="true"` 時は `console.log` も出ます。

### C-5. 型チェック / lint

```bash
pnpm typecheck                 # 全ワークスペース
pnpm lint                      # 全ワークスペース
pnpm build                     # 全ワークスペース（tracker / worker / dashboard）
```

---

## 実装フェーズ

| フェーズ | 内容 | ステータス |
|---------|------|-----------|
| 1 | モノレポ初期化 | 完了 |
| 2 | Worker + D1 セットアップ（拡張データモデル対応） | 完了 |
| 3 | 計測タグの実装（基本イベント + スクロール深度 + フォーム + クリック） | 完了 |
| 4 | ダッシュボード実装（8 ページ + 自動インサイト + Basic 認証） | 完了 |
| 5 | 自動インサイト + Slack アラート + アラート設定 UI | 完了 |
| 6 | デプロイ手順書 | 完了 |

---

## ライセンス

未定（社内利用前提）。
