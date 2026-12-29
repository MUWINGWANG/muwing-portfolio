import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import analytics from '../assets/analytics.js';

const { parseDevice, coordinates, scrollDepth, activeClock, trackingPolicy, validClarityId, start } = analytics;

test('portfolio loads the tracker once and assigns every v1 key to a single link or button', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const name of ['analytics-endpoint', 'clarity-project-id']) {
    assert.equal(html.split(`<meta name="${name}"`).length - 1, 1);
  }
  assert.equal(html.match(/src="assets\/analytics\.js"/g)?.length, 1);
  assert.match(html, /<script defer src="assets\/analytics\.js"><\/script>/);
  const expected = [
    'header.home', 'header.alice', 'header.rem_lab', 'header.publications', 'header.github_more', 'header.email', 'header.github',
    'profile.github_link', 'profile.github_card', 'profile.publications_link', 'profile.email',
    'pub.stm.thumb', 'pub.stm.title', 'pub.stm.arxiv', 'pub.stm.pdf', 'pub.stm.project', 'pub.stm.code',
    'pub.ripple.thumb', 'pub.ripple.title', 'pub.ripple.arxiv', 'pub.ripple.pdf', 'pub.ripple.demo', 'pub.ripple.code',
    'alice.zoom', 'alice.prev', 'alice.next', 'alice.try_web', 'alice.site',
    'alice.hour.0730', 'alice.hour.1400', 'alice.hour.1830', 'alice.hour.2015', 'alice.hour.2300',
    'rem_lab.card', 'work.more_github', 'contact.email', 'contact.github', 'contact.alice', 'footer.github', 'footer.back_top',
  ];
  const keys = [...html.matchAll(/<(?:a|button)\s[^>]*?\bdata-track="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(keys.sort(), expected.sort());
});

test('UA precedence distinguishes embedded browsers, desktop-mode iPads and touch laptops', () => {
  const cases = [
    ['iPhone CPU iPhone OS 17 Mobile Safari/604 MicroMessenger/8', 390, 5, 'iOS', 'WeChat', 'mobile'],
    ['Macintosh Mac OS X Version/17.0 Safari/605', 1440, 0, 'macOS', 'Safari', 'desktop'],
    ['Macintosh Mac OS X Version/17.0 Safari/605', 1366, 5, 'iOS', 'Safari', 'tablet'],
    ['iPad CPU OS 16 CriOS/120 Mobile Safari/605', 768, 5, 'iOS', 'Chrome', 'tablet'],
    ['iPhone FxiOS/119 Mobile Safari/605', 375, 5, 'iOS', 'Firefox', 'mobile'],
    ['Linux Android 13 Chrome/121 Mobile Safari/537 EdgA/121', 844, 5, 'Android', 'Edge', 'mobile'],
    ['Linux Android 14 Chrome/120 Safari/537', 800, 5, 'Android', 'Chrome', 'tablet'],
    ['Windows NT 10.0 Chrome/132 Safari/537 Edg/132', 1440, 10, 'Windows', 'Edge', 'desktop'],
    ['X11 Linux x86_64 Firefox/132', 1280, 0, 'Linux', 'Firefox', 'desktop'],
    ['unknown', 850, 2, 'Other', 'Other', 'tablet'],
    ['unknown', 375, 0, 'Other', 'Other', 'mobile'],
  ];
  for (const [ua, width, touches, os, browser, device_type] of cases) {
    assert.deepEqual(parseDevice(ua, width, touches), { os, browser, device_type }, ua);
  }
});

test('coordinates use the viewport for x/y and include scroll offset only for page_y', () => {
  const view = { width: 400, height: 800, scrollY: 500, pageHeight: 2500 };
  assert.deepEqual(coordinates({ clientX: 170, clientY: 505 }, view),
    { x_pct: 42.5, y_pct: 63.1, page_y_pct: 40.2 });
  assert.deepEqual(coordinates({ clientX: -15, clientY: 2200 }, view),
    { x_pct: 0, y_pct: 100, page_y_pct: 100 });
  assert.equal(scrollDepth(view), 52);
  assert.equal(scrollDepth({ ...view, pageHeight: 600, scrollY: 0 }), 100);
  assert.equal(scrollDepth({ ...view, scrollY: -900 }), 0);
  assert.equal(scrollDepth({ ...view, scrollY: 666 }), 59);
});

test('active time starts on visibility, tolerates duplicate transitions and excludes background time', () => {
  let now = 0;
  const clock = activeClock(false, () => now);
  now = 3000;
  assert.equal(clock.read(), 0);
  clock.setVisible(true);
  now += 1240;
  clock.setVisible(true);
  assert.equal(clock.read(), 1240);
  clock.setVisible(false);
  now += 60000;
  clock.setVisible(false);
  assert.equal(clock.read(), 1240);
  clock.setVisible(true);
  now += 500;
  assert.equal(clock.read(), 1740);
});

