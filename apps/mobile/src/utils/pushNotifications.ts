import { Platform } from 'react-native';
import { apiRequest } from '../api/client';
import { getBrowserDeviceEnvironment } from './deviceDetection';

const PROMPT_DISMISSED_KEY = 'campusfuel_push_prompt_dismissed';

export interface PushStatusState {
  supported: boolean;
  requiresIosHomeScreen: boolean;
  iosVersionTooOld: boolean;
  permission: NotificationPermission | 'unsupported';
  isSubscribed: boolean;
  activeSubscriptions: number;
  deviceLabel: string;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushPromptDismissed(): boolean {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return false;
  return localStorage.getItem(PROMPT_DISMISSED_KEY) === '1';
}

export function setPushPromptDismissed(dismissed: boolean): void {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
  if (dismissed) localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
  else localStorage.removeItem(PROMPT_DISMISSED_KEY);
}

async function getActiveRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
}

export async function getPushStatusState(token: string | null): Promise<PushStatusState> {
  const device = getBrowserDeviceEnvironment();
  const requiresIosHomeScreen = device.isIOS && !device.isStandalone;
  const iosVersionTooOld =
    device.isIOS && device.iosVersion !== null && device.iosVersion < 16.4;

  if (Platform.OS !== 'web' || !device.supportsWebPush) {
    return {
      supported: false,
      requiresIosHomeScreen,
      iosVersionTooOld,
      permission: device.notificationPermission,
      isSubscribed: false,
      activeSubscriptions: 0,
      deviceLabel: device.label,
    };
  }

  let endpoint: string | undefined;
  let browserSubscribed = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      endpoint = sub.endpoint;
      browserSubscribed = true;
    }
  } catch {
    // Ignore SW inspection errors
  }

  let activeSubscriptions = 0;
  let serverSubscribed = false;
  if (token) {
    try {
      const qs = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : '';
      const res = await apiRequest<{
        enabled: boolean;
        activeSubscriptions: number;
        currentDeviceSubscribed: boolean;
      }>(`/notifications/status${qs}`, {}, token);
      activeSubscriptions = res.activeSubscriptions;
      serverSubscribed = res.currentDeviceSubscribed;
    } catch {
      // Ignore transient network errors
    }
  }

  return {
    supported: true,
    requiresIosHomeScreen,
    iosVersionTooOld,
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
    isSubscribed: browserSubscribed && serverSubscribed,
    activeSubscriptions,
    deviceLabel: device.label,
  };
}

export async function enablePushNotifications(
  token: string
): Promise<{ ok: boolean; reason?: 'unsupported' | 'ios-homescreen' | 'denied' | 'dismissed' | 'error'; message?: string }> {
  const device = getBrowserDeviceEnvironment();
  if (Platform.OS !== 'web') {
    return { ok: false, reason: 'unsupported', message: 'Web Push runs in the web/PWA client.' };
  }
  if (device.isIOS && !device.isStandalone) {
    return {
      ok: false,
      reason: 'ios-homescreen',
      message: 'Add Petro to your iPhone/iPad Home Screen first, then open it from the Home Screen icon.',
    };
  }
  if (!device.supportsWebPush) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'This browser does not support Web Push notifications.',
    };
  }

  // Permission MUST only be requested directly inside this user-initiated action
  const permission = await Notification.requestPermission();
  if (permission === 'denied') {
    return {
      ok: false,
      reason: 'denied',
      message: 'Notifications are blocked in your browser settings. Allow notifications for Petro to enable alerts.',
    };
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'dismissed',
      message: 'Notification permission was not granted.',
    };
  }

  try {
    const reg = await getActiveRegistration();
    if (!reg) {
      return { ok: false, reason: 'unsupported', message: 'Service worker unavailable.' };
    }
    await navigator.serviceWorker.ready;

    const { publicKey } = await apiRequest<{ publicKey: string }>('/notifications/vapid-public-key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('Browser push subscription keys missing');
    }

    await apiRequest(
      '/notifications/subscribe',
      {
        method: 'POST',
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
          deviceInfo: `${device.label} · ${navigator.userAgent.slice(0, 160)}`,
        }),
      },
      token
    );

    setPushPromptDismissed(false);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: 'error',
      message: err instanceof Error ? err.message : 'Unable to register push notifications.',
    };
  }
}

export async function disablePushNotifications(
  token: string,
  allDevices = false
): Promise<void> {
  let endpoint: string | undefined;
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
      }
    } catch {
      // Ignore browser unsubscribe errors
    }
  }

  await apiRequest(
    '/notifications/unsubscribe',
    {
      method: 'POST',
      body: JSON.stringify(allDevices ? {} : { endpoint }),
    },
    token
  );
}
