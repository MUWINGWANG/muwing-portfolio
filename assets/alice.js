// The five time links also lead to the original illustrations without JavaScript.
(() => {
  const gallery = document.querySelector('.alice-day');
  if (!gallery) return;
  const hours = [...gallery.querySelectorAll('.alice-hours a')];
  const zoom = gallery.querySelector('.alice-zoom');
  const photo = zoom.querySelector('img');
  const line = gallery.querySelector('.alice-caption p');
  const arrows = gallery.querySelector('.alice-arrows');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = hours.findIndex(item => item.hasAttribute('aria-current'));

  const viewer = document.createElement('dialog');
  viewer.className = 'alice-viewer';
  viewer.setAttribute('aria-label', 'Alice 的一天 · 插画大图');
  const full = document.createElement('img');
  full.className = 'alice-photo';
  const nav = arrows.cloneNode(true);
  const time = document.createElement('time');
  time.setAttribute('aria-live', 'polite');
  nav.firstElementChild.after(time);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'alice-close';
  close.setAttribute('aria-label', '关闭大图');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>';
  viewer.append(close, full, nav);

  function updateViewer() {
    full.src = zoom.href;
    full.alt = photo.alt;
    time.textContent = hours[current].querySelector('time').textContent;
  }
  function show(index) {
    const next = (index + hours.length) % hours.length;
    if (next === current) return;
    hours[current].removeAttribute('aria-current');
    current = next;
    const item = hours[current];
    item.setAttribute('aria-current', 'true');
    const thumb = item.querySelector('img');
    zoom.href = item.href;
    photo.src = thumb.currentSrc || item.href;
    photo.alt = thumb.alt;
    line.textContent = item.dataset.line;
    if (viewer.open) updateViewer();
    const visibleImage = viewer.open ? full : photo;
    if (!reduceMotion.matches && visibleImage.animate) {
      visibleImage.animate([{opacity:.72}, {opacity:1}], {duration:260, easing:'ease-out'});
    }
  }

  hours.forEach((item, index) => {
    item.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(index);
    });
  });
  [gallery, viewer].forEach(root => {
    root.querySelectorAll('[data-step]').forEach(button => {
      button.addEventListener('click', () => show(current + Number(button.dataset.step)));
    });
    root.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      show(current + (event.key === 'ArrowLeft' ? -1 : 1));
      if (hours.includes(event.target)) hours[current].focus({preventScroll:true});
    });
  });
  arrows.hidden = nav.hidden = false;

  // Keep vertical page scrolling and pinch zoom native. Suppress the tap after a swipe.
  [zoom, full].forEach(surface => {
    let start = null;
    let swiped = false;
    surface.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
      swiped = false;
    }, {passive:true});
    surface.addEventListener('touchcancel', () => { start = null; });
    surface.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) < 35 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      swiped = true;
      show(current + (dx < 0 ? 1 : -1));
    }, {passive:true});
    surface.addEventListener('click', event => {
      if (swiped && event.detail) event.preventDefault();
    });
  });

  if (typeof viewer.showModal !== 'function') return;
  document.body.append(viewer);
  zoom.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    updateViewer();
    viewer.showModal();
  });
  close.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
})();
