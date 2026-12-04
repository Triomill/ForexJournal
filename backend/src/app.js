import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createHealthRouter } from './routes/health.routes.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { createApiRateLimiter } from './middleware/rateLimiter.js';
import { createLocalStorageProvider } from './services/storageService.js';
import { createEmailService } from './services/emailService.js';
import { createGoogleAuthService } from './services/googleAuthService.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAccountsRepository } from './modules/accounts/accounts.repository.js';
import { createAccountsService } from './modules/accounts/accounts.service.js';
import { createAccountsController } from './modules/accounts/accounts.controller.js';
import { createAccountsRouter } from './modules/accounts/accounts.routes.js';
import { createPropRefereeRepository } from './modules/accounts/propReferee.repository.js';
import { createPropRefereeService } from './modules/accounts/propReferee.service.js';
import { createAchievementsRepository } from './modules/achievements/achievements.repository.js';
import { createAchievementsRouter } from './modules/achievements/achievements.routes.js';
import { createBacktestsRepository } from './modules/backtests/backtests.repository.js';
import { createBacktestsService } from './modules/backtests/backtests.service.js';
import { createBacktestsController } from './modules/backtests/backtests.controller.js';
import { createBacktestsRouter } from './modules/backtests/backtests.routes.js';
import { createStrategiesRepository } from './modules/strategies/strategies.repository.js';
import { createStrategiesService } from './modules/strategies/strategies.service.js';
import { createStrategiesController } from './modules/strategies/strategies.controller.js';
import { createStrategiesRouter } from './modules/strategies/strategies.routes.js';
import { createTradesRepository } from './modules/trades/trades.repository.js';
import { createTradesService } from './modules/trades/trades.service.js';
import { createTradesController } from './modules/trades/trades.controller.js';
import { createTradesRouter, createScreenshotsRouter } from './modules/trades/trades.routes.js';
import { createJournalsRepository } from './modules/journals/journals.repository.js';
import { createJournalsService } from './modules/journals/journals.service.js';
import { createJournalsController } from './modules/journals/journals.controller.js';
import { createJournalsRouter } from './modules/journals/journals.routes.js';
import { createAnalyticsRepository } from './modules/analytics/analytics.repository.js';
import { createAnalyticsService } from './modules/analytics/analytics.service.js';
import { createAnalyticsController } from './modules/analytics/analytics.controller.js';
import { createAnalyticsRouter, createCalendarRouter } from './modules/analytics/analytics.routes.js';
import { createPropFirmsService } from './modules/propFirms/propFirms.service.js';
import { createPropFirmsController } from './modules/propFirms/propFirms.controller.js';
import { createPropFirmsRouter } from './modules/propFirms/propFirms.routes.js';
import { createPropLedgerRepository } from './modules/propFirms/propLedger.repository.js';
import { createLiveAccountsRepository } from './modules/liveAccounts/liveAccounts.repository.js';
import { createLiveAccountsService } from './modules/liveAccounts/liveAccounts.service.js';
import { createLiveAccountsController } from './modules/liveAccounts/liveAccounts.controller.js';
import { createLiveAccountsRouter } from './modules/liveAccounts/liveAccounts.routes.js';
import { createDemoSeedService } from './modules/auth/demoSeed.service.js';
import { createReportsRepository } from './modules/reports/reports.repository.js';
import { createReportsService } from './modules/reports/reports.service.js';
import { createReportsController } from './modules/reports/reports.controller.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp(options = {}) {
  const {
    frontendUrl = 'http://localhost:5173',
    isProduction = false,
    checkDb,
    getJwtSecret,
    accessExpiresIn = '15m',
    refreshExpiresDays = 7,
    bcryptRounds = 12,
    storageService = createLocalStorageProvider(),
    authRepository = createAuthRepository(),
    accountsRepository = createAccountsRepository(),
    strategiesRepository = createStrategiesRepository(),
    backtestsRepository = createBacktestsRepository(),
    tradesRepository = createTradesRepository(),
    journalsRepository = createJournalsRepository(),
    analyticsRepository = createAnalyticsRepository(),
    reportsRepository = createReportsRepository(),
    propRefereeRepository = null,
    propLedgerRepository = null,
    liveAccountsRepository = null,
    achievementsRepository = createAchievementsRepository(),
    propRefereeService = null,
    demoSeedService = null,
    rateLimitEnabled = process.env.NODE_ENV !== 'test',
    authRateLimitMax = 15,
    requireEmailVerification = true,
    emailService = null,
    googleAuthService = null,
    onPasswordResetToken = null,
    onEmailVerificationToken = null,
  } = options;
  const usingMockTradesRepo = Boolean(
    options.tradesRepository && !options.propRefereeRepository && !options.propRefereeService
  );
  const usingMockAnalyticsRepo = Boolean(
    options.analyticsRepository && !options.propLedgerRepository
  );
  const usingMockAccountsRepo = Boolean(
    options.accountsRepository && !options.propLedgerRepository
  );
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  const allowedOrigins = frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Native mobile apps (React Native) and CLI tools do not send a browser Origin header.
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Type', 'X-Refresh-Token'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api', createApiRateLimiter({ enabled: rateLimitEnabled }));
  app.use('/api/health', createHealthRouter(checkDb));

  if (getJwtSecret) {
    const requireAuth = createAuthMiddleware(getJwtSecret);

    const resolvedDemoSeedService =
      demoSeedService ||
      createDemoSeedService({
        authRepository,
        bcryptRounds: Math.min(bcryptRounds, 10),
      });

    const resolvedEmailService =
      emailService ||
      createEmailService({
        frontendUrl,
      });

    const resolvedGoogleAuthService =
      googleAuthService ||
      createGoogleAuthService({
        frontendUrl,
      });

    const authService = createAuthService({
      repository: authRepository,
      getJwtSecret,
      accessExpiresIn,
      refreshExpiresDays,
      bcryptRounds,
      requireEmailVerification,
      emailService: resolvedEmailService,
      googleAuthService: resolvedGoogleAuthService,
      onPasswordResetToken,
      onEmailVerificationToken,
      demoSeedService: resolvedDemoSeedService,
    });
    const authController = createAuthController({
      authService,
      googleAuthService: resolvedGoogleAuthService,
      getJwtSecret,
      isProduction,
      allowedOrigins,
    });
    const authRouter = createAuthRouter({
      controller: authController,
      requireAuth,
      rateLimitEnabled,
      rateLimitMax: authRateLimitMax,
    });
    app.use('/api/auth', authRouter);
    app.use('/api/v1/auth', authRouter);

    const resolvedPropRefereeRepo =
      propRefereeRepository ||
      (usingMockTradesRepo ? null : createPropRefereeRepository());

    const resolvedPropRefereeService =
      propRefereeService ||
      (usingMockTradesRepo
        ? null
        : createPropRefereeService({
            repository: resolvedPropRefereeRepo,
          }));

    const resolvedPropLedgerRepo =
      propLedgerRepository ||
      (usingMockTradesRepo || usingMockAnalyticsRepo || usingMockAccountsRepo
        ? null
        : createPropLedgerRepository());

    const resolvedLiveAccountsRepo =
      liveAccountsRepository || createLiveAccountsRepository();

    const accountsService = createAccountsService({
      repository: accountsRepository,
      propRefereeService: resolvedPropRefereeService,
      propLedgerRepository: resolvedPropLedgerRepo,
    });
    const accountsController = createAccountsController({
      accountsService,
    });
    const accountsRouter = createAccountsRouter({
      controller: accountsController,
      requireAuth,
    });
    app.use('/api/accounts', accountsRouter);
    app.use('/api/v1/accounts', accountsRouter);

    const strategiesService = createStrategiesService({
      repository: strategiesRepository,
    });
    const strategiesController = createStrategiesController({
      strategiesService,
    });
    const strategiesRouter = createStrategiesRouter({
      controller: strategiesController,
      requireAuth,
    });
    app.use('/api/strategies', strategiesRouter);
    app.use('/api/v1/strategies', strategiesRouter);

    const analyticsService = createAnalyticsService({
      repository: analyticsRepository,
    });
    const analyticsController = createAnalyticsController({
      analyticsService,
    });
    const analyticsRouter = createAnalyticsRouter({
      controller: analyticsController,
      requireAuth,
    });
    const calendarRouter = createCalendarRouter({
      controller: analyticsController,
      requireAuth,
    });
    app.use('/api/analytics', analyticsRouter);
    app.use('/api/v1/analytics', analyticsRouter);
    app.use('/api/calendar', calendarRouter);
    app.use('/api/v1/calendar', calendarRouter);

    const reportsService = createReportsService({
      analyticsService,
      analyticsRepository,
      reportsRepository,
    });
    const reportsController = createReportsController({
      reportsService,
    });
    const reportsRouter = createReportsRouter({
      controller: reportsController,
      requireAuth,
    });
    app.use('/api/reports', reportsRouter);
    app.use('/api/v1/reports', reportsRouter);

    const tradesService = createTradesService({
      repository: tradesRepository,
      storageService,
      propRefereeService: resolvedPropRefereeService,
    });
    const tradesController = createTradesController({
      tradesService,
      reportsService,
    });
    const tradesRouter = createTradesRouter({
      controller: tradesController,
      requireAuth,
    });
    const screenshotsRouter = createScreenshotsRouter({
      controller: tradesController,
      requireAuth,
    });
    app.use('/api/trades', tradesRouter);
    app.use('/api/v1/trades', tradesRouter);
    app.use('/api/screenshots', screenshotsRouter);
    app.use('/api/v1/screenshots', screenshotsRouter);

    const journalsService = createJournalsService({
      repository: journalsRepository,
      storageService,
    });
    const journalsController = createJournalsController({
      journalsService,
    });
    const journalsRouter = createJournalsRouter({
      controller: journalsController,
      requireAuth,
    });
    app.use('/api/journals', journalsRouter);
    app.use('/api/v1/journals', journalsRouter);

    const propFirmsService = createPropFirmsService({
      analyticsRepository,
      ledgerRepository: resolvedPropLedgerRepo,
      propRefereeRepository: resolvedPropRefereeRepo,
    });
    const propFirmsController = createPropFirmsController({
      propFirmsService,
    });
    const propFirmsRouter = createPropFirmsRouter({
      controller: propFirmsController,
      requireAuth,
    });
    app.use('/api/prop-firms', propFirmsRouter);
    app.use('/api/v1/prop-firms', propFirmsRouter);

    const liveAccountsService = createLiveAccountsService({
      repository: resolvedLiveAccountsRepo,
    });
    const liveAccountsController = createLiveAccountsController({
      liveAccountsService,
    });
    const liveAccountsRouter = createLiveAccountsRouter({
      controller: liveAccountsController,
      requireAuth,
    });
    app.use('/api/live-accounts', liveAccountsRouter);
    app.use('/api/v1/live-accounts', liveAccountsRouter);

    const achievementsRouter = createAchievementsRouter({
      repository: achievementsRepository,
      storageService,
      requireAuth,
    });
    app.use('/api/achievements', achievementsRouter);
    app.use('/api/v1/achievements', achievementsRouter);

    const backtestsService = createBacktestsService({
      repository: backtestsRepository,
      storageService,
    });
    const backtestsController = createBacktestsController({
      backtestsService,
    });
    const backtestsRouter = createBacktestsRouter({
      controller: backtestsController,
      requireAuth,
    });
    app.use('/api/backtests', backtestsRouter);
    app.use('/api/v1/backtests', backtestsRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
