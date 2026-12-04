import dotenv from 'dotenv';

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  refreshTokenExpiresDays: Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS) || 7,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  dbPoolMax: Number(process.env.DB_POOL_MAX) || 10,
  dbSsl: process.env.DB_SSL,
  appName: process.env.APP_NAME || 'Forex Journal',
  googleClientId: process.env.GOOGLE_CLIENT_ID ? process.env.GOOGLE_CLIENT_ID.trim() : '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ? process.env.GOOGLE_CLIENT_SECRET.trim() : '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ? process.env.GOOGLE_REDIRECT_URI.trim() : '',
  smtpHost: process.env.SMTP_HOST ? process.env.SMTP_HOST.trim() : '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER ? process.env.SMTP_USER.trim() : '',
  smtpPass: process.env.SMTP_PASS || '',
  resendApiKey: process.env.RESEND_API_KEY ? process.env.RESEND_API_KEY.trim() : '',
  emailFrom: process.env.EMAIL_FROM ? process.env.EMAIL_FROM.trim() : '',
};

export function assertJwtSecret(secret = env.jwtSecret) {
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long.');
  }
  return secret;
}
