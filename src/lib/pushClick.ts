// Tapping a notification opens its place in the app (owner, 2026-12-08: "it does not
// go to the right tab"). OneSignal's worker lives in its own folder (/student/push/,
// /trainers/push/, /crm/push/), so it cannot move an app window that is already open to another
// address: by default a tap only brought the app to the front, or opened a second
// copy. Now OneSignal just brings the open app to the front (match by origin, focus),
// and the page moves itself to the address the notification carries. With no app
// open, OneSignal opens that address itself, as before.
export type PushApp = 'student' | 'trainers' | 'crm';

/** OneSignal.init options for one of the three apps (each has its worker in its own folder). */
export const pushInit = (appId: string, app: PushApp) => ({
  appId,
  serviceWorkerPath: `${app}/push/OneSignalSDKWorker.js`,
  serviceWorkerParam: { scope: `/${app}/push/` },
  notificationClickHandlerMatch: 'origin',
  notificationClickHandlerAction: 'focus',
});

/** Go to the address of a tapped notification: another tab of this page by its #hash, else that page. */
export function followClicks(OneSignal: any) {
  OneSignal.Notifications.addEventListener('click', (e: any) => {
    const raw: string | undefined = e?.result?.url || e?.notification?.launchURL;
    if (!raw) return;
    const to = new URL(raw, location.href);
    if (to.origin !== location.origin) return void (location.href = to.href);
    if (to.pathname !== location.pathname) return void (location.href = to.pathname + to.search + to.hash);
    if (to.hash !== location.hash) location.hash = to.hash;
  });
}

/** For a page of the app that sends nothing itself (the family account, a trainer's own page): only follow taps. */
export function listenForPushClicks(appId: string, app: PushApp) {
  ((window as any).OneSignalDeferred ||= []).push(async (OneSignal: any) => {
    await OneSignal.init(pushInit(appId, app));
    followClicks(OneSignal);
  });
}
