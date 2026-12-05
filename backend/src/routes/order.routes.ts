import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { authenticate, requireApprovedStudent } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { calculateOrderPrice } from '../lib/pricing';
import { buildGoogleMapsUrl, validateCampusGeofence } from '../lib/geofence';
import { recordAuditLog } from '../services/audit.service';
import { notifyAdminsOfNewOrder } from '../services/telegram.service';
import { sendOrderPushNotification } from '../services/push.service';

export const orderRouter = Router();

orderRouter.use(authenticate);

const quoteSchema = z.object({
  quantityOptionId: z.string().min(1),
  deliveryLocationId: z.string().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const createOrderSchema = quoteSchema.extend({
  idempotencyKey: z.string().min(8).max(120),
  deliveryLocationName: z.string().min(2).max(120),
  deliveryInstructions: z.string().max(300).optional(),
  paymentMethod: z.enum(['UPI', 'CASH']).default('UPI'),
});

function generate4DigitPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

async function computeValidatedQuote(input: z.infer<typeof quoteSchema>) {
  const [settings, quantityOption, priceConfig, deliveryCharge, serviceArea] = await Promise.all([
    prisma.applicationSetting.findUnique({ where: { id: 'singleton' } }),
    prisma.petrolQuantityOption.findUnique({ where: { id: input.quantityOptionId } }),
    prisma.priceConfiguration.findFirst({ where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } }),
    prisma.deliveryCharge.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }),
    prisma.serviceArea.findFirst({ where: { isActive: true } }),
  ]);

  if (!settings || !settings.serviceAvailable) {
    throw new AppError('Petro service is currently paused by administrator.', 503);
  }
  if (!quantityOption || !quantityOption.isActive) {
    throw new AppError('Selected petrol quantity option is not available.', 400);
  }
  if (!priceConfig) {
    throw new AppError('Active pricing configuration not found.', 500);
  }
  if (!serviceArea) {
    throw new AppError('Active CUSAT SOE service area not configured.', 500);
  }

  let lat = input.latitude;
  let lng = input.longitude;
  let resolvedLocationName: string | undefined;

  if (input.deliveryLocationId) {
    const loc = await prisma.deliveryLocation.findUnique({ where: { id: input.deliveryLocationId } });
    if (!loc || !loc.isActive) {
      throw new AppError('Selected campus delivery location is unavailable.', 400);
    }
    lat = loc.latitude;
    lng = loc.longitude;
    resolvedLocationName = loc.name;
  }

  const geofence = validateCampusGeofence({
    latitude: lat,
    longitude: lng,
    centerLat: serviceArea.centerLat,
    centerLng: serviceArea.centerLng,
    radiusMeters: serviceArea.radiusMeters,
    restrictedZonesJson: serviceArea.restrictedZonesJson,
  });

  if (!geofence.allowed) {
    throw new AppError(
      geofence.reason || 'Selected location is outside the authorised CUSAT SOE campus boundary. Please select an authorised campus location.',
      400,
      { distanceMeters: geofence.distanceMeters, outOfBoundary: true }
    );
  }

  const breakdown = calculateOrderPrice({
    quantityMl: quantityOption.quantityMl,
    pricePerLitrePaise: priceConfig.pricePerLitrePaise,
    deliveryChargePaise: deliveryCharge?.chargePaise ?? 0,
    freeAbovePaise: deliveryCharge?.freeAbovePaise,
    platformFeePaise: priceConfig.platformFeePaise,
    discountPaise: priceConfig.promoDiscountPaise,
  });

  return {
    settings,
    quantityOption,
    priceConfig,
    serviceArea,
    geofence,
    resolvedLocationName,
    latitude: lat,
    longitude: lng,
    breakdown,
  };
}

orderRouter.post('/quote', requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = quoteSchema.parse(req.body);
    const quote = await computeValidatedQuote(parsed);
    res.json({
      quantityOption: quote.quantityOption,
      pricePerLitrePaise: quote.priceConfig.pricePerLitrePaise,
      breakdown: quote.breakdown,
      distanceMeters: quote.geofence.distanceMeters,
      isSimulated: !quote.settings.isLiveOperationsEnabled,
    });
  } catch (err) {
    next(err);
  }
});

