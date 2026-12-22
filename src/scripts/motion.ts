// Motion layer. Every effect here is an extra on top of a page that already
// works: smooth scrolling, the light/dark tone shift, rolling button labels
// and card tilt.
// Nothing runs for people who prefer reduced motion, and touch devices get
// only the effects that make sense without a mouse.

import Lenis from 'lenis';

const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

declare global {
  interface Window { __lenis?: Lenis }
}

/* ---------- Smooth scroll ---------- */
function initSmoothScroll() {
  if (reduceMotion || !finePointer) return;
  const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, anchors: { offset: -80 } });
  window.__lenis = lenis;
  const raf = (t: number) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  // Pause while the lightbox or the mobile menu is open.
  new MutationObserver(() => {
    const locked = root.classList.contains('lb-open') || root.classList.contains('menu-open') || root.classList.contains('cm-open');
    if (locked) lenis.stop(); else lenis.start();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
}

/* ---------- Light / dark tone follows the section in view ---------- */
function initTone() {
  const sections = [...document.querySelectorAll<HTMLElement>('[data-tone]')];
  if (!sections.length) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const mid = window.innerHeight * 0.55;
    let tone = 'light';
    for (const s of sections) {
      const r = s.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) { tone = s.dataset.tone || 'light'; break; }
    }
    if (root.dataset.tone !== tone) root.dataset.tone = tone;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
}

/* ---------- Scroll progress ---------- */
function initProgress() {
  const bar = document.querySelector<HTMLElement>('[data-progress]');
  if (!bar) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.setProperty('--p', max > 0 ? (window.scrollY / max).toFixed(4) : '0');
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

/* ---------- Rolling labels: the text slides up and a copy slides in ---------- */
function initRoll() {
  if (reduceMotion) return;
  const targets = document.querySelectorAll<HTMLElement>('.btn:not([data-copy]), .nav__link');
  targets.forEach((el) => {
    // A plain <span> label (like the CV button) or the first text node.
    let host: Node | null = null;
    const plainSpan = [...el.children].find((c) => c.tagName === 'SPAN' && !c.className && !c.hasAttribute('aria-hidden'));
    if (plainSpan) host = plainSpan.firstChild;
    else host = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim()) || null;
    if (!host || !host.textContent!.trim()) return;
    const text = host.textContent!.trim();
    const wrap = document.createElement('span');
    wrap.className = 'roll';
    const a = document.createElement('span');
    a.className = 'roll__a';
    a.textContent = text;
    const b = document.createElement('span');
    b.className = 'roll__b';
    b.setAttribute('aria-hidden', 'true');
    b.textContent = text;
    wrap.append(a, b);
    const trailing = host.textContent!.endsWith(' ') ? ' ' : '';
    host.parentNode!.replaceChild(wrap, host);
    if (trailing) wrap.after(document.createTextNode(' '));
  });
}

/* ---------- Project images tilt toward the pointer ---------- */
function initTilt() {
  if (reduceMotion || !finePointer) return;
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach((el) => {
    el.classList.add('tilt');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      el.style.setProperty('--ry', `${((x - 0.5) * 5).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
      el.style.setProperty('--lx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--ly', `${(y * 100).toFixed(1)}%`);
    });
    el.addEventListener('pointerleave', () => {
      el.classList.remove('is-tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });
}

/* ---------- Sami's local time in the footer ---------- */
function initLocalTime() {
  const els = document.querySelectorAll<HTMLElement>('[data-local-time]');
  if (!els.length) return;
  const fmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' });
  const tick = () => els.forEach((el) => { el.textContent = `It's ${fmt.format(new Date())} for me in Pakistan`; });
  tick();
  window.setInterval(tick, 30000);
}

initSmoothScroll();
initTone();
initProgress();
initRoll();
initTilt();
initLocalTime();
