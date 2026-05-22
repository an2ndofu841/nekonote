import type { UaInfo } from './types';

/**
 * User-Agent から device / browser / os を判定する軽量パーサ。
 * 完全な精度は狙わず、ダッシュボードの分類用に「ざっくり当てる」ことを目的にする。
 *
 * - device: 'mobile' / 'tablet' / 'desktop'
 * - browser: 'Chrome' / 'Safari' / 'Firefox' / 'Edge' / 'Opera' / 'Samsung' / 'Other'
 * - os: 'iOS' / 'Android' / 'Windows' / 'macOS' / 'Linux' / 'Other'
 */
export function parseUserAgent(ua: string | null | undefined): UaInfo {
  const u = (ua ?? '').toLowerCase();

  let device: UaInfo['device'] = 'desktop';
  if (/ipad|tablet|playbook|kindle|silk(?!.*mobile)/.test(u)) {
    device = 'tablet';
  } else if (
    /mobi|iphone|ipod|android.*mobile|blackberry|opera mini|opera mobi|iemobile|webos|fennec/.test(
      u,
    )
  ) {
    device = 'mobile';
  } else if (/android/.test(u)) {
    // android かつ "mobile" を含まない端末は概ねタブレット
    device = 'tablet';
  }

  let os: UaInfo['os'] = 'Other';
  if (/iphone|ipad|ipod/.test(u)) os = 'iOS';
  else if (/android/.test(u)) os = 'Android';
  else if (/windows/.test(u)) os = 'Windows';
  else if (/mac os x|macintosh/.test(u)) os = 'macOS';
  else if (/linux/.test(u)) os = 'Linux';

  let browser = 'Other';
  if (/edg\//.test(u)) browser = 'Edge';
  else if (/opr\/|opera/.test(u)) browser = 'Opera';
  else if (/samsungbrowser/.test(u)) browser = 'Samsung';
  else if (/chrome\//.test(u) && !/chromium/.test(u)) browser = 'Chrome';
  else if (/firefox/.test(u)) browser = 'Firefox';
  else if (/safari/.test(u)) browser = 'Safari';

  return { device, browser, os };
}

/**
 * URL からホスト名を取り出して小文字化。失敗したら null。
 *  - "www." は剥がして比較しやすくする。
 */
export function extractDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * パスを正規化（末尾スラッシュ除去・クエリ削除）
 */
export function normalizePath(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    let p = u.pathname || '/';
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    return p;
  } catch {
    return null;
  }
}