orderRouter.post('/', requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createOrderSchema.parse(req.body);
    const studentProfile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!studentProfile) throw new AppError('Student profile not found', 404);

    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: parsed.idempotencyKey },
      include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });
    if (existing) {
      res.status(200).json({ order: existing, deduplicated: true });
      return;
    }

    const quote = await computeValidatedQuote(parsed);
    const orderNumber = crypto.randomInt(1000, 9999);
    const orderCode = `#CF${orderNumber}`;
    const deliveryPin = generate4DigitPin();
    const googleMapsUrl = buildGoogleMapsUrl(quote.latitude, quote.longitude);
    const isSimulatedOrder = !quote.settings.isLiveOperationsEnabled;

    const isCash = parsed.paymentMethod === 'CASH';
    const initialStatus = isCash ? 'ORDER_PLACED' : 'PAYMENT_PENDING';
    const initialPaymentStatus = 'PAYMENT_PENDING';
    const initialCashStatus = isCash ? 'CASH_PENDING' : 'NOT_APPLICABLE';

    const order = await prisma.order.create({
      data: {
        orderCode,
        idempotencyKey: parsed.idempotencyKey,
        deliveryPin,
        studentId: studentProfile.id,
        serviceAreaId: quote.serviceArea.id,
        deliveryLocationId: parsed.deliveryLocationId ?? null,
        deliveryLocationName: quote.resolvedLocationName || parsed.deliveryLocationName.trim(),
        latitude: quote.latitude,
        longitude: quote.longitude,
        deliveryInstructions: parsed.deliveryInstructions?.trim() || null,
        priceConfigId: quote.priceConfig.id,
        pricePerLitrePaiseSnapshot: quote.priceConfig.pricePerLitrePaise,
        petrolSubtotalPaise: quote.breakdown.petrolSubtotalPaise,
        deliveryChargePaise: quote.breakdown.deliveryChargePaise,
        feesPaise: quote.breakdown.feesPaise,
        discountPaise: quote.breakdown.discountPaise,
        totalAmountPaise: quote.breakdown.totalAmountPaise,
        status: initialStatus,
        paymentMethod: parsed.paymentMethod,
        paymentStatus: initialPaymentStatus,
        cashCollectionStatus: initialCashStatus,
        isSimulated: isSimulatedOrder,
        googleMapsUrl,
        items: {
          create: {
            quantityOptionId: quote.quantityOption.id,
            labelSnapshot: quote.quantityOption.label,
            quantityMlSnapshot: quote.quantityOption.quantityMl,
            unitPricePerLitrePaise: quote.priceConfig.pricePerLitrePaise,
            subtotalPaise: quote.breakdown.petrolSubtotalPaise,
          },
        },
        payment: {
          create: {
            provider: isCash ? 'CASH' : 'RAZORPAY_TEST',
            method: parsed.paymentMethod,
            amountPaise: quote.breakdown.totalAmountPaise,
            status: 'PAYMENT_PENDING',
            verifiedViaWebhook: false,
          },
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: initialStatus,
            changedByUserId: req.user!.id,
            note: isCash
              ? 'Order placed with Cash on Delivery (CASH_PENDING)'
              : 'Order placed awaiting UPI confirmation',
          },
        },
      },
      include: {
        items: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: order.id,
      metadata: {
        orderCode: order.orderCode,
        paymentMethod: order.paymentMethod,
        totalAmountPaise: order.totalAmountPaise,
        isSimulated: order.isSimulated,
      },
      ipAddress: req.ip,
    });

    notifyAdminsOfNewOrder(order.id).catch((err) => {
      console.warn('[TelegramNotifyError]', err);
    });

    if (order.status === 'ORDER_PLACED') {
      sendOrderPushNotification({
        userId: req.user!.id,
        orderId: order.id,
        orderCode: order.orderCode,
        status: order.status,
        deliveryLocationName: order.deliveryLocationName,
      }).catch((err) => {
        console.warn('[PushNotifyError]', err);
      });
    }

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/my', requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studentProfile = await prisma.studentProfile.findUnique({ where: { userId: req.user!.id } });
    if (!studentProfile) throw new AppError('Student profile not found', 404);

    const orders = await prisma.order.findMany({
      where: { studentId: studentProfile.id },
      include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = String(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        student: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      },
    });
    if (!order) throw new AppError('Order not found', 404);

    const isAdmin = req.user!.role === 'PRIMARY_ADMIN' || req.user!.role === 'COLLABORATOR_ADMIN';
    if (!isAdmin && order.student.userId !== req.user!.id) {
      throw new AppError('Access denied', 403);
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

orderRouter.post('/:id/cancel', requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = String(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { student: true },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.student.userId !== req.user!.id) throw new AppError('Access denied', 403);

    if (!['ORDER_PLACED', 'PAYMENT_PENDING', 'ADMIN_REVIEWING'].includes(order.status)) {
      throw new AppError(`Cannot cancel order in status ${order.status}`, 400);
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: 'CANCELLED',
            changedByUserId: req.user!.id,
            note: 'Cancelled by student',
          },
        },
      },
      include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });

    sendOrderPushNotification({
      userId: req.user!.id,
      orderId: updated.id,
      orderCode: updated.orderCode,
      status: updated.status,
      deliveryLocationName: updated.deliveryLocationName,
    }).catch(() => {});

    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});
