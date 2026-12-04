import { AppError } from '../../utils/AppError.js';
import { compareMoney, fromScaledBigInt, toScaledBigInt } from '../../utils/money.js';

function formatMoneyOrNull(value) {
  if (value === null || value === undefined) return null;
  return fromScaledBigInt(toScaledBigInt(value), 2);
}

/**
 * Classifies trade outcome from status, netResult, and optional explicit outcome (BR-007..BR-010).
 * Supports BE drift (BREAK_EVEN with non-zero netResult) and MISSED setups.
 */
export function deriveTradeOutcome(status, netResult, explicitOutcome = null) {
  if (status === 'OPEN' || explicitOutcome === 'PENDING') {
    return 'PENDING';
  }
  if (explicitOutcome === 'MISSED') {
    return 'MISSED';
  }
  if (explicitOutcome === 'BREAK_EVEN') {
    return 'BREAK_EVEN';
  }
  if (netResult === null || netResult === undefined) {
    throw new AppError('netResult is required when trade status is CLOSED.', {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const cmp = compareMoney(netResult, '0');
  if (explicitOutcome === 'WIN') {
    if (cmp <= 0) {
      throw new AppError('Win trade must have a positive netResult.', {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    return 'WIN';
  }
  if (explicitOutcome === 'LOSS') {
    if (cmp >= 0) {
      throw new AppError('Loss trade must have a negative netResult.', {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    return 'LOSS';
  }

  if (cmp > 0) return 'WIN';
  if (cmp < 0) return 'LOSS';
  return 'BREAK_EVEN';
}

export function formatScreenshot(row) {
  const id = row.id;
  return {
    id,
    tradeId: row.trade_id ?? row.tradeId,
    category: row.category,
    storageProvider: row.storage_provider ?? row.storageProvider,
    mimeType: row.mime_type ?? row.mimeType,
    fileSizeBytes: row.file_size_bytes ?? row.fileSizeBytes,
    caption: row.caption ?? null,
    fileUrl: `/api/screenshots/${id}/file`,
    createdAt: row.created_at ?? row.createdAt,
  };
}

export function formatPsychology(row) {
  if (!row || (!row.id && !row.tp_id)) return null;
  return {
    id: row.tp_id ?? row.id,
    tradeId: row.trade_id ?? row.id,
    emotionsBefore: row.emotions_before || [],
    emotionsDuring: row.emotions_during || [],
    emotionsAfter: row.emotions_after || [],
    entryConfidence: row.entry_confidence ?? null,
    mistakes: row.mistakes || [],
    planCompliance: row.plan_compliance ?? null,
    lessonsLearned: row.lessons_learned ?? null,
    notes: row.tp_notes !== undefined ? row.tp_notes : row.notes ?? null,
    updatedAt: row.tp_updated_at ?? row.updated_at ?? null,
  };
}

export function formatTrade(row) {
  const screenshots = Array.isArray(row.screenshots)
    ? row.screenshots.map((item) => formatScreenshot(item))
    : [];

  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name ?? null,
    currency: row.account_currency ?? null,
    accountCurrency: row.account_currency ?? null,
    strategyId: row.strategy_id ?? null,
    strategyName: row.strategy_name ?? null,
    source: row.source,
    externalTransactionId: row.external_transaction_id ?? null,
    tradeDate: row.trade_date,
    openedAt: row.opened_at ?? null,
    closedAt: row.closed_at ?? null,
    pair: row.pair,
    position: row.position,
    status: row.status,
    tradeStatus: row.status,
    netResult: formatMoneyOrNull(row.net_result),
    outcome: row.outcome,
    rMultiple: row.r_multiple !== null && row.r_multiple !== undefined ? String(row.r_multiple) : null,
    entryPrice: row.entry_price !== null && row.entry_price !== undefined ? String(row.entry_price) : null,
    exitPrice: row.exit_price !== null && row.exit_price !== undefined ? String(row.exit_price) : null,
    lotSize: row.lot_size !== null && row.lot_size !== undefined ? String(row.lot_size) : null,
    stopLoss: row.stop_loss !== null && row.stop_loss !== undefined ? String(row.stop_loss) : null,
    takeProfit: row.take_profit !== null && row.take_profit !== undefined ? String(row.take_profit) : null,
    commission: formatMoneyOrNull(row.commission),
    swap: formatMoneyOrNull(row.swap),
    tradingSession: row.trading_session ?? null,
    tradeGrade: row.trade_grade ?? null,
    accountPhase: row.account_phase ?? 'PHASE_1',
    resetCycle: row.reset_cycle ?? 1,
    notes: row.notes ?? null,
    psychology: formatPsychology(row),
    screenshots,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createTradesService({ repository, storageService, propRefereeService = null }) {
  async function requireOwnedAccount(accountId, userId, client = null) {
    const account = await repository.verifyAccountOwnership(accountId, userId, client);
    if (!account) {
      throw new AppError('Trading account not found.', {
        statusCode: 404,
        code: 'ACCOUNT_NOT_FOUND',
      });
    }
    return account;
  }

  async function requireOwnedStrategyIfProvided(strategyId, userId, client = null) {
    if (!strategyId) return null;
    const strategy = await repository.verifyStrategyOwnership(strategyId, userId, client);
    if (!strategy) {
      throw new AppError('Trading strategy not found.', {
        statusCode: 404,
        code: 'STRATEGY_NOT_FOUND',
      });
    }
    return strategy;
  }

  async function requireOwnedTrade(tradeId, userId, client = null) {
    const trade = await repository.findByIdAndUser(tradeId, userId, client);
    if (!trade) {
      throw new AppError('Trade not found.', {
        statusCode: 404,
        code: 'TRADE_NOT_FOUND',
      });
    }
    return trade;
  }

  return {
    async createTrade(userId, input) {
      const targetAccountIds =
        Array.isArray(input.accountIds) && input.accountIds.length > 0
          ? input.accountIds
          : [input.accountId];
      const outcome = deriveTradeOutcome(input.status, input.netResult, input.outcome ?? null);

      const createdIds = await repository.withTransaction(async (client) => {
        await requireOwnedStrategyIfProvided(input.strategyId, userId, client);

        const ids = [];
        for (const accId of targetAccountIds) {
          await requireOwnedAccount(accId, userId, client);
          const phaseCtx = propRefereeService
            ? await propRefereeService.getTradePhaseContext(accId, userId, client)
            : { accountPhase: 'PHASE_1', resetCycle: 1 };
          const created = await repository.createTrade(
            userId,
            {
              ...input,
              accountId: accId,
              outcome,
              accountPhase: phaseCtx.accountPhase,
              resetCycle: phaseCtx.resetCycle,
            },
            client
          );

          if (input.psychology) {
            await repository.upsertPsychology(created.id, userId, input.psychology, client);
          }
          if (propRefereeService) {
            await propRefereeService.evaluateAccount(accId, userId, {
              trigger: 'CREATE',
              client,
            });
          }
          ids.push(created.id);
        }
        return ids;
      });

      const formattedTrades = [];
      for (const createdId of createdIds) {
        const fullRow = await requireOwnedTrade(createdId, userId);
        formattedTrades.push(formatTrade(fullRow));
      }
      return formattedTrades.length === 1 ? formattedTrades[0] : formattedTrades;
    },

    async listTrades(userId, filters) {
      const { rows, total } = await repository.findAllByUser(userId, filters);
      const totalPages = Math.max(1, Math.ceil(total / filters.limit));
      return {
        trades: rows.map(formatTrade),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages,
        },
      };
    },

    async getTrade(userId, tradeId) {
      const row = await requireOwnedTrade(tradeId, userId);
      return formatTrade(row);
    },

    async updateTrade(userId, tradeId, updates) {
      await repository.withTransaction(async (client) => {
        const existing = await requireOwnedTrade(tradeId, userId, client);

        if (updates.accountId !== undefined) {
          await requireOwnedAccount(updates.accountId, userId, client);
        }
        if (updates.strategyId !== undefined && updates.strategyId !== null) {
          await requireOwnedStrategyIfProvided(updates.strategyId, userId, client);
        }

        const nextStatus = updates.status ?? existing.status;
        const explicitOutcome =
          updates.outcome !== undefined ? updates.outcome : existing.outcome === 'BREAK_EVEN' && updates.netResult !== undefined ? 'BREAK_EVEN' : null;

        let nextNetResult =
          updates.netResult !== undefined ? updates.netResult : existing.net_result;
        if (explicitOutcome === 'MISSED') {
          nextNetResult = '0';
          updates.netResult = '0';
        }

        const nextOutcome = deriveTradeOutcome(nextStatus, nextNetResult, explicitOutcome);

        const { psychology, ...tradeUpdates } = updates;
        const accountChanged =
          updates.accountId !== undefined && updates.accountId !== existing.account_id;
        let phaseUpdates = {};
        if (accountChanged && propRefereeService) {
          const phaseCtx = await propRefereeService.getTradePhaseContext(
            updates.accountId,
            userId,
            client
          );
          phaseUpdates = {
            accountPhase: phaseCtx.accountPhase,
            resetCycle: phaseCtx.resetCycle,
          };
        }

        await repository.updateByIdAndUser(
          tradeId,
          userId,
          { ...tradeUpdates, ...phaseUpdates, outcome: nextOutcome },
          client
        );

        if (psychology) {
          await repository.upsertPsychology(tradeId, userId, psychology, client);
        }

        if (propRefereeService) {
          if (accountChanged) {
            await propRefereeService.evaluateAccount(existing.account_id, userId, {
              trigger: 'DELETE',
              client,
            });
            await propRefereeService.evaluateAccount(updates.accountId, userId, {
              trigger: 'CREATE',
              client,
            });
          } else {
            await propRefereeService.evaluateAccount(existing.account_id, userId, {
              trigger: 'UPDATE',
              client,
            });
          }
        }
      });

      // Existing trade_screenshots are untouched when updating trade fields (Section 4.6)
      const fullRow = await requireOwnedTrade(tradeId, userId);
      return formatTrade(fullRow);
    },

    async upsertPsychology(userId, tradeId, psychologyInput) {
      await requireOwnedTrade(tradeId, userId);
      const saved = await repository.upsertPsychology(tradeId, userId, psychologyInput);
      return formatPsychology(saved);
    },

    async duplicateTrade(userId, tradeId) {
      const existing = await requireOwnedTrade(tradeId, userId);
      const clonedInput = {
        accountId: existing.account_id,
        strategyId: existing.strategy_id,
        source: 'MANUAL',
        externalTransactionId: null,
        tradeDate: existing.trade_date,
        openedAt: existing.opened_at,
        closedAt: existing.closed_at,
        pair: existing.pair,
        position: existing.position,
        status: existing.status,
        netResult: existing.net_result,
        outcome: deriveTradeOutcome(existing.status, existing.net_result, existing.outcome),
        rMultiple: existing.r_multiple ?? null,
        entryPrice: existing.entry_price,
        exitPrice: existing.exit_price,
        lotSize: existing.lot_size,
        stopLoss: existing.stop_loss,
        takeProfit: existing.take_profit,
        commission: existing.commission,
        swap: existing.swap,
        tradingSession: existing.trading_session,
        tradeGrade: existing.trade_grade,
        notes: existing.notes,
      };

      const duplicatedId = await repository.withTransaction(async (client) => {
        const phaseCtx = propRefereeService
          ? await propRefereeService.getTradePhaseContext(existing.account_id, userId, client)
          : { accountPhase: existing.account_phase ?? 'PHASE_1', resetCycle: existing.reset_cycle ?? 1 };
        const created = await repository.createTrade(
          userId,
          {
            ...clonedInput,
            accountPhase: phaseCtx.accountPhase,
            resetCycle: phaseCtx.resetCycle,
          },
          client
        );
        if (existing.tp_id) {
          await repository.upsertPsychology(
            created.id,
            userId,
            {
              emotionsBefore: existing.emotions_before || [],
              emotionsDuring: existing.emotions_during || [],
              emotionsAfter: existing.emotions_after || [],
              entryConfidence: existing.entry_confidence ?? null,
              mistakes: existing.mistakes || [],
              planCompliance: existing.plan_compliance ?? null,
              lessonsLearned: existing.lessons_learned ?? null,
              notes: existing.tp_notes ?? null,
            },
            client
          );
        }
        if (propRefereeService) {
          await propRefereeService.evaluateAccount(existing.account_id, userId, {
            trigger: 'CREATE',
            client,
          });
        }
        return created.id;
      });

      const fullRow = await requireOwnedTrade(duplicatedId, userId);
      return formatTrade(fullRow);
    },

    async deleteTrade(userId, tradeId) {
      const deleted = await repository.deleteByIdAndUser(tradeId, userId);
      if (!deleted) {
        throw new AppError('Trade not found.', {
          statusCode: 404,
          code: 'TRADE_NOT_FOUND',
        });
      }

      if (propRefereeService && deleted.accountId) {
        await propRefereeService.evaluateAccount(deleted.accountId, userId, {
          trigger: 'DELETE',
        });
      }

      if (storageService && deleted.storageKeys.length > 0) {
        await Promise.all(
          deleted.storageKeys.map((key) => storageService.deleteFile(key).catch(() => null))
        );
      }

      return { deletedId: deleted.deletedId };
    },

    async uploadScreenshots(userId, tradeId, files, { category, caption }) {
      if (!files || files.length === 0) {
        throw new AppError('At least one PNG, JPEG, or WebP screenshot file is required.', {
          statusCode: 400,
          code: 'MISSING_FILES',
        });
      }

      await requireOwnedTrade(tradeId, userId);

      const savedFiles = [];
      try {
        for (const file of files) {
          const mimeType = file.detectedMimeType || file.mimetype;
          const stored = await storageService.saveFile({
            buffer: file.buffer,
            mimeType,
            folder: 'trades',
            ownerId: userId,
          });
          savedFiles.push({
            category,
            storageProvider: stored.storageProvider,
            storageKey: stored.storageKey,
            mimeType,
            fileSizeBytes: file.size,
            caption,
          });
        }

        const rows = await repository.insertScreenshots(userId, tradeId, savedFiles);
        return rows.map(formatScreenshot);
      } catch (err) {
        await Promise.all(
          savedFiles.map((item) => storageService.deleteFile(item.storageKey).catch(() => null))
        );
        throw err;
      }
    },

    async listScreenshots(userId, tradeId) {
      await requireOwnedTrade(tradeId, userId);
      const rows = await repository.listScreenshotsByTradeAndUser(tradeId, userId);
      return rows.map(formatScreenshot);
    },

    async getScreenshotFile(userId, screenshotId) {
      const screenshot = await repository.findScreenshotByIdAndUser(screenshotId, userId);
      if (!screenshot) {
        throw new AppError('Screenshot not found.', {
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

    async deleteScreenshot(userId, screenshotId, tradeId = null) {
      const screenshot = await repository.findScreenshotByIdAndUser(screenshotId, userId);
      if (!screenshot || (tradeId && screenshot.trade_id !== tradeId)) {
        throw new AppError('Screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      const deleted = await repository.deleteScreenshotByIdAndUser(screenshotId, userId);
      if (!deleted) {
        throw new AppError('Screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      await storageService.deleteFile(deleted.storage_key);
      return { deletedId: deleted.id };
    },
  };
}
