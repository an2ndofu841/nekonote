/**
 * Conversion Tracker - 計測タグ（4KB minified 目標）
 *
 *  サイズ予算厳守のため全機能を本ファイル内に集約し、
 *  共通短縮（D=document, W=window, on=addEventListener）を多用する。
 *
 *  外周 try/catch により計測の失敗はホストサイトに伝播させない。
 *  内部 try/catch は localStorage / DOM 例外境界に限定する。
 */
declare global {
  interface Window {
    track?: (event: string, props?: Record<string, unknown>) => void;
    trackConversion?: (
      type: string,
      value?: number,
      extraProps?: Record<string, unknown>,
    ) => void;
    identify?: (userId: string, traits?: Record<string, unknown>) => void;
  }
}

try {
  const D = document;
  const W = window;
  const N = navigator;
  const L = localStorage;

  // ---------------------------------------------------------------------------
  // 1. 設定（<script data-*>）
  // ---------------------------------------------------------------------------
  const sc = D.currentScript as HTMLScriptElement | null;
  const ds = (sc?.dataset ?? {}) as DOMStringMap;
  const endpoint = ds.endpoint || '';
  const site = ds.site || '';
  if (!endpoint || !site) throw 0;

  const debug = ds.debug === 'true';
  const autoPv = ds.autoPageview !== 'false';
  const autoScr = ds.autoScroll !== 'false';
  const autoForm = ds.autoForm !== 'false';

  // DNT 尊重（常時有効）
  if (N.doNotTrack === '1') throw 0;

  // ---------------------------------------------------------------------------
  // 2. ID 管理（visitor / session / user）
  //    各キーは "値|有効期限ms" の単一文字列で永続化してアクセス回数を減らす
  // ---------------------------------------------------------------------------
  const VID_K = '_ctv';
  const SID_K = '_cts';
  const UID_K = '_ctu';
  const VID_TTL = 31536e6; // 365 日
  const SID_TTL = 18e5; // 30 分

  const lsg = (k: string): string | null => {
    try {
      return L.getItem(k);
    } catch {
      return null;
    }
  };
  const lss = (k: string, v: string): void => {
    try {
      L.setItem(k, v);
    } catch {
      /* */
    }
  };

  const T = () => Date.now();
  const rid = () =>
    Math.random().toString(36).slice(2, 10) + T().toString(36);

  // visitor: "id|exp"
  let vidRaw = lsg(VID_K);
  let vidParts = vidRaw ? vidRaw.split('|') : [];
  let isNew = false;
  if (!vidParts[0] || +vidParts[1] < T()) {
    vidParts = [rid(), '0'];
    isNew = true;
  }
  const vid = vidParts[0];
  lss(VID_K, vid + '|' + (T() + VID_TTL));

  // session: "id|lastTouchedMs"。アクセスのたびに lastTouched を更新
  const getSid = (): string => {
    const raw = lsg(SID_K);
    const p = raw ? raw.split('|') : [];
    let id = p[0];
    if (!id || T() - +p[1] > SID_TTL) id = 's_' + rid();
    lss(SID_K, id + '|' + T());
    return id;
  };

  let userId = lsg(UID_K);

  // ---------------------------------------------------------------------------
  // 3. 送信（100ms デバウンス + sendBeacon）
  // ---------------------------------------------------------------------------
  let queue: unknown[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = (beacon?: boolean): void => {
    clearTimeout(timer as number);
    timer = null;
    if (!queue.length) return;
    const data = JSON.stringify(queue);
    queue = [];
    const body = new Blob([data], { type: 'application/json' });
    try {
      if (beacon && N.sendBeacon) {
        N.sendBeacon(endpoint, body);
        return;
      }
      fetch(endpoint, { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(
        () => {},
      );
    } catch {
      /* */
    }
  };

  // ---------------------------------------------------------------------------
  // 4. 共通ヘルパ
  // ---------------------------------------------------------------------------
  const on = <K extends string>(
    target: EventTarget,
    type: K,
    handler: EventListener,
    opts?: boolean | AddEventListenerOptions,
  ): void => target.addEventListener(type, handler, opts);

  let pvCount = 0;
  const sessStartedAt = T();
  let maxScroll = 0;

  // UTM パラメータの配列で send 内のオブジェクト構築を圧縮
  const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'];

  const send = (event: string, props?: Record<string, unknown>): void => {
    const merged: Record<string, unknown> = { site, ...(props || {}) };
    if (userId) merged.user_id = userId;
    const sp = new URLSearchParams(location.search);
    const ev: Record<string, unknown> = {
      event,
      session_id: getSid(),
      visitor_id: vid,
      is_new_visitor: isNew,
      url: location.href,
      title: D.title,
      referrer: D.referrer,
      props: merged,
      screen_width: screen.width,
      screen_height: screen.height,
      viewport_width: W.innerWidth,
      viewport_height: W.innerHeight,
      ts: T(),
    };
    for (const k of UTM_KEYS) ev['utm_' + k] = sp.get('utm_' + k);
    queue.push(ev);
    if (debug) {
      // eslint-disable-next-line no-console
      console.log('[ct]', event, ev);
      W.dispatchEvent(new CustomEvent('ct:debug', { detail: ev }));
    }
    if (queue.length >= 20) flush();
    else if (!timer) timer = setTimeout(flush, 100);
  };

  // ---------------------------------------------------------------------------
  // 5. pageview（SPA: history.pushState / replaceState / popstate / hashchange）
  // ---------------------------------------------------------------------------
  const firePv = () => {
    pvCount++;
    send('pageview');
    isNew = false;
  };
  if (autoPv) {
    firePv();
    const wrap = (orig: typeof history.pushState) =>
      function (this: History, ...a: Parameters<typeof history.pushState>) {
        const r = orig.apply(this, a);
        setTimeout(firePv, 0);
        return r;
      };
    try {
      history.pushState = wrap(history.pushState);
      history.replaceState = wrap(history.replaceState);
    } catch {
      /* */
    }
    on(W, 'popstate', firePv as EventListener);
    on(W, 'hashchange', firePv as EventListener);
  }

  // ---------------------------------------------------------------------------
  // 6. scroll_depth（25/50/75/100）
  // ---------------------------------------------------------------------------
  if (autoScr) {
    const fired: Record<string, Record<number, 1>> = {};
    let raf = 0;
    const tick = () => {
      raf = 0;
      const h = D.documentElement;
      const total = h.scrollHeight - h.clientHeight;
      if (total <= 0) return;
      const pct = Math.min(100, (W.scrollY / total) * 100);
      if (pct > maxScroll) maxScroll = pct;
      const path = location.pathname;
      const f = fired[path] || (fired[path] = {});
      for (const t of [25, 50, 75, 100]) {
        if (pct >= t && !f[t]) {
          f[t] = 1;
          send('scroll_depth', { depth: t });
        }
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    on(W, 'scroll', onScroll, { passive: true });
    on(W, 'resize', onScroll, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // 7. click（data-track="click" のみ。子要素クリックでも親をたどって判定）
  // ---------------------------------------------------------------------------
  const B = D.body;
  on(
    D,
    'click',
    ((e: Event) => {
      let el = (e.target as HTMLElement | null);
      let depth = 0;
      while (el && el !== B && depth++ < 6) {
        if (el.dataset && el.dataset.track === 'click') break;
        el = el.parentElement;
      }
      if (!el || el === B || el.dataset?.track !== 'click') return;
      const cn = el.className;
      const sel = el.id
        ? '#' + el.id
        : el.tagName.toLowerCase() +
          (typeof cn === 'string' && cn
            ? '.' + cn.trim().split(/\s+/).slice(0, 2).join('.')
            : '');
      send('click', {
        selector: sel,
        text: (el.textContent || '').trim().slice(0, 100),
        href: (el as HTMLAnchorElement).href || null,
        label: el.dataset.trackLabel || null,
      });
    }) as EventListener,
    true,
  );

  // ---------------------------------------------------------------------------
  // 8. forms（form_start / form_field_focus / blur / submit / abandon）
  // ---------------------------------------------------------------------------
  // FormState の各プロパティは末尾 _ で命名して mangleProps の対象にする。
  interface FormState {
    id_: string;
    name_: string;
    st_: boolean;
    sb_: boolean;
    ab_: boolean;
    lf_: string | null;
  }
  const forms = new Map<HTMLFormElement, FormState>();

  const fieldName = (t: HTMLElement): string =>
    (t as HTMLInputElement).name || t.id || '(unnamed)';
  const isField = (t: HTMLElement | null): boolean => {
    if (!t) return false;
    const tag = t.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false;
    const tp = ((t as HTMLInputElement).type || 'text').toLowerCase();
    return tp !== 'hidden' && tp !== 'submit' && tp !== 'button' && tp !== 'reset';
  };

  if (autoForm) {
    on(
      D,
      'focusin',
      ((e: Event) => {
        const t = e.target as HTMLElement;
        if (!isField(t)) return;
        const f = t.closest('form') as HTMLFormElement | null;
        if (!f) return;
        let st = forms.get(f);
        if (!st) {
          const an = f.getAttribute('name') || '';
          const id = f.id || an || 'form_' + rid();
          st = {
            id_: id,
            name_: an || f.id || id,
            st_: false,
            sb_: false,
            ab_: false,
            lf_: null,
          };
          forms.set(f, st);
        }
        const fn = fieldName(t);
        st.lf_ = fn;
        if (!st.st_) {
          st.st_ = true;
          send('form_start', { form_id: st.id_, form_name: st.name_ });
        }
        send('form_field_focus', { form_id: st.id_, field_name: fn });
      }) as EventListener,
      true,
    );

    on(
      D,
      'focusout',
      ((e: Event) => {
        const t = e.target as HTMLElement;
        if (!isField(t)) return;
        const f = t.closest('form') as HTMLFormElement | null;
        const st = f && forms.get(f);
        if (!st) return;
        send('form_field_blur', { form_id: st.id_, field_name: fieldName(t) });
      }) as EventListener,
      true,
    );

    on(
      D,
      'submit',
      ((e: Event) => {
        const f = e.target as HTMLFormElement;
        const st = forms.get(f);
        if (!st) return;
        st.sb_ = true;
        send('form_submit', { form_id: st.id_, form_name: st.name_ });
      }) as EventListener,
      true,
    );
  }

  // ---------------------------------------------------------------------------
  // 9. session_end（pagehide / visibilitychange-hidden）
  //    1 秒以内の重複は dedupe
  // ---------------------------------------------------------------------------
  let lastEnd = 0;
  const fireEnd = (reason: string) => {
    const t = T();
    if (t - lastEnd < 1000) return;
    lastEnd = t;
    if (autoForm) {
      forms.forEach((st) => {
        if (st.st_ && !st.sb_ && !st.ab_) {
          st.ab_ = true;
          send('form_abandon', {
            form_id: st.id_,
            last_focused_field: st.lf_,
          });
        }
      });
    }
    send('session_end', {
      duration_sec: Math.round((t - sessStartedAt) / 1000),
      max_scroll_depth: Math.round(maxScroll),
      pageviews_in_session: pvCount,
      reason,
    });
    flush(true);
  };
  on(D, 'visibilitychange', () => {
    if (D.visibilityState === 'hidden') fireEnd('hidden');
  });
  on(W, 'pagehide', () => fireEnd('pagehide'));

  // ---------------------------------------------------------------------------
  // 10. 公開 API
  // ---------------------------------------------------------------------------
  W.track = (e, p) => send(e, p);
  W.trackConversion = (type, value, extra) =>
    send('conversion', {
      type,
      ...(value !== undefined ? { value } : {}),
      ...(extra || {}),
    });
  W.identify = (u, traits) => {
    userId = u;
    lss(UID_K, u);
    send('identify', { user_id: u, traits });
  };

} catch {
  /* never break the host site */
}

export {};
