import { Router } from 'express';
import { handleScreenshotUpload } from '../../middleware/uploadMiddleware.js';

export function createJournalsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.post('/', controller.createJournal);
  router.get('/', controller.listJournals);
  router.get('/:id', controller.getJournal);
  router.patch('/:id', controller.updateJournal);
  router.put('/:id', controller.updateJournal);
  router.delete('/:id', controller.deleteJournal);

  router.post('/:id/screenshots', handleScreenshotUpload, controller.uploadScreenshots);
  router.get('/:id/screenshots/:screenshotId/file', controller.getScreenshotFile);
  router.delete('/:id/screenshots/:screenshotId', controller.deleteScreenshot);

  return router;
}
