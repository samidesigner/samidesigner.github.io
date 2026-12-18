// Site interactions. Everything here is progressive: the site works fully
// without JavaScript, and motion is skipped for people who prefer less of it.

import { initLightbox } from './lightbox';
import { initDeck } from './deck';
import { initArchive } from './archive';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/* ---------- Header: hide on scroll down, show on scroll up ---------- */
function initHeader() {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  let lastY = window.scrollY;
  let ticking = false;
  const update = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 24);
    const menuOpen = document.documentElement.classList.contains('menu-open');
    if (!menuOpen && !header.contains(document.activeElement)) {
      header.classList.toggle('is-hidden', y > 320 && y > lastY + 4);
      if (y < lastY - 4) header.classList.remove('is-hidden');
    }
    lastY = y;
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) requestAnimationFrame(update);
    ticking = true;
  }, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('is-hidden'));
  update();
}

/* ---------- Mobile menu ---------- */
function initMenu() {
  const btn = document.querySelector<HTMLButtonElement>('[data-menu-btn]');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (!btn || !menu) return;
  const setOpen = (open: boolean) => {
    btn.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
      menu.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    } else {
      menu.classList.remove('is-open');
      window.setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, reduceMotion ? 0 : 600);
    }
  };
  btn.addEventListener('click', () => setOpen(btn.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      btn.focus();
    }
    if (e.key === 'Tab' && btn.getAttribute('aria-expanded') === 'true') {
      const focusables = [btn, ...menu.querySelectorAll<HTMLElement>('a, button')];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.matchMedia('(min-width: 861px)').addEventListener('change', (m) => { if (m.matches) setOpen(false); });
}

/* ---------- Scroll reveals ---------- */
function initReveal() {
  const els = document.querySelectorAll<HTMLElement>('[data-reveal], [data-lines]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  // Masked items start fully clipped, and some browsers then never report them
  // as visible. So each one is watched through its parent, which is never clipped.
  const owners = new Map<Element, HTMLElement[]>();
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        (owners.get(entry.target) || []).forEach((el) => el.classList.add('is-in'));
        owners.delete(entry.target);
        io.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0 }
  );
  const watch = (el: HTMLElement) => {
    const target = el.dataset.reveal === 'mask' && el.parentElement ? el.parentElement : el;
    const list = owners.get(target);
    if (list) list.push(el);
    else { owners.set(target, [el]); io.observe(target); }
  };
  const wait = document.documentElement.classList.contains('intro-run') ? 1650 : 0;
  els.forEach((el) => {
    // Anything already on screen at load is shown straight away.
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.95 && r.bottom > 0) {
      window.setTimeout(() => requestAnimationFrame(() => el.classList.add('is-in')), wait);
    } else watch(el);
  });
}

/* ---------- Magnetic buttons (desktop) ---------- */
function initMagnetic() {
  if (!finePointer || reduceMotion) return;
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const strength = 0.28;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * strength;
      const y = (e.clientY - r.top - r.height / 2) * strength;
      el.classList.add('is-magnet');
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('is-magnet'); el.style.transform = ''; });
  });
}

/* ---------- Custom cursor: dot, trailing ring, and a label over projects ---------- */
function initCursor() {
  const cursor = document.querySelector<HTMLElement>('[data-cursor-el]');
  const label = cursor?.querySelector<HTMLElement>('[data-cursor-label]');
  const dot = cursor?.querySelector<HTMLElement>('[data-cursor-dot]');
  const ring = cursor?.querySelector<HTMLElement>('[data-cursor-ring]');
  if (!cursor || !label || !dot || !ring || !finePointer || reduceMotion) return;
  document.documentElement.classList.add('has-cursor');
  let x = -200, y = -200, rx = x, ry = y, lx = x, ly = y, raf = 0, active = false;
  const loop = () => {
    rx += (x - rx) * 0.2;
    ry += (y - ry) * 0.2;
    lx += (x - lx) * 0.14;
    ly += (y - ly) * 0.14;
    dot.style.translate = `${x}px ${y}px`;
    ring.style.translate = `${rx.toFixed(1)}px ${ry.toFixed(1)}px`;
    label.style.translate = `${lx.toFixed(1)}px ${ly.toFixed(1)}px`;
    raf = Math.abs(x - rx) + Math.abs(y - ry) + Math.abs(x - lx) + Math.abs(y - ly) > 0.4 ? requestAnimationFrame(loop) : 0;
  };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX;
    y = e.clientY;
    cursor.classList.remove('is-hidden');
    const el = e.target as HTMLElement;
    const t = el.closest<HTMLElement>('[data-cursor]');
    const on = !!t;
    if (on) label.textContent = t!.dataset.cursor || 'View';
    if (on !== active) {
      active = on;
      cursor.classList.toggle('is-on', on);
    }
    cursor.classList.toggle('is-link', !on && !!el.closest('a, button, [role="button"], label, select'));
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
  window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
  document.addEventListener('pointerleave', () => { active = false; cursor.classList.remove('is-on'); cursor.classList.add('is-hidden'); });
}

