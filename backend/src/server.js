import { env, assertJwtSecret } from './config/env.js';
import { closeDatabasePool, pool, testDatabaseConnection } from './config/db.js';
import { initializeDatabase } from './database/initDb.js';
import { createEmailService } from './services/emailService.js';
import { createGoogleAuthService } from './services/googleAuthService.js';
import { createApp } from './app.js';

const emailService = createEmailService({
  appName: env.appName,
  frontendUrl: env.frontendUrl,
  smtpHost: env.smtpHost,
  smtpPort: env.smtpPort,
  smtpSecure: env.smtpSecure,
  smtpUser: env.smtpUser,
  smtpPass: env.smtpPass,
  resendApiKey: env.resendApiKey,
  emailFrom: env.emailFrom,
});

const googleAuthService = createGoogleAuthService({
  clientId: env.googleClientId,
  clientSecret: env.googleClientSecret,
  redirectUri: env.googleRedirectUri,
  frontendUrl: env.frontendUrl,
});

const app = createApp({
  frontendUrl: env.frontendUrl,
  isProduction: env.nodeEnv === 'production',
  checkDb: testDatabaseConnection,
  getJwtSecret: () => assertJwtSecret(env.jwtSecret),
  accessExpiresIn: env.jwtAccessExpiresIn,
  refreshExpiresDays: env.refreshTokenExpiresDays,
  requireEmailVerification: true,
  emailService,
  googleAuthService,
});

async function startServer() {
  try {
    const result = await initializeDatabase(pool);
    console.log(`Database schema verified (${result.tableCount} tables + migrations ready).`);
  } catch (err) {
    console.warn(`Warning: Automatic schema migration skipped/failed: ${err.message}`);
  }

  return app.listen(env.port, () => {
    console.log(`Forex Journal API listening on http://localhost:${env.port} (${env.nodeEnv})`);
    if (!env.databaseUrl) {
      console.warn('Warning: DATABASE_URL is not set. Using embedded PGlite at backend/data/pgdata.');
    }
    if (!env.jwtSecret || env.jwtSecret.length < 32) {
      console.warn('Warning: JWT_SECRET is missing or shorter than 32 characters. Auth routes require a strong JWT_SECRET.');
    }
    if (!emailService.isConfigured()) {
      console.warn('Notice: Outbound email delivery is not configured (set SMTP_* or RESEND_API_KEY + EMAIL_FROM).');
    }
    if (!googleAuthService.isEnabled()) {
      console.warn('Notice: Google OAuth is not configured (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).');
    }
  });
}

const server = await startServer();

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`\nReceived ${signal}. Shutting down gracefully...`);

  server.close(async (err) => {
    if (err) {
      console.error('Error closing HTTP server:', err.message);
    }

    try {
      await closeDatabasePool();
      console.log('Database pool closed.');
    } catch (poolErr) {
      console.error('Error closing database pool:', poolErr.message);
    }

    process.exit(err ? 1 : 0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
