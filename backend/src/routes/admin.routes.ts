import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { recordAuditLog } from '../services/audit.service';
import { notifyAdminsOfNewOrder } from '../services/telegram.service';
import { sendOrderPushNotification } from '../services/push.service';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRoles('PRIMARY_ADMIN', 'COLLABORATOR_ADMIN'));

adminRouter.get('/overview', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [orders, items, studentsCount, pendingStudentsCount, settings] = await Promise.all([
      prisma.order.findMany(),
      prisma.orderItem.findMany(),
      prisma.studentProfile.count(),
      prisma.studentProfile.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.applicationSetting.findUnique({ where: { id: 'singleton' } }),
    ]);

    const totalOrders = orders.length;
    const incomingOrders = orders.filter((o) =>
      ['ORDER_PLACED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ADMIN_REVIEWING'].includes(o.status)
    ).length;
    const activeOrders = orders.filter((o) => ['ACCEPTED', 'DELIVERY_IN_PROGRESS'].includes(o.status)).length;
    const completedOrders = orders.filter((o) => o.status === 'COMPLETED').length;
    const cancelledOrders = orders.filter((o) => ['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'].includes(o.status)).length;
    const todayOrders = orders.filter((o) => o.createdAt >= startOfToday).length;
    const totalRevenuePaise = orders
      .filter((o) => o.paymentStatus === 'PAYMENT_CONFIRMED')
      .reduce((acc, o) => acc + o.totalAmountPaise, 0);
    const totalMlRequested = items.reduce((acc, i) => acc + i.quantityMlSnapshot, 0);

    res.json({
      totalOrders,
      incomingOrders,
      activeOrders,
      completedOrders,
      cancelledOrders,
      todayOrders,
      totalRevenuePaise,
      totalLitresRequested: totalMlRequested / 1000,
      studentsCount,
      pendingStudentsCount,
      settings,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/orders', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const bucket = typeof req.query.bucket === 'string' ? req.query.bucket : undefined;
    let statusFilter: string[] | undefined;
    if (bucket === 'incoming') {
      statusFilter = ['ORDER_PLACED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ADMIN_REVIEWING'];
    } else if (bucket === 'active') {
      statusFilter = ['ACCEPTED', 'DELIVERY_IN_PROGRESS'];
    } else if (bucket === 'completed') {
      statusFilter = ['COMPLETED'];
    } else if (bucket === 'cancelled') {
      statusFilter = ['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'];
    }

    const orders = await prisma.order.findMany({
      where: statusFilter ? { status: { in: statusFilter } } : undefined,
      include: {
        items: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        student: {
          include: {
            user: { select: { id: true, fullName: true, phone: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

const statusUpdateSchema = z.object({
  status: z.enum([
    'ADMIN_REVIEWING',
    'ACCEPTED',
    'DELIVERY_IN_PROGRESS',
    'COMPLETED',
    'REJECTED',
    'CANCELLED',
  ]),
  deliveryPin: z.string().length(4).optional(),
  note: z.string().max(250).optional(),
});

adminRouter.patch('/orders/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = statusUpdateSchema.parse(req.body);
    const admin = await prisma.administrator.findUnique({ where: { userId: req.user!.id } });
    if (!admin) throw new AppError('Administrator profile not found', 403);

    const orderId = String(req.params.id);
    const existing = await prisma.order.findUnique({
      where: { id: orderId },
      include: { student: true },
    });
    if (!existing) throw new AppError('Order not found', 404);

    if (parsed.status === 'COMPLETED') {
      if (!parsed.deliveryPin || parsed.deliveryPin !== existing.deliveryPin) {
        throw new AppError('Valid 4-digit student delivery PIN is required to complete delivery', 400);
      }
      if (existing.paymentMethod === 'CASH' && existing.cashCollectionStatus !== 'CASH_COLLECTED') {
        throw new AppError('Confirm cash collection before completing a cash order', 400);
      }
    }

    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: {
        status: parsed.status,
        ...(parsed.status === 'COMPLETED'
          ? { pinVerifiedAt: new Date(), pinVerifiedByAdminId: admin.id }
          : {}),
        statusHistory: {
          create: {
            fromStatus: existing.status,
            toStatus: parsed.status,
            changedByUserId: req.user!.id,
            note: parsed.note || `Updated to ${parsed.status} by ${req.user!.fullName}`,
          },
        },
      },
      include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: `ORDER_STATUS_${parsed.status}`,
      entityType: 'Order',
      entityId: existing.id,
      metadata: { from: existing.status, to: parsed.status, pinVerified: parsed.status === 'COMPLETED' },
      ipAddress: req.ip,
    });

    sendOrderPushNotification({
      userId: existing.student.userId,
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

adminRouter.post('/orders/:id/collect-cash', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const admin = await prisma.administrator.findUnique({ where: { userId: req.user!.id } });
    if (!admin) throw new AppError('Administrator profile not found', 403);

    const orderId = String(req.params.id);
    const existing = await prisma.order.findUnique({
      where: { id: orderId },
      include: { student: true },
    });
    if (!existing) throw new AppError('Order not found', 404);
    if (existing.paymentMethod !== 'CASH') {
      throw new AppError('Only cash orders can use cash collection confirmation', 400);
    }

    const receiptNumber = `REC-${existing.orderCode.replace('#', '')}-${Date.now().toString().slice(-4)}`;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.payment.upsert({
        where: { orderId: existing.id },
        create: {
          orderId: existing.id,
          provider: 'CASH',
          method: 'CASH',
          amountPaise: existing.totalAmountPaise,
          status: 'PAYMENT_CONFIRMED',
          paidAt: new Date(),
        },
        update: {
          status: 'PAYMENT_CONFIRMED',
          paidAt: new Date(),
        },
      });

      return tx.order.update({
        where: { id: existing.id },
        data: {
          cashCollectionStatus: 'CASH_COLLECTED',
          cashCollectedByAdminId: admin.id,
          cashCollectedAt: new Date(),
          paymentStatus: 'PAYMENT_CONFIRMED',
          receiptNumber,
          statusHistory: {
            create: {
              fromStatus: existing.status,
              toStatus: existing.status,
              changedByUserId: req.user!.id,
              note: `Cash collected by ${req.user!.fullName}. Receipt: ${receiptNumber}`,
            },
          },
        },
        include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'CASH_COLLECTED',
      entityType: 'Order',
      entityId: existing.id,
      metadata: { receiptNumber, amountPaise: existing.totalAmountPaise },
      ipAddress: req.ip,
    });

    res.json({ order: updated, receiptNumber });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/students', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const students = await prisma.studentProfile.findMany({
      where: status ? { verificationStatus: status } : undefined,
      include: {
        user: {
          select: { id: true, email: true, phone: true, fullName: true, isActive: true, createdAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ students });
  } catch (err) {
    next(err);
  }
});

const verifySchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  rejectionReason: z.string().max(250).optional(),
});

adminRouter.patch('/students/:id/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = verifySchema.parse(req.body);
    const admin = await prisma.administrator.findUnique({ where: { userId: req.user!.id } });
    if (!admin) throw new AppError('Administrator profile not found', 403);

    const profileId = String(req.params.id);
    const existing = await prisma.studentProfile.findUnique({ where: { id: profileId } });
    if (!existing) throw new AppError('Student profile not found', 404);

    const updated = await prisma.studentProfile.update({
      where: { id: profileId },
      data: {
        verificationStatus: parsed.status,
        verifiedByAdminId: admin.id,
        verifiedAt: new Date(),
        rejectionReason: parsed.status === 'REJECTED' ? parsed.rejectionReason || 'Rejected by admin' : null,
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: `STUDENT_${parsed.status}`,
      entityType: 'StudentProfile',
      entityId: updated.id,
      metadata: { rejectionReason: updated.rejectionReason },
      ipAddress: req.ip,
    });

    res.json({ student: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/pricing', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [priceConfig, deliveryCharge, quantities] = await Promise.all([
      prisma.priceConfiguration.findFirst({ where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } }),
      prisma.deliveryCharge.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }),
      prisma.petrolQuantityOption.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    res.json({ priceConfig, deliveryCharge, quantities });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/pricing', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      pricePerLitrePaise: z.number().int().positive(),
      deliveryChargePaise: z.number().int().min(0),
      platformFeePaise: z.number().int().min(0).default(0),
      promoDiscountPaise: z.number().int().min(0).default(0),
    });
    const parsed = schema.parse(req.body);
    const admin = await prisma.administrator.findUnique({ where: { userId: req.user!.id } });

    await prisma.priceConfiguration.updateMany({ where: { isActive: true }, data: { isActive: false } });
    const priceConfig = await prisma.priceConfiguration.create({
      data: {
        pricePerLitrePaise: parsed.pricePerLitrePaise,
        platformFeePaise: parsed.platformFeePaise,
        promoDiscountPaise: parsed.promoDiscountPaise,
        isActive: true,
        createdByAdminId: admin?.id,
      },
    });

    await prisma.deliveryCharge.updateMany({ where: { isActive: true }, data: { isActive: false } });
    const deliveryCharge = await prisma.deliveryCharge.create({
      data: {
        label: 'CUSAT SOE Standard Delivery',
        chargePaise: parsed.deliveryChargePaise,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'PRICING_UPDATED',
      entityType: 'PriceConfiguration',
      entityId: priceConfig.id,
      metadata: parsed,
      ipAddress: req.ip,
    });

    res.json({ priceConfig, deliveryCharge });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/quantities/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await prisma.petrolQuantityOption.update({
      where: { id: String(req.params.id) },
      data: { isActive },
    });
    res.json({ quantity: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/locations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [serviceArea, locations] = await Promise.all([
      prisma.serviceArea.findFirst({ where: { isActive: true } }),
      prisma.deliveryLocation.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    res.json({ serviceArea, locations });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/service-area/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      name: z.string().min(2).optional(),
      centerLat: z.number().min(-90).max(90).optional(),
      centerLng: z.number().min(-180).max(180).optional(),
      radiusMeters: z.number().int().min(100).max(10000).optional(),
    });
    const parsed = schema.parse(req.body);
    const updated = await prisma.serviceArea.update({
      where: { id: String(req.params.id) },
      data: parsed,
    });
    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'SERVICE_AREA_UPDATED',
      entityType: 'ServiceArea',
      entityId: updated.id,
      metadata: parsed,
      ipAddress: req.ip,
    });
    res.json({ serviceArea: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/payments', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const payments = await prisma.payment.findMany({
      include: {
        order: {
          select: {
            id: true,
            orderCode: true,
            paymentMethod: true,
            cashCollectionStatus: true,
            receiptNumber: true,
            student: { include: { user: { select: { fullName: true, phone: true } } } },
          },
        },
        transactions: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ payments });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/telegram/logs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.telegramNotificationLog.findMany({
      include: { order: { select: { orderCode: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/telegram/retry/:orderId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await notifyAdminsOfNewOrder(String(req.params.orderId));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/settings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      serviceAvailable: z.boolean().optional(),
      isLiveOperationsEnabled: z.boolean().optional(),
      complianceVerified: z.boolean().optional(),
      complianceNotes: z.string().max(400).optional(),
      telegramEnabled: z.boolean().optional(),
    });
    const parsed = schema.parse(req.body);

    if (parsed.isLiveOperationsEnabled === true && req.user!.role !== 'PRIMARY_ADMIN') {
      throw new AppError('Only the Primary Administrator can toggle live fuel operations', 403);
    }

    const admin = await prisma.administrator.findUnique({ where: { userId: req.user!.id } });
    const updated = await prisma.applicationSetting.update({
      where: { id: 'singleton' },
      data: {
        ...parsed,
        updatedByAdminId: admin?.id,
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'ApplicationSetting',
      entityId: 'singleton',
      metadata: parsed,
      ipAddress: req.ip,
    });

    res.json({ settings: updated });
  } catch (err) {
    next(err);
  }
});
