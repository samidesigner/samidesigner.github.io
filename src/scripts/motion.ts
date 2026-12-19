// Motion layer. Every effect here is an extra on top of a page that already
// works: smooth scrolling, the intro counter, the light/dark tone shift,
// rolling button labels, the marquee, the pointer-weighted hero name and card tilt.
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

/* ---------- Intro counter ---------- */
function initIntro() {
  if (!root.classList.contains('intro-run')) return;
  const count = document.querySelector<HTMLElement>('[data-intro-count]');
  const start = performance.now();
  const dur = 1400;
  const tick = (t: number) => {
    const k = Math.min(1, (t - start) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    if (count) count.textContent = String(Math.round(eased * 100)).padStart(3, '0');
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.setTimeout(() => {
    root.classList.remove('intro-run');
    document.querySelector('[data-intro]')?.remove();
  }, 2900);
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

/* ---------- Marquee speeds up and reverses with the scroll ---------- */
function initMarquee() {
  const track = document.querySelector<HTMLElement>('[data-marquee]');
  if (!track || reduceMotion) return;
  const anim = track.getAnimations()[0];
  if (!anim) return;
  let lastY = window.scrollY;
  let vel = 0;
  let dir = 1;
  const loop = () => {
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;
    if (Math.abs(dy) > 0.5) dir = dy > 0 ? 1 : -1;
    vel += (Math.min(Math.abs(dy), 80) - vel) * 0.12;
    anim.playbackRate = dir * (1 + vel * 0.12);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* ---------- Hero name: letters get bolder near the pointer ---------- */
function initWeight() {
  const name = document.querySelector<HTMLElement>('[data-weight]');
  if (!name || reduceMotion || !finePointer) return;
  // The heading carries an aria-label, so splitting the letters keeps it readable.
  const lines = name.querySelectorAll<HTMLElement>('.line-mask > span');
  const chars: HTMLElement[] = [];
  lines.forEach((line) => {
    [...line.childNodes].forEach((n) => {
      if (n.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      [...n.textContent!].forEach((c) => {
        const s = document.createElement('span');
        s.className = 'ch';
        s.setAttribute('aria-hidden', 'true');
        s.textContent = c;
        frag.append(s);
        chars.push(s);
      });
      n.parentNode!.replaceChild(frag, n);
    });
  });
  // Screen readers still read the whole word from the heading's text.
  let raf = 0;
  let px = -9999, py = -9999;
  const update = () => {
    raf = 0;
    chars.forEach((c) => {
      const r = c.getBoundingClientRect();
      const d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2));
      const k = Math.max(0, 1 - d / 320);
      c.style.setProperty('--w', String(Math.round(600 - 380 * k * k)));
    });
  };
  const hero = name.closest('section') || document.body;
  hero.addEventListener('pointermove', (e) => {
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(update);
  });
  hero.addEventListener('pointerleave', () => { px = py = -9999; if (!raf) raf = requestAnimationFrame(update); });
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

/* ---------- Badge spins faster while scrolling ---------- */
function initBadge() {
  const ring = document.querySelector<SVGElement>('[data-badge-ring]');
  if (!ring || reduceMotion) return;
  const anim = ring.getAnimations()[0];
  if (!anim) return;
  let lastY = window.scrollY, v = 0;
  const loop = () => {
    const dy = window.scrollY - lastY;
    lastY = window.scrollY;
    v += (Math.min(Math.abs(dy), 60) - v) * 0.1;
    anim.playbackRate = 1 + v * 0.25;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

initSmoothScroll();
initIntro();
initTone();
initProgress();
initRoll();
initMarquee();
initWeight();
initTilt();
initBadge();
initLocalTime();
