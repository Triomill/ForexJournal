import { Router } from 'express';

export function createStrategiesRouter({ controller, requireAuth }) {
  const router = Router();

  router.use(requireAuth);

  router.post('/', controller.createStrategy);
  router.get('/', controller.listStrategies);
  router.get('/:id', controller.getStrategy);
  router.patch('/:id', controller.updateStrategy);
  router.put('/:id', controller.updateStrategy);
  router.post('/:id/archive', controller.archiveStrategy);
  router.delete('/:id', controller.deleteStrategy);

  return router;
}
