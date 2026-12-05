# CAMPUS FUEL — Database Schema

All 17 required domain models are implemented in the single Prisma schema `backend/prisma/schema.postgresql.prisma` (PostgreSQL, Neon). There is no separate SQLite schema — local dev uses the same PostgreSQL schema.

## Monetary & Quantity Conventions
- **Amounts:** Integer **paise** (`100 paise = ₹1.00`) to avoid floating-point errors.
- **Quantities:** Integer **millilitres** (`500 ml = 0.5 L`, `1000 ml = 1 L`, `1500 ml = 1.5 L`, `2000 ml = 2 L`).

## Models Overview

1. **User (`users`)**: Core account (`id`, `email`, `phone`, `passwordHash`, `fullName`, `role`: `STUDENT | PRIMARY_ADMIN | COLLABORATOR_ADMIN | DELIVERY_OPERATOR`, `isActive`, `createdAt`, `updatedAt`).
2. **StudentProfile (`student_profiles`)**: 1-to-1 with `User` (`institution`: default CUSAT SOE, optional `collegeEmail`, optional `studentIdNumber`, `department`, `yearOfStudy`, `vehicleNumber`, `verificationStatus`: `PENDING | APPROVED | REJECTED`, `verifiedByAdminId`, `verifiedAt`, `rejectionReason`).
3. **Administrator (`administrators`)**: 1-to-1 with `User` (`adminTier`: `PRIMARY | COLLABORATOR`, `canToggleLiveOperations`, `canManagePricing`, `canManageAdmins`, `telegramChatId`).
4. **DeliveryOperator (`delivery_operators`)**: 1-to-1 with `User` (`licenseNumber`, `isAvailable`, `currentLat`, `currentLng`, `lastLocationAt`).
5. **ServiceArea (`service_areas`)**: Campus geofence configuration (`name`, `centerLat`, `centerLng`, `radiusMeters`, `boundaryGeoJson`, `restrictedZonesJson`, `isActive`).
6. **DeliveryLocation (`delivery_locations`)**: Admin-configured campus presets (`name`, `description`, `latitude`, `longitude`, `isActive`, `sortOrder`, `serviceAreaId`).
7. **PetrolQuantityOption (`petrol_quantity_options`)**: Admin-approved discrete quantities (`label`, `quantityMl`, `isActive`, `sortOrder`).
8. **PriceConfiguration (`price_configurations`)**: Active/historical pricing rules (`pricePerLitrePaise`, `platformFeePaise`, `minOrderPaise`, `promoCode`, `promoDiscountPaise`, `isActive`, `effectiveFrom`, `createdByAdminId`).
9. **DeliveryCharge (`delivery_charges`)**: Configurable delivery fee tiers (`label`, `chargePaise`, `freeAbovePaise`, `isActive`).
10. **Order (`orders`)**: Core order record (`orderCode` e.g. `#CF1024`, `idempotencyKey`, `deliveryPin` 4-digit OTP-like PIN, `pinVerifiedAt`, `pinVerifiedByAdminId`, `studentId`, `serviceAreaId`, `deliveryLocationId`, `deliveryLocationName`, `latitude`, `longitude`, `deliveryInstructions`, `priceConfigId`, `pricePerLitrePaiseSnapshot`, `petrolSubtotalPaise`, `deliveryChargePaise`, `feesPaise`, `discountPaise`, `totalAmountPaise`, `status`: `ORDER_PLACED | PAYMENT_PENDING | PAYMENT_CONFIRMED | ADMIN_REVIEWING | ACCEPTED | DELIVERY_IN_PROGRESS | COMPLETED | REJECTED | CANCELLED | PAYMENT_FAILED`, `paymentMethod`: `UPI | CASH`, `paymentStatus`: `PAYMENT_PENDING | PAYMENT_CONFIRMED | PAYMENT_FAILED`, `cashCollectionStatus`: `NOT_APPLICABLE | CASH_PENDING | CASH_COLLECTED`, `cashCollectedByAdminId`, `cashCollectedAt`, `receiptNumber`, `isSimulated`, `googleMapsUrl`, `createdAt`, `updatedAt`).
11. **OrderItem (`order_items`)**: Line items for each order (`orderId`, `quantityOptionId`, `labelSnapshot`, `quantityMlSnapshot`, `unitPricePerLitrePaise`, `subtotalPaise`).
12. **Payment (`payments`)**: Payment summary per order (`orderId`, `provider`: `RAZORPAY | SIMULATED | UPI`, `method`, `amountPaise`, `status`: `PENDING | SUCCESS | FAILED | REFUNDED`, `providerOrderId`, `providerPaymentId`, `verifiedViaWebhook`, `paidAt`).
13. **PaymentTransaction (`payment_transactions`)**: Immutable gateway event/attempt log (`paymentId`, `eventType`, `externalRef`, `amountPaise`, `status`, `rawPayloadJson`, `createdAt`).
14. **OrderStatusHistory (`order_status_history`)**: State transition audit trail (`orderId`, `fromStatus`, `toStatus`, `changedByUserId`, `note`, `createdAt`).
15. **TelegramNotificationLog (`telegram_notification_logs`)**: Delivery & retry tracking (`orderId`, `chatId`, `messageType`, `status`: `PENDING | SENT | FAILED`, `attempts`, `lastError`, `telegramMessageId`, `sentAt`).
16. **ApplicationSetting (`application_settings`)**: Global operational & compliance state (`singleton` row: `serviceAvailable`, `isLiveOperationsEnabled`, `complianceVerified`, `complianceNotes`, `operatingHours`, `telegramEnabled`, `updatedByAdminId`).
17. **AuditLog (`audit_logs`)**: Security & admin action trail (`actorUserId`, `action`, `entityType`, `entityId`, `metadataJson`, `ipAddress`, `createdAt`).
18. **PushSubscription (`push_subscriptions`)**: Per-user Web Push subscriptions (`userId`, `endpoint`, `p256dh`, `auth`, `deviceInfo`, `isActive`, `createdAt`, `updatedAt`).
19. **PushNotificationLog (`push_notification_logs`)**: Per-user, per-order, per-event deduplication log (`userId`, `orderId`, `eventKey`, `status`, `lastError`, `createdAt`).

## Key Indexes & Foreign Keys
- `Order`: unique on `orderCode` and `idempotencyKey`; indexed on `(studentId, createdAt)`, `status`, `paymentStatus`.
- `StudentProfile`: unique on `userId`, `collegeEmail`, `studentIdNumber`; indexed on `verificationStatus`.
- `TelegramNotificationLog`: unique on `(orderId, chatId, messageType)` to prevent duplicate order alerts.
- `PushSubscription`: unique on `endpoint`; indexed on `(userId, isActive)`.
- `PushNotificationLog`: unique on `(userId, orderId, eventKey)` to prevent duplicate student push notifications.
- `AuditLog`: indexed on `(entityType, entityId)` and `createdAt`.
