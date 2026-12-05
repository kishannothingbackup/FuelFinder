import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { recordAuditLog } from './audit.service';

export interface RegisterStudentInput {
  fullName: string;
  phone: string;
  password: string;
  email?: string;
  collegeEmail?: string;
  studentIdNumber?: string;
  department?: string;
  yearOfStudy?: string;
  vehicleNumber?: string;
}

function signToken(userId: string, role: string): string {
  return jwt.sign({ userId, role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function registerStudent(input: RegisterStudentInput, ipAddress?: string) {
  const cleanPhone = input.phone.trim();
  const derivedEmail = (input.email || input.collegeEmail || `${cleanPhone.replace(/\D/g, '')}@student.cusat.local`).toLowerCase();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ phone: cleanPhone }, { email: derivedEmail }],
    },
  });
  if (existing) {
    throw new AppError('An account with this mobile number or email already exists', 409);
  }

  if (input.studentIdNumber) {
    const existingId = await prisma.studentProfile.findUnique({
      where: { studentIdNumber: input.studentIdNumber.toUpperCase().trim() },
    });
    if (existingId) {
      throw new AppError('Student ID is already registered', 409);
    }
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const user = await prisma.user.create({
    data: {
      email: derivedEmail,
      phone: cleanPhone,
      passwordHash,
      fullName: input.fullName.trim(),
      role: 'STUDENT',
      studentProfile: {
        create: {
          collegeEmail: input.collegeEmail ? input.collegeEmail.toLowerCase().trim() : null,
          collegeEmailVerified: false,
          studentIdNumber: input.studentIdNumber ? input.studentIdNumber.toUpperCase().trim() : null,
          institution: 'CUSAT - School of Engineering (SOE)',
          department: input.department?.trim(),
          yearOfStudy: input.yearOfStudy?.trim(),
          vehicleNumber: input.vehicleNumber?.toUpperCase().trim(),
          verificationStatus: 'PENDING',
        },
      },
    },
    include: { studentProfile: true },
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'STUDENT_REGISTERED',
    entityType: 'StudentProfile',
    entityId: user.studentProfile!.id,
    metadata: { phone: cleanPhone },
    ipAddress,
  });

  const token = signToken(user.id, user.role);
  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role,
      studentProfile: user.studentProfile,
    },
  };
}

export async function loginUser(identifier: string, password: string, ipAddress?: string) {
  const raw = identifier.trim();
  const normalized = raw.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ phone: raw }, { email: normalized }],
    },
    include: {
      studentProfile: true,
      administrator: true,
      deliveryOperator: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('Invalid credentials or inactive account', 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid credentials', 401);
  }

  await recordAuditLog({
    actorUserId: user.id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
    ipAddress,
  });

  const token = signToken(user.id, user.role);
  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role,
      studentProfile: user.studentProfile,
      administrator: user.administrator,
      deliveryOperator: user.deliveryOperator,
    },
  };
}
