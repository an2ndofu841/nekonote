-- =============================================================================
-- Conversion Tracker - Initial Schema
-- =============================================================================
-- 全テーブル / インデックス / デフォルト channel_rules を構築します。
-- D1 (SQLite) 用。
-- =============================================================================

-- -----------------------------------------------------------------------------
-- events: 生イベントログ
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  event           TEXT NOT NULL,
  session_id      TEXT NOT NULL,
  visitor_id      TEXT NOT NULL,
  is_new_visitor  INTEGER NOT NULL DEFAULT 0,
  url             TEXT,
  path            TEXT,
  title           TEXT,
  referrer        TEXT,
  referrer_domain TEXT,
  channel         TEXT,
  utm_source      TEXT,
  utm_medium      TEXT,
  utm_campaign    TEXT,
  utm_content     TEXT,
  utm_term        TEXT,
  props           TEXT,
  country         TEXT,
  region          TEXT,
  city            TEXT,
  device          TEXT,
  browser         TEXT,
  os              TEXT,
  screen_width    INTEGER,
  screen_height   INTEGER,
  viewport_width  INTEGER,
  viewport_height INTEGER,
  ip_hash         TEXT,
  ua              TEXT,
  ts              INTEGER NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_events_event_ts        ON events(event, ts);
CREATE INDEX IF NOT EXISTS idx_events_ts              ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_session         ON events(session_id);
CREATE INDEX IF NOT EXISTS idx_events_visitor         ON events(visitor_id);
CREATE INDEX IF NOT EXISTS idx_events_path_ts         ON events(path, ts);
CREATE INDEX IF NOT EXISTS idx_events_channel_ts      ON events(channel, ts);
CREATE INDEX IF NOT EXISTS idx_events_referrer_domain ON events(referrer_domain);

-- -----------------------------------------------------------------------------
-- sessions: セッション集約（cron で更新）
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  session_id        TEXT PRIMARY KEY,
  visitor_id        TEXT NOT NULL,
  is_new_visitor    INTEGER NOT NULL DEFAULT 0,
  entry_path        TEXT,
  exit_path         TEXT,
  channel           TEXT,
  utm_source        TEXT,
  utm_medium        TEXT,
  utm_campaign      TEXT,
  referrer_domain   TEXT,
  country           TEXT,
  device            TEXT,
  pageviews         INTEGER NOT NULL DEFAULT 0,
  events_count      INTEGER NOT NULL DEFAULT 0,
  duration_sec      INTEGER NOT NULL DEFAULT 0,
  max_scroll_depth  INTEGER NOT NULL DEFAULT 0,
  converted         INTEGER NOT NULL DEFAULT 0,
  conversion_value  REAL NOT NULL DEFAULT 0,
  started_at        INTEGER NOT NULL,
  ended_at          INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_started_at         ON sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_channel_started    ON sessions(channel, started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_converted_started  ON sessions(converted, started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_visitor            ON sessions(visitor_id);
CREATE INDEX IF NOT EXISTS idx_sessions_entry_path         ON sessions(entry_path);

-- -----------------------------------------------------------------------------
-- goals: コンバージョン定義（プロが画面から登録）
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS goals (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  name               TEXT NOT NULL,
  event_name         TEXT NOT NULL,
  props_filter       TEXT,
  value_field        TEXT,
  target_per_period  INTEGER NOT NULL DEFAULT 0,
  is_active          INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_goals_active ON goals(is_active);

-- -----------------------------------------------------------------------------
-- experiments: A/B テスト管理
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS experiments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  variant_key  TEXT NOT NULL,
  started_at   INTEGER NOT NULL,
  ended_at     INTEGER,
  is_active    INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_experiments_active ON experiments(is_active);

-- -----------------------------------------------------------------------------
-- channel_rules: 流入チャネル分類ルール（プロが画面から調整可能）
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS channel_rules (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  priority    INTEGER NOT NULL,
  rule_type   TEXT NOT NULL,
  match_value TEXT NOT NULL,
  channel     TEXT NOT NULL,
  is_active   INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_channel_rules_active_priority
  ON channel_rules(is_active, priority);

-- -----------------------------------------------------------------------------
-- channel_rules: デフォルトレコード
--   priority が小さいほど優先される
--   rule_type は次を想定:
--     - utm_medium_equals          (utm_medium が完全一致)
--     - utm_medium_in              (CSV のいずれかと一致)
--     - utm_source_equals          (utm_source が完全一致)
--     - utm_source_in              (CSV のいずれかと一致)
--     - referrer_domain_contains   (referrer_domain に部分一致)
--     - referrer_domain_in         (CSV のいずれかと一致)
--     - referrer_empty             (referrer 未指定 / direct)
--     - referrer_self              (リクエスト元自身のドメイン)
-- -----------------------------------------------------------------------------
INSERT INTO channel_rules (priority, rule_type, match_value, channel, is_active) VALUES
  (10,  'utm_medium_in',            'cpc,paid,ppc,cpm',                                                     'paid',     1),
  (20,  'utm_medium_equals',        'email',                                                                'email',    1),
  (30,  'utm_medium_equals',        'social',                                                               'social',   1),
  (40,  'utm_source_in',            'google,yahoo,bing,duckduckgo',                                         'organic',  1),
  (50,  'referrer_domain_contains', 'google.',                                                              'organic',  1),
  (51,  'referrer_domain_contains', 'yahoo.',                                                               'organic',  1),
  (52,  'referrer_domain_contains', 'bing.',                                                                'organic',  1),
  (53,  'referrer_domain_contains', 'duckduckgo.',                                                          'organic',  1),
  (54,  'referrer_domain_contains', 'baidu.',                                                               'organic',  1),
  (60,  'referrer_domain_in',
        'facebook.com,l.facebook.com,lm.facebook.com,m.facebook.com,twitter.com,x.com,t.co,instagram.com,linkedin.com,lnkd.in,youtube.com,youtu.be,tiktok.com,pinterest.com,reddit.com,note.com',
        'social',  1),
  (70,  'referrer_self',            '',                                                                     'internal', 1),
  (80,  'referrer_empty',           '',                                                                     'direct',   1);
