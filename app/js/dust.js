/* Small touch helpers: long-press menu and the "turn to dust" remove animation. */

/** Call fn(x, y) when the element is held ~0.5 s (touch or mouse), or right-clicked. A plain tap does nothing. */
export function onLongPress(el, fn, ms = 480) {
  let t = null, sx = 0, sy = 0;
  const start = e => {
    const p = e.touches ? e.touches[0] : e; sx = p.clientX; sy = p.clientY;
    el.classList.add('pressing');
    t = setTimeout(() => { t = null; el.classList.remove('pressing'); if (navigator.vibrate) navigator.vibrate(15); fn(sx, sy); }, ms);
  };
  const cancel = () => { if (t) clearTimeout(t); t = null; el.classList.remove('pressing'); };
  const move = e => { const p = e.touches ? e.touches[0] : e; if (Math.abs(p.clientX - sx) > 8 || Math.abs(p.clientY - sy) > 8) cancel(); };
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('touchmove', move, { passive: true });
  el.addEventListener('touchend', cancel); el.addEventListener('touchcancel', cancel);
  el.addEventListener('mousedown', e => { if (e.button === 0) start(e); });
  el.addEventListener('mousemove', e => t && move(e));
  el.addEventListener('mouseup', cancel); el.addEventListener('mouseleave', cancel);
  el.addEventListener('contextmenu', e => { e.preventDefault(); cancel(); fn(e.clientX, e.clientY); });
}

/** Small floating menu at (x, y). items: [{ label, cls, fn }]. Closes on any outside tap. */
export function popMenu(x, y, items) {
  document.querySelectorAll('.pop-menu').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'pop-menu';
  m.innerHTML = items.map((it, i) => `<button type="button" class="${it.cls || ''}" data-i="${i}">${it.label}</button>`).join('');
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(x - w / 2, innerWidth - w - 8)) + 'px';
  m.style.top = Math.max(8, y - h - 14 < 8 ? y + 14 : y - h - 14) + 'px';
  const off = e => { if (!m.contains(e.target)) close(); };
  const close = () => { m.remove(); document.removeEventListener('pointerdown', off, true); };
  m.querySelectorAll('button').forEach(b => b.onclick = () => { close(); items[+b.dataset.i].fn(); });
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
  return close;
}

/** The row breaks into small dots that drift away (left to right), then the gap closes. */
export function dust(el) {
  return new Promise(done => {
    const r = el.getBoundingClientRect();
    if (!r.width || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.remove(); return done(); }
    const cv = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), pad = 60;
    cv.width = (r.width + pad * 2) * dpr; cv.height = (r.height + pad * 2) * dpr;
    Object.assign(cv.style, { position: 'fixed', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px', pointerEvents: 'none', zIndex: 70 });
    document.body.appendChild(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const ink = getComputedStyle(el).color || '#1b2a4a', cols = [ink, ink, '#c9d2e3', '#e3e8f2', '#9aa3b5'];
    const N = Math.min(900, Math.round(r.width * r.height / 14)), P = [];
    for (let i = 0; i < N; i++) {
      const x = Math.random() * r.width, y = Math.random() * r.height;
      P.push({ x: x + pad, y: y + pad, vx: 0.6 + Math.random() * 1.8, vy: -0.9 + Math.random() * 1.1, s: 1 + Math.random() * 1.8,
        c: cols[(Math.random() * cols.length) | 0], d: (x / r.width) * 380 + Math.random() * 120 });
    }
    const T = 950, t0 = performance.now();
    el.style.transition = 'clip-path 520ms linear, opacity 520ms linear';
    el.style.clipPath = 'inset(0 0 0 0)';
    requestAnimationFrame(() => { el.style.clipPath = 'inset(0 0 0 100%)'; el.style.opacity = '.15'; });
    const step = now => {
      const t = now - t0; g.clearRect(0, 0, cv.width, cv.height);
      for (const p of P) {
        const k = t - p.d; if (k < 0) continue;
        const a = Math.max(0, 1 - k / 520); if (!a) continue;
        g.globalAlpha = a; g.fillStyle = p.c;
        g.fillRect(p.x + p.vx * k / 16, p.y + p.vy * k / 16 - (k * k) / 9000, p.s, p.s);
      }
      if (t < T) requestAnimationFrame(step);
      else {
        cv.remove();
        const h = el.offsetHeight;
        Object.assign(el.style, { overflow: 'hidden', height: h + 'px', transition: 'height 220ms ease, margin 220ms ease, padding 220ms ease' });
        requestAnimationFrame(() => Object.assign(el.style, { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px' }));
        setTimeout(() => { el.remove(); done(); }, 240);
      }
    };
    requestAnimationFrame(step);
  });
}
