# CAMPUS FUEL — API Documentation

Base URL: `/api`  
Authentication: Bearer JWT (`Authorization: Bearer <token>`)

---

## 1. Authentication & Profile (`/api/auth`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/auth/register` | Public | Register student account using mobile number, full name, and password (optional vehicle/college email) |
| POST | `/api/auth/login` | Public | Login using mobile number (or admin email) and password |
| GET | `/api/auth/me` | Authenticated | Get current user, role, and verification status |
| PATCH | `/api/auth/profile` | Authenticated | Update phone, full name, or vehicle number |

## 2. Public / App Config (`/api/public`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/public/config` | Public | Service availability, demo/live flag, active quantities, pricing, campus locations, service area |
| GET | `/api/public/release` | Public | Latest Android APK version/URL (`APK_DOWNLOAD_URL`), universal `productionUrl`, and PWA support flags |
| GET | `/api/public/qr/png` | Public | Universal QR code PNG pointing to `PRODUCTION_APP_URL` (`/download`) |
| GET | `/api/public/qr/svg` | Public | Universal QR code SVG pointing to `PRODUCTION_APP_URL` (`/download`) |
| GET | `/api/public/qr/pdf` | Public | Printable A4 CAMPUS FUEL poster PDF with universal QR & installation guide |

## 2.5. Web Push Notifications (`/api/notifications`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/notifications/vapid-public-key` | Public | Returns VAPID public key (never exposes private key) |
| POST | `/api/notifications/subscribe` | Authenticated | Registers/updates Web Push subscription (`endpoint`, `keys.p256dh`, `keys.auth`, `deviceInfo`) for current user |
| POST | `/api/notifications/unsubscribe` | Authenticated | Deactivates push subscription for current device (`endpoint`) or all devices for current user |
| GET | `/api/notifications/status` | Authenticated | Returns `{ enabled, activeSubscriptions, currentDeviceSubscribed }` (accepts optional `?endpoint=`) |

## 3. Student Orders (`/api/orders`) — *Requires `APPROVED` Student*
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/orders/quote` | Approved Student | Calculate exact paise breakdown & validate campus geofence |
| POST | `/api/orders` | Approved Student | Create order with `idempotencyKey`, backend geofence & price snapshot |
| GET | `/api/orders/my` | Approved Student | List authenticated student's own orders |
| GET | `/api/orders/:id` | Owner / Admin | Get single order with items, payment, and status history |
| POST | `/api/orders/:id/cancel` | Owner | Cancel order while in `ORDER_PLACED` or `ADMIN_REVIEWING` |

## 4. Payments (`/api/payments`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/payments/initiate` | Owner | Create Razorpay test order or simulated payment intent |
| POST | `/api/payments/simulate-complete` | Owner (Dev/Demo only) | Trigger simulated payment completion (blocked when live ops enabled) |
| POST | `/api/payments/webhook/razorpay` | Razorpay Webhook | Verify HMAC-SHA256 signature & update `Payment` + `Order` |

## 5. Admin Dashboard (`/api/admin`) — *Requires `PRIMARY_ADMIN` or `COLLABORATOR_ADMIN`*
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/admin/overview` | Admin | Real DB counts, revenue, litres, today's orders, payment stats |
| GET | `/api/admin/orders` | Admin | Filterable order list (status, date, search) |
| PATCH | `/api/admin/orders/:id/status` | Admin | Accept, reject, start delivery, or complete order (requires 4-digit `deliveryPin` on completion; audit logged) |
| POST | `/api/admin/orders/:id/collect-cash` | Admin | Confirm cash collection (`CASH_COLLECTED`) and generate receipt number |
| GET | `/api/admin/students` | Admin | List student registrations by verification status |
| PATCH | `/api/admin/students/:id/verify` | Admin | Approve or reject a student registration |
| GET/PUT | `/api/admin/pricing` | Admin | View/create price configuration, quantity options, delivery charges |
| GET/POST/PATCH | `/api/admin/locations` | Admin | Manage campus delivery locations & service area geofence |
| GET | `/api/admin/payments` | Admin | View payment records and transaction logs |
| GET | `/api/admin/telegram/logs` | Admin | View Telegram notification logs & test connectivity |
| PATCH | `/api/admin/settings` | Primary Admin (compliance) / Admin | Update service availability & compliance operational switch |

## 6. Real-Time Socket.IO Events
- Client joins room: `join:order` (`orderId`) or `join:admin` (verified admin JWT).
- Server emits:
  - `order:created` → Admin room
  - `order:updated` → Order room + Admin room (`{ orderId, orderCode, status, paymentStatus, updatedAt }`)
