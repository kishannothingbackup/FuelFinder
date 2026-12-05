import { Platform } from 'react-native';
import {
  detectPlatform,
  DetectedPlatform,
  DeviceEnvironment,
  DeviceSignals,
  parseIosVersion,
} from './platformClassifier';

export { detectPlatform, parseIosVersion };
export type { DetectedPlatform, DeviceEnvironment, DeviceSignals };

export function getBrowserDeviceEnvironment(hasBeforeInstallPrompt = false): DeviceEnvironment {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof navigator === 'undefined') {
    const nativeCat: DetectedPlatform =
      Platform.OS === 'ios' ? 'ios-safari' : Platform.OS === 'android' ? 'android-chrome' : 'desktop';
    return {
      category: nativeCat,
      isIOS: Platform.OS === 'ios',
      isAndroid: Platform.OS === 'android',
      isDesktop: Platform.OS !== 'ios' && Platform.OS !== 'android',
      isSafari: Platform.OS === 'ios',
      isStandalone: Platform.OS === 'ios' || Platform.OS === 'android',
      iosVersion: null,
      supportsIosWebPush: false,
      supportsWebPush: false,
      canPromptInstall: false,
      notificationPermission: 'unsupported',
      label: Platform.OS === 'ios' ? 'iOS App' : Platform.OS === 'android' ? 'Android App' : 'Desktop',
    };
  }

  const nav = navigator as Navigator & { standalone?: boolean; install?: () => Promise<void> };
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const supportsTouchCallout =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('-webkit-touch-callout', 'none');
  const deferredGlobal = Boolean(
    (window as unknown as { __cfDeferredInstallPrompt?: unknown }).__cfDeferredInstallPrompt
  );
  const supportsWebPush =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  return detectPlatform({
    userAgent: navigator.userAgent || '',
    platform: navigator.platform || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    isStandalone: Boolean(matchStandalone || nav.standalone === true),
    hasBeforeInstallPrompt: hasBeforeInstallPrompt || deferredGlobal,
    hasNavigatorInstall: typeof (Navigator.prototype as { install?: unknown })?.install === 'function',
    hasAppleStandaloneProp: 'standalone' in navigator,
    supportsTouchCallout,
    supportsWebPush,
    notificationPermission:
      typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  });
}
