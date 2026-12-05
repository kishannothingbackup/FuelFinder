# CAMPUS FUEL — Project Architecture

> **Tagline:** Fuel when you need it.  
> **Operational Safety Notice:** CAMPUS FUEL starts in **Simulated / Demo Mode** (`isLiveOperationsEnabled = false`). Real fuel sales, dispensing, transportation, or delivery must remain disabled until all petroleum, fire-safety, licensing, campus, and local regulatory approvals are verified via the administrator compliance switch.

---

## 1. System Overview

CAMPUS FUEL is a college-restricted, on-demand petrol ordering and delivery platform built with an Expo student mobile application (web + Android), a Node.js/TypeScript backend API, a Telegram Bot notification & command service, and a QR download page. There is no separate admin dashboard UI (admin is API-only) and no APK yet (the download page installs the PWA).

> Live deployment (Dec 2026): ONE Vercel deployment (`fuelfinder-ui-preview`) serves the Expo web app and the API together from `kishannothingbackup/FuelFinder`; the database is Neon Postgres. Socket.IO live tracking does not work on serverless — order tracking polls the REST API. Payments are simulated UPI (no Razorpay).

```
┌───────────────────────────┐      REST                 ┌──────────────────────────────────┐
│  Student App              │◄───────────────────────────►│  Backend API (Node.js + Express) │
│  (Expo / RN / TypeScript) │                             │  - Auth & Student Approval Gate  │
└───────────────────────────┘                             │  - Paise Pricing Engine          │
                                                          │  - Backend Campus Geofence       │
                                                          │  - Order State Machine           │
                                                          │  - Audit Logger                  │
                                                          └──────────────┬───────────────────┘
                                                                         │
                              ┌──────────────────┬───────────────────────┼───────────────────┐
                              ▼                  ▼                       ▼                   ▼
                     ┌────────────────┐  ┌───────────────┐      ┌─────────────────┐ ┌────────────────┐
                     │  Database      │  │ Telegram Bot  │      │ Simulated UPI   │ │ Web Push       │
                     │  Prisma ORM    │  │ API (2 Admins │      │ (no Razorpay)   │ │ Notifications  │
                     │  (Neon         │  │  or Group)    │      │                 │ │                │
                     │  Postgres)     │  └───────────────┘      └─────────────────┘ └────────────────┘
                     └────────────────┘
```

- **Initial Deployment:** Cochin University of Science and Technology (CUSAT), School of Engineering (SOE) — verified students only, admin-configured & verified service boundary.
- **Student Auth:** Mobile number + password (no mandatory Student ID).
- **Quantities:** `0.5 L`, `1 L`, `1.5 L`, `2 L` (admin-toggleable, no manual entry).
- **Payments:** Two visible checkout methods — **UPI** (simulated — the payment completes on order; no Razorpay, no real gateway yet) and **CASH** (`CASH_PENDING` until an authorised administrator confirms collection and generates a receipt).
- **Delivery & Verification:** Managed directly by the two administrators (no public driver marketplace in MVP). Every order generates a **4-digit delivery verification PIN** checked by the administrator at handoff.
- **Visual Design System:** Earthy Luxury + Liquid Glass using strictly `#291C0E` (Espresso), `#6E473B` (Mocha), `#A78D78` (Taupe), `#BEB5A9` (Warm Grey), `#E1D4C2` (Cream), and `#FFFFFF` (map clarity & glass highlights).

### Architecture Decisions & Tradeoffs
1. **Backend Framework — Express + TypeScript (+ Socket.IO for local dev only):** Chosen over NestJS for a lighter footprint, faster iteration, and zero boilerplate while keeping strict modular separation (`routes/`, `controllers/`, `services/`, `middleware/`, `lib/`). Socket.IO live tracking runs only in local dev (`backend/src/index.ts`); the Vercel serverless deployment serves the REST API only.
2. **Database — Prisma ORM, single PostgreSQL schema (`backend/prisma/schema.postgresql.prisma`) on Neon:** one schema for local dev and production (local dev points `DATABASE_URL` at Neon). There is no SQLite schema and no `docker-compose.yml`.
3. **Money & Arithmetic:** All monetary values (petrol price per litre, subtotal, delivery charge, fees, discounts, total) are stored and calculated in **integer paise** (`1 INR = 100 paise`) to eliminate floating-point rounding errors.
4. **Geofence Enforcement:** Frontend map selection is convenience-only; every order creation request validates coordinates against the active campus `ServiceArea` polygon/radius and `RestrictedZone` exclusions on the backend.

---

## 2. Recommended Folder Structure

