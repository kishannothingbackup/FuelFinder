# CAMPUS FUEL

> **Tagline:** Fuel when you need it.  
> Campus-restricted petrol ordering and delivery platform for verified CUSAT School of Engineering (SOE) students — unified across **iOS Home Screen PWA**, **Android APK & PWA**, and **Desktop Web** via **one universal QR code**.

---

## Universal QR Distribution

One permanent QR code (`distribution/campusfuel-qr.png`, `distribution/campusfuel-qr.svg`, `distribution/campusfuel-poster.pdf`) points to:

`https://campusfuel.app/download` (configurable via `PRODUCTION_APP_URL` and `EXPO_PUBLIC_PRODUCTION_URL`)

The `/download` route automatically detects the visitor's platform:

- **iPhone & iPad (Safari):** Shows the iOS Home Screen preview, visual 4-step **Add to Home Screen** guide (Share → Add to Home Screen → Confirm → Add), iOS 16.4+ Web Push notice, and **Open CAMPUS FUEL** button. Never shows an Android APK download button.
- **iPhone & iPad (Chrome / Other iOS browsers):** Explains how to copy and open the page in Safari for Home Screen installation and notifications.
- **Android (Chrome & other Android browsers):** Preserves the existing signed Android APK download (`APK_DOWNLOAD_URL` via `/api/public/release`), adds an optional **Install Web App (PWA)** action when supported, and provides **Open Web Application**.
- **Desktop:** Provides **Open CAMPUS FUEL**, optional desktop PWA installation when supported, and the shareable Universal QR code + printable assets.

---

## Progressive Web App & iOS Standalone

- Manifest: `apps/mobile/public/manifest.webmanifest` (`name: "CAMPUS FUEL"`, `short_name: "CAMPUS FUEL"`, `display: "standalone"`, `orientation: "portrait"`, `theme_color: "#291C0E"`, `background_color: "#E1D4C2"`, 192×192, 512×512, and 512×512 maskable icons).
- Service Worker: `apps/mobile/public/sw.js` with network-first HTML navigation, `/offline.html` fallback, cache-first static bundles/icons, **network-only** handling for authenticated/order/payment endpoints (never caching sensitive data), and Web Push `push` + `notificationclick` handlers.
- iOS Home Screen polish: `apps/mobile/app/+html.tsx` configures `viewport-fit=cover`, Apple standalone metadata, `apple-touch-icon.png` (180×180), and `env(safe-area-inset-*)` support across all screens and Liquid Glass navigation.

---

## Web Push Notifications (VAPID)

- Backend (`backend/src/services/push.service.ts` & `backend/src/routes/notification.routes.ts`):
  - Uses `web-push` with `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`.
  - Stores per-user subscriptions in `PushSubscription` (`push_subscriptions`) and deduplicates order event alerts in `PushNotificationLog` (`push_notification_logs`).
  - Fires on real order transitions (`ORDER_PLACED` / `PAYMENT_CONFIRMED`, `ADMIN_REVIEWING`, `ACCEPTED`, `DELIVERY_IN_PROGRESS`, `COMPLETED`, `CANCELLED` / `REJECTED` / `PAYMENT_FAILED`) independently of admin Telegram notifications.
- Frontend (`apps/mobile/src/components/NotificationPromptModal.tsx`, `src/utils/pushNotifications.ts`, `app/(app)/profile.tsx`, `app/(app)/orders.tsx`):
  - Never requests permission on page load; displays `"Stay updated with your fuel delivery."` with **Enable Notifications** and **Maybe Later**, handles iOS Home Screen requirements, and lets students enable or disable notifications from Profile.

---

## Local Development & Verification

```bash
# 1. Backend setup & tests
cd backend
npm ci
npx prisma generate
DATABASE_URL="file:./dev.db" npx prisma db push
DATABASE_URL="file:./dev.db" npm run prisma:seed
DATABASE_URL="file:./dev.db" npm test
npm run build

# 2. Mobile / Web PWA typecheck & static export
cd ../apps/mobile
npm ci
npx tsc --noEmit
EXPO_NO_TELEMETRY=1 npx expo export --platform web
```

See [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md), and [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for full details.
