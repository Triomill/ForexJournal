import { Router } from 'express';

export function createReportsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/history', controller.listHistory);
  router.get('/summary', controller.getSummary);
  router.get('/export/trades.csv', controller.exportTradesCsv);
  router.get('/export/csv', controller.exportCsv);
  router.get('/export/pdf', controller.exportPdf);

  return router;
}
