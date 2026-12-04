import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCreateTradeInput,
  validateUpdateTradeInput,
  validatePsychologyInput,
  validateTradeListFilters,
  validateScreenshotMetadataInput,
} from './trades.validator.js';

export function createTradesController({ tradesService, reportsService = null }) {
  return {
    async exportTradesCsv(req, res, next) {
      try {
        if (!reportsService) {
          throw new Error('Reports service is not configured.');
        }
        const result = await reportsService.exportCsv(req.user.id, {
          ...req.query,
          reportType: 'TRADE_HISTORY',
        });
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        return res.status(200).send(result.content);
      } catch (err) {
        return next(err);
      }
    },

    async createTrade(req, res, next) {
      try {
        const input = validateCreateTradeInput(req.body);
        const created = await tradesService.createTrade(req.user.id, input);
        const trades = Array.isArray(created) ? created : [created];
        return res.status(201).json({
          success: true,
          data: { trade: trades[0], trades },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listTrades(req, res, next) {
      try {
        const filters = validateTradeListFilters(req.query);
        const result = await tradesService.listTrades(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: { trades: result.trades },
          meta: { pagination: result.pagination },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getTrade(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const trade = await tradesService.getTrade(req.user.id, tradeId);
        return res.status(200).json({
          success: true,
          data: { trade },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateTrade(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const updates = validateUpdateTradeInput(req.body);
        const trade = await tradesService.updateTrade(req.user.id, tradeId, updates);
        return res.status(200).json({
          success: true,
          data: { trade },
        });
      } catch (err) {
        return next(err);
      }
    },

    async upsertPsychology(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const psych = validatePsychologyInput(req.body);
        const psychology = await tradesService.upsertPsychology(req.user.id, tradeId, psych);
        return res.status(200).json({
          success: true,
          data: { psychology },
        });
      } catch (err) {
        return next(err);
      }
    },

    async duplicateTrade(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const trade = await tradesService.duplicateTrade(req.user.id, tradeId);
        return res.status(201).json({
          success: true,
          data: { trade },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteTrade(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const result = await tradesService.deleteTrade(req.user.id, tradeId);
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
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const meta = validateScreenshotMetadataInput(req.body);
        const screenshots = await tradesService.uploadScreenshots(
          req.user.id,
          tradeId,
          req.files,
          meta
        );
        return res.status(201).json({
          success: true,
          data: { screenshots },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listScreenshots(req, res, next) {
      try {
        const tradeId = assertValidUuid(req.params.id, 'trade ID');
        const screenshots = await tradesService.listScreenshots(req.user.id, tradeId);
        return res.status(200).json({
          success: true,
          data: { screenshots },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getScreenshotFile(req, res, next) {
      try {
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const { stream, mimeType } = await tradesService.getScreenshotFile(
          req.user.id,
          screenshotId
        );
        res.setHeader('Content-Type', mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        stream.on('error', next);
        return stream.pipe(res);
      } catch (err) {
        return next(err);
      }
    },

    async deleteScreenshot(req, res, next) {
      try {
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const tradeId = req.params.id ? assertValidUuid(req.params.id, 'trade ID') : null;
        const result = await tradesService.deleteScreenshot(
          req.user.id,
          screenshotId,
          tradeId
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
