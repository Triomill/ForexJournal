import { assertValidUuid } from '../../utils/validators.js';
import {
  validateCreateJournalInput,
  validateUpdateJournalInput,
  validateJournalFilters,
} from './journals.validator.js';

export function createJournalsController({ journalsService }) {
  return {
    async createJournal(req, res, next) {
      try {
        const input = validateCreateJournalInput(req.body);
        const created = await journalsService.createJournal(req.user.id, input);
        const journals = Array.isArray(created) ? created : [created];
        return res.status(201).json({
          success: true,
          data: { journal: journals[0], journals },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listJournals(req, res, next) {
      try {
        const filters = validateJournalFilters(req.query);
        const journals = await journalsService.listJournals(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: { journals },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getJournal(req, res, next) {
      try {
        const journalId = assertValidUuid(req.params.id, 'journal ID');
        const journal = await journalsService.getJournal(req.user.id, journalId);
        return res.status(200).json({
          success: true,
          data: { journal },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateJournal(req, res, next) {
      try {
        const journalId = assertValidUuid(req.params.id, 'journal ID');
        const updates = validateUpdateJournalInput(req.body);
        const journal = await journalsService.updateJournal(req.user.id, journalId, updates);
        return res.status(200).json({
          success: true,
          data: { journal },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteJournal(req, res, next) {
      try {
        const journalId = assertValidUuid(req.params.id, 'journal ID');
        const result = await journalsService.deleteJournal(req.user.id, journalId);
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
        const journalId = assertValidUuid(req.params.id, 'journal ID');
        const caption = typeof req.body?.caption === 'string' && req.body.caption.trim()
          ? req.body.caption.trim()
          : null;
        const screenshots = await journalsService.uploadScreenshots(
          req.user.id,
          journalId,
          req.files,
          { caption }
        );
        return res.status(201).json({
          success: true,
          data: { screenshots },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getScreenshotFile(req, res, next) {
      try {
        const journalId = req.params.id ? assertValidUuid(req.params.id, 'journal ID') : null;
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const { stream, mimeType } = await journalsService.getScreenshotFile(
          req.user.id,
          screenshotId,
          journalId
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
        const journalId = req.params.id ? assertValidUuid(req.params.id, 'journal ID') : null;
        const screenshotId = assertValidUuid(req.params.screenshotId, 'screenshot ID');
        const result = await journalsService.deleteScreenshot(
          req.user.id,
          screenshotId,
          journalId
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
