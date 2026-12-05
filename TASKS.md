# CAMPUS FUEL — Implementation Tasks Checklist (CUSAT SOE Edition)

## Design System
- Earthy Luxury + Liquid Glass 5-Colour System (`#291C0E` Espresso, `#6E473B` Mocha, `#A78D78` Taupe, `#BEB5A9` Warm Grey, `#E1D4C2` Cream, `#FFFFFF` Map/Glass highlights). Zero lime/green.

## Development Priority Order
- [x] 1. Student login (mobile number only, no mandatory Student ID)
- [ ] 2. Mobile home screen (Earthy Luxury + white/cream campus map + Liquid Glass nav)
- [ ] 3. Quantity selection (0.5L, 1L, 1.5L, 2L)
- [ ] 4. Campus location selection (CUSAT SOE admin-configured boundary & presets)
- [ ] 5. Price calculation (integer paise)
- [ ] 6. Checkout and payment selection (UPI Razorpay test mode + Cash pending)
- [ ] 7. Order creation with 4-digit delivery verification PIN
- [ ] 8. Telegram notifications to both administrators + retry & dedup logs
- [ ] 9. Admin order dashboard (10 prioritised sections)
- [ ] 10. Admin-managed delivery status & cash collection confirmation + receipt
- [ ] 11. Order history & tracking
- [ ] 12. Android APK and QR installation page

## PHASE 2 — Student Application (Android)
- [ ] Screen 1: Splash screen with custom CAMPUS FUEL logo & tagline
- [ ] Screen 2: Student registration, login, verification status screen, profile management
- [ ] Screen 3: Uber-inspired Home screen (full-screen interactive map, bottom sheet, service indicator)
- [ ] Screen 4: Petrol quantity selection (1L, 1.5L, 2L, 3L) with live paise pricing breakdown
- [ ] Screen 5: Delivery location (GPS + map pin + campus presets + geofence rejection)
- [ ] Screen 6: Order confirmation with duplicate submission guard

## PHASE 3 — Order Management
- [ ] Order creation endpoint with backend geofence & price snapshot
- [ ] Order tracking screen (Socket.IO live updates + all 6+ states)
- [ ] Order history screen & order details view

## PHASE 4 — Telegram Integration
- [ ] Telegram Bot API service (2 admin chat IDs / group, retries, dedup logs)
- [ ] Formatted order notification with Google Maps link
- [ ] Admin commands (`/start`, `/orders`, `/pending`, `/today`, `/status ORDER_ID`) with chat ID authorization

## PHASE 5 — Admin Dashboard
- [ ] Responsive React + Vite + Tailwind admin web dashboard (`apps/admin/`)
- [ ] All 12 sections (Overview, Incoming/Active/Completed/Cancelled Orders, Students, Pricing, Locations, Payments, Analytics, Telegram, Compliance Switch)

## PHASE 6 — Payments
- [ ] Razorpay test mode + simulated dev payment flow + HMAC webhook verification
- [ ] Payment records & duplicate/failed transaction handling

## PHASE 7 — Android Release & Distribution
- [ ] Configure EAS / Android APK build
- [ ] Build & test APK
- [ ] Create `apps/web/` download landing page with QR code & install instructions

## PHASE 8 — Production Readiness
- [ ] End-to-end security & geofence tests
- [ ] Full order + Telegram + Socket.IO verification
- [ ] Regulatory & compliance switch verification
