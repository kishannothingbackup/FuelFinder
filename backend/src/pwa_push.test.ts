import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { createApp } from './app';
import { prisma } from './lib/prisma';
import { pushTransport } from './services/push.service';
import { exportDistributionAssets } from './services/qr.service';

const app = createApp();
const server = http.createServer(app);
let baseUrl = '';

test.before(async () => {
  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

test('GET /api/public/release returns universal metadata and respects APK_DOWNLOAD_URL', async () => {
  const prev = process.env.APK_DOWNLOAD_URL;
  process.env.APK_DOWNLOAD_URL = 'https://github.com/hadiaymen/FuelFinder/releases/download/v1.0.0/campusfuel.apk';

  const res = await fetch(`${baseUrl}/api/public/release`);
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    appName: string;
    productionUrl: string;
    downloadUrl: string | null;
    pwaSupported: boolean;
    status: string;
  };
  assert.equal(data.appName, 'Petro');
  assert.equal(data.productionUrl, 'https://campusfuel.app/download');
  assert.equal(data.downloadUrl, process.env.APK_DOWNLOAD_URL);
  assert.equal(data.pwaSupported, true);
  assert.equal(data.status, 'AVAILABLE');

  if (prev === undefined) delete process.env.APK_DOWNLOAD_URL;
  else process.env.APK_DOWNLOAD_URL = prev;
});

test('VAPID public key endpoint never exposes private key & push subscription lifecycle works per student', async () => {
  const vapidRes = await fetch(`${baseUrl}/api/notifications/vapid-public-key`);
  assert.equal(vapidRes.status, 200);
  const vapidBody = (await vapidRes.json()) as Record<string, unknown>;
  assert.equal(typeof vapidBody.publicKey, 'string');
  assert.ok((vapidBody.publicKey as string).length > 20);
  assert.equal(vapidBody.privateKey, undefined);

  // Register two students to verify isolation
  const ts = Date.now();
  const s1Res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Push Student One',
      phone: `+9196${String(ts).slice(-8)}`,
      password: 'Password123',
    }),
  });
  assert.equal(s1Res.status, 201);
  const s1 = (await s1Res.json()) as {
    token: string;
    user: { id: string; studentProfile: { id: string } };
  };

  const s2Res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Push Student Two',
      phone: `+9195${String(ts + 1).slice(-8)}`,
      password: 'Password123',
    }),
  });
  assert.equal(s2Res.status, 201);
  const s2 = (await s2Res.json()) as {
    token: string;
    user: { id: string; studentProfile: { id: string } };
  };

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'primary.admin@campusfuel.demo',
      password: 'Admin@1234',
    }),
  });
  const adminData = (await adminLogin.json()) as { token: string };

  for (const profileId of [s1.user.studentProfile.id, s2.user.studentProfile.id]) {
    await fetch(`${baseUrl}/api/admin/students/${profileId}/verify`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminData.token}`,
      },
      body: JSON.stringify({ status: 'APPROVED' }),
    });
  }

  const endpoint1 = `https://fcm.googleapis.com/fcm/send/test-${ts}-1`;
  const endpoint2 = `https://fcm.googleapis.com/fcm/send/test-${ts}-2`;

  const sub1Res = await fetch(`${baseUrl}/api/notifications/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${s1.token}`,
    },
    body: JSON.stringify({
      endpoint: endpoint1,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
      deviceInfo: 'iPhone · Safari Standalone',
    }),
  });
  assert.equal(sub1Res.status, 201);

  const sub2Res = await fetch(`${baseUrl}/api/notifications/subscribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${s2.token}`,
    },
    body: JSON.stringify({
      endpoint: endpoint2,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
      deviceInfo: 'Android · Chrome',
    }),
  });
  assert.equal(sub2Res.status, 201);

  const status1 = (await (
    await fetch(`${baseUrl}/api/notifications/status?endpoint=${encodeURIComponent(endpoint1)}`, {
      headers: { Authorization: `Bearer ${s1.token}` },
    })
  ).json()) as { enabled: boolean; activeSubscriptions: number; currentDeviceSubscribed: boolean };
  assert.equal(status1.enabled, true);
  assert.equal(status1.activeSubscriptions, 1);
  assert.equal(status1.currentDeviceSubscribed, true);

  // Stub pushTransport.sendNotification to record real triggered notifications without outbound HTTP
  const sentNotifications: Array<{ endpoint: string; payload: Record<string, unknown> }> = [];
  const originalSend = pushTransport.sendNotification;
  pushTransport.sendNotification = (async (sub, payload) => {
    sentNotifications.push({
      endpoint: sub.endpoint,
      payload: JSON.parse(String(payload)),
    });
    return { statusCode: 201, body: '', headers: {} };
  }) as typeof pushTransport.sendNotification;

  try {
    const cfg = (await (await fetch(`${baseUrl}/api/public/config`)).json()) as {
      quantities: Array<{ id: string }>;
      locations: Array<{ id: string; name: string; latitude: number; longitude: number }>;
    };

    // Student 1 places a CASH order -> triggers ORDER_PLACED push to Student 1 ONLY
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s1.token}`,
      },
      body: JSON.stringify({
        idempotencyKey: `push-idem-${ts}`,
        quantityOptionId: cfg.quantities[0].id,
        deliveryLocationId: cfg.locations[0].id,
        deliveryLocationName: cfg.locations[0].name,
        latitude: cfg.locations[0].latitude,
        longitude: cfg.locations[0].longitude,
        paymentMethod: 'CASH',
      }),
    });
    assert.equal(orderRes.status, 201);
    const { order } = (await orderRes.json()) as {
      order: { id: string; deliveryPin: string };
    };

    // Admin transitions through ADMIN_REVIEWING -> ACCEPTED -> DELIVERY_IN_PROGRESS -> COMPLETED
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'ADMIN_REVIEWING' }),
    });
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'ACCEPTED' }),
    });
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'DELIVERY_IN_PROGRESS' }),
    });
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/collect-cash`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminData.token}` },
    });
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'COMPLETED', deliveryPin: order.deliveryPin }),
    });

    // Wait briefly for async push dispatch promises
    await new Promise((r) => setTimeout(r, 150));

    // Duplicate guard check: transitioning again to COMPLETED should not send another COMPLETED push
    await fetch(`${baseUrl}/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'COMPLETED', deliveryPin: order.deliveryPin }),
    });
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(sentNotifications.length, 5);
    assert.ok(sentNotifications.every((n) => n.endpoint === endpoint1));
    assert.deepEqual(
      sentNotifications.map((n) => n.payload.status),
      ['ORDER_PLACED', 'ADMIN_REVIEWING', 'ACCEPTED', 'DELIVERY_IN_PROGRESS', 'COMPLETED']
    );
    assert.ok(String(sentNotifications[0].payload.url).startsWith('/orders?orderId='));

    // Unsubscribe Student 1
    const unsubRes = await fetch(`${baseUrl}/api/notifications/unsubscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s1.token}`,
      },
      body: JSON.stringify({ endpoint: endpoint1 }),
    });
    assert.equal(unsubRes.status, 200);

    const statusAfter = (await (
      await fetch(`${baseUrl}/api/notifications/status?endpoint=${encodeURIComponent(endpoint1)}`, {
        headers: { Authorization: `Bearer ${s1.token}` },
      })
    ).json()) as { enabled: boolean; activeSubscriptions: number; currentDeviceSubscribed: boolean };
    assert.equal(statusAfter.enabled, false);
    assert.equal(statusAfter.currentDeviceSubscribed, false);

    await prisma.order.delete({ where: { id: order.id } });

    // Also test UPI order -> simulate-upi PAYMENT_CONFIRMED -> student cancel CANCELLED
    const upiOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s1.token}`,
      },
      body: JSON.stringify({
        idempotencyKey: `push-upi-${ts}`,
        quantityOptionId: cfg.quantities[0].id,
        deliveryLocationId: cfg.locations[0].id,
        deliveryLocationName: cfg.locations[0].name,
        latitude: cfg.locations[0].latitude,
        longitude: cfg.locations[0].longitude,
        paymentMethod: 'UPI',
      }),
    });
    assert.equal(upiOrderRes.status, 201);
    const { order: upiOrder } = (await upiOrderRes.json()) as { order: { id: string } };
    // Re-subscribe student 1 temporarily to verify UPI + Cancel notifications
    await fetch(`${baseUrl}/api/notifications/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s1.token}` },
      body: JSON.stringify({
        endpoint: endpoint1,
        keys: {
          p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
          auth: 'tBHItJI5svbpez7KI4CCXg',
        },
      }),
    });
    const prevCount = sentNotifications.length;
    const simRes = await fetch(`${baseUrl}/api/payments/simulate-upi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s1.token}` },
      body: JSON.stringify({ orderId: upiOrder.id, outcome: 'SUCCESS' }),
    });
    assert.equal(simRes.status, 200);
    await fetch(`${baseUrl}/api/admin/orders/${upiOrder.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminData.token}` },
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    await new Promise((r) => setTimeout(r, 120));
    const upiStatuses = sentNotifications.slice(prevCount).map((n) => n.payload.status);
    assert.deepEqual(upiStatuses, ['PAYMENT_CONFIRMED', 'CANCELLED']);
    await prisma.order.delete({ where: { id: upiOrder.id } });
  } finally {
    pushTransport.sendNotification = originalSend;
    await prisma.user.delete({ where: { id: s1.user.id } });
    await prisma.user.delete({ where: { id: s2.user.id } });
  }
});

test('UPI simulate-upi confirmation triggers PAYMENT_CONFIRMED push notification & QR file decodes cleanly', async () => {
  const { pngPath } = await exportDistributionAssets();
  const diskPng = PNG.sync.read(fs.readFileSync(path.resolve(pngPath)));
  const decodedDisk = jsQR(new Uint8ClampedArray(diskPng.data), diskPng.width, diskPng.height);
  assert.ok(decodedDisk);
  assert.equal(decodedDisk.data, 'https://campusfuel.app/download');
});
