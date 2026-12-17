// The staff's own notifications (owner, 2026-12-17): the CRM page subscribes through the
// trainers' OneSignal app (the school has only two), and each staff phone / computer is
// known by the login's id (OneSignal external_id), which is what push_staff() addresses.
// The worker sits in /trainers/push/, so it does not touch the CRM's offline worker (/crm/sw.js).
import { pushInit, followClicks } from '../lib/pushClick';
import { getLang } from './i18n';

const APP_ID = '4fba65f7-ea3b-4ab1-800a-6a2e2348d176';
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
        await OneSignal.init(pushInit(APP_ID, 'trainers'));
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
  if (o && user === id) { o.login(id); o.User.setLanguage?.(getLang()); }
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
  const p = o.Notifications.permission; // true once allowed
  if (p) return 'on';
  return (window as any).Notification?.permission === 'denied' ? 'blocked' : 'off';
}
export async function pushEnable() {
  const o = await load();
  await o?.Notifications.requestPermission();
  if (o && user) o.login(user);
}
