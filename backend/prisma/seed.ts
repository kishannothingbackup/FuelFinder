import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed] Seeding CAMPUS FUEL (CUSAT SOE — Simulated/Demo Mode)...');

  const adminPass = await bcrypt.hash('Admin@1234', 10);
  const studentPass = await bcrypt.hash('Student@1234', 10);

  // 1. Primary Administrator
  const primaryUser = await prisma.user.upsert({
    where: { email: 'primary.admin@campusfuel.demo' },
    update: {},
    create: {
      email: 'primary.admin@campusfuel.demo',
      phone: '+919000000001',
      passwordHash: adminPass,
      fullName: 'Primary Campus Admin',
      role: 'PRIMARY_ADMIN',
      administrator: {
        create: {
          adminTier: 'PRIMARY',
          canToggleLiveOperations: true,
          canManagePricing: true,
          canManageAdmins: true,
        },
      },
    },
    include: { administrator: true },
  });

  // 2. Collaborator Administrator
  await prisma.user.upsert({
    where: { email: 'collab.admin@campusfuel.demo' },
    update: {},
    create: {
      email: 'collab.admin@campusfuel.demo',
      phone: '+919000000002',
      passwordHash: adminPass,
      fullName: 'Collaborator Admin',
      role: 'COLLABORATOR_ADMIN',
      administrator: {
        create: {
          adminTier: 'COLLABORATOR',
          canToggleLiveOperations: false,
          canManagePricing: true,
          canManageAdmins: false,
        },
      },
    },
  });

  // 3. Verified Demo Student (Phone-based login, CUSAT SOE)
  await prisma.user.upsert({
    where: { phone: '+919876543210' },
    update: {},
    create: {
      email: 'rahul.k@cusat.ac.in',
      phone: '+919876543210',
      passwordHash: studentPass,
      fullName: 'Rahul K',
      role: 'STUDENT',
      studentProfile: {
        create: {
          collegeEmail: 'rahul.k@cusat.ac.in',
          collegeEmailVerified: true,
          institution: 'CUSAT - School of Engineering (SOE)',
          department: 'Computer Science & Engineering',
          yearOfStudy: '3rd Year',
          vehicleNumber: 'KL07CD1024',
          verificationStatus: 'APPROVED',
          verifiedByAdminId: primaryUser.administrator?.id,
          verifiedAt: new Date(),
        },
      },
    },
  });

  // 4. Application Settings (Demo Mode ON, Live Fuel Ops OFF)
  await prisma.applicationSetting.upsert({
    where: { id: 'singleton' },
    update: {},
    create: {
      id: 'singleton',
      serviceAvailable: true,
      isLiveOperationsEnabled: false,
      complianceVerified: false,
      complianceNotes: 'CUSAT SOE Simulated/Demo mode active. Live dispensing disabled pending regulatory approvals.',
      operatingHours: '08:00 AM - 08:00 PM',
      telegramEnabled: true,
      updatedByAdminId: primaryUser.administrator?.id,
    },
  });

  // 5. CUSAT SOE Campus Service Area (Admin-editable boundary)
  await prisma.serviceArea.deleteMany({});
  const serviceArea = await prisma.serviceArea.create({
    data: {
      name: 'CUSAT — School of Engineering (SOE)',
      centerLat: 10.0442,
      centerLng: 76.3282,
      radiusMeters: 900,
      restrictedZonesJson: JSON.stringify([
        { name: 'SOE Chemical Lab Zone', lat: 10.0451, lng: 76.3292, radiusMeters: 35 },
      ]),
      isActive: true,
    },
  });

  const presetLocations = [
    { name: 'SOE Main Gate', description: 'School of Engineering entrance', latitude: 10.0431, longitude: 76.3274, sortOrder: 1 },
    { name: 'SOE Parking Area', description: 'Student two-wheeler parking bay', latitude: 10.0439, longitude: 76.3279, sortOrder: 2 },
    { name: 'SOE Academic Block', description: 'Main SOE academic building', latitude: 10.0445, longitude: 76.3284, sortOrder: 3 },
    { name: 'CUSAT Central Library', description: 'University Library parking', latitude: 10.0455, longitude: 76.3271, sortOrder: 4 },
    { name: 'SOE Canteen', description: 'SOE canteen & courtyard', latitude: 10.0437, longitude: 76.3289, sortOrder: 5 },
    { name: 'University Ground', description: 'CUSAT main sports ground', latitude: 10.0462, longitude: 76.3264, sortOrder: 6 },
    { name: 'Sanathana Hostel', description: 'Student hostel parking gate', latitude: 10.0468, longitude: 76.3296, sortOrder: 7 },
  ];

  await prisma.deliveryLocation.createMany({
    data: presetLocations.map((loc) => ({ ...loc, serviceAreaId: serviceArea.id })),
  });

  // 6. Exact Petrol Quantity Options: 0.5L, 1L, 1.5L, 2L
  await prisma.petrolQuantityOption.deleteMany({});
  await prisma.petrolQuantityOption.createMany({
    data: [
      { label: '0.5 Litres', quantityMl: 500, sortOrder: 1, isActive: true },
      { label: '1 Litre', quantityMl: 1000, sortOrder: 2, isActive: true },
      { label: '1.5 Litres', quantityMl: 1500, sortOrder: 3, isActive: true },
      { label: '2 Litres', quantityMl: 2000, sortOrder: 4, isActive: true },
    ],
  });

  // 7. Development Pricing (₹100/L = 10000 paise/L, ₹10 delivery = 1000 paise)
  const activePrice = await prisma.priceConfiguration.findFirst({ where: { isActive: true } });
  if (!activePrice) {
    await prisma.priceConfiguration.create({
      data: {
        pricePerLitrePaise: 10000,
        platformFeePaise: 0,
        minOrderPaise: 5000,
        promoDiscountPaise: 0,
        isActive: true,
        createdByAdminId: primaryUser.administrator?.id,
      },
    });
  }

  const activeDelivery = await prisma.deliveryCharge.findFirst({ where: { isActive: true } });
  if (!activeDelivery) {
    await prisma.deliveryCharge.create({
      data: {
        label: 'CUSAT SOE Standard Delivery',
        chargePaise: 1000,
        isActive: true,
      },
    });
  }

  console.log('[Seed] Done.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
