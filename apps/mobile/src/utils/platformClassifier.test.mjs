import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform } from './platformClassifier.ts';

const baseSignals = {
  userAgent: '',
  platform: '',
  maxTouchPoints: 0,
  isStandalone: false,
  hasBeforeInstallPrompt: false,
  hasNavigatorInstall: false,
  hasAppleStandaloneProp: false,
  supportsTouchCallout: false,
  supportsWebPush: true,
  notificationPermission: 'default',
};

test('detects iOS Safari on iPhone', () => {
  const env = detectPlatform({
    ...baseSignals,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    hasAppleStandaloneProp: true,
    supportsTouchCallout: true,
  });
  assert.equal(env.category, 'ios-safari');
  assert.equal(env.isIOS, true);
  assert.equal(env.isAndroid, false);
  assert.equal(env.iosVersion, 17.4);
  assert.equal(env.supportsIosWebPush, true);
});

test('detects iPadOS desktop-mode Safari via feature detection', () => {
  const env = detectPlatform({
    ...baseSignals,
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 5,
    hasAppleStandaloneProp: true,
    supportsTouchCallout: true,
  });
  assert.equal(env.category, 'ios-safari');
  assert.equal(env.isIOS, true);
});

test('detects iOS Chrome as ios-other', () => {
  const env = detectPlatform({
    ...baseSignals,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    hasAppleStandaloneProp: true,
  });
  assert.equal(env.category, 'ios-other');
  assert.equal(env.isIOS, true);
  assert.equal(env.isSafari, false);
});

test('detects Android Chrome vs Android other browsers', () => {
  const chrome = detectPlatform({
    ...baseSignals,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    hasBeforeInstallPrompt: true,
  });
  assert.equal(chrome.category, 'android-chrome');
  assert.equal(chrome.isAndroid, true);
  assert.equal(chrome.canPromptInstall, true);

  const firefox = detectPlatform({
    ...baseSignals,
    userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0',
  });
  assert.equal(firefox.category, 'android-other');
  assert.equal(firefox.isAndroid, true);
});

test('detects Desktop browsers and optional Web Install capability', () => {
  const desktop = detectPlatform({
    ...baseSignals,
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    platform: 'MacIntel',
    hasNavigatorInstall: true,
  });
  assert.equal(desktop.category, 'desktop');
  assert.equal(desktop.isDesktop, true);
  assert.equal(desktop.canPromptInstall, true);
});
