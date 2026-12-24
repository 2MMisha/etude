// The CRM shell: sign-in, password reset, language, navigation and routing
// (location.hash → a view function that returns the screen).
import { LANGS, getLang, setLang, storedLang, t, type Key, type Lang } from './i18n';
import { db, h, nav, state, addTableTools, skeleton, ico, type SkeletonKind, type Profile } from './ui';
import { signInView, newPasswordView } from './auth';
import { clientsView, clientView } from './views/clients';
import { monthView } from './views/month';
import { settingsView } from './views/settings';
import { accountsView } from './views/accounts';
import { debtsView, receiptView, reportsView } from './views/payments';
import { trainersView } from './views/lessons';
import { scheduleView } from './views/schedule';
import { homeView } from './views/home';
import { dashboardView } from './views/dashboard';
import { logView } from './views/log';
import { servicesView } from './views/services';
import { broadcastView } from './views/broadcast';
import { checkinView } from './views/checkin';
import { pushSignedIn, pushSignedOut } from './push';

const ROUTES: Record<string, (arg?: string, sub?: string, extra?: string) => Promise<HTMLElement>> = {
  home: homeView,
  dashboard: dashboardView,
  log: logView,
  notify: broadcastView,
  clients: clientsView,
  client: clientView,
  month: monthView,
  lessons: scheduleView,
  event: checkinView,
  trainersTab: trainersView,
  debts: debtsView,
  services: servicesView,
  reports: reportsView,
  receipt: receiptView,
  settings: settingsView,
  accounts: accountsView,
};
const TABS: Key[] = ['dashboard', 'clients', 'month', 'lessons', 'debts', 'services', 'trainersTab', 'reports', 'settings', 'accounts', 'log', 'notify'];
// On a phone the tabs are a bar at the bottom: these four, and "More" for the rest (crm.css).
const MAIN: Key[] = ['dashboard', 'clients', 'lessons', 'debts'];
// Line icons (24×24, drawn with the text colour), in the style of the Lucide set.
const CAL = 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18';
const ICON: Record<string, string> = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  clients: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  month: CAL,
  lessons: `${CAL}M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01`,
  debts: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  services: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
  trainersTab: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  reports: 'M3 3v18h18M18 17V9M13 17V5M8 17v-3',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  accounts: 'M15.5 7.5 19 4M21 2l-2 2 3 3-3.5 3.5-3-3M11.4 11.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z',
  notify: 'M3 11l18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6',
  log: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  more: 'M4 6h16M4 12h16M4 18h16',
};
function icon(name: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ico');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICON[name] ?? '');
  svg.append(path);
  return svg;
}

const view = document.getElementById('view')!;
const tabs = document.getElementById('nav')!;
const signOutBtn = document.getElementById('signOut') as HTMLButtonElement;
let recovering = false;
let signedIn: string | null | undefined; // undefined = not heard from Supabase yet

const card = (key: Key) => h('p', { className: 'card sign', textContent: t(key) });
function drawChrome(current: string) {
  document.body.dataset.route = current; // the Schedule takes the whole window width (crm.css)
  const me = state.me;
  const staff = !!me && me.active && (me.roles.includes('owner') || me.roles.includes('admin'));
  signOutBtn.hidden = !me;
  signOutBtn.textContent = t('signOut');
  // Refresh: the installed app has no browser reload button; this one stays on a phone too.
  const reloadBtn = document.getElementById('reload') as HTMLButtonElement;
  reloadBtn.hidden = !me;
  reloadBtn.title = reloadBtn.ariaLabel = t('reloadPage');
  reloadBtn.replaceChildren(ico('refresh'));
  reloadBtn.onclick = () => location.reload();
  document.getElementById('langs')!.replaceChildren(
    ...LANGS.map((l) => h('button', { type: 'button', textContent: l.toUpperCase(), ariaPressed: String(l === getLang()), onclick: () => {
      setLang(l);
      if (me) db!.from('profiles').update({ lang: l }).eq('id', me.id).then(() => {});
      render();
    } }))
  );
  tabs.hidden = !staff || recovering;
  const here = (k: Key) => k === current || (k === 'clients' && (current === 'client' || current === 'receipt')) || (k === 'lessons' && current === 'event');
  const link = (k: Key) => h('a', { href: `#/${k}`, className: MAIN.includes(k) ? 'main' : 'extra', ariaCurrent: here(k) ? 'page' : null, onclick: () => tabs.classList.remove('open') },
    icon(k), h('span', { textContent: t(k) }));
  const more = h('button', { type: 'button', className: `more${TABS.some((k) => !MAIN.includes(k) && here(k)) ? ' here' : ''}`, ariaExpanded: 'false', onclick: () => {
    more.ariaExpanded = String(tabs.classList.toggle('open'));
  } }, icon('more'), h('span', { textContent: t('more') }));
  // The "More" sheet also holds the languages and Sign out, which leave the top bar on a phone.
  const extras = h('div', { className: 'sheet-tools' },
    ...LANGS.map((l) => h('button', { type: 'button', textContent: l.toUpperCase(), ariaPressed: String(l === getLang()), onclick: () => { tabs.classList.remove('open'); setLang(l); if (me) db!.from('profiles').update({ lang: l }).eq('id', me.id).then(() => {}); render(); } })),
    h('button', { type: 'button', textContent: t('signOut'), onclick: () => db?.auth.signOut() }));
  tabs.classList.remove('open');
  tabs.replaceChildren(...TABS.map(link), more, extras);
  return staff;
}

