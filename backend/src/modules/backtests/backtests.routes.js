import { Router } from 'express';
import { handleScreenshotUpload } from '../../middleware/uploadMiddleware.js';

export function createBacktestsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/', controller.listSessions);
  router.post('/', controller.createSession);
  router.get('/:id', controller.getSession);
  router.patch('/:id', controller.updateSession);
  router.put('/:id', controller.updateSession);
  router.delete('/:id', controller.deleteSession);
  router.post('/:id/promote-strategy', controller.promoteStrategy);

  router.post('/:id/trades', controller.addTrade);
  router.patch('/:id/trades/:tradeId', controller.updateTrade);
  router.put('/:id/trades/:tradeId', controller.updateTrade);
  router.delete('/:id/trades/:tradeId', controller.deleteTrade);

  router.post('/:id/trades/:tradeId/screenshots', handleScreenshotUpload, controller.uploadScreenshots);
  router.get('/:id/trades/:tradeId/screenshots/:screenshotId/file', controller.getScreenshotFile);
  router.delete('/:id/trades/:tradeId/screenshots/:screenshotId', controller.deleteScreenshot);

  return router;
}
