/**
 * Cloudflare Worker のバインディング・環境変数
 */
export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  IP_SALT: string;
  DASHBOARD_TOKEN: string;
  /** Slack Incoming Webhook URL (secret)。未設定なら通知は no-op */
  SLACK_WEBHOOK_URL?: string;
  /** ダッシュボード本体の URL。Slack メッセージのリンク先に使う */
  DASHBOARD_BASE_URL?: string;
}

/**
 * 計測タグから POST /collect に送られてくる単一イベント
 *  - 1 リクエストで 1 イベントを受ける（バッチは将来拡張）
 */
export interface IncomingEvent {
  event: string;
  session_id: string;
  visitor_id: string;
  is_new_visitor?: boolean;
  url?: string;
  path?: string;
  title?: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  props?: Record<string, unknown>;
  screen_width?: number;
  screen_height?: number;
  viewport_width?: number;
  viewport_height?: number;
  ts?: number;
}

/**
 * チャネル分類用の入力
 */
export interface ChannelInput {
  utm_source?: string | null;
  utm_medium?: string | null;
  referrer_domain?: string | null;
  request_host?: string | null;
}

/**
 * 集計 API の共通レスポンス
 */
export interface MetricWithCompare {
  current: number;
  previous: number | null;
  change_pct: number | null;
}

/**
 * channel_rules の 1 行
 */
export interface ChannelRule {
  id: number;
  priority: number;
  rule_type: string;
  match_value: string;
  channel: string;
  is_active: number;
}

/**
 * goals の 1 行
 */
export interface Goal {
  id: number;
  name: string;
  event_name: string;
  props_filter: string | null;
  value_field: string | null;
  target_per_period: number;
  is_active: number;
  created_at: string;
}

/**
 * UA パース結果
 */
export interface UaInfo {
  device: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  os: string;
}

/**
 * 期間
 */
export interface Period {
  from: number;
  to: number;
}