// The bell in the top bar: how many things wait (the "Important" list), checked on
// sign-in, after every change and every 5 minutes; a tap opens the list in a small
// window under it, which closes on a choice, a tap outside or Escape.
let bellCount = 0;
const bellPanel = document.getElementById('bellPanel')!;
const bellButton = document.getElementById('bell') as HTMLButtonElement;
function closeBell() {
  bellPanel.hidden = true;
  bellButton.ariaExpanded = 'false';
}
bellButton.onclick = async (e) => {
  e.stopPropagation();
  if (!bellPanel.hidden) return closeBell();
  bellPanel.hidden = false;
  bellButton.ariaExpanded = 'true';
  bellPanel.replaceChildren(h('p', { className: 'muted', textContent: '…' }));
  try {
    const list = await homeView();
    bellCount = Number(list.dataset.total ?? 0);
    bellPanel.replaceChildren(list);
    drawBell();
  } catch {
    closeBell();
  }
};
bellPanel.onclick = (e) => {
  if ((e.target as HTMLElement).closest('a[href^="#/"]')) closeBell(); // a line was chosen: go there
  e.stopPropagation();
};
document.addEventListener('click', () => { if (!bellPanel.hidden) closeBell(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBell(); });
async function updateBell() {
  if (!state.me || tabs.hidden) return; // staff only
  try {
    const el = await homeView();
    bellCount = Number(el.dataset.total ?? 0);
  } catch {
    return;
  }
  drawBell();
}
function drawBell() {
  const bell = document.getElementById('bell')!;
  bell.hidden = tabs.hidden;
  bell.title = bell.ariaLabel = `${t('home')}${bellCount ? `: ${bellCount}` : ''}`;
  bell.replaceChildren(ico('bell'), ...(bellCount > 0 ? [h('b', { textContent: bellCount > 99 ? '99+' : String(bellCount) })] : []));
}
setInterval(updateBell, 5 * 60 * 1000);

// The CRM as an app: it can be installed on a phone or computer (it still works in
// any browser). Chrome / Edge / Android offer it with the Install button; on iPhone,
// Safari's Share > Add to Home Screen.
let installEvent: any = null;
const installBtn = document.getElementById('install') as HTMLButtonElement;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  installBtn.replaceChildren(ico('download'), ` ${t('installApp')}`);
  installBtn.hidden = false;
});
installBtn.onclick = async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;
  installBtn.hidden = true;
};
addEventListener('appinstalled', () => (installBtn.hidden = true));
// The wheel over a number being edited scrolls the page, it does not change an amount.
document.addEventListener('wheel', (e) => { const a = document.activeElement; if (a instanceof HTMLInputElement && a.type === 'number' && a === e.target) a.blur(); }, { passive: true });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/crm/sw.js', { scope: '/crm/' }).catch(() => {});

// On a computer a client opens in a window over the list it was chosen from;
// closing it (×, Esc, a click outside, or Back) returns to that list as it was.
// On a phone the client is its own screen, as before.
const UNDER = new Set(['dashboard', 'clients', 'month', 'lessons', 'debts', 'services', 'trainersTab', 'reports', 'log', 'notify', 'home', 'accounts', 'settings']);
const roomy = () => matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)').matches;
const status = document.getElementById('status')!;
const popBody = h('div', {});
const pop = h('dialog', { className: 'popup' },
  h('button', { type: 'button', className: 'popup-close', textContent: '×', ariaLabel: t('close'), onclick: () => pop.close() }), popBody);
