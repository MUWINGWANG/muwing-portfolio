// Opening preloader: the bear rides his bike along a progress bar from left to right, the title stays put
// above him and a counter runs 000 → 100. Press and hold anywhere (or hold Space / Enter) and he pedals
// faster, the bar fills faster. When the bar is full the curtain fades, the headline's words rise out of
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
  const head = pre.querySelector('[data-head]');
  const counter = pre.querySelector('[data-preloader-counter]');
  const wheels = [...pre.querySelectorAll('[data-wheel]')].map(g => ({ g, c: g.dataset.wheel }));

  let held = false;
  const hold = on => { held = on; };
  pre.addEventListener('pointerdown', e => { if (e.button === 0 || e.pointerType !== 'mouse') hold(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => pre.addEventListener(t, () => hold(false)));
  addEventListener('blur', () => hold(false));
  addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { hold(true); if (pre.isConnected) e.preventDefault(); } });
  addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') hold(false); });
  pre.addEventListener('contextmenu', e => e.preventDefault());

  let p = 0, speed = 1, wheelA = 0, bobA = 0, swayA = 0, stripe = 0, last = performance.now(), done = false;
  const frame = now => {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    speed += ((held ? BOOST : 1) - speed) * Math.min(dt * 7, 1);  // ease into and out of the boost
    p = Math.min(p + dt * speed / RIDE, 1);

    wheelA += dt * speed * 1.3 * 360;                             // wheel turns ≈ ground covered
    bobA += dt * speed * 1.4 * 2 * Math.PI;
    // The art is mirrored to face right, so a clockwise roll is a negative angle in its own coordinates.
    wheels.forEach(({ g, c }) => g.setAttribute('transform', `rotate(${(-wheelA % 360).toFixed(1)} ${c})`));
    const bob = Math.sin(bobA * 2) * speed ** .5;                 // a little bounce on the saddle, bigger when pedalling hard
    bear.style.transform = `translateY(${(-Math.abs(bob) * 1.6).toFixed(2)}px) rotate(${(Math.sin(bobA) * .8 * speed ** .5).toFixed(2)}deg)`;

    // Head: sways side to side and nods, a happy hummer; a little livelier while pedalling hard.
    swayA += dt * (1 + (speed - 1) * .5) * 2 * Math.PI * .85;
    head.setAttribute('transform', `translate(0 ${(Math.sin(swayA * 2) * 2).toFixed(2)}) rotate(${(Math.sin(swayA) * 4.5).toFixed(2)} 150 150)`);

    stripe = (stripe + dt * speed * 26) % 34;                     // the bar's stripes slide along with the ride
    ride.style.setProperty('--o', stripe.toFixed(2));
    ride.style.setProperty('--p', p.toFixed(4));
    counter.textContent = String(Math.round(p * 100)).padStart(3, '0');
    pre.classList.toggle('boost', speed > 1.6);

    if (p < 1) requestAnimationFrame(frame);
    else if (!done) { done = true; setTimeout(reveal, 220); }     // let the full bar register
  };
  requestAnimationFrame(frame);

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
