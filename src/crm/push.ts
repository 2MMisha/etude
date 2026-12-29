// The staff's own notifications: the CRM has its own OneSignal app since 2026-12-29 (before
// that it borrowed the trainers'). Each staff phone / computer is known by the login's id
// (OneSignal external_id), which is what push_staff() addresses. The worker sits in
// /crm/push/, so it does not touch the CRM's offline worker (/crm/sw.js).
import { pushInit, followClicks } from '../lib/pushClick';
import { getLang } from './i18n';

const APP_ID = '5f37a006-d50c-4211-83fc-ccc4103a00cd';
let os: any = null; // OneSignal, once loaded and supported
let ready: Promise<any> | null = null;
let user: string | null = null;

function load() {
  return (ready ||= new Promise<any>((done) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    s.defer = true;
    s.onerror = () => done(null);
    document.head.append(s);
    ((window as any).OneSignalDeferred ||= []).push(async (OneSignal: any) => {
      try {
        await OneSignal.init(pushInit(APP_ID, 'crm'));
        followClicks(OneSignal);
        os = OneSignal.Notifications.isPushSupported() ? OneSignal : null;
        if (user) { os?.login(user); os?.User.setLanguage?.(getLang()); }
      } catch { os = null; }
      done(os);
    });
  }));
}

export async function pushSignedIn(id: string) {
  if (user === id) return;
  user = id;
  const o = await load();
  if (!o || user !== id) return;
  await o.login(id);
  o.User.setLanguage?.(getLang());
  // The students', trainers' and CRM pages share one address, and OneSignal forgets this
  // browser's subscription when another of the three apps is opened in it: take it back.
  if (o.Notifications.permission && !o.User.PushSubscription.optedIn) await o.User.PushSubscription.optIn();
}
export async function pushSignedOut() {
  if (!user) return;
  user = null;
  (await load())?.logout();
}

/** 'on' | 'off' (can be turned on) | 'blocked' | 'unsupported' */
export async function pushStatus(): Promise<'on' | 'off' | 'blocked' | 'unsupported'> {
  const o = await load();
  if (!o) return 'unsupported';
  // permission is true once allowed; optedIn says this app still holds the subscription
  if (o.Notifications.permission) return o.User.PushSubscription.optedIn ? 'on' : 'off';
  return (window as any).Notification?.permission === 'denied' ? 'blocked' : 'off';
}
export async function pushEnable() {
  const o = await load();
  if (!o) return;
  await o.Notifications.requestPermission();
  if (!o.Notifications.permission) return; // refused
  await o.User.PushSubscription.optIn();
  if (user) await o.login(user);
}
