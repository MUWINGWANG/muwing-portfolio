// Classic deferred script for GitHub Pages. Only Node gets a module export.
(() => {
  'use strict';

  const OPT_OUT = 'muwing_no_track';
  const SESSION = 'muwing_session_id';
  const BATCH_SIZE = 8;
  const EVENT_LIMIT = 120;
  const CONTENT_TYPE = 'text/plain;charset=UTF-8';

  function parseDevice(ua, width, touches = 0) {
    const ipad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touches > 1);
    const tablet = ipad || /Tablet|Kindle|Silk\//i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    const mobile = /Mobile|iPhone|iPod|IEMobile/i.test(ua);
    const device_type = tablet ? 'tablet' : mobile || width < 600 ? 'mobile' :
      touches > 0 && width <= 1024 ? 'tablet' : 'desktop';
    const os = ipad || /iPhone|iPod/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' :
      /Windows/i.test(ua) ? 'Windows' : /Mac OS|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Other';
    const browser = /MicroMessenger/i.test(ua) ? 'WeChat' : /Edg(?:e|A|iOS)?\//i.test(ua) ? 'Edge' :
      /Firefox\/|FxiOS\//i.test(ua) ? 'Firefox' : /OPR\/|SamsungBrowser\//i.test(ua) ? 'Other' :
      /Chrome\/|CriOS\//i.test(ua) ? 'Chrome' : /Safari\//i.test(ua) ? 'Safari' : 'Other';
    return { device_type, os, browser };
  }

  function percent(value, total) {
    return total > 0 ? Math.min(100, Math.max(0, value / total * 100)) : 0;
  }

  function coordinates({ clientX, clientY }, { width, height, scrollY, pageHeight }) {
    const point = (value, size) => Math.round(percent(value, size) * 10) / 10;
    return {
      x_pct: point(clientX, width), y_pct: point(clientY, height),
      page_y_pct: point(scrollY + clientY, pageHeight),
    };
  }

  function scrollDepth({ scrollY, height, pageHeight }) {
    return Math.round(percent(scrollY + height, pageHeight));
  }

  // Changes in wall-clock time must not affect the duration of a visible interval.
  function activeClock(visible, now) {
    let since = visible ? now() : null;
    let elapsed = 0;
    return {
      setVisible(on) {
        if (on === (since !== null)) return;
        if (!on) elapsed += now() - since;
        since = on ? now() : null;
      },
      read() { return Math.round(elapsed + (since === null ? 0 : now() - since)); },
    };
  }

  function trackingPolicy({ search, hostname, protocol }, stored) {
    const params = new URLSearchParams(search);
    const setting = params.get('no_track');
    const optedOut = setting === '1' || (setting !== '0' && stored === '1');
    const local = protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ||
      hostname.endsWith('.local');
    return { setting, skip: optedOut || (local && params.get('track_debug') !== '1') };
  }

  function validClarityId(id) {
    return typeof id === 'string' && /^[a-z0-9]+$/i.test(id);
  }

  function parseUrl(value) {
    try { return new URL(value); } catch { return null; }
  }

  // Match the blog's attribution allowlist. Never forward arbitrary URL parameters.
  function campaignQuery(search) {
    const params = new URLSearchParams(search);
    const query = new URLSearchParams();
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
      const value = params.get(key);
      if (value) query.set(key, value.slice(0, 60));
    }
    return query.size ? '?' + query.toString().slice(0, 256) : '';
  }

  function safeLink(url, origin) {
    if (!url || !['http:', 'https:'].includes(url.protocol)) return '';
    const hash = url.origin === origin && !/[=?&]/.test(url.hash) ? url.hash : '';
    return (url.origin + url.pathname + hash).slice(0, 512);
  }

  function clickTarget(element, origin) {
    const link = element?.href && parseUrl(element.href);
    const label = element?.getAttribute('aria-label') || element?.querySelector('h2,h3')?.textContent ||
      element?.textContent || '';
    const key = element?.dataset.track || element?.id || element?.tagName.toLowerCase() || 'page';
    const type = key === 'alice.zoom' ? 'alice_zoom' :
      key.startsWith('alice.hour.') || key === 'alice.prev' || key === 'alice.next' ? 'alice_switch' :
      link && link.origin !== origin ? 'outbound' : 'click';
    return {
      event_type: type, target_key: key.slice(0, 128),
      target_label: label.replace(/\s+/g, ' ').replace(/[↗↑]\s*$/, '').trim().slice(0, 100) || key,
      target_href: safeLink(link, origin),
    };
  }

  function buildPayload(visit, activeMs, depth, events) {
    return { v: 1, site: 'portfolio', ...visit, active_ms: activeMs, max_scroll_pct: depth, events };
  }

  function send(win, url, payload) {
    const body = JSON.stringify(payload);
    try {
      if (win.navigator.sendBeacon?.(url, new Blob([body], { type: CONTENT_TYPE }))) return;
    } catch { /* A browser may refuse to queue a beacon. */ }
    try {
      win.fetch(url, {
        method: 'POST', headers: { 'Content-Type': CONTENT_TYPE }, body, keepalive: true, mode: 'cors',
      }).catch(() => {});
    } catch { /* Offline or fetch disabled. */ }
  }

  function newId(win) {
    return win.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  }

  function sessionId(win) {
    try {
      const stored = win.sessionStorage.getItem(SESSION);
      if (stored) return stored.slice(0, 96);
      const id = newId(win);
      win.sessionStorage.setItem(SESSION, id);
      return id;
    } catch { return newId(win); }
  }

  function start(win) {
    const { document: doc, location, navigator } = win;
    const meta = name => doc.querySelector(`meta[name="${name}"]`)?.content.trim() || '';
    const preference = () => {
      try { return win.localStorage.getItem(OPT_OUT); } catch { return null; }
    };
    const policy = trackingPolicy(location, preference());
    try {
      if (policy.setting === '1') win.localStorage.setItem(OPT_OUT, '1');
      if (policy.setting === '0') win.localStorage.removeItem(OPT_OUT);
    } catch { /* The URL preference still applies when storage is blocked. */ }
    if (policy.skip) return;
    const endpoint = parseUrl(meta('analytics-endpoint'));
    if (!endpoint || !['http:', 'https:'].includes(endpoint.protocol) ||
        endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return;
    const url = endpoint.href.replace(/\/+$/, '') + '/api/collect';

    const visit = {
      visit_id: newId(win), session_id: sessionId(win),
      path: location.pathname.slice(0, 512), query: campaignQuery(location.search),
      title: doc.title.slice(0, 200), referrer: safeLink(parseUrl(doc.referrer)),
      ...parseDevice(navigator.userAgent, win.innerWidth, navigator.maxTouchPoints),
      viewport_w: win.innerWidth, viewport_h: win.innerHeight,
      screen_w: win.screen.width, screen_h: win.screen.height,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '', started_at: Date.now(),
    };
    const visible = () => doc.visibilityState === 'visible';
    const clock = activeClock(visible(), () => win.performance.now());
    const view = () => ({
      width: win.innerWidth, height: win.innerHeight, scrollY: win.scrollY,
      pageHeight: doc.documentElement.scrollHeight,
    });
    const clarity = meta('clarity-project-id');
    const events = [];
    let stopped = false;
    let count = 0, depth = 0, lastDepth = -1, lastActive = -1;
    function updateDepth() {
      if (!stopped) depth = Math.max(depth, scrollDepth(view()));
    }

    function stopClarity() {
      try { win.clarity?.('stop'); } catch { /* Optional third-party script. */ }
    }

    function stop() {
      if (stopped) return;
      stopped = true;
      events.length = 0;
      clock.setVisible(false);
      if (validClarityId(clarity)) stopClarity();
    }

    // Visits are cumulative (the Worker takes MAX). Only events are drained per batch.
    function flush() {
      if (stopped) return;
      if (preference() === '1') return stop();
      updateDepth();
      const active = clock.read();
      if (lastActive === active && lastDepth === depth && !events.length) return;
      lastActive = active;
      lastDepth = depth;
      send(win, url, buildPayload(visit, active, depth, events.splice(0)));
    }

    function record(event, target) {
      if (stopped || count >= EVENT_LIMIT) return;
      const viewport = view();
      events.push({
        ...target, ...coordinates(event, viewport), viewport_w: viewport.width, viewport_h: viewport.height, ts: Date.now(),
      });
      count++;
      if (events.length >= BATCH_SIZE) flush();
    }

    const preloader = doc.querySelector('[data-preloader]');
    preloader?.addEventListener('pointerdown', function hold(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      preloader.removeEventListener('pointerdown', hold);
      record(event, {
        event_type: 'preloader_hold', target_key: 'preloader.hold', target_label: '小熊加速', target_href: '',
      });
    }, { passive: true });
    doc.addEventListener('click', event => {
      if (stopped || count >= EVENT_LIMIT || event.target.closest?.('[data-preloader]')) return;
      const element = event.target.closest?.('[data-track],a,button,[role="button"]');
      record(event, clickTarget(element, location.origin));
    }, { capture: true, passive: true });

    function pause() {
      clock.setVisible(false);
      flush();
    }
    function resume() { clock.setVisible(!stopped && visible()); }
    win.addEventListener('storage', event => {
      if (event.key === OPT_OUT && event.newValue === '1') stop();
    });
    win.addEventListener('scroll', updateDepth, { passive: true });
    win.addEventListener('resize', updateDepth);
    win.addEventListener('pagehide', pause);
    win.addEventListener('pageshow', resume);
    doc.addEventListener('visibilitychange', () => visible() ? resume() : pause());
    win.setInterval(() => { if (visible()) flush(); }, 15000);
    flush();

    if (!stopped && validClarityId(clarity)) {
      const script = doc.createElement('script');
      script.async = true;
      script.src = 'https://www.clarity.ms/tag/' + clarity;
      script.onload = () => { if (stopped) stopClarity(); };
      doc.head.append(script);
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseDevice, coordinates, scrollDepth, activeClock, trackingPolicy, validClarityId, buildPayload, start };
  } else {
    try { start(window); } catch { /* Analytics must never block the portfolio. */ }
  }
})();
