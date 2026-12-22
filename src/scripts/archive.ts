// Work archive: category filters and grid/list views.
// The choice is kept in the address (?category=...&view=list), so the back
// button and shared links return to the same filtered view.

export function initArchive() {
  const root = document.querySelector<HTMLElement>('[data-archive]');
  if (!root) return;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-view-btn]')];
  const items = [...root.querySelectorAll<HTMLElement>('[data-cats]')];
  const count = root.querySelector<HTMLElement>('[data-count]');
  const status = root.querySelector<HTMLElement>('[data-status]');
  const empty = root.querySelector<HTMLElement>('[data-empty]');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const params = new URLSearchParams(location.search);
  let filter = params.get('category') || 'all';
  let view = params.get('view') === 'list' ? 'list' : 'grid';
  if (!buttons.some((b) => b.dataset.filter === filter)) filter = 'all';

  const apply = () => {
    let shown = 0;
    items.forEach((it) => {
      const match = filter === 'all' || (it.dataset.cats || '').split(' ').includes(filter);
      it.hidden = !match;
      if (match) shown++;
    });
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
    viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.viewBtn === view)));
    root.dataset.view = view;
    root.dataset.pick = filter;
    const label = buttons.find((b) => b.dataset.filter === filter)?.dataset.label || 'All work';
    if (count) count.textContent = String(shown).padStart(2, '0');
    if (status) status.textContent = `${shown} ${shown === 1 ? 'project' : 'projects'} in ${label}`;
    if (empty) empty.hidden = shown > 0;
    const p = new URLSearchParams();
    if (filter !== 'all') p.set('category', filter);
    if (view === 'list') p.set('view', 'list');
    const qs = p.toString();
    history.replaceState(history.state, '', qs ? `?${qs}` : location.pathname);
  };

  const transition = (fn: () => void) => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (!doc.startViewTransition || reduce) return fn();
    document.documentElement.classList.add('vt-filter');
    doc.startViewTransition(fn).finished.finally(() => document.documentElement.classList.remove('vt-filter'));
  };

  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.filter === filter) return;
      filter = b.dataset.filter!;
      transition(apply);
    })
  );
  viewButtons.forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.viewBtn === view) return;
      view = b.dataset.viewBtn!;
      transition(apply);
    })
  );
  apply();
}
