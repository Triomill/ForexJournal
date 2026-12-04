import { Router } from 'express';

export function createPropFirmsRouter({ controller, requireAuth }) {
  const router = Router();

  // Public read-only prop firm challenge/funded presets catalog
  router.get('/presets', controller.listPresets);

  router.use(requireAuth);

  router.get('/command-center', controller.getCommandCenter);
  router.get('/evaluations', controller.listEvaluations);
  router.get('/evaluations/:accountId', controller.getEvaluation);

  router.post('/:accountId/payouts', controller.createPayout);
  router.delete('/payouts/:payoutId', controller.deletePayout);

  router.post('/:accountId/expenses', controller.createExpense);

  router.post('/:accountId/mark-breached', controller.markBreached);
  router.post('/:accountId/promote-phase', controller.promotePhase);

  return router;
}