test('only explicit debug bypasses local development, never a stored or URL opt-out', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'dev.muwing.local']) {
    const url = new URL('http://' + host);
    assert.equal(trackingPolicy(url).skip, true);
    url.search = '?track_debug=1';
    assert.equal(trackingPolicy(url).skip, false);
    assert.equal(trackingPolicy(url, '1').skip, true);
    url.search += '&no_track=0';
    assert.equal(trackingPolicy(url, '1').skip, false);
  }
  assert.equal(trackingPolicy(new URL('file:///tmp/index.html')).skip, true);
  assert.equal(trackingPolicy(new URL('file:///tmp/index.html?track_debug=1')).skip, false);
  assert.equal(trackingPolicy(new URL('https://localhost.example/?no_track=10')).skip, false);
  assert.equal(trackingPolicy(new URL('https://example.org/?no_track=1&track_debug=1')).skip, true);
});

test('Clarity accepts only a nonempty alphanumeric ID', () => {
  assert.equal(validClarityId('Ac123z'), true);
  for (const id of ['', null, undefined, 'a-b', '../id', 'abc?x', 'id 1', '中文']) {
    assert.equal(validClarityId(id), false);
  }
});

// Exercise the same entry point as the deferred browser script, without network or timers.
function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

function page({ search = '', endpoint = 'https://analytics.example/', clarity = '', local = storage(), session = storage() } = {}) {
  let now = 0;
  const beacons = [], scripts = [], preloader = new EventTarget();
  const meta = { 'analytics-endpoint': endpoint, 'clarity-project-id': clarity };
  const document = Object.assign(new EventTarget(), {
    visibilityState: 'visible', title: 'Muwing', referrer: 'https://example.org/',
    documentElement: { scrollHeight: 4000 },
    querySelector(selector) {
      if (selector === '[data-preloader]') return preloader;
      return { content: meta[selector.match(/name="([^"]+)"/)[1]] };
    },
    createElement: tagName => ({ tagName }),
    head: { append: script => scripts.push(script) },
  });
  const win = Object.assign(new EventTarget(), {
    document, location: new URL('https://muwingwang.github.io/muwing-portfolio/' + search),
    localStorage: local, sessionStorage: session, crypto: globalThis.crypto,
    performance: { now: () => now }, innerWidth: 400, innerHeight: 800, scrollY: 0,
    screen: { width: 430, height: 900 },
    navigator: {
      userAgent: 'iPhone Mobile Safari/605', maxTouchPoints: 5,
      sendBeacon(url, blob) { beacons.push({ url, blob }); return true; },
    },
    setInterval(fn, delay) { assert.equal(delay, 15000); this.tick = fn; },
  });
  function click(element = null) {
    const event = Object.assign(new Event('click'), { clientX: 100, clientY: 400 });
    Object.defineProperty(event, 'target', { value: { closest: selector => selector.includes('[data-track]') ? element : null } });
    document.dispatchEvent(event);
  }
  return {
    win, beacons, scripts, preloader, click,
    advance(ms) { now += ms; },
    visibility(state) { document.visibilityState = state; document.dispatchEvent(new Event('visibilitychange')); },
    async payload(i) { return JSON.parse(await beacons.at(i).blob.text()); },
  };
}

test('opt-out persists across pages and gates both trackers, including with denied storage', () => {
  const options = { local: storage(), clarity: 'Test123' };
  for (const search of ['?no_track=1', '?track_debug=1', '?no_track=0', '']) {
    const p = page({ ...options, search });
    start(p.win);
    const enabled = search === '?no_track=0' || !search;
    assert.equal(options.local.getItem('muwing_no_track'), enabled ? null : '1');
    assert.equal(p.beacons.length, Number(enabled));
    assert.equal(p.scripts.length, Number(enabled));
    if (enabled) {
      assert.equal(p.scripts[0].src, 'https://www.clarity.ms/tag/Test123');
      assert.equal(p.scripts[0].async, true);
    }
  }
  const disabled = page({ ...options, endpoint: '' });
  start(disabled.win);
  assert.equal(disabled.scripts.length + disabled.beacons.length, 0);
  for (const search of ['?no_track=1', '']) {
    const p = page({ search, clarity: 'not-valid' });
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(p.win, key, { get() { throw Error('denied'); } });
    }
    start(p.win);
    assert.equal(p.beacons.length, search ? 0 : 1);
    assert.equal(p.scripts.length, 0);
  }
});

test('an opt-out from another tab discards pending events and stops this visit even after a quick reset', () => {
  const p = page({ clarity: 'Test123' });
  const commands = [];
  start(p.win);
  p.win.clarity = command => commands.push(command);
  p.click();
  const key = 'muwing_no_track';
  p.win.localStorage.setItem(key, '1');
  p.win.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: '1' }));
  p.click();
  p.win.localStorage.removeItem(key);
  p.win.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: null }));
  p.visibility('hidden');
  p.visibility('visible');
  p.advance(15000);
  p.win.tick();
  assert.equal(p.beacons.length, 1);
  assert.deepEqual(commands, ['stop']);
});

