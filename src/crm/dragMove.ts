// Hold a card on the week grid, move it, let go: says where it landed (day, time
// snapped to `step` minutes, hall lane). Works with a mouse and with a finger
// (the hold tells a drag from scrolling). Reads the marks weekGrid() leaves:
// .wg-body[data-date][data-hpx], .wg-hr[data-h], .wg-lane[data-hall].

export interface Landing { date: string; time: string; hall: string }

const HOLD_MS = 350;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Where a card whose top is at clientY would start, in the day column under (x, y). */
export function landing(x: number, top: number, y: number, step: number, mins: number): Landing | null {
  const under = document.elementFromPoint(x, y);
  const body = under?.closest<HTMLElement>('.wg-body');
  if (!body) return null;
  const lane = under!.closest<HTMLElement>('.wg-lane')
    ?? [...body.querySelectorAll<HTMLElement>('.wg-lane')].find((l) => { const r = l.getBoundingClientRect(); return x >= r.left && x < r.right; });
  const rel = top - body.getBoundingClientRect().top;
  const hpx = Number(body.dataset.hpx);
  const lines = [...body.querySelectorAll<HTMLElement>('.wg-hr')].map((l) => ({ h: Number(l.dataset.h), y: parseFloat(l.style.top) }));
  if (!lines.length) return null;
  const at = lines.filter((l) => l.y <= rel).pop() ?? lines[0];
  let m = Math.round((at.h * 60 + ((rel - at.y) / hpx) * 60) / step) * step;
  m = Math.max(0, Math.min(24 * 60 - mins, m));
  return { date: body.dataset.date!, time: hhmm(m), hall: lane?.dataset.hall ?? '' };
}

/**
 * can(ev) gives the length in minutes of a card that may move (null: it stays);
 * drop(ev, where) is called when it is let go somewhere.
 */
export function dragCards(grid: HTMLElement, can: (ev: string) => number | null, drop: (ev: string, where: Landing) => void, step = 15) {
  let timer = 0;
  let start: { x: number; y: number; card: HTMLElement; ev: string; mins: number; offY: number } | null = null;
  let ghost: HTMLElement | null = null;
  let where: Landing | null = null;
  let justDropped = false;

  const follow = (x: number, y: number) => {
    if (!ghost || !start) return;
    ghost.style.left = `${x - ghost.offsetWidth / 2}px`;
    ghost.style.top = `${y - start.offY}px`;
    where = landing(x, y - start.offY, y, step, start.mins);
    const label = ghost.querySelector('.wg-ev__time');
    const from = where ? Number(where.time.slice(0, 2)) * 60 + Number(where.time.slice(3)) : 0;
    if (label) label.textContent = where ? `${where.time}–${hhmm(Math.min(24 * 60, from + start.mins))}` : '—';
    ghost.classList.toggle('is-nowhere', !where);
  };
  // Listening to the whole page only while a card is pressed: nothing is left behind when the screen is redrawn.
  const move = (e: PointerEvent) => {
    if (!start) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) end(); // moving before the hold: scrolling, not a drag
      return;
    }
    e.preventDefault();
    follow(e.clientX, e.clientY);
  };
  // A finger held still then moved would scroll the page: not while a card is held.
  const touch = (e: TouchEvent) => { if (ghost) e.preventDefault(); };
  const up = () => {
    if (ghost && start) {
      justDropped = true;
      if (where) drop(start.ev, where);
    }
    end();
  };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && ghost) { justDropped = true; end(); } };
  const end = () => {
    clearTimeout(timer);
    ghost?.remove();
    start?.card.classList.remove('is-dragging');
    document.body.classList.remove('dragging');
    ghost = null;
    start = null;
    where = null;
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', touch);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', end);
    document.removeEventListener('keydown', key);
  };

  grid.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const card = (e.target as Element).closest<HTMLElement>('.wg-ev[data-ev]');
    const mins = card && can(card.dataset.ev!);
    if (!card || mins == null) return;
    const r = card.getBoundingClientRect();
    start = { x: e.clientX, y: e.clientY, card, ev: card.dataset.ev!, mins, offY: e.clientY - r.top };
    document.addEventListener('pointermove', move);
    document.addEventListener('touchmove', touch, { passive: false });
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', end);
    document.addEventListener('keydown', key);
    timer = window.setTimeout(() => {
      if (!start) return;
      ghost = card.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-ev');
      ghost.classList.add('wg-ghost');
      Object.assign(ghost.style, { position: 'fixed', width: `${r.width}px`, height: `${r.height}px`, insetInlineStart: 'auto', margin: '0' });
      document.body.append(ghost);
      card.classList.add('is-dragging');
      document.body.classList.add('dragging');
      navigator.vibrate?.(20);
      follow(start.x, start.y);
    }, HOLD_MS);
  });
  grid.addEventListener('contextmenu', (e) => { if (start) e.preventDefault(); });
  // The click that ends a drag does not open the card.
  grid.addEventListener('click', (e) => { if (justDropped) { e.stopImmediatePropagation(); justDropped = false; } }, true);
}
