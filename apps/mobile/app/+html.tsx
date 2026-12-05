import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { ReactNode } from 'react';

// Web-only root HTML document for static rendering (Expo SDK 58).
// headNodes / bodyNodes from useServerDocumentContext() are required for hydration.
export default function Root({ children }: { children: ReactNode }) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#291C0E" />
        <meta name="background-color" content="#E1D4C2" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Petro" />
        <meta name="format-detection" content="telephone=no" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <title>Petro — CUSAT SOE</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: responsiveAndSafeAreaStyles }} />
        <script dangerouslySetInnerHTML={{ __html: earlyPwaBootScript }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

const earlyPwaBootScript = `
(function () {
  window.__cfDeferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    window.__cfDeferredInstallPrompt = event;
    window.dispatchEvent(new CustomEvent('cf:installpromptready'));
  });
  window.addEventListener('appinstalled', function () {
    window.__cfDeferredInstallPrompt = null;
    window.dispatchEvent(new CustomEvent('cf:appinstalled'));
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(function () {});
    });
  }
})();
`;

const responsiveAndSafeAreaStyles = `
:root {
  --cf-safe-top: env(safe-area-inset-top, 0px);
  --cf-safe-bottom: env(safe-area-inset-bottom, 0px);
  --cf-safe-left: env(safe-area-inset-left, 0px);
  --cf-safe-right: env(safe-area-inset-right, 0px);
}
html, body, #root {
  height: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: 0;
  background-color: #291C0E;
}
html {
  scroll-padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));
  -webkit-text-size-adjust: 100%;
}
body {
  overscroll-behavior-y: none;
  -webkit-tap-highlight-color: transparent;
  overflow-wrap: break-word;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;
