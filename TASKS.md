# CAMPUS FUEL — Implementation Tasks Checklist (CUSAT SOE Edition)

> Live setup (Dec 2026): single Vercel deployment (`fuelfinder-ui-preview`) serves the Expo web app + the API from `kishannothingbackup/FuelFinder`; database is Neon Postgres. No separate backend project. Socket.IO live tracking does not work on serverless — order tracking polls the REST API. Admin is API-only (no `apps/admin/` dashboard). Payments are simulated UPI (no Razorpay) until a real gateway is added.

## Design System
- Earthy Luxury + Liquid Glass 5-Colour System (`#291C0E` Espresso, `#6E473B` Mocha, `#A78D78` Taupe, `#BEB5A9` Warm Grey, `#E1D4C2` Cream, `#FFFFFF` Map/Glass highlights). Zero lime/green.

## Development Priority Order
- [x] 1. Student login (mobile number only, no mandatory Student ID)
- [x] 2. Mobile home screen (Earthy Luxury + white/cream campus map + Liquid Glass nav)
- [x] 3. Quantity selection (0.5L, 1L, 1.5L, 2L)
- [x] 4. Campus location selection (CUSAT SOE admin-configured boundary & presets)
- [x] 5. Price calculation (integer paise)
- [x] 6. Checkout and payment selection (simulated UPI + Cash pending — no Razorpay integration)
- [x] 7. Order creation with 4-digit delivery verification PIN
- [x] 8. Telegram notifications to both administrators + retry & dedup logs (needs `TELEGRAM_BOT_TOKEN` set to actually send)
- [ ] 9. Admin order dashboard (10 prioritised sections) — admin API exists; no dashboard UI built
- [x] 10. Admin-managed delivery status & cash collection confirmation + receipt (via admin API)
- [x] 11. Order history & tracking (REST polling, not live sockets)
- [ ] 12. Android APK and QR installation page — QR/download page live (PWA); no APK built yet

## PHASE 2 — Student Application (Android)
- [x] Screen 1: Splash screen with custom CAMPUS FUEL logo & tagline
- [x] Screen 2: Student registration, login, verification status screen, profile management
- [x] Screen 3: Uber-inspired Home screen (full-screen interactive map, bottom sheet, service indicator) — map is a static SVG placeholder, not a live map
- [x] Screen 4: Petrol quantity selection (1L, 1.5L, 2L, 3L) with live paise pricing breakdown — live quantities are 0.5L, 1L, 1.5L, 2L
- [x] Screen 5: Delivery location (GPS + map pin + campus presets + geofence rejection) — presets + backend geofence live; no live GPS pin
- [x] Screen 6: Order confirmation with duplicate submission guard

## PHASE 3 — Order Management
- [x] Order creation endpoint with backend geofence & price snapshot
- [x] Order tracking screen (REST polling + all 6+ states — Socket.IO live updates do not work on serverless)
- [x] Order history screen & order details view

## PHASE 4 — Telegram Integration
- [x] Telegram Bot API service (2 admin chat IDs / group, retries, dedup logs)
- [ ] Formatted order notification with Google Maps link
- [ ] Admin commands (`/start`, `/orders`, `/pending`, `/today`, `/status ORDER_ID`) with chat ID authorization

## PHASE 5 — Admin Dashboard
- [ ] Responsive React + Vite + Tailwind admin web dashboard (`apps/admin/`) — not built; admin is API-only

## PHASE 6 — Payments
- [x] Simulated UPI payment flow + payment records & duplicate/failed transaction handling (no Razorpay; HMAC webhook verification not applicable)
- [ ] Razorpay integration (not started)

## PHASE 7 — Android Release & Distribution
- [ ] Configure EAS / Android APK build
- [ ] Build & test APK
- [x] Download landing page with QR code & install instructions (in the Expo web app at `/download`, PWA install; no APK yet)

## PHASE 8 — Production Readiness
- [ ] End-to-end security & geofence tests
- [ ] Full order + Telegram verification (Socket.IO verification not applicable on serverless)
- [x] Regulatory & compliance switch verification (`isLiveOperationsEnabled` stays false until approvals verified)
