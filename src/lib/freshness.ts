// "There are changes — refresh": the students' app, the trainers' app and the
// family page look every two minutes while open (and when brought back) whether
// the page itself was rebuilt (its <meta name="etude-build">) or the data on it
// changed (each page gives its own checks). Then a bar at the bottom offers
// Refresh, which reloads the page. Nothing happens offline or on a failed check.

export type Check = () => Promise<string | null>; // a signature of what is shown; null = could not check

const WORDS = {
  he: { text: 'יש עדכונים — רעננו כדי לראות את המצב העדכני', button: 'רענון', later: 'אחר כך' },
  ru: { text: 'Есть изменения — обновите, чтобы увидеть актуальное', button: 'Обновить', later: 'Позже' },
  en: { text: 'There are changes — refresh to see what is current', button: 'Refresh', later: 'Later' },
} as const;
type Lang = keyof typeof WORDS;

/** The build stamp of the page now on the server (no caches on the way). */
const buildOnServer: Check = async () => {
  const res = await fetch(location.pathname, { cache: 'no-store' });
  if (!res.ok) return null;
  return (await res.text()).match(/<meta name="etude-build" content="([^"]+)"/)?.[1] ?? null;
};
const buildHere = () => document.querySelector<HTMLMetaElement>('meta[name="etude-build"]')?.content ?? null;

export function watchForChanges(o: { lang: () => string; checks?: Check[]; everyMs?: number }) {
  const base = new Map<Check, string>();
  const checks: Check[] = [...(o.checks ?? [])];
  let shown = false;
  const bar = document.createElement('div');
  bar.className = 'fresh-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'status');
  const text = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.onclick = () => { button.disabled = true; location.reload(); };
  // Not now: the bar lies over the last button of a form, and refreshing would lose what is typed. It comes back with the next return to the app.
  const later = document.createElement('button');
  later.type = 'button';
  later.className = 'later';
  later.textContent = '×';
  later.onclick = () => { bar.hidden = true; };
  bar.append(text, button, later);
  document.body.append(bar);
  const style = document.createElement('style');
  style.textContent = `.fresh-bar{position:fixed;z-index:60;inset-inline:12px;inset-block-end:calc(14px + env(safe-area-inset-bottom));max-inline-size:34rem;margin-inline:auto;display:flex;align-items:center;gap:12px;padding:10px 10px 10px 16px;border-radius:16px;background:var(--color-navy-900,#17224a);color:#fff;box-shadow:0 12px 32px rgba(23,34,74,.35);font-weight:600;font-size:.95rem;line-height:1.35;animation:fresh-in .25s ease-out}
.fresh-bar[hidden]{display:none}.fresh-bar span{flex:1}
.fresh-bar button{flex:none;min-block-size:44px;padding:0 18px;border:0;border-radius:12px;background:#fff;color:var(--color-navy-900,#17224a);font:inherit;font-weight:700;cursor:pointer}.fresh-bar .later{min-inline-size:44px;padding:0;background:none;color:#fff;font-size:1.4rem;font-weight:400}
@keyframes fresh-in{from{transform:translateY(20px);opacity:0}}@media (prefers-reduced-motion:reduce){.fresh-bar{animation:none}}`;
  document.head.append(style);

  const label = () => {
    const w = WORDS[(o.lang() as Lang)] ?? WORDS.he;
    text.textContent = w.text;
    button.textContent = w.button;
    later.ariaLabel = w.later;
  };
  const here = buildHere();
  const pageCheck: Check = async () => buildOnServer();
  if (here) base.set(pageCheck, here);

  async function look() {
    if (shown || document.visibilityState !== 'visible' || !navigator.onLine) return;
    for (const c of [here ? pageCheck : null, ...checks]) {
      if (!c) continue;
      const sig = await c().catch(() => null);
      if (sig == null) continue;
      if (!base.has(c)) { base.set(c, sig); continue; } // the first look is what is on the screen
      if (base.get(c) !== sig) {
        shown = true;
        label();
        bar.hidden = false;
        return;
      }
    }
  }
  setTimeout(look, 20 * 1000);
  setInterval(look, o.everyMs ?? 2 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (shown) bar.hidden = false; look(); });
  return {
    /** The page drew new data by itself: take what is on the server now as the new base. */
    reset() { base.clear(); if (here) base.set(pageCheck, here); },
    relabel: label,
    add(c: Check) { checks.push(c); },
  };
}
