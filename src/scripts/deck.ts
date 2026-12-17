// Hero "deck of work": real pieces stacked like prints on a desk.
// It advances on its own every few seconds, pauses on hover, focus or when
// the visitor presses pause, and never moves for reduced-motion users.

export function initDeck() {
  const deck = document.querySelector<HTMLElement>('[data-deck]');
  if (!deck) return;
  const cards = [...deck.querySelectorAll<HTMLElement>('[data-deck-card]')];
  const caption = deck.querySelector<HTMLElement>('[data-deck-caption]');
  const counter = deck.querySelector<HTMLElement>('[data-deck-count]');
  const toggle = deck.querySelector<HTMLButtonElement>('[data-deck-toggle]');
  const prev = deck.querySelector<HTMLButtonElement>('[data-deck-prev]');
  const next = deck.querySelector<HTMLButtonElement>('[data-deck-next]');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = cards.length;
  let current = 0;
  let timer = 0;
  let paused = reduce;
  let hovering = false;

  const render = (dir = 1) => {
    cards.forEach((card, i) => {
      const pos = (i - current + n) % n;
      card.dataset.pos = String(Math.min(pos, 3));
      card.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
      card.tabIndex = pos === 0 ? 0 : -1;
      if (pos === n - 1 && dir > 0) card.dataset.pos = 'out';
    });
    const c = cards[current];
    if (caption) {
      caption.querySelector('[data-cap-title]')!.textContent = c.dataset.title || '';
      caption.querySelector('[data-cap-meta]')!.textContent = c.dataset.meta || '';
    }
    if (counter) counter.textContent = `${String(current + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
  };
  const go = (d: number) => {
    current = (current + d + n) % n;
    render(d);
    schedule();
  };
  const schedule = () => {
    window.clearTimeout(timer);
    if (!paused && !hovering && !document.hidden) timer = window.setTimeout(() => go(1), 3800);
  };
  const setPaused = (p: boolean) => {
    paused = p;
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(p));
      toggle.setAttribute('aria-label', p ? 'Play slideshow' : 'Pause slideshow');
      toggle.dataset.state = p ? 'paused' : 'playing';
    }
    schedule();
  };

  deck.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; schedule(); } });
  deck.addEventListener('pointerleave', () => { hovering = false; schedule(); });
  deck.addEventListener('focusin', () => { hovering = true; schedule(); });
  deck.addEventListener('focusout', () => { hovering = false; schedule(); });
  document.addEventListener('visibilitychange', schedule);
  toggle?.addEventListener('click', () => setPaused(!paused));
  prev?.addEventListener('click', () => go(-1));
  next?.addEventListener('click', () => go(1));

  // Swipe on touch screens.
  let sx = 0, sy = 0;
  deck.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  deck.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  });

  deck.classList.add('is-ready');
  setPaused(paused);
  render();
}
