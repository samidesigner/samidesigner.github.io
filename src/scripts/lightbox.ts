// Full-screen image viewer for project galleries.
// Keyboard: ← → to move, + / − or Z to zoom, Esc to close.
// Touch: swipe to move, tap or pinch to zoom, drag to pan, swipe down to close.

interface Item {
  el: HTMLAnchorElement;
  src: string;
  srcset: string;
  w: number;
  h: number;
  alt: string;
}

export function initLightbox() {
  const triggers = [...document.querySelectorAll<HTMLAnchorElement>('[data-lightbox]')];
  if (!triggers.length) return;

  const items: Item[] = triggers.map((el) => {
    const img = el.querySelector('img');
    return {
      el,
      src: el.href,
      srcset: img?.getAttribute('srcset') || '',
      w: Number(img?.getAttribute('width') || 1),
      h: Number(img?.getAttribute('height') || 1),
      alt: img?.getAttribute('alt') || '',
    };
  });

  const dlg = document.createElement('dialog');
  dlg.className = 'lb';
  dlg.setAttribute('aria-label', 'Image viewer');
  dlg.innerHTML = `
    <div class="lb__bar">
      <p class="lb__count label" aria-live="polite"></p>
      <div class="lb__tools">
        <button class="lb__btn" type="button" data-lb-zoom aria-label="Zoom in" aria-pressed="false">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m11.5 11.5 4.5 4.5M5 7.5h5M7.5 5v5" stroke="currentColor" stroke-width="1.5" data-plus/></svg>
        </button>
        <button class="lb__btn" type="button" data-lb-close aria-label="Close viewer">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="m3 3 12 12M15 3 3 15" stroke="currentColor" stroke-width="1.5"/></svg>
        </button>
      </div>
    </div>
    <div class="lb__stage" data-lb-stage>
      <img class="lb__img" alt="" draggable="false" data-lb-img />
    </div>
    <p class="lb__caption" data-lb-caption></p>
    <button class="lb__nav lb__nav--prev" type="button" data-lb-prev aria-label="Previous image">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M14 4 7 11l7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
    </button>
    <button class="lb__nav lb__nav--next" type="button" data-lb-next aria-label="Next image">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="m8 4 7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
    </button>`;
  document.body.appendChild(dlg);

  const stage = dlg.querySelector<HTMLElement>('[data-lb-stage]')!;
  const img = dlg.querySelector<HTMLImageElement>('[data-lb-img]')!;
  const count = dlg.querySelector<HTMLElement>('.lb__count')!;
  const caption = dlg.querySelector<HTMLElement>('[data-lb-caption]')!;
  const zoomBtn = dlg.querySelector<HTMLButtonElement>('[data-lb-zoom]')!;

  let index = 0;
  let scale = 1, tx = 0, ty = 0;
  let opener: HTMLElement | null = null;

  const apply = (animate = true) => {
    img.style.transition = animate ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    const zoomed = scale > 1.01;
    dlg.classList.toggle('is-zoomed', zoomed);
    zoomBtn.setAttribute('aria-pressed', String(zoomed));
    zoomBtn.setAttribute('aria-label', zoomed ? 'Zoom out' : 'Zoom in');
  };
  const clamp = () => {
    const r = img.getBoundingClientRect();
    const baseW = r.width / scale, baseH = r.height / scale;
    const maxX = Math.max(0, (baseW * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (baseH * scale - stage.clientHeight) / 2);
    tx = Math.min(maxX, Math.max(-maxX, tx));
    ty = Math.min(maxY, Math.max(-maxY, ty));
  };
  const reset = () => { scale = 1; tx = 0; ty = 0; apply(false); };
  const zoomTo = (s: number, cx?: number, cy?: number) => {
    const r = stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2);
    const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    const k = s / scale;
    tx = px - (px - tx) * k;
    ty = py - (py - ty) * k;
    scale = s;
    if (scale <= 1.01) { scale = 1; tx = 0; ty = 0; }
    clamp();
    apply();
  };

  const show = (i: number) => {
    index = (i + items.length) % items.length;
    const it = items[index];
    reset();
    img.removeAttribute('src');
    img.width = it.w;
    img.height = it.h;
    img.srcset = it.srcset;
    img.sizes = '(min-width: 1200px) 90vw, 100vw';
    img.src = it.src;
    img.alt = it.alt;
    caption.textContent = it.alt;
    count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
    // Preload neighbours.
    [index + 1, index - 1].forEach((j) => {
      const n = items[(j + items.length) % items.length];
      const p = new Image();
      p.sizes = '100vw';
      p.srcset = n.srcset;
    });
  };
  const open = (i: number, from: HTMLElement) => {
    opener = from;
    show(i);
    dlg.showModal();
    document.documentElement.classList.add('lb-open');
  };
  const close = () => {
    dlg.close();
  };
  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('lb-open');
    reset();
    opener?.focus({ preventScroll: true });
  });

  triggers.forEach((t, i) =>
    t.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      open(i, t);
    })
  );
  dlg.querySelector('[data-lb-prev]')!.addEventListener('click', () => show(index - 1));
  dlg.querySelector('[data-lb-next]')!.addEventListener('click', () => show(index + 1));
  dlg.querySelector('[data-lb-close]')!.addEventListener('click', close);
  zoomBtn.addEventListener('click', () => zoomTo(scale > 1.01 ? 1 : 2.2));
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
    else if (e.key === '+' || e.key === '=' ) zoomTo(Math.min(4, scale * 1.5));
    else if (e.key === '-' || e.key === '_') zoomTo(Math.max(1, scale / 1.5));
    else if (e.key.toLowerCase() === 'z') zoomTo(scale > 1.01 ? 1 : 2.2);
  });
  // Click on the dark backdrop closes; click on the image zooms.
  stage.addEventListener('click', (e) => {
    if (moved) return;
    if (e.target === img) zoomTo(scale > 1.01 ? 1 : 2.2, e.clientX, e.clientY);
    else if (scale <= 1.01) close();
  });
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && scale <= 1.01) return;
    e.preventDefault();
    zoomTo(Math.min(4, Math.max(1, scale * (e.deltaY < 0 ? 1.15 : 0.87))), e.clientX, e.clientY);
  }, { passive: false });

  // Pointer gestures: pan, pinch, swipe.
  const pts = new Map<number, { x: number; y: number }>();
  let startDist = 0, startScale = 1, sx = 0, sy = 0, stx = 0, sty = 0, moved = false;
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 1) { sx = e.clientX; sy = e.clientY; stx = tx; sty = ty; }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      startDist = Math.hypot(a.x - b.x, a.y - b.y);
      startScale = scale;
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      scale = Math.min(4, Math.max(1, startScale * (d / startDist)));
      clamp();
      apply(false);
      moved = true;
      return;
    }
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    if (scale > 1.01) {
      tx = stx + dx;
      ty = sty + dy;
      clamp();
      apply(false);
    } else if (e.pointerType !== 'mouse') {
      img.style.transition = 'none';
      img.style.transform = `translate3d(${dx}px, ${Math.max(0, dy)}px, 0)`;
      img.style.opacity = String(1 - Math.min(0.5, Math.max(0, dy) / 400));
    }
  });
  const end = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    const dx = e.clientX - sx, dy = e.clientY - sy;
    img.style.opacity = '';
    if (scale <= 1.01 && e.pointerType !== 'mouse' && pts.size === 0) {
      if (dy > 110 && Math.abs(dy) > Math.abs(dx)) { close(); return; }
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { show(index + (dx < 0 ? 1 : -1)); return; }
      apply();
    }
    if (scale < 1.01) apply();
    window.setTimeout(() => { moved = false; }, 0);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}
