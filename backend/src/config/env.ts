import dotenv from 'dotenv';
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:8081')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: process.env.JWT_SECRET || 'campusfuel-local-dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramAdmin1ChatId: process.env.TELEGRAM_ADMIN_1_CHAT_ID || '',
  telegramAdmin2ChatId: process.env.TELEGRAM_ADMIN_2_CHAT_ID || '',
  telegramAdminGroupId: process.env.TELEGRAM_ADMIN_GROUP_ID || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
  vapidSubject: process.env.VAPID_SUBJECT || 'mailto:support@campusfuel.app',
  productionAppUrl: process.env.PRODUCTION_APP_URL || 'https://campusfuel.app/download',
  apkDownloadUrl: process.env.APK_DOWNLOAD_URL || '',
};
