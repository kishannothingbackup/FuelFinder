import { env } from '../config/env';
import { prisma } from '../lib/prisma';

function formatRupees(paise: number): string {
  const rs = paise / 100;
  return `₹${rs % 1 === 0 ? rs.toFixed(0) : rs.toFixed(2)}`;
}

export function getAdminChatTargets(): string[] {
  const targets = [
    env.telegramAdminGroupId,
    env.telegramAdmin1ChatId,
    env.telegramAdmin2ChatId,
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(targets));
}

export function isAuthorizedTelegramAdmin(chatId: string): boolean {
  const allowed = getAdminChatTargets();
  return allowed.includes(chatId.trim());
}

async function sendTelegramMessageWithRetry(
  chatId: string,
  text: string,
  maxAttempts = 3
): Promise<{ ok: boolean; messageId?: string; error?: string; attempts: number }> {
  if (!env.telegramBotToken) {
    return {
      ok: false,
      error: 'TELEGRAM_BOT_TOKEN is not configured in backend environment',
      attempts: 0,
    };
  }

  let lastError = 'Unknown error';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; result?: { message_id?: number }; description?: string };
      if (res.ok && json.ok) {
        return {
          ok: true,
          messageId: json.result?.message_id ? String(json.result.message_id) : undefined,
          attempts: attempt,
        };
      }
      lastError = json.description || `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }

  return { ok: false, error: lastError, attempts: maxAttempts };
}

export async function notifyAdminsOfNewOrder(orderId: string): Promise<void> {
  const settings = await prisma.applicationSetting.findUnique({ where: { id: 'singleton' } });
  if (settings && !settings.telegramEnabled) return;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      student: { include: { user: true } },
    },
  });
  if (!order) return;

  const targets = getAdminChatTargets();
  if (targets.length === 0) return;

  const qtyText = order.items.map((i) => i.labelSnapshot).join(', ') || 'Petrol';
  const orderTime = order.createdAt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const message = [
    `Petro — NEW ORDER${order.isSimulated ? ' (DEMO)' : ''}`,
    ``,
    `Order ID: ${order.orderCode}`,
    `Delivery PIN: ${order.deliveryPin}`,
    ``,
    `Student: ${order.student.user.fullName}`,
    `Phone: ${order.student.user.phone}`,
    ``,
    `Quantity: ${qtyText}`,
    `Petrol Subtotal: ${formatRupees(order.petrolSubtotalPaise)}`,
    `Delivery Charge: ${formatRupees(order.deliveryChargePaise)}`,
    `Total: ${formatRupees(order.totalAmountPaise)}`,
    ``,
    `Payment Method: ${order.paymentMethod}`,
    `Payment Status: ${order.paymentStatus}`,
    `Cash Status: ${order.cashCollectionStatus}`,
    ``,
    `Delivery Location: ${order.deliveryLocationName}`,
    `Coordinates: ${order.latitude.toFixed(6)}, ${order.longitude.toFixed(6)}`,
    `Order Time: ${orderTime}`,
    ``,
    `Google Maps Location:`,
    order.googleMapsUrl,
  ].join('\n');

  for (const chatId of targets) {
    // Duplicate notification guard
    const existing = await prisma.telegramNotificationLog.findUnique({
      where: {
        orderId_chatId_messageType: {
          orderId: order.id,
          chatId,
          messageType: 'NEW_ORDER',
        },
      },
    });
    if (existing && existing.status === 'SENT') continue;

    const result = await sendTelegramMessageWithRetry(chatId, message);
    await prisma.telegramNotificationLog.upsert({
      where: {
        orderId_chatId_messageType: {
          orderId: order.id,
          chatId,
          messageType: 'NEW_ORDER',
        },
      },
      create: {
        orderId: order.id,
        chatId,
        messageType: 'NEW_ORDER',
        status: result.ok ? 'SENT' : 'FAILED',
        attempts: result.attempts,
        lastError: result.error ?? null,
        telegramMessageId: result.messageId ?? null,
        sentAt: result.ok ? new Date() : null,
      },
      update: {
        status: result.ok ? 'SENT' : 'FAILED',
        attempts: { increment: Math.max(1, result.attempts) },
        lastError: result.error ?? null,
        telegramMessageId: result.messageId ?? null,
        sentAt: result.ok ? new Date() : null,
      },
    });
  }
}

export async function handleTelegramAdminCommand(chatId: string, text: string): Promise<string> {
  if (!isAuthorizedTelegramAdmin(chatId)) {
    return 'Unauthorized. Only registered Petro administrators can run bot commands.';
  }

  const trimmed = text.trim();
  const [cmd, arg] = trimmed.split(/\s+/);

  if (cmd === '/start') {
    return [
      'Petro Admin Bot Ready.',
      'Commands:',
      '/orders - Latest 5 orders',
      '/pending - Orders awaiting review',
      '/today - Today summary',
      '/status #CF1024 - Check order status',
    ].join('\n');
  }

  if (cmd === '/orders') {
    const orders = await prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
    if (orders.length === 0) return 'No orders yet.';
    return orders
      .map((o) => `${o.orderCode} | ${o.status} | ${formatRupees(o.totalAmountPaise)} | ${o.deliveryLocationName}`)
      .join('\n');
  }

  if (cmd === '/pending') {
    const pending = await prisma.order.findMany({
      where: { status: { in: ['ORDER_PLACED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'ADMIN_REVIEWING'] } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    if (pending.length === 0) return 'No pending orders.';
    return pending
      .map((o) => `${o.orderCode} | ${o.status} | ${o.paymentMethod}:${o.paymentStatus} | ${o.deliveryLocationName}`)
      .join('\n');
  }

  if (cmd === '/today') {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayOrders = await prisma.order.findMany({ where: { createdAt: { gte: startOfDay } } });
    const totalPaise = todayOrders.reduce((s, o) => s + o.totalAmountPaise, 0);
    return `Today: ${todayOrders.length} orders | Total value: ${formatRupees(totalPaise)}`;
  }

  if (cmd === '/status' && arg) {
    const code = arg.startsWith('#') ? arg.toUpperCase() : `#${arg.toUpperCase()}`;
    const order = await prisma.order.findUnique({ where: { orderCode: code } });
    if (!order) return `Order ${code} not found.`;
    return `${order.orderCode}\nStatus: ${order.status}\nPayment: ${order.paymentMethod} (${order.paymentStatus})\nCash: ${order.cashCollectionStatus}\nLocation: ${order.deliveryLocationName}`;
  }

  return 'Unknown command. Send /start for help.';
}
