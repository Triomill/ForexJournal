import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCreateStrategyInput,
  validateUpdateStrategyInput,
  validateStrategyFilters,
} from './strategies.validator.js';

export function createStrategiesController({ strategiesService }) {
  return {
    async createStrategy(req, res, next) {
      try {
        const input = validateCreateStrategyInput(req.body);
        const strategy = await strategiesService.createStrategy(req.user.id, input);
        return res.status(201).json({
          success: true,
          data: { strategy },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listStrategies(req, res, next) {
      try {
        const filters = validateStrategyFilters(req.query);
        const strategies = await strategiesService.listStrategies(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: { strategies },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getStrategy(req, res, next) {
      try {
        const strategyId = assertValidUuid(req.params.id, 'strategy ID');
        const strategy = await strategiesService.getStrategy(req.user.id, strategyId);
        return res.status(200).json({
          success: true,
          data: { strategy },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateStrategy(req, res, next) {
      try {
        const strategyId = assertValidUuid(req.params.id, 'strategy ID');
        const updates = validateUpdateStrategyInput(req.body);
        const strategy = await strategiesService.updateStrategy(req.user.id, strategyId, updates);
        return res.status(200).json({
          success: true,
          data: { strategy },
        });
      } catch (err) {
        return next(err);
      }
    },

    async archiveStrategy(req, res, next) {
      try {
        const strategyId = assertValidUuid(req.params.id, 'strategy ID');
        const strategy = await strategiesService.archiveStrategy(req.user.id, strategyId);
        return res.status(200).json({
          success: true,
          data: { strategy },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteStrategy(req, res, next) {
      try {
        const strategyId = assertValidUuid(req.params.id, 'strategy ID');
        const result = await strategiesService.deleteStrategy(req.user.id, strategyId);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
