import type { PushSubscription } from 'web-push';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';

// web-push v4 is ESM-only; a top-level import crashes the serverless
// function at boot (ERR_REQUIRE_ESM on Node 26). Dynamic import() loads
// ESM fine, so push actually works this way. (The module is cached by
// Node after the first load, so repeated imports are cheap.)
export const pushTransport = {
  sendNotification: async (subscription: PushSubscription, payload: string) => {
    const webpush = await import('web-push');
    return webpush.sendNotification(subscription, payload);
  },
};

// In dev, generate ephemeral VAPID keys once if env vars aren't set so Web Push works out of the box
let resolvedVapid: { publicKey: string; privateKey: string } | null = null;

async function getVapidKeys() {
  if (env.vapidPublicKey && env.vapidPrivateKey) {
    return { publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey };
  }
  if (!resolvedVapid) {
    const webpush = await import('web-push');
    resolvedVapid = webpush.generateVAPIDKeys();
  }
  return resolvedVapid;
}

export async function getPublicVapidKey(): Promise<string> {
  return (await getVapidKeys()).publicKey;
}

function getPushCopy(status: string, orderCode: string, deliveryLocation: string) {
  switch (status) {
    case 'ORDER_PLACED':
    case 'PAYMENT_CONFIRMED':
      return {
        title: `Order ${orderCode} Received`,
        body: `Your petrol request for ${deliveryLocation} has been received.`,
      };
    case 'ACCEPTED':
      return {
        title: `Order ${orderCode} Accepted`,
        body: `Campus admin accepted your order for ${deliveryLocation}.`,
      };
    case 'ADMIN_REVIEWING':
    case 'PREPARING':
      return {
        title: `Order ${orderCode} Preparing`,
        body: `Your fuel order is being prepared for campus dispatch.`,
      };
    case 'DELIVERY_IN_PROGRESS':
      return {
        title: `Delivery Started · ${orderCode}`,
        body: `Your fuel is on the way to ${deliveryLocation}. Keep your 4-digit PIN ready.`,
      };
    case 'COMPLETED':
      return {
        title: `Order ${orderCode} Completed`,
        body: `Fuel delivery at ${deliveryLocation} is complete. Ride safe!`,
      };
    case 'CANCELLED':
    case 'REJECTED':
    case 'PAYMENT_FAILED':
      return {
        title: `Order ${orderCode} ${
          status === 'REJECTED' ? 'Rejected' : status === 'PAYMENT_FAILED' ? 'Payment Failed' : 'Cancelled'
        }`,
        body: `Your order ${orderCode} was ${status.replace(/_/g, ' ').toLowerCase()}. Open Petro for details.`,
      };
    default:
      return {
        title: `Order ${orderCode} Updated`,
        body: `Status updated to ${status.replace(/_/g, ' ')}.`,
      };
  }
}

export async function sendOrderPushNotification(params: {
  userId: string;
  orderId: string;
  orderCode: string;
  status: string;
  deliveryLocationName: string;
}): Promise<void> {
  const eventKey = `STATUS_${params.status}`;

  // Duplicate notification prevention
  const existingLog = await prisma.pushNotificationLog.findUnique({
    where: {
      userId_orderId_eventKey: {
        userId: params.userId,
        orderId: params.orderId,
        eventKey,
      },
    },
  });
  if (existingLog && existingLog.status === 'SENT') return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: params.userId, isActive: true },
  });
  if (subscriptions.length === 0) return;

  const keys = await getVapidKeys();
  const webpush = await import('web-push');
  webpush.setVapidDetails(env.vapidSubject, keys.publicKey, keys.privateKey);

  const copy = getPushCopy(params.status, params.orderCode, params.deliveryLocationName);
  const payload = JSON.stringify({
    title: copy.title,
    body: copy.body,
    orderId: params.orderId,
    orderCode: params.orderCode,
    status: params.status,
    tag: `campusfuel-order-${params.orderId}`,
    url: `/orders?orderId=${params.orderId}`,
  });

  let anySent = false;
  let lastError: string | null = null;

  for (const sub of subscriptions) {
    try {
      await pushTransport.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload
      );
      anySent = true;
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      lastError = err instanceof Error ? err.message : 'Push delivery failed';
      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription.update({
          where: { id: sub.id },
          data: { isActive: false },
        });
      }
    }
  }

  await prisma.pushNotificationLog.upsert({
    where: {
      userId_orderId_eventKey: {
        userId: params.userId,
        orderId: params.orderId,
        eventKey,
      },
    },
    create: {
      userId: params.userId,
      orderId: params.orderId,
      eventKey,
      status: anySent ? 'SENT' : 'FAILED',
      lastError: anySent ? null : lastError,
    },
    update: {
      status: anySent ? 'SENT' : 'FAILED',
      lastError: anySent ? null : lastError,
    },
  });
}
