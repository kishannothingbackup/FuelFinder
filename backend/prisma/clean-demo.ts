import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ONE-OFF cleanup: remove the original demo seed data (demo users and
// anything that belongs to them) from the live database, and keep the
// config rows the app needs (settings, prices, delivery charges).
// Targets ONLY these three demo accounts by exact email — a real user
// who registered through the app is never touched. Idempotent: if the
// demo users are already gone it deletes nothing and exits 0.
// Run once from the Vercel build (which can reach Neon); delete this
// file after the cleanup has been verified.
const DEMO_EMAILS = [
  'primary.admin@campusfuel.demo',
  'collab.admin@campusfuel.demo',
  'rahul.k@cusat.ac.in',
];

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, email: true, role: true } });
  console.log('[CleanDemo] users before:', users.length, users.map((u) => u.email).join(', ') || '(none)');
  const demoUsers = users.filter((u) => DEMO_EMAILS.includes(u.email));

  if (demoUsers.length === 0) {
    console.log('[CleanDemo] No demo users found. Nothing to delete.');
  } else {
    const demoIds = demoUsers.map((u) => u.id);
    const admins = await prisma.administrator.findMany({
      where: { userId: { in: demoIds } },
      select: { id: true },
    });
    const adminIds = admins.map((a) => a.id);
    const profiles = await prisma.studentProfile.findMany({
      where: { userId: { in: demoIds } },
      select: { id: true },
    });
    const profileIds = profiles.map((p) => p.id);

    const result = await prisma.$transaction(async (tx) => {
      // Config rows reference the demo PRIMARY admin — null those first
      // (both columns are nullable), so the admin can be deleted.
      if (adminIds.length) {
        await tx.applicationSetting.updateMany({
          where: { updatedByAdminId: { in: adminIds } },
          data: { updatedByAdminId: null },
        });
        await tx.priceConfiguration.updateMany({
          where: { createdByAdminId: { in: adminIds } },
          data: { createdByAdminId: null },
        });
        await tx.orderStatusHistory.updateMany({
          where: { changedByUserId: { in: demoIds } },
          data: { changedByUserId: null },
        });
      }
      // The demo student's orders (children cascade: items, payments,
      // transactions, status history, telegram logs).
      let ordersDeleted = 0;
      if (profileIds.length) {
        const d = await tx.order.deleteMany({ where: { studentId: { in: profileIds } } });
        ordersDeleted = d.count;
      }
      const subs = await tx.pushSubscription.deleteMany({ where: { userId: { in: demoIds } } });
      const logs = await tx.pushNotificationLog.deleteMany({ where: { userId: { in: demoIds } } });
      const audit = await tx.auditLog.deleteMany({ where: { actorUserId: { in: demoIds } } });
      // Deleting the users cascades their student profiles, administrator
      // rows and delivery-operator rows.
      const usersDel = await tx.user.deleteMany({ where: { id: { in: demoIds } } });
      return {
        ordersDeleted,
        pushSubscriptions: subs.count,
        pushLogs: logs.count,
        auditLogs: audit.count,
        usersDeleted: usersDel.count,
      };
    });
    console.log('[CleanDemo] deleted:', JSON.stringify(result));
  }

  const afterUsers = await prisma.user.findMany({ select: { email: true } });
  const settings = await prisma.applicationSetting.findUnique({ where: { id: 'singleton' } });
  const prices = await prisma.priceConfiguration.findMany({
    where: { isActive: true },
    select: { pricePerLitrePaise: true },
  });
  const charges = await prisma.deliveryCharge.findMany({
    where: { isActive: true },
    select: { chargePaise: true },
  });
  const orders = await prisma.order.count();
  console.log('[CleanDemo] users after:', afterUsers.length, afterUsers.map((u) => u.email).join(', ') || '(none)');
  console.log(
    '[CleanDemo] orders after:',
    orders,
    '| settings:',
    settings ? 'present' : 'MISSING',
    '| active prices:',
    prices.length,
    '| active charges:',
    charges.length
  );
  if (!settings || prices.length === 0 || charges.length === 0) {
    throw new Error('[CleanDemo] CONFIG ROWS MISSING AFTER CLEANUP — aborting');
  }
  console.log('[CleanDemo] Done. Demo data removed, config intact.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
