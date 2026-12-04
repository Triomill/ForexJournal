import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCashflowInput,
  validateCommandCenterQuery,
  validateGoalInput,
} from './liveAccounts.validator.js';

export function createLiveAccountsController({ liveAccountsService }) {
  return {
    async getCommandCenter(req, res, next) {
      try {
        const filters = validateCommandCenterQuery(req.query);
        const data = await liveAccountsService.getCommandCenter(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getCockpit(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const data = await liveAccountsService.getCockpit(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async createCashflow(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const input = validateCashflowInput(req.body);
        const data = await liveAccountsService.createCashflow(req.user.id, accountId, input);
        return res.status(201).json({
          success: true,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteCashflow(req, res, next) {
      try {
        const cashflowId = assertValidUuid(req.params.cashflowId, 'cashflowId');
        const data = await liveAccountsService.deleteCashflow(req.user.id, cashflowId);
        return res.status(200).json({
          success: true,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateGoal(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.accountId, 'accountId');
        const input = validateGoalInput(req.body);
        const data = await liveAccountsService.updateGoal(req.user.id, accountId, input);
        return res.status(200).json({
          success: true,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
