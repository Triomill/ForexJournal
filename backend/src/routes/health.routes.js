import { Router } from 'express';
import { testDatabaseConnection } from '../config/db.js';

export function createHealthRouter(checkDb = testDatabaseConnection) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const database = await checkDb();
    const isHealthy = database.connected === true;

    res.status(isHealthy ? 200 : 503).json({
      success: isHealthy,
      data: {
        service: 'forex-journal-api',
        status: isHealthy ? 'ok' : 'degraded',
        uptimeSeconds: Math.floor(process.uptime()),
        database,
      },
    });
  });

  return router;
}
