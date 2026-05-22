-- =============================================================================
-- Conversion Tracker - Phase 5: Alert Settings
-- =============================================================================
-- 自動インサイト / Slack アラートの設定をプロが画面から変更するためのテーブル。
-- 1 行 = 1 種別。値を持たない設定は thresholds = NULL。
-- =============================================================================

CREATE TABLE IF NOT EXISTS alert_settings (
  rule_key       TEXT PRIMARY KEY,         -- 'channel_surge' / 'channel_drop' / 'page_growing' /
                                          -- 'page_falling' / 'problem_lp' / 'new_referrer' /
                                          -- 'mobile_cvr' / 'goal_underpace' / 'cvr_anomaly'
  enabled        INTEGER NOT NULL DEFAULT 1, -- ダッシュボードでの表示
  notify_slack   INTEGER NOT NULL DEFAULT 0, -- Slack 通知に乗せるか
  threshold      REAL,                       -- 種別ごとの主閾値 (例: channel_surge=30 → +30%)
  threshold2     REAL,                       -- 副閾値 (problem_lp の最低 PV 等)
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO alert_settings (rule_key, enabled, notify_slack, threshold, threshold2) VALUES
  ('channel_surge',   1, 1, 30,  NULL),  -- セッション +30% 以上
  ('channel_drop',    1, 1, -30, NULL),  -- セッション -30% 以下
  ('page_growing',    1, 0, 50,  100),   -- PV +50% 以上 / 最低 PV 100
  ('page_falling',    1, 1, -30, 100),   -- PV -30% 以下 / 最低 PV 100
  ('problem_lp',      1, 1, -50, 100),   -- 平均 CVR より -50% 以下 / セッション 100 以上
  ('hero_page',       1, 0, NULL, NULL), -- 単純に上位
  ('new_referrer',    1, 0, 5,   NULL),  -- 流入 5 以上
  ('mobile_cvr',      1, 1, -30, NULL),  -- モバイル CVR がデスクトップ比 -30% 以下
  ('goal_underpace',  1, 1, 80,  NULL),  -- ペース予測が目標の 80% 未満
  ('cvr_anomaly',     1, 1, -30, NULL);  -- 前日 CVR が直近 7 日平均より -30% 以下
