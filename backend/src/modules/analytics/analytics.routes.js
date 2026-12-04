import { Router } from 'express';

export function createAnalyticsRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.get('/', controller.getTruthHub);
  router.get('/hub', controller.getTruthHub);
  router.get('/dashboard', controller.getDashboard);
  router.get('/performance', controller.getPerformance);
  router.get('/time', controller.getPerformance);
  router.get('/strategies', controller.getStrategies);
  router.get('/psychology', controller.getPsychology);
  router.get('/accounts/compare', controller.compareAccounts);
  router.get('/accounts-comparison', controller.compareAccounts);
  router.get('/risk', controller.getRisk);
  router.get('/prop-firm', controller.getPropFirm);
  router.get('/calendar', controller.getCalendar);

  return router;
}

export function createCalendarRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);
  router.get('/', controller.getCalendar);

  return router;
}
