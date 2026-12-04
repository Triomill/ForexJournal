import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCreateBacktestSessionInput,
  validateUpdateBacktestSessionInput,
  validateBacktestFilters,
  validateCreateBacktestTradeInput,
  validateUpdateBacktestTradeInput,
} from './backtests.validator.js';

export function createBacktestsController({ backtestsService }) {
  return {
    async listSessions(req, res, next) {
      try {
        const filters = validateBacktestFilters(req.query);
        const sessions = await backtestsService.listSessions(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: { sessions },
        });
      } catch (err) {
        return next(err);
      }
    },

    async createSession(req, res, next) {
      try {
        const input = validateCreateBacktestSessionInput(req.body);
        const session = await backtestsService.createSession(req.user.id, input);
        return res.status(201).json({
          success: true,
          data: { session },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getSession(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const session = await backtestsService.getSession(req.user.id, sessionId);
        return res.status(200).json({
          success: true,
          data: { session },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateSession(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const updates = validateUpdateBacktestSessionInput(req.body);
        const session = await backtestsService.updateSession(req.user.id, sessionId, updates);
        return res.status(200).json({
          success: true,
          data: { session },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteSession(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const result = await backtestsService.deleteSession(req.user.id, sessionId);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async promoteStrategy(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const result = await backtestsService.promoteStrategy(req.user.id, sessionId);
        return res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async addTrade(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const input = validateCreateBacktestTradeInput(req.body);
        const result = await backtestsService.addTrade(req.user.id, sessionId, input);
        return res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateTrade(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const tradeId = assertValidUuid(req.params.tradeId, 'trade ID');
        const updates = validateUpdateBacktestTradeInput(req.body);
        const result = await backtestsService.updateTrade(req.user.id, sessionId, tradeId, updates);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteTrade(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const tradeId = assertValidUuid(req.params.tradeId, 'trade ID');
        const result = await backtestsService.deleteTrade(req.user.id, sessionId, tradeId);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async uploadScreenshots(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const tradeId = assertValidUuid(req.params.tradeId, 'trade ID');
        const result = await backtestsService.uploadScreenshots(
          req.user.id,
          sessionId,
          tradeId,
          req.files || []
        );
        return res.status(201).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getScreenshotFile(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const tradeId = assertValidUuid(req.params.tradeId, 'trade ID');
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const { stream, mimeType } = await backtestsService.getScreenshotFile(
          req.user.id,
          sessionId,
          tradeId,
          screenshotId
        );
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'private, max-age=3600');
        stream.pipe(res);
      } catch (err) {
        return next(err);
      }
    },

    async deleteScreenshot(req, res, next) {
      try {
        const sessionId = assertValidUuid(req.params.id, 'session ID');
        const tradeId = assertValidUuid(req.params.tradeId, 'trade ID');
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const result = await backtestsService.deleteScreenshot(
          req.user.id,
          sessionId,
          tradeId,
          screenshotId
        );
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
