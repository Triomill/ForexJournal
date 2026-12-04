import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCreateAccountInput,
  validateUpdateAccountInput,
  validateAccountListFilters,
  validateRiskSettingsInput,
  validatePropFirmRulesInput,
} from './accounts.validator.js';

export function createAccountsController({ accountsService }) {
  return {
    async createAccount(req, res, next) {
      try {
        const input = validateCreateAccountInput(req.body);
        const account = await accountsService.createAccount(req.user.id, input);
        return res.status(201).json({
          success: true,
          data: { account },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listAccounts(req, res, next) {
      try {
        const filters = validateAccountListFilters(req.query);
        const accounts = await accountsService.listAccounts(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: { accounts },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getAccount(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const account = await accountsService.getAccount(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data: { account },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateAccount(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const updates = validateUpdateAccountInput(req.body);
        const account = await accountsService.updateAccount(req.user.id, accountId, updates);
        return res.status(200).json({
          success: true,
          data: { account },
        });
      } catch (err) {
        return next(err);
      }
    },

    async archiveAccount(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const account = await accountsService.archiveAccount(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data: { account },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteAccount(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const confirmDeleteTrades =
          req.query?.confirmDeleteTrades === 'true' ||
          req.query?.confirm === 'true' ||
          req.body?.confirmDelete === true;

        const result = await accountsService.deleteAccount(req.user.id, accountId, {
          confirmDeleteTrades,
        });
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getRiskSettings(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const riskSettings = await accountsService.getRiskSettings(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data: { riskSettings },
        });
      } catch (err) {
        return next(err);
      }
    },

    async upsertRiskSettings(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const settings = validateRiskSettingsInput(req.body);
        const riskSettings = await accountsService.upsertRiskSettings(
          req.user.id,
          accountId,
          settings
        );
        return res.status(200).json({
          success: true,
          data: { riskSettings },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getPropFirmRules(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const propFirmRules = await accountsService.getPropFirmRules(req.user.id, accountId);
        return res.status(200).json({
          success: true,
          data: { propFirmRules },
        });
      } catch (err) {
        return next(err);
      }
    },

    async upsertPropFirmRules(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const rules = validatePropFirmRulesInput(req.body);
        const propFirmRules = await accountsService.upsertPropFirmRules(
          req.user.id,
          accountId,
          rules
        );
        return res.status(200).json({
          success: true,
          data: { propFirmRules },
        });
      } catch (err) {
        return next(err);
      }
    },

    async resetChallenge(req, res, next) {
      try {
        const accountId = assertValidUuid(req.params.id, 'account ID');
        const account = await accountsService.resetChallenge(req.user.id, accountId, {
          resetFeeAmount: req.body?.resetFeeAmount,
          notes: req.body?.notes,
        });
        return res.status(200).json({
          success: true,
          data: { account },
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
