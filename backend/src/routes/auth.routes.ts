import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { loginUser, registerStudent } from '../services/auth.service';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(80),
  phone: z.string().min(8).max(16),
  password: z.string().min(6).max(100),
  email: z.string().email().optional(),
  collegeEmail: z.string().email().optional(),
  studentIdNumber: z.string().max(40).optional(),
  department: z.string().max(60).optional(),
  yearOfStudy: z.string().max(20).optional(),
  vehicleNumber: z.string().max(20).optional(),
});

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1),
});

const profileUpdateSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  phone: z.string().min(8).max(16).optional(),
  vehicleNumber: z.string().max(20).optional(),
  department: z.string().max(60).optional(),
});

authRouter.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await registerStudent(parsed, req.ip);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed.identifier, parsed.password, req.ip);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        role: true,
        isActive: true,
        studentProfile: true,
        administrator: true,
        deliveryOperator: true,
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/profile', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = profileUpdateSchema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(parsed.fullName ? { fullName: parsed.fullName.trim() } : {}),
        ...(parsed.phone ? { phone: parsed.phone.trim() } : {}),
        ...(req.user!.role === 'STUDENT' && (parsed.vehicleNumber !== undefined || parsed.department !== undefined)
          ? {
              studentProfile: {
                update: {
                  ...(parsed.vehicleNumber !== undefined ? { vehicleNumber: parsed.vehicleNumber.toUpperCase().trim() } : {}),
                  ...(parsed.department !== undefined ? { department: parsed.department.trim() } : {}),
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        role: true,
        studentProfile: true,
      },
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});
