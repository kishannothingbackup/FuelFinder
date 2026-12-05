import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { createApp } from './app';
import { calculateOrderPrice } from './lib/pricing';
import { validateCampusGeofence } from './lib/geofence';
import { prisma } from './lib/prisma';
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

test('pricing: calculates 1.5L at Rs 100/L + Rs 10 delivery in integer paise', () => {
  const result = calculateOrderPrice({
    quantityMl: 1500,
    pricePerLitrePaise: 10000,
    deliveryChargePaise: 1000,
  });
  assert.equal(result.petrolSubtotalPaise, 15000);
  assert.equal(result.deliveryChargePaise, 1000);
  assert.equal(result.totalAmountPaise, 16000);
});

test('geofence: accepts CUSAT SOE preset and rejects outside boundary', () => {
  const inside = validateCampusGeofence({
    latitude: 10.0442,
    longitude: 76.3282,
    centerLat: 10.0442,
    centerLng: 76.3282,
    radiusMeters: 900,
  });
  assert.equal(inside.allowed, true);

  const outside = validateCampusGeofence({
    latitude: 10.1,
    longitude: 76.4,
    centerLat: 10.0442,
    centerLng: 76.3282,
    radiusMeters: 900,
  });
  assert.equal(outside.allowed, false);
});

test('GET /api/public/config returns CUSAT SOE presets and 0.5L..2L quantities', async () => {
  const res = await fetch(`${baseUrl}/api/public/config`);
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    settings: { isLiveOperationsEnabled: boolean; serviceAvailable: boolean };
    quantities: Array<{ quantityMl: number }>;
    locations: Array<{ name: string }>;
  };
  assert.equal(data.settings.isLiveOperationsEnabled, false);
  assert.equal(data.settings.serviceAvailable, true);
  assert.deepEqual(
    data.quantities.map((q) => q.quantityMl),
    [500, 1000, 1500, 2000]
  );
  assert.ok(data.locations.some((l) => l.name === 'SOE Main Gate'));
});

test('phone-only student register, admin approval, cash order with 4-digit PIN & cash receipt', async () => {
  const suffix = String(Date.now()).slice(-8);
  const phone = `+9197${suffix}`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'CUSAT Rider',
      phone,
      password: 'Password123',
      vehicleNumber: 'KL07XY9999',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = (await regRes.json()) as {
    token: string;
    user: { id: string; studentProfile: { id: string; verificationStatus: string } };
  };
  assert.equal(regData.user.studentProfile.verificationStatus, 'PENDING');

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'primary.admin@campusfuel.demo',
      password: 'Admin@1234',
    }),
  });
  assert.equal(adminLogin.status, 200);
  const adminData = (await adminLogin.json()) as { token: string };

  const approveRes = await fetch(
    `${baseUrl}/api/admin/students/${regData.user.studentProfile.id}/verify`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminData.token}`,
      },
      body: JSON.stringify({ status: 'APPROVED' }),
    }
  );
  assert.equal(approveRes.status, 200);

  // Create CASH order
  const cfgRes = await fetch(`${baseUrl}/api/public/config`);
  const cfg = (await cfgRes.json()) as {
    quantities: Array<{ id: string }>;
    locations: Array<{ id: string; name: string; latitude: number; longitude: number }>;
  };

  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    },
    body: JSON.stringify({
      idempotencyKey: `test-idem-${Date.now()}`,
      quantityOptionId: cfg.quantities[0].id,
      deliveryLocationId: cfg.locations[0].id,
      deliveryLocationName: cfg.locations[0].name,
      latitude: cfg.locations[0].latitude,
      longitude: cfg.locations[0].longitude,
      paymentMethod: 'CASH',
    }),
  });
  assert.equal(orderRes.status, 201);
  const orderData = (await orderRes.json()) as {
    order: {
      id: string;
      deliveryPin: string;
      paymentMethod: string;
      paymentStatus: string;
      cashCollectionStatus: string;
    };
  };
  assert.equal(orderData.order.deliveryPin.length, 4);
  assert.equal(orderData.order.paymentMethod, 'CASH');
  assert.equal(orderData.order.paymentStatus, 'PAYMENT_PENDING');
  assert.equal(orderData.order.cashCollectionStatus, 'CASH_PENDING');

  // Cannot complete without cash collection & PIN
  const failComplete = await fetch(`${baseUrl}/api/admin/orders/${orderData.order.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminData.token}`,
    },
    body: JSON.stringify({ status: 'COMPLETED', deliveryPin: '0000' }),
  });
  assert.equal(failComplete.status, 400);

  // Admin confirms cash collection -> generates receipt
  const cashRes = await fetch(`${baseUrl}/api/admin/orders/${orderData.order.id}/collect-cash`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminData.token}` },
  });
  assert.equal(cashRes.status, 200);
  const cashData = (await cashRes.json()) as { receiptNumber: string };
  assert.ok(cashData.receiptNumber.startsWith('REC-'));

  // Admin completes order with 4-digit PIN
  const completeRes = await fetch(`${baseUrl}/api/admin/orders/${orderData.order.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminData.token}`,
    },
    body: JSON.stringify({ status: 'COMPLETED', deliveryPin: orderData.order.deliveryPin }),
  });
  assert.equal(completeRes.status, 200);

  // Clean up test order & user
  await prisma.order.delete({ where: { id: orderData.order.id } });
  await prisma.user.delete({ where: { id: regData.user.id } });
});

test('QR distribution: exports PNG/SVG/PDF and decodes PNG back to https://campusfuel.app/download', async () => {
  const { targetUrl, pngPath, svgPath, pdfPath } = await exportDistributionAssets();
  assert.equal(targetUrl, 'https://campusfuel.app/download');

  const res = await fetch(`${baseUrl}/api/public/qr/png`);
  assert.equal(res.status, 200);
  const arrBuf = await res.arrayBuffer();
  const png = PNG.sync.read(Buffer.from(arrBuf));
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.ok(decoded, 'QR PNG must decode cleanly');
  assert.equal(decoded.data, 'https://campusfuel.app/download');
  assert.ok(pngPath.endsWith('campusfuel-qr.png'));
  assert.ok(svgPath.endsWith('campusfuel-qr.svg'));
  assert.ok(pdfPath.endsWith('campusfuel-poster.pdf'));
});
