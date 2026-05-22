// Worker /api/* レスポンスの型 (worker/src/db.ts と整合させる)

export interface MetricChange {
  current: number;
  previous: number | null;
  change_pct: number | null;
}

export interface SummaryGoalProgress {
  goal_id: number;
  name: string;
  conversions: number;
  target_per_period: number;
  progress_pct: number | null;
  value_sum: number;
}

export interface SummaryResponse {
  period: { from: number; to: number };
  pv: MetricChange;
  sessions: MetricChange;
  unique_visitors: MetricChange;
  conversions: MetricChange;
  cvr: MetricChange;
  avg_session_duration: MetricChange;
  bounce_rate: MetricChange;
  goals: SummaryGoalProgress[];
}

export interface ChannelRow {
  channel: string;
  sessions: number;
  conversions: number;
  cvr: number;
  value_sum: number;
  previous: { sessions: number } | null;
  change_pct: number | null;
}

export interface ChannelsResponse {
  period: { from: number; to: number };
  channels: ChannelRow[];
}

export interface ChannelMatrixCell {
  channel: string;
  entry_path: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export interface ChannelMatrixResponse {
  period: { from: number; to: number };
  matrix: ChannelMatrixCell[];
}

export interface UtmRow {
  key: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export interface UtmResponse {
  period: { from: number; to: number };
  group_by: 'campaign' | 'source' | 'medium';
  rows: UtmRow[];
}

export interface PageRow {
  path: string;
  pv: number;
  unique_visitors: number;
  avg_duration_sec: number;
  avg_scroll_depth: number;
  conversions: number;
  cvr: number;
}

export interface PagesResponse {
  period: { from: number; to: number };
  channel: string | null;
  sort_by: 'cvr' | 'pv' | 'cv';
  rows: PageRow[];
}

export interface PageTrendRow {
  path: string;
  current: number;
  previous: number;
  change_pct: number | null;
}

export interface PageTrendsResponse {
  period: { from: number; to: number };
  metric: 'pv' | 'cv' | 'cvr';
  rows: PageTrendRow[];
}

export interface LandingPageRow {
  entry_path: string;
  sessions: number;
  conversions: number;
  cvr: number;
  bounce_rate: number;
  avg_duration_sec: number;
}

export interface LandingPagesResponse {
  period: { from: number; to: number };
  channel: string | null;
  rows: LandingPageRow[];
}

export interface FunnelStep {
  step: number;
  path: string;
  sessions: number;
  drop_off_pct: number | null;
}

export interface FunnelResponse {
  period: { from: number; to: number };
  steps: FunnelStep[];
}

export interface ScrollDistributionBucket {
  bucket: '0-25' | '25-50' | '50-75' | '75-100';
  sessions: number;
  pct: number;
}

export interface ScrollResponse {
  period: { from: number; to: number };
  path: string;
  distribution: ScrollDistributionBucket[];
}

export interface FormFunnelResponse {
  period: { from: number; to: number };
  funnel: {
    form_id: string;
    starts: number;
    submits: number;
    abandons: number;
    completion_rate: number;
  };
  drops: { field: string; abandons: number }[];
}

export interface KeyValueRow {
  key: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export interface KeyValueResponse {
  period: { from: number; to: number };
  rows: KeyValueRow[];
}

export interface NewVsReturningResponse {
  period: { from: number; to: number };
  rows: { segment: 'new' | 'returning'; sessions: number; conversions: number; cvr: number }[];
}

export interface HeatmapResponse {
  period: { from: number; to: number };
  cells: { dow: number; hour: number; sessions: number; conversions: number }[];
}

export interface AttributionRow {
  channel: string;
  first_touch: number;
  last_touch: number;
  diff: number;
}

export interface AttributionResponse {
  period: { from: number; to: number };
  rows: AttributionRow[];
}

export interface AttributionPathsResponse {
  period: { from: number; to: number };
  rows: { path: string; count: number; conversions: number }[];
}

export interface ExperimentVariant {
  variant: string;
  sessions: number;
  conversions: number;
  cvr: number;
}

export interface ExperimentResultsResponse {
  period: { from: number; to: number };
  experiment_id: number;
  variants: ExperimentVariant[];
  chi_square: number | null;
  significant: boolean;
}

export type InsightSeverity = 'positive' | 'warning' | 'critical' | 'info';
export type InsightCategory = 'channel' | 'content' | 'goal' | 'lpo' | 'audience';

export interface InsightCard {
  id: string;
  rule_key: string;
  severity: InsightSeverity;
  category: InsightCategory;
  title: string;
  description: string;
  metric_before: number;
  metric_after: number;
  change_pct: number;
  link: string;
}

export interface InsightsResponse {
  period: { from: number; to: number };
  cards: InsightCard[];
  total: number;
}

export interface AlertSetting {
  rule_key: string;
  enabled: number;
  notify_slack: number;
  threshold: number | null;
  threshold2: number | null;
  updated_at: string;
}

export interface AlertSettingsResponse {
  rows: AlertSetting[];
}

export interface AlertTestResponse {
  delivered: boolean;
  reason?: string;
  status?: number;
  total?: number;
  notified?: number;
}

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

export interface GoalsResponse {
  rows: Goal[];
}
