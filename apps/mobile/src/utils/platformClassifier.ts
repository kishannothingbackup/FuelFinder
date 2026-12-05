export type DetectedPlatform =
  | 'ios-safari'
  | 'ios-other'
  | 'android-chrome'
  | 'android-other'
  | 'desktop';

export interface DeviceSignals {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  isStandalone: boolean;
  hasBeforeInstallPrompt: boolean;
  hasNavigatorInstall: boolean;
  hasAppleStandaloneProp: boolean;
  supportsTouchCallout: boolean;
  supportsWebPush: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
}

export interface DeviceEnvironment {
  category: DetectedPlatform;
  isIOS: boolean;
  isAndroid: boolean;
  isDesktop: boolean;
  isSafari: boolean;
  isStandalone: boolean;
  iosVersion: number | null;
  supportsIosWebPush: boolean;
  supportsWebPush: boolean;
  canPromptInstall: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  label: string;
}

export function parseIosVersion(ua: string): number | null {
  const match = ua.match(/OS (\d+)[_.](\d+)/i);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (Number.isNaN(major) || Number.isNaN(minor)) return null;
  return Number(`${major}.${minor}`);
}

export function detectPlatform(signals: DeviceSignals): DeviceEnvironment {
  const ua = signals.userAgent || '';
  const plat = signals.platform || '';

  // Feature-first + UA detection for iPhone / iPad / iPadOS desktop-mode Safari
  const isAppleHandheldUa = /iPhone|iPad|iPod/i.test(ua);
  const isIPadDesktopMode =
    plat === 'MacIntel' &&
    signals.maxTouchPoints > 1 &&
    (signals.hasAppleStandaloneProp || signals.supportsTouchCallout);
  const isIOS = isAppleHandheldUa || isIPadDesktopMode;

  const isAndroid = !isIOS && /Android/i.test(ua);
  const isDesktop = !isIOS && !isAndroid;

  let category: DetectedPlatform = 'desktop';
  let isSafari = false;

  if (isIOS) {
    const isOtherIosBrowser =
      /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram/i.test(
        ua
      );
    const hasSafariToken = /Safari/i.test(ua) && /AppleWebKit/i.test(ua);
    if (!isOtherIosBrowser && hasSafariToken) {
      category = 'ios-safari';
      isSafari = true;
    } else {
      category = 'ios-other';
    }
  } else if (isAndroid) {
    const isOtherAndroid =
      /Firefox|FxiOS|SamsungBrowser|EdgA|OPR\/|Opera|UCBrowser|DuckDuckGo|; wv\)/i.test(ua);
    const hasChromeToken = /Chrome\/\d+/i.test(ua);
    if ((!isOtherAndroid && hasChromeToken) || signals.hasBeforeInstallPrompt) {
      category = 'android-chrome';
    } else {
      category = 'android-other';
    }
  } else {
    category = 'desktop';
    isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
  }

  const iosVersion = isIOS ? parseIosVersion(ua) : null;
  const supportsIosWebPush = !isIOS || (iosVersion !== null ? iosVersion >= 16.4 : true);
  const canPromptInstall = signals.hasBeforeInstallPrompt || signals.hasNavigatorInstall;

  const label =
    category === 'ios-safari'
      ? 'iPhone / iPad · Safari'
      : category === 'ios-other'
        ? 'iPhone / iPad · Browser'
        : category === 'android-chrome'
          ? 'Android · Chrome'
          : category === 'android-other'
            ? 'Android · Browser'
            : 'Desktop Browser';

  return {
    category,
    isIOS,
    isAndroid,
    isDesktop,
    isSafari,
    isStandalone: signals.isStandalone,
    iosVersion,
    supportsIosWebPush,
    supportsWebPush: signals.supportsWebPush,
    canPromptInstall,
    notificationPermission: signals.notificationPermission,
    label,
  };
}