test('v1 visit has the exact fields, one ID per page and one session per tab', async () => {
  const session = storage();
  const p = page({ search: '?utm_source=home&token=private&track_debug=1', session });
  p.win.document.referrer = 'https://example.org/?private=1#secret';
  start(p.win);
  assert.equal(p.beacons.length, 1);
  assert.equal(p.beacons[0].url, 'https://analytics.example/api/collect');
  assert.equal(p.beacons[0].blob.type, 'text/plain;charset=utf-8');
  const visit = await p.payload(0);
  assert.ok(visit.session_id && visit.visit_id && Number.isInteger(visit.started_at));
  assert.deepEqual(visit, {
    v: 1, site: 'portfolio', visit_id: visit.visit_id, session_id: visit.session_id,
    path: '/muwing-portfolio/', query: '?utm_source=home', title: 'Muwing', referrer: 'https://example.org/',
    device_type: 'mobile', os: 'iOS', browser: 'Safari',
    viewport_w: 400, viewport_h: 800, screen_w: 430, screen_h: 900,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, started_at: visit.started_at,
    active_ms: 0, max_scroll_pct: 20, events: [],
  });
  const next = page({ session });
  start(next.win);
  const revisit = await next.payload(0);
  assert.equal(revisit.session_id, visit.session_id);
  assert.notEqual(revisit.visit_id, visit.visit_id);
});

test('heartbeats send only changes, keep maximum depth and resume after page cache restoration', async () => {
  const p = page();
  start(p.win);
  p.win.tick();
  assert.equal(p.beacons.length, 1);
  p.win.scrollY = 2300;
  p.win.dispatchEvent(new Event('scroll'));
  p.win.scrollY = 0;
  p.win.tick();
  assert.equal((await p.payload(-1)).max_scroll_pct, 78);
  p.advance(15000);
  p.win.tick();
  assert.equal((await p.payload(-1)).active_ms, 15000);
  p.click();
  p.advance(100);
  p.visibility('hidden');
  const hidden = await p.payload(-1);
  assert.equal(hidden.active_ms, 15100);
  assert.equal(hidden.events.length, 1);
  p.advance(90000);
  p.win.tick();
  assert.equal(p.beacons.length, 4);
  p.visibility('visible');
  p.advance(500);
  p.win.dispatchEvent(new Event('pagehide'));
  const leaving = await p.payload(-1);
  assert.equal(leaving.active_ms, 15600);
  assert.deepEqual(leaving.events, []);
  assert.equal(leaving.visit_id, hidden.visit_id);
  p.advance(20000);
  p.win.dispatchEvent(new Event('pageshow'));
  p.advance(1000);
  p.win.tick();
  assert.equal((await p.payload(-1)).active_ms, 16600);
});

test('batches eight events, including a single bear hold, semantic targets and blank space', async () => {
  const p = page();
  start(p.win);
  p.win.scrollY = 800;
  for (let i = 0; i < 2; i++) {
    p.preloader.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: 30, clientY: 70, button: 0 }));
  }
  for (const [track, href] of [
    ['alice.hour.0730', 'assets/alice/morning.webp'], ['alice.prev'], ['alice.next'],
    ['alice.zoom', 'assets/alice/evening.webp'], ['header.publications', '#research'], ['alice.try_web', 'https://alice.fans/app/?private=1'],
  ]) {
    p.click({
      dataset: { track }, href: href && new URL(href, p.win.location).href,
      textContent: '体验网页版 ↗', getAttribute: () => null, querySelector: () => null,
    });
  }
  assert.equal(p.beacons.length, 1);
  p.click();
  assert.equal(p.beacons.length, 2);
  const { events } = await p.payload(1);
  assert.deepEqual(events.map(e => e.event_type), [
    'preloader_hold', 'alice_switch', 'alice_switch', 'alice_switch', 'alice_zoom', 'click', 'outbound', 'click',
  ]);
  assert.deepEqual(events[6], {
    event_type: 'outbound', target_key: 'alice.try_web', target_label: '体验网页版',
    target_href: 'https://alice.fans/app/', viewport_w: 400, viewport_h: 800,
    x_pct: 25, y_pct: 50, page_y_pct: 30, ts: events[6].ts,
  });
  assert.ok(Number.isInteger(events[6].ts));
  for (let i = 0; i < 130; i++) p.click();
  p.win.dispatchEvent(new Event('pagehide'));
  const batches = await Promise.all(p.beacons.map((_, i) => p.payload(i)));
  assert.equal(batches.flatMap(batch => batch.events).length, 120);
});

test('failed, unavailable and throwing beacons fall back to keepalive POST, swallowing fetch failures', async () => {
  for (const beacon of [undefined, () => false, () => { throw Error('denied'); }]) {
    const p = page();
    p.win.navigator.sendBeacon = beacon;
    const requests = [];
    p.win.fetch = (url, init) => {
      requests.push({ url, init });
      if (beacon) throw Error('offline');
      return Promise.reject(Error('offline'));
    };
    start(p.win);
    assert.equal(requests.length, 1);
    const { url, init } = requests[0];
    assert.equal(url, 'https://analytics.example/api/collect');
    assert.equal(JSON.parse(init.body).site, 'portfolio');
    assert.deepEqual(init, {
      method: 'POST', body: init.body, headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      keepalive: true, mode: 'cors',
    });
  }
});
