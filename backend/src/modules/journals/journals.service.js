import { AppError } from '../../utils/AppError.js';

export function formatJournalScreenshot(row) {
  const id = row.id;
  const journalId = row.daily_journal_id ?? row.dailyJournalId;
  return {
    id,
    dailyJournalId: journalId,
    storageProvider: row.storage_provider ?? row.storageProvider,
    mimeType: row.mime_type ?? row.mimeType,
    fileSizeBytes: row.file_size_bytes ?? row.fileSizeBytes,
    caption: row.caption ?? null,
    fileUrl: `/api/journals/${journalId}/screenshots/${id}/file`,
    createdAt: row.created_at ?? row.createdAt,
  };
}

export function formatJournal(row, sameDayTrades = null) {
  const screenshots = Array.isArray(row.screenshots)
    ? row.screenshots.map((s) => formatJournalScreenshot(s))
    : [];

  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name ?? null,
    currency: row.account_currency ?? null,
    journalDate: row.journal_date,
    isNoTradeDay: Boolean(row.is_no_trade_day),
    sitOutAssessment: row.sit_out_assessment ?? null,
    noTradeReasons: row.no_trade_reasons || [],
    goals: row.goals ?? null,
    tradingGoals: row.goals ?? null,
    marketObservations: row.market_observations ?? null,
    emotions: row.emotions || [],
    performanceReflection: row.performance_reflection ?? null,
    mistakes: row.mistakes || [],
    lessons: row.lessons ?? null,
    notes: row.notes ?? null,
    screenshots,
    ...(sameDayTrades !== null ? { trades: sameDayTrades } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createJournalsService({ repository, storageService }) {
  async function requireOwnedJournal(journalId, userId) {
    const journal = await repository.findByIdAndUser(journalId, userId);
    if (!journal) {
      throw new AppError('Daily journal entry not found.', {
        statusCode: 404,
        code: 'JOURNAL_NOT_FOUND',
      });
    }
    return journal;
  }

  return {
    async createJournal(userId, input) {
      const targetAccountIds =
        Array.isArray(input.accountIds) && input.accountIds.length > 0
          ? input.accountIds
          : [input.accountId];

      for (const accId of targetAccountIds) {
        const account = await repository.verifyAccountOwnership(accId, userId);
        if (!account) {
          throw new AppError('Trading account not found.', {
            statusCode: 404,
            code: 'ACCOUNT_NOT_FOUND',
          });
        }
      }

      const createdJournals = [];
      for (const accId of targetAccountIds) {
        const created = await repository.createJournal(userId, { ...input, accountId: accId });
        createdJournals.push(formatJournal(created));
      }
      return createdJournals.length === 1 ? createdJournals[0] : createdJournals;
    },

    async listJournals(userId, filters) {
      const rows = await repository.findAllByUser(userId, filters);
      return rows.map(formatJournal);
    },

    async getJournal(userId, journalId) {
      const row = await requireOwnedJournal(journalId, userId);
      const trades = repository.findTradesForDateAndAccount
        ? await repository.findTradesForDateAndAccount(row.account_id, row.journal_date, userId)
        : [];
      return formatJournal(row, trades);
    },

    async updateJournal(userId, journalId, updates) {
      await requireOwnedJournal(journalId, userId);
      const updated = await repository.updateByIdAndUser(journalId, userId, updates);
      if (!updated) {
        throw new AppError('Daily journal entry not found.', {
          statusCode: 404,
          code: 'JOURNAL_NOT_FOUND',
        });
      }
      // Existing screenshots remain intact (BR-016)
      return formatJournal(updated);
    },

    async deleteJournal(userId, journalId) {
      const deleted = await repository.deleteByIdAndUser(journalId, userId);
      if (!deleted) {
        throw new AppError('Daily journal entry not found.', {
          statusCode: 404,
          code: 'JOURNAL_NOT_FOUND',
        });
      }

      if (storageService && deleted.storageKeys.length > 0) {
        await Promise.all(
          deleted.storageKeys.map((key) => storageService.deleteFile(key).catch(() => null))
        );
      }

      return { deletedId: deleted.deletedId };
    },

    async uploadScreenshots(userId, journalId, files, { caption = null } = {}) {
      if (!files || files.length === 0) {
        throw new AppError('At least one PNG, JPEG, or WebP screenshot file is required.', {
          statusCode: 400,
          code: 'MISSING_FILES',
        });
      }

      await requireOwnedJournal(journalId, userId);

      const savedFiles = [];
      try {
        for (const file of files) {
          const mimeType = file.detectedMimeType || file.mimetype;
          const stored = await storageService.saveFile({
            buffer: file.buffer,
            mimeType,
            folder: 'journals',
            ownerId: userId,
          });
          savedFiles.push({
            storageProvider: stored.storageProvider,
            storageKey: stored.storageKey,
            mimeType,
            fileSizeBytes: file.size,
            caption,
          });
        }

        const rows = await repository.insertScreenshots(userId, journalId, savedFiles);
        return rows.map(formatJournalScreenshot);
      } catch (err) {
        await Promise.all(
          savedFiles.map((item) => storageService.deleteFile(item.storageKey).catch(() => null))
        );
        throw err;
      }
    },

    async getScreenshotFile(userId, screenshotId, journalId = null) {
      const screenshot = await repository.findScreenshotByIdAndUser(screenshotId, userId);
      if (!screenshot || (journalId && screenshot.daily_journal_id !== journalId)) {
        throw new AppError('Journal screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      const stream = await storageService.getFileStream(screenshot.storage_key);
      return {
        stream,
        mimeType: screenshot.mime_type,
      };
    },

    async deleteScreenshot(userId, screenshotId, journalId = null) {
      const screenshot = await repository.findScreenshotByIdAndUser(screenshotId, userId);
      if (!screenshot || (journalId && screenshot.daily_journal_id !== journalId)) {
        throw new AppError('Journal screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      const deleted = await repository.deleteScreenshotByIdAndUser(screenshotId, userId);
      if (!deleted) {
        throw new AppError('Journal screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      await storageService.deleteFile(deleted.storage_key);
      return { deletedId: deleted.id };
    },
  };
}
