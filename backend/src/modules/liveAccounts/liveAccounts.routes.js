import { Router } from 'express';

export function createLiveAccountsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/command-center', controller.getCommandCenter);
  router.get('/:accountId/cockpit', controller.getCockpit);

  router.post('/:accountId/cashflows', controller.createCashflow);
  router.delete('/cashflows/:cashflowId', controller.deleteCashflow);

  router.patch('/:accountId/goal', controller.updateGoal);

  return router;
}