```
CampusFuel/
├── PROJECT_ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── API_DOCUMENTATION.md
├── TASKS.md
├── .env.example
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma/
│   │   ├── schema.postgresql.prisma
│   │   └── seed.ts
│   └── src/
│       ├── index.ts
│       ├── app.ts
│       ├── config/
│       │   └── env.ts
│       ├── lib/
│       │   ├── prisma.ts
│       │   ├── geofence.ts
│       │   └── pricing.ts
│       ├── middleware/
│       │   ├── auth.ts
│       │   ├── errorHandler.ts
│       │   └── rateLimit.ts
│       ├── routes/
│       │   ├── auth.routes.ts
│       │   ├── student.routes.ts
│       │   ├── order.routes.ts
│       │   ├── admin.routes.ts
│       │   ├── payment.routes.ts
│       │   └── public.routes.ts
│       ├── services/
│       │   ├── auth.service.ts
│       │   ├── order.service.ts
│       │   ├── telegram.service.ts
│       │   ├── payment.service.ts
│       │   └── audit.service.ts
│       └── sockets/
│           └── orderSocket.ts
├── apps/
│   ├── mobile/                  # Expo + React Native + TypeScript + NativeWind + Expo Router
│   │   ├── app.json
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── app/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx        # Splash Screen
│   │   │   ├── (auth)/          # Login & Registration
│   │   │   └── (app)/           # Home Map, Tracking, History, Profile
│   │   └── src/
│   │       ├── api/
│   │       ├── components/
│   │       ├── context/
│   │       └── theme/
│   (no apps/admin dashboard and no apps/web page — admin is API-only; the download page lives in the mobile app at `app/download.tsx`)
```

---

## 3. Student Booking Workflow

1. **Splash & Auth Gate:** Student launches app → checks stored JWT → if unauthenticated, routes to Login/Register. Students with `verificationStatus !== 'APPROVED'` see a pending verification screen and cannot place orders.
2. **Home Screen (Uber-style Map-First):**
   - Static SVG campus map (placeholder, not a live map) with campus boundary overlay and predefined campus pins (`Main Gate`, `College Ground`, `Library`, `Academic Block`, `Hostel`, `Canteen`, `Parking Area`).
   - Service availability pill at top (`DEMO MODE` or `LIVE`, plus `OPEN`/`CLOSED`).
   - One-handed bottom sheet: **Select Delivery Location** (campus preset + optional delivery instructions).
3. **Petrol Quantity Selection:**
   - Select from admin-configured preset cards only (`0.5 L`, `1 L`, `1.5 L`, `2 L`) — no manual entry.
   - Live price breakdown computed from active `PriceConfiguration`: `Subtotal = quantityMl / 1000 * pricePerLitrePaise`, `Total = Subtotal + DeliveryCharge + Fees - Discount`.
4. **Order Confirmation & Duplicate Guard:**
   - Displays summary, location, breakdown, payment method, and idempotency key to prevent duplicate taps.
5. **Payment:**
   - Simulated UPI (completes instantly when the order is placed) or Cash on Delivery; there is no Razorpay integration and no webhook verification yet.
6. **Order Tracking:**
   - REST polling through states: `ORDER_PLACED` → `ADMIN_REVIEWING` → `ACCEPTED` → `DELIVERY_ASSIGNED` → `DELIVERY_IN_PROGRESS` → `COMPLETED` (plus `REJECTED`, `CANCELLED`, `PAYMENT_FAILED`, `EXPIRED`). No Socket.IO on the deployed serverless backend.

---

## 4. Telegram Integration Architecture

- **Security:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_1_CHAT_ID`, `TELEGRAM_ADMIN_2_CHAT_ID`, and `TELEGRAM_ADMIN_GROUP_ID` live strictly in `backend/.env`.
- **Order Notification Trigger:** Fired asynchronously after `order.service.ts` commits a new order (and payment status is determined). Includes retry with exponential backoff (up to 3 attempts), idempotent `TelegramNotificationLog` lookup to prevent duplicate notifications, and a generated Google Maps URL (`https://maps.google.com/?q=LAT,LNG`).
- **Admin Commands:** `/start`, `/orders`, `/pending`, `/today`, `/status ORDER_ID` — every incoming update verifies `msg.chat.id` against authorised admin chat IDs before querying Prisma.

---

## 5. Android Distribution Plan

1. **APK Build:** Not built yet (Expo EAS Build would generate a signed `.apk` for direct Android sideloading).
2. **Hosting:** No APK hosted yet.
3. **Distribution Page (`apps/mobile/app/download.tsx`):** Public page in the Expo web app showing the app version, a scannable **QR code** pointing to the download page itself (`PRODUCTION_APP_URL`), and PWA install instructions. The QR is generated live by the `/public/qr/*` API endpoints.
