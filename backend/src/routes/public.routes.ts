import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import {
  generateQrPngBuffer,
  generateQrPosterPdfBuffer,
  generateQrSvgString,
  getValidatedProductionUrl,
} from '../services/qr.service';

export const publicRouter = Router();

publicRouter.get('/config', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [settings, priceConfig, deliveryCharge, quantities, serviceArea, locations] = await Promise.all([
      prisma.applicationSetting.findUnique({ where: { id: 'singleton' } }),
      prisma.priceConfiguration.findFirst({ where: { isActive: true }, orderBy: { effectiveFrom: 'desc' } }),
      prisma.deliveryCharge.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }),
      prisma.petrolQuantityOption.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      prisma.serviceArea.findFirst({ where: { isActive: true } }),
      prisma.deliveryLocation.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    ]);

    res.json({
      settings,
      priceConfig,
      deliveryCharge,
      quantities,
      serviceArea,
      locations,
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/release', (_req: Request, res: Response) => {
  const apkUrl = (process.env.APK_DOWNLOAD_URL || env.apkDownloadUrl || '').trim() || null;
  res.json({
    appName: 'Petro',
    version: '1.0.0',
    versionCode: 1,
    platform: 'universal',
    minAndroidVersion: '8.0 (API 26)',
    iosMinPushVersion: '16.4',
    productionUrl: getValidatedProductionUrl(),
    downloadUrl: apkUrl,
    fileSize: (process.env.APK_FILE_SIZE || '').trim() || null,
    pwaSupported: true,
    status: apkUrl ? 'AVAILABLE' : 'PWA_INSTALLABLE',
  });
});

publicRouter.get('/qr/png', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const buf = await generateQrPngBuffer();
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', 'inline; filename="campusfuel-qr.png"');
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/qr/svg', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const svg = await generateQrSvgString();
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Content-Disposition', 'attachment; filename="campusfuel-qr.svg"');
    res.send(svg);
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/qr/pdf', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const pdf = await generateQrPosterPdfBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="campusfuel-poster.pdf"');
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});
