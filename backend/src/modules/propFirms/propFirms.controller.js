import { assertValidUuid } from '../../utils/validators.js';
import { getPropFirmPresets } from './propFirmPresets.js';

export function createPropFirmsController({ propFirmsService }) {
  return {
    async listPresets(_req, res) {
      return res.status(200).json({
        success: true,
        data: { presets: getPropFirmPresets() },
      });
    },

    async getCommandCenter(req, res, next) {
      try {
        const commandCenter = await propFirmsService.getCommandCenter(req.user.id);
        return res.status(200).json({
          success: true,
          data: commandCenter,
        });
      } catch (err) {
        return next(err);
      }
    },

    async listEvaluations(req, res, next) {
      try {
        const commandCenter = await propFirmsService.getCommandCenter(req.user.id);
        return res.status(200).json({
          success: true,
          data: commandCenter,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getEvaluation(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const evaluation = await propFirmsService.getEvaluationByAccount(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data: { evaluation },
        });
      } catch (err) {
        return next(err);
      }
    },

    async createPayout(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const result = await propFirmsService.logPayout(req.user.id, accountId, req.body);
        return res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async deletePayout(req, res, next) {
      try {
        const payoutId = assertValidUuid(req.params.payoutId, 'payoutId');
        const result = await propFirmsService.deletePayout(req.user.id, payoutId);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async createExpense(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const result = await propFirmsService.logExpense(req.user.id, accountId, req.body);
        return res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async markBreached(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const result = await propFirmsService.markBreached(req.user.id, accountId, req.body);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async promotePhase(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const result = await propFirmsService.promotePhase(req.user.id, accountId, req.body);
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
