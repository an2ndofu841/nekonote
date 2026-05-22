#!/usr/bin/env node
/**
 * scripts/seed.sql を生成する。
 *
 *   node scripts/generate-seed.mjs > scripts/seed.sql
 *
 * 生成方針:
 *  - 直近 14 日分のセッション・イベントを生成
 *  - チャネル / ページ / デバイス / 国 をバラけさせる
 *  - sessions テーブルへ同期した集計済みデータも投入し、即ダッシュボード確認できるようにする
 *  - 数値や分布は「ダッシュボードで分析しやすい程度の偏り」を持たせる
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv.includes('--stdout');

const DAYS = 14;
const NOW = Date.now();
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// 乱数（再現性のあるシード）
// ---------------------------------------------------------------------------
let _seed = 42;
const rand = () => {
  _seed = (_seed * 1664525 + 1013904223) >>> 0;
  return _seed / 0xffffffff;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const randInt = (lo, hi) => Math.floor(rand() * (hi - lo + 1)) + lo;

// ---------------------------------------------------------------------------
// データ辞書
// ---------------------------------------------------------------------------
const PAGES = [
  { path: '/', title: 'トップ', cv_rate: 0.02, weight: 30 },
  { path: '/pricing', title: '料金プラン', cv_rate: 0.08, weight: 12 },
  { path: '/features', title: '機能紹介', cv_rate: 0.04, weight: 10 },
  { path: '/blog/seo-guide', title: 'SEO ガイド', cv_rate: 0.015, weight: 18 },
  { path: '/blog/lpo-checklist', title: 'LPO チェックリスト', cv_rate: 0.025, weight: 15 },
  { path: '/blog/conversion-tips', title: 'CVR 改善 Tips', cv_rate: 0.02, weight: 12 },
  { path: '/contact', title: 'お問い合わせ', cv_rate: 0.18, weight: 5 },
  { path: '/case-studies', title: '導入事例', cv_rate: 0.05, weight: 6 },
  { path: '/case-studies/acme', title: 'Acme 社事例', cv_rate: 0.07, weight: 4 },
  { path: '/lp/spring-campaign', title: '春のキャンペーン', cv_rate: 0.12, weight: 8 },
];

const CHANNELS = [
  { channel: 'organic',  weight: 35, ref: 'google.com',     utm: null },
  { channel: 'organic',  weight: 5,  ref: 'yahoo.co.jp',    utm: null },
  { channel: 'paid',     weight: 18, ref: '',               utm: { source: 'google', medium: 'cpc', campaign: 'spring_2026' } },
  { channel: 'paid',     weight: 6,  ref: '',               utm: { source: 'yahoo',  medium: 'cpc', campaign: 'brand' } },
  { channel: 'social',   weight: 12, ref: 'x.com',          utm: null },
  { channel: 'social',   weight: 5,  ref: 'facebook.com',   utm: null },
  { channel: 'email',    weight: 5,  ref: '',               utm: { source: 'newsletter', medium: 'email', campaign: 'weekly_2026_05' } },
  { channel: 'referral', weight: 6,  ref: 'note.com',       utm: null },
  { channel: 'direct',   weight: 8,  ref: '',               utm: null },
];

const DEVICES = [
  { device: 'mobile', browser: 'Safari', os: 'iOS', weight: 40 },
  { device: 'mobile', browser: 'Chrome', os: 'Android', weight: 25 },
  { device: 'desktop', browser: 'Chrome', os: 'macOS', weight: 15 },
  { device: 'desktop', browser: 'Chrome', os: 'Windows', weight: 12 },
  { device: 'desktop', browser: 'Edge', os: 'Windows', weight: 5 },
  { device: 'tablet', browser: 'Safari', os: 'iOS', weight: 3 },
];

const COUNTRIES = [
  { country: 'JP', region: 'Tokyo', city: 'Tokyo', weight: 70 },
  { country: 'JP', region: 'Osaka', city: 'Osaka', weight: 12 },
  { country: 'JP', region: 'Kanagawa', city: 'Yokohama', weight: 8 },
  { country: 'US', region: 'CA', city: 'San Francisco', weight: 5 },
  { country: 'US', region: 'NY', city: 'New York', weight: 3 },
  { country: 'TW', region: 'Taipei', city: 'Taipei', weight: 2 },
];

const FORM_FIELDS = ['email', 'name', 'company', 'message'];

const weighted = (arr) => {
  const total = arr.reduce((s, x) => s + x.weight, 0);
  let r = rand() * total;
  for (const x of arr) {
    r -= x.weight;
    if (r <= 0) return x;
  }
  return arr[arr.length - 1];
};

const sqlQ = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};

const insertRow = (table, cols, values) => {
  return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${values.map(sqlQ).join(', ')});`;
};

// ---------------------------------------------------------------------------
// データ生成
// ---------------------------------------------------------------------------
const visitors = Array.from({ length: 120 }, (_, i) => `vst_${(i + 1).toString().padStart(4, '0')}`);
const eventLines = [];
const sessionLines = [];

let evCounter = 0;
let sessionCounter = 0;

for (let d = DAYS - 1; d >= 0; d--) {
  const dayBase = NOW - d * DAY_MS;
  // 日ごとの基礎セッション数：12〜35（平日寄り。簡易に sin 揺らぎ）
  const dow = new Date(dayBase).getUTCDay();
  const dayFactor = dow === 0 || dow === 6 ? 0.7 : 1.0;
  const sessionsToday = Math.round(randInt(20, 35) * dayFactor);

  for (let s = 0; s < sessionsToday; s++) {
    sessionCounter += 1;
    const sessionId = `sess_${dayBase}_${s.toString().padStart(3, '0')}`;
    const visitor = pick(visitors);
    const isNew = rand() < 0.45 ? 1 : 0;
    const ch = weighted(CHANNELS);
    const dev = weighted(DEVICES);
    const geo = weighted(COUNTRIES);
    const startedAt = dayBase - randInt(0, DAY_MS - 1);

    // セッション内のイベント数（PV ベース 1〜6）
    const pvCount = randInt(1, 6);
    let cursor = startedAt;
    const visitedPaths = [];
    let maxScroll = 0;
    let converted = 0;
    let conversionValue = 0;
    let hasFormStart = false;
    let hasFormSubmit = false;

    for (let p = 0; p < pvCount; p++) {
      cursor += randInt(5_000, 90_000);
      const page = weighted(PAGES);
      visitedPaths.push(page.path);

      // pageview イベント
      eventLines.push(
        insertRow(
          'events',
          [
            'event', 'session_id', 'visitor_id', 'is_new_visitor',
            'url', 'path', 'title', 'referrer', 'referrer_domain', 'channel',
            'utm_source', 'utm_medium', 'utm_campaign',
            'props',
            'country', 'region', 'city',
            'device', 'browser', 'os',
            'screen_width', 'screen_height', 'viewport_width', 'viewport_height',
            'ip_hash', 'ua', 'ts',
          ],
          [
            'pageview', sessionId, visitor, isNew,
            `https://example.com${page.path}`, page.path, page.title,
            ch.ref ? `https://${ch.ref}/` : '', ch.ref || null,
            ch.channel,
            ch.utm?.source ?? null, ch.utm?.medium ?? null, ch.utm?.campaign ?? null,
            null,
            geo.country, geo.region, geo.city,
            dev.device, dev.browser, dev.os,
            randInt(360, 1920), randInt(640, 1200), randInt(360, 1440), randInt(640, 900),
            `seed_${visitor}`,
            'Mozilla/5.0 (seed-fixture)',
            cursor,
          ],
        ),
      );
      evCounter += 1;

      // scroll イベント（80% で発生、深度はページごとの傾向）
      if (rand() < 0.8) {
        const depth = pick([25, 50, 75, 100, 50, 75]);
        if (depth > maxScroll) maxScroll = depth;
        cursor += randInt(2_000, 30_000);
        eventLines.push(
          insertRow(
            'events',
            [
              'event', 'session_id', 'visitor_id', 'is_new_visitor',
              'path', 'channel', 'props',
              'country', 'device', 'browser', 'os',
              'ts',
            ],
            [
              'scroll_depth', sessionId, visitor, isNew,
              page.path, ch.channel, JSON.stringify({ depth }),
              geo.country, dev.device, dev.browser, dev.os,
              cursor,
            ],
          ),
        );
        evCounter += 1;
      }

      // click イベント（25% で発生）
      if (rand() < 0.25) {
        cursor += randInt(1_500, 20_000);
        const tgt = pick(['cta-primary', 'header-link', 'pricing-tab', 'contact-button']);
        eventLines.push(
          insertRow(
            'events',
            [
              'event', 'session_id', 'visitor_id', 'is_new_visitor',
              'path', 'channel', 'props',
              'country', 'device', 'browser', 'os',
              'ts',
            ],
            [
              'click', sessionId, visitor, isNew,
              page.path, ch.channel, JSON.stringify({ target: tgt }),
              geo.country, dev.device, dev.browser, dev.os,
              cursor,
            ],
          ),
        );
        evCounter += 1;
      }

      // form_start / form_abandon / form_submit
      if (page.path === '/contact' || page.path === '/lp/spring-campaign') {
        if (!hasFormStart && rand() < 0.4) {
          hasFormStart = true;
          cursor += randInt(2_000, 8_000);
          eventLines.push(
            insertRow(
              'events',
              ['event', 'session_id', 'visitor_id', 'is_new_visitor', 'path', 'channel', 'props', 'device', 'browser', 'os', 'ts'],
              ['form_start', sessionId, visitor, isNew, page.path, ch.channel,
                JSON.stringify({ form_id: 'main_contact' }),
                dev.device, dev.browser, dev.os, cursor],
            ),
          );
          evCounter += 1;

          if (rand() < 0.6) {
            // 完了 (submit)
            hasFormSubmit = true;
            cursor += randInt(8_000, 60_000);
            eventLines.push(
              insertRow(
                'events',
                ['event', 'session_id', 'visitor_id', 'is_new_visitor', 'path', 'channel', 'props', 'device', 'browser', 'os', 'ts'],
                ['form_submit', sessionId, visitor, isNew, page.path, ch.channel,
                  JSON.stringify({ form_id: 'main_contact' }),
                  dev.device, dev.browser, dev.os, cursor],
              ),
            );
            evCounter += 1;
          } else {
            // 離脱
            cursor += randInt(5_000, 30_000);
            eventLines.push(
              insertRow(
                'events',
                ['event', 'session_id', 'visitor_id', 'is_new_visitor', 'path', 'channel', 'props', 'device', 'browser', 'os', 'ts'],
                ['form_abandon', sessionId, visitor, isNew, page.path, ch.channel,
                  JSON.stringify({ form_id: 'main_contact', last_field: pick(FORM_FIELDS) }),
                  dev.device, dev.browser, dev.os, cursor],
              ),
            );
            evCounter += 1;
          }
        }
      }

      // conversion 判定（CVR は page 固定 + チャネル係数 + フォーム完了補正）
      const channelCoef =
        ch.channel === 'paid' ? 1.4 :
        ch.channel === 'email' ? 1.5 :
        ch.channel === 'organic' ? 1.0 :
        ch.channel === 'social' ? 0.8 :
        ch.channel === 'direct' ? 1.1 :
        1.0;
      const cvProb = page.cv_rate * channelCoef + (hasFormSubmit ? 0.4 : 0);
      if (!converted && rand() < cvProb) {
        converted = 1;
        const value = page.path === '/pricing' || page.path === '/lp/spring-campaign'
          ? randInt(2980, 19800)
          : 0;
        conversionValue += value;
        cursor += randInt(2_000, 30_000);
        eventLines.push(
          insertRow(
            'events',
            ['event', 'session_id', 'visitor_id', 'is_new_visitor', 'path', 'channel', 'props', 'country', 'device', 'browser', 'os', 'ts'],
            ['conversion', sessionId, visitor, isNew, page.path, ch.channel,
              JSON.stringify({ type: page.path === '/contact' ? 'contact' : 'purchase', value, variant: pick(['A', 'B']) }),
              geo.country, dev.device, dev.browser, dev.os, cursor],
          ),
        );
        evCounter += 1;
      }
    }

    const endedAt = cursor;
    const durationSec = Math.max(0, Math.round((endedAt - startedAt) / 1000));
    const eventsCount = visitedPaths.length; // approximate; 詳細はクエリ側で再計算可能

    sessionLines.push(
      insertRow(
        'sessions',
        [
          'session_id', 'visitor_id', 'is_new_visitor',
          'entry_path', 'exit_path', 'channel',
          'utm_source', 'utm_medium', 'utm_campaign',
          'referrer_domain', 'country', 'device',
          'pageviews', 'events_count', 'duration_sec', 'max_scroll_depth',
          'converted', 'conversion_value',
          'started_at', 'ended_at',
        ],
        [
          sessionId, visitor, isNew,
          visitedPaths[0], visitedPaths[visitedPaths.length - 1], ch.channel,
          ch.utm?.source ?? null, ch.utm?.medium ?? null, ch.utm?.campaign ?? null,
          ch.ref || null, geo.country, dev.device,
          pvCount, eventsCount, durationSec, maxScroll,
          converted, conversionValue,
          startedAt, endedAt,
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// 出力
// ---------------------------------------------------------------------------
const header = `-- =============================================================================
-- Conversion Tracker - Seed (auto generated)
--   Generated by scripts/generate-seed.mjs
--   日数: ${DAYS} 日, セッション数: ${sessionCounter}, イベント数: ${evCounter}
-- =============================================================================

-- 既存のシードデータをクリア（チャネルルールは残す）
DELETE FROM events;
DELETE FROM sessions;
DELETE FROM goals;
DELETE FROM experiments;

-- ---------------------------------------------------------------------------
-- goals
-- ---------------------------------------------------------------------------
INSERT INTO goals (name, event_name, props_filter, value_field, target_per_period, is_active) VALUES
  ('購入完了',     'conversion', '{"type":"purchase"}', '$.value', 200, 1),
  ('お問い合わせ', 'conversion', '{"type":"contact"}',  NULL,      80, 1),
  ('資料DL',       'conversion', '{"type":"download"}', NULL,      150, 1),
  ('登録完了',     'conversion', '{"type":"signup"}',   NULL,      100, 1);

-- ---------------------------------------------------------------------------
-- experiments
-- ---------------------------------------------------------------------------
INSERT INTO experiments (name, variant_key, started_at, ended_at, is_active) VALUES
  ('LP CTA copy test', 'variant', ${NOW - 14 * DAY_MS}, NULL, 1);

-- ---------------------------------------------------------------------------
-- events / sessions
-- ---------------------------------------------------------------------------
`;

const sql = [header, ...eventLines, '', '-- sessions ----', ...sessionLines, ''].join('\n');

if (out) {
  process.stdout.write(sql);
} else {
  const target = join(here, 'seed.sql');
  writeFileSync(target, sql);
  // eslint-disable-next-line no-console
  console.error(`✓ wrote ${target}  (${sessionCounter} sessions, ${evCounter} events)`);
}