/* ---------- Subtle parallax ---------- */
function initParallax() {
  if (reduceMotion) return;
  const els = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
  if (!els.length) return;
  let ticking = false;
  const update = () => {
    const vh = window.innerHeight;
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const speed = parseFloat(el.dataset.parallax || '0.08');
      const offset = (r.top + r.height / 2 - vh / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

/* ---------- Copy email ---------- */
function initCopy() {
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    const label = btn.querySelector<HTMLElement>('[data-copy-label]');
    const status = btn.parentElement?.querySelector<HTMLElement>('[data-copy-status]');
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      }
      if (label) label.textContent = ok ? 'Copied to clipboard' : 'Press Ctrl+C to copy';
      if (status) status.textContent = ok ? `Email address ${text} copied` : '';
      btn.classList.toggle('is-copied', ok);
      window.setTimeout(() => {
        if (label) label.textContent = 'Copy email';
        btn.classList.remove('is-copied');
      }, 2200);
    });
  });
}

/* ---------- Back to top ---------- */
function initBackTop() {
  document.querySelectorAll<HTMLAnchorElement>('[data-back-top]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const lenis = (window as unknown as { __lenis?: { scrollTo: (t: number, o?: object) => void } }).__lenis;
      if (lenis) lenis.scrollTo(0, { duration: 1.6 });
      else window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      document.querySelector<HTMLElement>('.brand')?.focus({ preventScroll: true });
    })
  );
}

/* ---------- Hover previews for list rows (desktop) ---------- */
function initHoverPreview() {
  const box = document.querySelector<HTMLElement>('[data-preview-box]');
  if (!box || !finePointer) return;
  const img = box.querySelector('img')!;
  let x = 0, y = 0, cx = 0, cy = 0, raf = 0, on = false;
  const loop = () => {
    cx += (x - cx) * 0.16;
    cy += (y - cy) * 0.16;
    box.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    raf = on || Math.abs(x - cx) > 0.5 ? requestAnimationFrame(loop) : 0;
  };
  document.querySelectorAll<HTMLElement>('[data-preview]').forEach((row) => {
    row.addEventListener('pointerenter', (e) => {
      const src = row.dataset.preview!;
      if (img.getAttribute('src') !== src) img.src = src;
      on = true;
      x = cx = e.clientX;
      y = cy = e.clientY;
      box.classList.add('is-on');
      if (!raf) raf = requestAnimationFrame(loop);
    });
    row.addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; });
    row.addEventListener('pointerleave', () => { on = false; box.classList.remove('is-on'); });
  });
}

/* ---------- Keep scroll position when coming back to a page ---------- */
function initScrollMemory() {
  const key = `scroll:${location.pathname}${location.search}`;
  window.addEventListener('pagehide', () => sessionStorage.setItem(key, String(window.scrollY)));
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type === 'back_forward') {
    const y = Number(sessionStorage.getItem(key) || 0);
    if (y && Math.abs(window.scrollY - y) > 40) window.scrollTo(0, y);
  }
}

/* ---------- "All work" goes back to the exact archive view when possible ---------- */
function initBackLinks() {
  document.querySelectorAll<HTMLAnchorElement>('[data-back]').forEach((a) =>
    a.addEventListener('click', (e) => {
      try {
        const ref = new URL(document.referrer);
        const target = new URL(a.href);
        if (ref.origin === location.origin && ref.pathname === target.pathname && history.length > 1) {
          e.preventDefault();
          history.back();
        }
      } catch { /* no referrer: follow the link */ }
    })
  );
}

initBackLinks();
initHeader();
initMenu();
initReveal();
initMagnetic();
initCursor();
initParallax();
initCopy();
initBackTop();
initHoverPreview();
initDeck();
initArchive();
initLightbox();
initScrollMemory();
