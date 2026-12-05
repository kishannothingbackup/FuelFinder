import path from 'path';
import fs from 'fs';
import QRCode from 'qrcode';
import { env } from '../config/env';

const DIST_DIR = path.resolve(__dirname, '../../../distribution');

export function getValidatedProductionUrl(): string {
  const raw = process.env.PRODUCTION_APP_URL || env.productionAppUrl || 'https://campusfuel.app/download';
  const url = new URL(raw);
  if (url.protocol !== 'https:') {
    throw new Error('Production QR URL must use HTTPS');
  }
  if (['localhost', '127.0.0.1', '0.0.0.0'].includes(url.hostname)) {
    throw new Error('QR code must not encode localhost or loopback addresses');
  }
  return url.toString().replace(/\/$/, '');
}

export async function generateQrPngBuffer(targetUrl = getValidatedProductionUrl()): Promise<Buffer> {
  return QRCode.toBuffer(targetUrl, {
    type: 'png',
    width: 1024,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#291C0E',
      light: '#E1D4C2',
    },
  });
}

export async function generateQrSvgString(targetUrl = getValidatedProductionUrl()): Promise<string> {
  return QRCode.toString(targetUrl, {
    type: 'svg',
    width: 1024,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#291C0E',
      light: '#E1D4C2',
    },
  });
}

export async function generateQrPosterPdfBuffer(targetUrl = getValidatedProductionUrl()): Promise<Buffer> {
  // Lazy-load pdfkit: its fontkit dependency is ESM-only and crashes the
  // serverless function at import time (ERR_REQUIRE_ESM). Loading it here
  // keeps the app booting; only the poster-PDF endpoint is affected.
  const { default: PDFDocument } = await import('pdfkit');
  const pngBuffer = await generateQrPngBuffer(targetUrl);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Espresso page background
    doc.rect(0, 0, doc.page.width, doc.page.height).fill('#291C0E');

    // Cream poster card
    const cardX = 56;
    const cardY = 64;
    const cardW = doc.page.width - 112;
    const cardH = doc.page.height - 128;
    doc.roundedRect(cardX, cardY, cardW, cardH, 24).fill('#E1D4C2');

    // Title & Tagline
    doc.fillColor('#291C0E').font('Helvetica-Bold').fontSize(26).text('Petro', cardX, cardY + 38, {
      width: cardW,
      align: 'center',
    });
    doc.fillColor('#6E473B').font('Helvetica').fontSize(13).text('Fuel when you need it.', cardX, cardY + 72, {
      width: cardW,
      align: 'center',
    });

    // Scan headline
    doc.fillColor('#291C0E').font('Helvetica-Bold').fontSize(20).text('SCAN TO GET FUEL', cardX, cardY + 114, {
      width: cardW,
      align: 'center',
    });
    doc.fillColor('#6E473B').font('Helvetica').fontSize(12).text('Your campus fuel, just a scan away.', cardX, cardY + 142, {
      width: cardW,
      align: 'center',
    });

    // Embedded high-res QR code
    const qrSize = 270;
    const qrX = (doc.page.width - qrSize) / 2;
    const qrY = cardY + 180;
    doc.image(pngBuffer, qrX, qrY, { width: qrSize, height: qrSize });

    doc.fillColor('#291C0E').font('Helvetica-Bold').fontSize(12).text(targetUrl, cardX, qrY + qrSize + 14, {
      width: cardW,
      align: 'center',
    });

    // 4-step universal installation guide
    const guideY = qrY + qrSize + 52;
    doc.fillColor('#291C0E').font('Helvetica-Bold').fontSize(13).text('Quick Installation Guide (iOS · Android · Web)', cardX + 48, guideY);
    doc.fillColor('#6E473B').font('Helvetica').fontSize(11);
    [
      '1. Scan the QR code using your iPhone or Android camera.',
      '2. Open the Petro universal download page.',
      '3. iPhone: Add to Home Screen in Safari · Android: Download APK or install app.',
      '4. Sign in using your verified CUSAT SOE student account.',
    ].forEach((line, idx) => {
      doc.text(line, cardX + 48, guideY + 22 + idx * 18);
    });

    doc.fillColor('#6E473B').font('Helvetica-Bold').fontSize(11).text(
      'Exclusively for verified CUSAT SOE students.',
      cardX,
      cardY + cardH - 40,
      { width: cardW, align: 'center' }
    );

    doc.end();
  });
}

export async function exportDistributionAssets() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const targetUrl = getValidatedProductionUrl();
  const [png, svg, pdf] = await Promise.all([
    generateQrPngBuffer(targetUrl),
    generateQrSvgString(targetUrl),
    generateQrPosterPdfBuffer(targetUrl),
  ]);

  const pngPath = path.join(DIST_DIR, 'campusfuel-qr.png');
  const svgPath = path.join(DIST_DIR, 'campusfuel-qr.svg');
  const pdfPath = path.join(DIST_DIR, 'campusfuel-poster.pdf');

  fs.writeFileSync(pngPath, png);
  fs.writeFileSync(svgPath, svg, 'utf8');
  fs.writeFileSync(pdfPath, pdf);
  fs.writeFileSync(path.join(DIST_DIR, 'petro-qr.png'), png);
  fs.writeFileSync(path.join(DIST_DIR, 'petro-qr.svg'), svg, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'petro-poster.pdf'), pdf);

  return { targetUrl, pngPath, svgPath, pdfPath };
}
