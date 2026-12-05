import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({
    where: { phone: '0000000000' },
    include: { studentProfile: true },
  });
  if (!user) {
    console.log('[ApproveTester] user not found (phone 0000000000)');
    return;
  }
  console.log('[ApproveTester] user:', user.fullName, '| role:', user.role);
  console.log('[ApproveTester] verificationStatus BEFORE:', user.studentProfile?.verificationStatus ?? 'NO_PROFILE');
  if (!user.studentProfile) {
    console.log('[ApproveTester] no student profile — nothing to approve');
    return;
  }
  const updated = await prisma.studentProfile.update({
    where: { userId: user.id },
    data: { verificationStatus: 'APPROVED', verifiedAt: new Date() },
  });
  console.log('[ApproveTester] verificationStatus AFTER:', updated.verificationStatus);
  console.log('[ApproveTester] verifiedAt:', updated.verifiedAt?.toISOString());
  console.log('[ApproveTester] DONE');
}

main()
  .catch((e) => {
    console.error('[ApproveTester] ERROR:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
