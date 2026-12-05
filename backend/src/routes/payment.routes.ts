import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { authenticate, requireApprovedStudent } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { recordAuditLog } from '../services/audit.service';
import { sendOrderPushNotification } from '../services/push.service';

export const paymentRouter = Router();

const initiateSchema = z.object({
  orderId: z.string().min(1),
});

// Razorpay Test Mode order creation / UPI intent
paymentRouter.post('/initiate', authenticate, requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { orderId } = initiateSchema.parse(req.body);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { student: true, payment: true },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.student.userId !== req.user!.id) throw new AppError('Access denied', 403);
    if (order.paymentMethod !== 'UPI') {
      throw new AppError('Cash orders do not require online UPI initiation', 400);
    }

    const providerOrderId = `rzp_test_${order.orderCode.replace('#', '')}_${Date.now()}`;
    const payment = await prisma.payment.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        provider: 'RAZORPAY_TEST',
        method: 'UPI',
        amountPaise: order.totalAmountPaise,
        status: 'PAYMENT_PENDING',
        providerOrderId,
      },
      update: {
        providerOrderId,
      },
    });

    await prisma.paymentTransaction.create({
      data: {
        paymentId: payment.id,
        eventType: 'INITIATED',
        externalRef: providerOrderId,
        amountPaise: order.totalAmountPaise,
        status: 'PAYMENT_PENDING',
      },
    });

    res.json({
      payment,
      razorpayTestKeyId: env.razorpayKeyId || 'rzp_test_demo_key',
      providerOrderId,
      amountPaise: order.totalAmountPaise,
      currency: 'INR',
    });
  } catch (err) {
    next(err);
  }
});

// Simulated UPI completion ONLY when in demo/simulated mode (never for CASH!)
paymentRouter.post('/simulate-upi', authenticate, requireApprovedStudent, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      orderId: z.string().min(1),
      outcome: z.enum(['SUCCESS', 'FAILED']).default('SUCCESS'),
    });
    const { orderId, outcome } = schema.parse(req.body);

    const settings = await prisma.applicationSetting.findUnique({ where: { id: 'singleton' } });
    if (settings?.isLiveOperationsEnabled) {
      throw new AppError('Simulated payment endpoint is disabled in live operations mode', 403);
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { student: true, payment: true },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.student.userId !== req.user!.id) throw new AppError('Access denied', 403);
    if (order.paymentMethod !== 'UPI') {
      throw new AppError('Cash orders cannot be marked paid via UPI simulation', 400);
    }

    const txRef = `sim_upi_${Date.now()}`;
    const nextPaymentStatus = outcome === 'SUCCESS' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED';
    const nextOrderStatus = outcome === 'SUCCESS' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED';

    const updated = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          provider: 'SIMULATED_UPI',
          method: 'UPI',
          amountPaise: order.totalAmountPaise,
          status: nextPaymentStatus,
          providerPaymentId: txRef,
          paidAt: outcome === 'SUCCESS' ? new Date() : null,
        },
        update: {
          status: nextPaymentStatus,
          providerPaymentId: txRef,
          paidAt: outcome === 'SUCCESS' ? new Date() : null,
        },
      });

      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          eventType: `SIMULATED_${outcome}`,
          externalRef: txRef,
          amountPaise: order.totalAmountPaise,
          status: nextPaymentStatus,
        },
      });

      return tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: nextPaymentStatus,
          status: nextOrderStatus,
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: nextOrderStatus,
              changedByUserId: req.user!.id,
              note: `Simulated UPI payment ${outcome} (${txRef})`,
            },
          },
        },
        include: { items: true, payment: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: `UPI_SIMULATED_${outcome}`,
      entityType: 'Order',
      entityId: order.id,
      metadata: { txRef },
      ipAddress: req.ip,
    });

    sendOrderPushNotification({
      userId: req.user!.id,
      orderId: updated.id,
      orderCode: updated.orderCode,
      status: updated.status,
      deliveryLocationName: updated.deliveryLocationName,
    }).catch((err) => {
      console.warn('[PushNotifyError]', err);
    });

    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

// Razorpay server-side webhook verification
paymentRouter.post('/webhook/razorpay', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (!env.razorpayWebhookSecret || typeof signature !== 'string') {
      throw new AppError('Webhook secret or signature missing', 401);
    }

    const expected = crypto
      .createHmac('sha256', env.razorpayWebhookSecret)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (expected !== signature) {
      throw new AppError('Invalid Razorpay webhook signature', 401);
    }

    const event = req.body?.event as string | undefined;
    const entity = req.body?.payload?.payment?.entity;
    const providerOrderId = entity?.order_id as string | undefined;
    const providerPaymentId = entity?.id as string | undefined;

    if (!providerOrderId) {
      res.json({ ok: true, ignored: true });
      return;
    }

    const payment = await prisma.payment.findFirst({
      where: { providerOrderId },
      include: { order: { include: { student: true } } },
    });
    if (!payment) {
      res.json({ ok: true, notFound: true });
      return;
    }

    const isCaptured = event === 'payment.captured' || event === 'order.paid';
    const nextStatus = isCaptured ? 'PAYMENT_CONFIRMED' : 'PAYMENT_FAILED';

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: nextStatus,
          providerPaymentId,
          verifiedViaWebhook: true,
          paidAt: isCaptured ? new Date() : null,
        },
      });
      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          eventType: event || 'WEBHOOK',
          externalRef: providerPaymentId,
          amountPaise: payment.amountPaise,
          status: nextStatus,
          rawPayloadJson: JSON.stringify(req.body),
        },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          paymentStatus: nextStatus,
          status: nextStatus,
          statusHistory: {
            create: {
              fromStatus: payment.order.status,
              toStatus: nextStatus,
              note: `Razorpay webhook ${event || 'WEBHOOK'} (${providerPaymentId || 'n/a'})`,
            },
          },
        },
      });
    });

    sendOrderPushNotification({
      userId: payment.order.student.userId,
      orderId: payment.order.id,
      orderCode: payment.order.orderCode,
      status: nextStatus,
      deliveryLocationName: payment.order.deliveryLocationName,
    }).catch((err) => {
      console.warn('[PushNotifyError]', err);
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
