import { Router } from 'express';

export function createAccountsRouter({ controller, requireAuth }) {
  const router = Router();

  // Every account, risk setting, and prop firm endpoint requires authentication (BR-020)
  router.use(requireAuth);

  router.post('/', controller.createAccount);
  router.get('/', controller.listAccounts);
  router.get('/:id', controller.getAccount);
  router.patch('/:id', controller.updateAccount);
  router.put('/:id', controller.updateAccount);
  router.post('/:id/archive', controller.archiveAccount);
  router.patch('/:id/archive', controller.archiveAccount);
  router.delete('/:id', controller.deleteAccount);

  // Account-specific Risk Settings (FR-007, BR-002)
  router.get('/:id/risk-settings', controller.getRiskSettings);
  router.put('/:id/risk-settings', controller.upsertRiskSettings);

  // Account-specific Prop Firm Rules (FR-011, BR-017)
  router.get('/:id/prop-firm-rules', controller.getPropFirmRules);
  router.put('/:id/prop-firm-rules', controller.upsertPropFirmRules);
  router.post('/:id/reset-challenge', controller.resetChallenge);

  return router;
}
