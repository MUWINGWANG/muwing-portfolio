// Opening preloader: the bear rides his bike along a progress bar from left to right, the title stays put
// above him and a counter runs 000 → 100. Press and hold anywhere (or hold Space / Enter) and he pedals
// faster, the bar fills faster, and he flushes red and starts to sweat. When the bar is full the curtain fades, the headline's words rise out of
// their own masks and the header items drift up one by one (the reveal timings are filipfelbar.com's).
(() => {
  const root = document.documentElement;
  const pre = document.querySelector('[data-preloader]');
  if (!root.classList.contains('intro') || !pre) { pre?.remove(); return; }
  window.__intro = true;

  const RIDE = 3.0;                                              // seconds for the whole ride at normal speed
  const BOOST = 3;                                               // speed multiple while held
  const OSMO = 'cubic-bezier(.625,.05,0,1)';                     // the reference's house ease
  const ms = s => s * 1000;
  const rise = (el, from, opts) => el.animate([{ transform: `translateY(${from}%)` }, { transform: 'none' }], { fill: 'backwards', ...opts });

  // Wrap each unit in a mask so it rises from below its own baseline.
  const mask = (text, cls) => {
    const outer = document.createElement('span'); outer.className = `mask ${cls}`;
    const inner = document.createElement('span'); inner.textContent = text;
    outer.append(inner); return [outer, inner];
  };
  const splitInto = (el, units, cls) => {
    const inners = [];
    el.replaceChildren(...units.map(u => {
      if (/^\s+$/.test(u)) return document.createTextNode(u);
      const [outer, inner] = mask(u, cls); inners.push(inner); return outer;
    }));
    return inners;
  };
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const words = text => seg ? [...seg.segment(text)].map(s => s.segment) : text.split(/(\s+)/).filter(Boolean);

  // Headline words, split now so the reveal below only has to start them.
  const h1 = document.querySelector('.hero h1');
  const units = [];
  const walk = node => [...node.childNodes].forEach(n => {
    if (n.nodeType === 3) { if (n.textContent.trim()) { const box = document.createElement('span'); units.push(...splitInto(box, words(n.textContent), 'word')); n.replaceWith(...box.childNodes); } }
    else if (n.nodeName !== 'BR') walk(n);
  });
  walk(h1);

  // ---- the ride -------------------------------------------------------------------------------------------
  const ride = pre.querySelector('[data-ride]');
  const bear = pre.querySelector('[data-bear]');
  const whirl = pre.querySelector('[data-whirl]');
  const sweat = pre.querySelector('[data-sweat]');
  const counter = pre.querySelector('[data-preloader-counter]');

  // The bear is the 8-frame pedalling loop of the sticker (assets/bear-ride.webp, frames side by side; the notes are a
  // separate sheet so they can fade out, and bear-head-mask.webp holds the head outline of each frame for the flush).
  const FRAMES = 8, FPS = 14;

  // Sweat flung off the head, in sprite pixels: starts on the head's rim, flies outward, bends down.
  const HEAD = { x: 108, y: 78, r: 64 };
  const NS = 'http://www.w3.org/2000/svg';
  const DROP = 'M0-9C4-3 6 0 6 3.500A6 6 0 0 1-6 3.500C-6 0-4-3 0-9Z';
  [-168, -146, -124, -102, -80, -58, -36, -14, 8, 172].forEach((deg, k) => {
    const a = deg * Math.PI / 180, dist = 38 + (k * 7 % 5) * 7;
    const start = document.createElementNS(NS, 'g');
    start.setAttribute('transform', `translate(${(HEAD.x + HEAD.r * Math.cos(a)).toFixed(1)} ${(HEAD.y + HEAD.r * Math.sin(a)).toFixed(1)})`);
    const fly = document.createElementNS(NS, 'g');
    fly.setAttribute('class', 'fling');
    fly.style.cssText = `--dx:${(dist * Math.cos(a)).toFixed(1)}px;--dy:${(dist * Math.sin(a)).toFixed(1)}px;--g:${16 + (k % 3) * 6}px;--s:${(.85 + (k % 4) * .12).toFixed(2)};--t:${(.62 + (k % 5) * .07).toFixed(2)}s;animation-delay:${(-k * .083).toFixed(2)}s`;
    const rot = document.createElementNS(NS, 'g');
    rot.setAttribute('transform', `rotate(${(deg - 90).toFixed(0)})`);          // the pointed end trails behind the flight
    const d = document.createElementNS(NS, 'path');
    d.setAttribute('d', DROP); d.setAttribute('fill', '#9fd9fb'); d.setAttribute('stroke', '#3a8cc2'); d.setAttribute('stroke-width', '2'); d.setAttribute('stroke-linejoin', 'round');
    rot.append(d); fly.append(rot); start.append(fly); sweat.append(start);
  });

  let held = false;
  const hold = on => { held = on; };
  pre.addEventListener('pointerdown', e => { if (e.button === 0 || e.pointerType !== 'mouse') hold(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => pre.addEventListener(t, () => hold(false)));
  addEventListener('blur', () => hold(false));
  addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { hold(true); if (pre.isConnected) e.preventDefault(); } });
  addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') hold(false); });
  pre.addEventListener('contextmenu', e => e.preventDefault());

  let p = 0, speed = 1, phase = 0, shown = -1, stripe = 0, last = performance.now(), done = false;
  const frame = now => {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    speed += ((held ? BOOST : 1) - speed) * Math.min(dt * 7, 1);  // ease into and out of the boost
    p = Math.min(p + dt * speed / RIDE, 1);
    const heat = Math.min(Math.max((speed - 1) / (BOOST - 1), 0), 1);   // 0 cruising → 1 flat out

    phase += dt * speed * FPS;                                    // pedals faster when held
    const i = Math.floor(phase) % FRAMES;
    if (i !== shown) { shown = i; bear.style.setProperty('--fx', `${(i / (FRAMES - 1)) * 100}%`); }
    bear.style.setProperty('--heat', heat.toFixed(3));            // head flush: builds as he strains, fades after he lets up
    bear.style.setProperty('--calm', Math.max(1 - heat * 2.5, 0).toFixed(3));   // the notes go quiet once he's really pushing
    const spin = Math.min(Math.max((heat - .4) / .4, 0), 1);      // feet blur into a spinning circle
    whirl.style.opacity = spin.toFixed(2);
    pre.classList.toggle('hot', heat > .55);                      // sweat only flies while he's flat out

    stripe = (stripe + dt * speed * 38) % 52;                     // the bar's stripes slide along with the ride
    ride.style.setProperty('--o', stripe.toFixed(2));
    ride.style.setProperty('--p', p.toFixed(4));
    counter.textContent = String(Math.round(p * 100)).padStart(3, '0');
    pre.classList.toggle('boost', speed > 1.6);

    if (p < 1) requestAnimationFrame(frame);
    else if (!done) { done = true; setTimeout(reveal, 220); }     // let the full bar register
  };
  // Don't start riding until the bear's pictures are in (first visit, slow network): otherwise the bar would run with no bear on it.
  const pics = ['assets/bear-ride.webp', 'assets/bear-notes.webp', 'assets/bear-head-mask.webp', 'assets/favicon-192.png'];
  const loaded = Promise.all(pics.map(u => new Promise(res => {
    const im = new Image(); im.onload = im.onerror = res; im.src = u;
    if (im.decode) im.decode().then(res, res);
  })));
  Promise.race([loaded, new Promise(r => setTimeout(r, 10000))]).then(() => {
    ride.classList.add('ready'); last = performance.now(); requestAnimationFrame(frame);
  });

  // ---- reveal ---------------------------------------------------------------------------------------------
  function reveal() {
    hold(false);
    window.scrollTo(0, 0); root.classList.add('intro-reveal');

    // Headline: each word 0.8 s, spread over 0.5 s, from reveal + 0.1 s.
    units.forEach((w, i) => rise(w, 150, { duration: 800, delay: ms(.1 + .5 * i / Math.max(units.length - 1, 1)), easing: OSMO }));

    // Header items: 0.7 s each, 0.05 s apart, from reveal + 0.2 s.
    document.querySelectorAll('.header-cell > :not(ul), .header-cell li').forEach((el, i) => el.animate(
      [{ opacity: 0, transform: 'translateY(40%)' }, { opacity: 1, transform: 'none' }],
      { duration: 700, delay: ms(.2 + .05 * i), easing: OSMO, fill: 'backwards' }));

    // The curtain fades over 0.6 s and is removed; the page scrolls again.
    pre.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' })
      .finished.then(() => { pre.remove(); root.classList.remove('intro', 'intro-reveal'); history.scrollRestoration = 'auto'; });   // so Back returns to the same spot
  }
})();