view.after(pop);
let closedByNav = false;
pop.addEventListener('close', () => {
  view.after(status); // messages show over the page again
  if (!closedByNav) history.back();
  closedByNav = false;
});
pop.addEventListener('click', (e) => {
  if (e.target === pop) return pop.close(); // the dimmed area outside
  // Moving inside the window (the client's tabs, another client) takes no extra Back step, so closing returns to the list.
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#/client/"]');
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    location.replace(a.getAttribute('href')!);
  }
});
let drawn = ''; // the route drawn on the page (under the window, when one is open)
let drawnHash = '';
const scrolls = new Map<string, number>(); // where each screen was scrolled to, for coming back

/** Each render's number: a screen that finishes loading after a newer one started is dropped, not drawn over it. */
let renderSeq = 0;
// The shape each screen shows while it loads.
const SHAPE: Record<string, SkeletonKind> = { dashboard: 'tiles', lessons: 'grid', client: 'page', receipt: 'page', settings: 'page' };
view.replaceChildren(skeleton('tiles')); // before the sign-in is known

async function render() {
  const seq = ++renderSeq;
  const [name = '', arg, sub, extra] = location.hash.replace(/^#\/?/, '').split('/');
  const route = name in ROUTES ? name : 'dashboard';
  if (route === 'client' && state.me && (pop.open || (UNDER.has(drawn) && roomy()))) {
    const y = pop.scrollTop;
    if (!pop.open) popBody.replaceChildren(skeleton('page'));
    if (!pop.open) {
      pop.showModal();
      pop.append(status);
      pop.scrollTop = 0;
    }
    try {
      const el = await ROUTES.client(arg, sub, extra);
      if (seq !== renderSeq) return;
      popBody.replaceChildren(el);
      addTableTools(popBody);
    } catch (e) {
      popBody.replaceChildren(h('p', { className: 'card msg bad', textContent: e instanceof Error ? e.message : String(e) }));
    }
    pop.scrollTop = y;
    return;
  }
  if (pop.open) {
    closedByNav = true;
    pop.close();
  }
  if (drawnHash) scrolls.set(drawnHash, scrollY);
  const staff = drawChrome(route);
  if (!db) return view.replaceChildren(card('notConnected'));
  if (recovering) return view.replaceChildren(newPasswordView(() => { recovering = false; render(); }));
  if (!state.me) return view.replaceChildren(signInView());
  if (!staff) return view.replaceChildren(card('noAccess'));
  // Another screen: its outline appears if loading takes a moment (a refresh of the same screen keeps what is shown).
  const outline = location.hash !== drawnHash ? setTimeout(() => { if (seq === renderSeq) view.replaceChildren(skeleton(SHAPE[route] ?? 'list')); }, 120) : 0;
  try {
    const el = await ROUTES[route](arg, sub, extra);
    clearTimeout(outline);
    if (seq !== renderSeq) return;
    view.replaceChildren(el);
    drawn = route;
    drawnHash = location.hash;
    drawBell();
    addTableTools(view);
    scrollTo(0, scrolls.get(location.hash) ?? 0);
  } catch (e) {
    clearTimeout(outline);
    view.replaceChildren(h('p', { className: 'card msg bad', textContent: e instanceof Error ? e.message : String(e) }));
  }
}

nav.refresh = async () => {
  const y = scrollY;
  await render();
  updateBell();
  if (!pop.open) scrollTo(0, y);
};

// Local development only: the signed-in client, for poking at data from the console.
if (import.meta.env.DEV) Object.assign(window, { crmDb: db });

setLang(getLang());
signOutBtn.onclick = () => db?.auth.signOut();
// A tap outside the phone's "More" sheet closes it.
document.addEventListener('click', (e) => { if (!tabs.contains(e.target as Node)) tabs.classList.remove('open'); });
addEventListener('hashchange', render);
if (db) {
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    // Supabase repeats SIGNED_IN whenever the tab regains focus; redrawing then
    // would wipe a half-filled form. Only a change of person redraws.
    const who = session?.user.id ?? null;
    if (who === signedIn && event !== 'PASSWORD_RECOVERY') return;
    signedIn = who;
    // Outside the callback: Supabase holds a lock while it runs.
    setTimeout(async () => {
      state.me = session ? ((await db!.from('profiles').select('id, email, full_name, lang, roles, active').eq('id', session.user.id).single()).data as Profile | null) : null;
      if (state.me && !storedLang() && LANGS.includes(state.me.lang as Lang)) setLang(state.me.lang as Lang);
      if (state.me?.active && (state.me.roles.includes('owner') || state.me.roles.includes('admin'))) pushSignedIn(state.me.id);
      else pushSignedOut();
      render();
      updateBell();
    });
  });
} else render();
