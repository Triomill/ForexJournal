import { Router } from 'express';
import { handleScreenshotUpload } from '../../middleware/uploadMiddleware.js';

export function createTradesRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/export/csv', controller.exportTradesCsv);
  router.post('/', controller.createTrade);
  router.get('/', controller.listTrades);
  router.get('/:id', controller.getTrade);
  router.patch('/:id', controller.updateTrade);
  router.put('/:id', controller.updateTrade);
  router.put('/:id/psychology', controller.upsertPsychology);
  router.post('/:id/duplicate', controller.duplicateTrade);
  router.delete('/:id', controller.deleteTrade);

  // Trade Screenshots (FR-003 Section 4.6 & BR-016)
  router.post('/:id/screenshots', handleScreenshotUpload, controller.uploadScreenshots);
  router.get('/:id/screenshots', controller.listScreenshots);
  router.get('/:id/screenshots/:screenshotId/file', controller.getScreenshotFile);
  router.delete('/:id/screenshots/:screenshotId', controller.deleteScreenshot);

  return router;
}

export function createScreenshotsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/:screenshotId/file', controller.getScreenshotFile);
  router.delete('/:screenshotId', controller.deleteScreenshot);

  return router;
}
