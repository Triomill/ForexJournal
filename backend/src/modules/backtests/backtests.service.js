import crypto from 'node:crypto';
import { AppError } from '../../utils/AppError.js';
import { computeBacktestStats } from './backtests.analytics.js';

function formatDateOnly(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function formatTradeRow(row) {
  const screenshots = Array.isArray(row.screenshots) ? row.screenshots : [];
  return {
    id: row.id,
    sessionId: row.session_id,
    userId: row.user_id,
    strategyId: row.strategy_id || null,
    strategyName: row.strategy_name || null,
    tradeDate: formatDateOnly(row.trade_date),
    symbol: row.symbol,
    position: row.position,
    outcome: row.outcome,
    rMultiple: Number(row.r_multiple ?? 0),
    simulatedPnl: Number(row.simulated_pnl ?? 0),
    tradingSession: row.trading_session,
    tradeGrade: row.trade_grade,
    entryConfidence: row.entry_confidence !== null && row.entry_confidence !== undefined
      ? Number(row.entry_confidence)
      : null,
    emotions: Array.isArray(row.emotions) ? row.emotions : [],
    followedRules: Boolean(row.followed_rules),
    notes: row.notes || '',
    screenshots,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatSessionRow(row) {
  const strategyScope = row.strategy_scope || (row.strategy_id ? 'LIVE_PROP' : 'BACKTEST_ONLY');
  const customStrategyName = row.custom_strategy_name || null;
  const strategyName =
    strategyScope === 'LIVE_PROP'
      ? row.strategy_name || null
      : customStrategyName || null;

  return {
    id: row.id,
    userId: row.user_id,
    strategyScope,
    strategyId: row.strategy_id,
    customStrategyName,
    strategyName,
    name: row.name,
    symbol: row.symbol,
    timeframe: row.timeframe,
    dateFrom: formatDateOnly(row.date_from),
    dateTo: formatDateOnly(row.date_to),
    startingBalance: Number(row.starting_balance),
    riskPerTradePercent: Number(row.risk_per_trade_percent),
    targetTrades: row.target_trades !== null ? Number(row.target_trades) : null,
    status: row.status,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatLiveComparison(statsRow) {
  if (!statsRow) {
    return {
      liveTradesCount: 0,
      liveWinRate: 0,
      liveProfitFactor: 0,
      liveNetPnl: 0,
      liveTotalR: 0,
    };
  }
  const count = Number(statsRow.closed_count ?? 0);
  const wins = Number(statsRow.wins ?? 0);
  const grossProfit = Number(statsRow.gross_profit ?? 0);
  const grossLoss = Number(statsRow.gross_loss ?? 0);
  const netPnl = Math.round(Number(statsRow.net_pnl ?? 0) * 100) / 100;
  const totalR = Math.round(Number(statsRow.total_r ?? 0) * 100) / 100;
  const winRate = count > 0 ? Math.round((wins / count) * 1000) / 10 : 0;
  const profitFactor =
    grossLoss > 0
      ? Math.round((grossProfit / grossLoss) * 100) / 100
      : grossProfit > 0
        ? null
        : 0;

  return {
    liveTradesCount: count,
    liveWinRate: winRate,
    liveProfitFactor: profitFactor,
    liveNetPnl: netPnl,
    liveTotalR: totalR,
  };
}

function resolveTradeFinancials(session, input, existing = null) {
  const startingBalance = Number(session.starting_balance);
  const riskPct = Number(session.risk_per_trade_percent);
  const riskUnit = startingBalance * (riskPct / 100);

  const outcome = input.outcome ?? existing?.outcome;
  if (outcome === 'MISSED') {
    return { rMultiple: 0, simulatedPnl: 0 };
  }

  let rMultiple = input.rMultiple;
  let simulatedPnl = input.simulatedPnl;

  if (rMultiple === undefined && simulatedPnl === undefined && existing) {
    rMultiple = Number(existing.r_multiple ?? 0);
    simulatedPnl = Number(existing.simulated_pnl ?? 0);
  }

  if ((rMultiple === null || rMultiple === undefined) && simulatedPnl !== null && simulatedPnl !== undefined) {
    rMultiple = riskUnit > 0 ? Math.round((simulatedPnl / riskUnit) * 100) / 100 : 0;
  }
  if ((simulatedPnl === null || simulatedPnl === undefined) && rMultiple !== null && rMultiple !== undefined) {
    simulatedPnl = Math.round(riskUnit * rMultiple * 100) / 100;
  }

  if (outcome === 'WIN') {
    rMultiple = Math.abs(rMultiple ?? 0);
    simulatedPnl = Math.abs(simulatedPnl ?? 0);
  } else if (outcome === 'LOSS') {
    rMultiple = -Math.abs(rMultiple ?? 0);
    simulatedPnl = -Math.abs(simulatedPnl ?? 0);
  }

  return {
    rMultiple: rMultiple ?? 0,
    simulatedPnl: simulatedPnl ?? 0,
  };
}

export function createBacktestsService({ repository, storageService = null }) {
  async function assertStrategyOwned(strategyId, userId) {
    if (!strategyId) return;
    const found = await repository.findOwnedStrategy(strategyId, userId);
    if (!found) {
      throw new AppError('Referenced strategy was not found.', {
        statusCode: 404,
        code: 'STRATEGY_NOT_FOUND',
      });
    }
  }

  async function requireOwnedSession(sessionId, userId) {
    const session = await repository.findSessionByIdAndUser(sessionId, userId);
    if (!session) {
      throw new AppError('Backtest session not found.', {
        statusCode: 404,
        code: 'BACKTEST_SESSION_NOT_FOUND',
      });
    }
    return session;
  }

  function hydrateSessionSummary(sessionRow, tradeRows) {
    const base = formatSessionRow(sessionRow);
    const { metrics } = computeBacktestStats(base, tradeRows.map(formatTradeRow));
    return {
      ...base,
      ...metrics,
    };
  }

  async function hydrateSessionDetail(sessionRow, tradeRows, userId) {
    const base = formatSessionRow(sessionRow);
    const { kpis, metrics, matrices, breakdown, hydratedTrades } = computeBacktestStats(
      base,
      tradeRows.map(formatTradeRow)
    );

    let liveComparison = null;
    if (base.strategyScope === 'LIVE_PROP' && base.strategyId && userId) {
      const statsRow = await repository.findLiveStatsForStrategy(userId, base.strategyId);
      liveComparison = formatLiveComparison(statsRow);
    }

    return {
      ...base,
      ...metrics,
      kpis,
      matrices,
      liveComparison,
      breakdown,
      trades: hydratedTrades,
    };
  }

  return {
    async listSessions(userId, filters = {}) {
      const { sessions, tradesBySession } = await repository.findAllSessionsByUser(userId, filters);
      return sessions.map((row) =>
        hydrateSessionSummary(row, tradesBySession.get(row.id) || [])
      );
    },

    async createSession(userId, input) {
      if (input.strategyScope === 'LIVE_PROP' && input.strategyId) {
        await assertStrategyOwned(input.strategyId, userId);
      }
      const created = await repository.createSession(userId, input);
      return hydrateSessionDetail(created, [], userId);
    },

    async getSession(userId, sessionId) {
      const session = await requireOwnedSession(sessionId, userId);
      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return hydrateSessionDetail(session, trades, userId);
    },

    async updateSession(userId, sessionId, updates) {
      const existing = await requireOwnedSession(sessionId, userId);
      const nextScope = updates.strategyScope ?? existing.strategy_scope ?? 'BACKTEST_ONLY';
      const resolvedUpdates = { ...updates };

      if (nextScope === 'LIVE_PROP') {
        const nextStrategyId =
          updates.strategyId !== undefined ? updates.strategyId : existing.strategy_id;
        if (!nextStrategyId) {
          throw new AppError(
            'A strategy from your Strategies menu is required for Live / Prop sessions.',
            { statusCode: 400, code: 'VALIDATION_ERROR' }
          );
        }
        await assertStrategyOwned(nextStrategyId, userId);
        resolvedUpdates.customStrategyName = null;
      } else if (nextScope === 'BACKTEST_ONLY') {
        resolvedUpdates.strategyId = null;
      }

      const updated = await repository.updateSessionByIdAndUser(sessionId, userId, resolvedUpdates);
      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return hydrateSessionDetail(updated, trades, userId);
    },

    async promoteStrategy(userId, sessionId) {
      const session = await requireOwnedSession(sessionId, userId);
      if (session.strategy_scope === 'LIVE_PROP' && session.strategy_id) {
        throw new AppError('Session is already linked to a Live / Prop strategy.', {
          statusCode: 400,
          code: 'ALREADY_LIVE_STRATEGY',
        });
      }

      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      const strategyName = String(session.custom_strategy_name || session.name || '').trim().slice(0, 120);
      const pairSet = new Set(
        [session.symbol, ...trades.map((t) => t.symbol)]
          .map((s) => String(s || '').trim().toUpperCase())
          .filter(Boolean)
      );
      const sessionSet = new Set(
        trades
          .map((t) => String(t.trading_session || '').trim().toUpperCase())
          .filter(Boolean)
      );

      const promoted = await repository.promoteStrategyAndAttachSession(userId, session, {
        strategyName,
        description: session.notes || `Promoted from Backtest Lab session "${session.name}"`,
        pairs: [...pairSet],
        sessions: [...sessionSet],
      });

      const refreshedSession = await requireOwnedSession(sessionId, userId);
      return {
        strategy: {
          id: promoted.id,
          name: promoted.name,
          description: promoted.description,
          applicablePairs: promoted.applicable_pairs || [],
          applicableSessions: promoted.applicable_sessions || [],
          status: promoted.status,
        },
        session: await hydrateSessionDetail(refreshedSession, trades, userId),
      };
    },

    async deleteSession(userId, sessionId) {
      await requireOwnedSession(sessionId, userId);
      const existingTrades = await repository.findTradesBySessionAndUser(sessionId, userId);
      const deleted = await repository.deleteSessionByIdAndUser(sessionId, userId);
      if (!deleted) {
        throw new AppError('Backtest session not found.', {
          statusCode: 404,
          code: 'BACKTEST_SESSION_NOT_FOUND',
        });
      }

      if (storageService) {
        const storageKeys = existingTrades.flatMap((t) =>
          Array.isArray(t.screenshots) ? t.screenshots.map((s) => s.storageKey).filter(Boolean) : []
        );
        await Promise.all(
          storageKeys.map((key) => storageService.deleteFile(key).catch(() => null))
        );
      }

      return { id: deleted.id, deleted: true };
    },

    async addTrade(userId, sessionId, input) {
      const session = await requireOwnedSession(sessionId, userId);
      const strategyId = input.strategyId ?? session.strategy_id ?? null;
      if (strategyId) {
        await assertStrategyOwned(strategyId, userId);
      }
      const financials = resolveTradeFinancials(session, input);
      const created = await repository.createTrade(sessionId, userId, {
        ...input,
        strategyId,
        symbol: input.symbol || session.symbol,
        rMultiple: financials.rMultiple,
        simulatedPnl: financials.simulatedPnl,
      });
      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return {
        trade: formatTradeRow(created),
        session: await hydrateSessionDetail(session, trades, userId),
      };
    },

    async updateTrade(userId, sessionId, tradeId, updates) {
      const session = await requireOwnedSession(sessionId, userId);
      const existingTrade = await repository.findTradeByIdAndSession(tradeId, sessionId, userId);
      if (!existingTrade) {
        throw new AppError('Backtest trade not found.', {
          statusCode: 404,
          code: 'BACKTEST_TRADE_NOT_FOUND',
        });
      }
      if (updates.strategyId) {
        await assertStrategyOwned(updates.strategyId, userId);
      }

      const financials = resolveTradeFinancials(session, updates, existingTrade);
      const shouldRecalcFinancials =
        updates.outcome !== undefined ||
        updates.rMultiple !== undefined ||
        updates.simulatedPnl !== undefined;

      const updated = await repository.updateTradeById(tradeId, sessionId, userId, {
        ...updates,
        ...(shouldRecalcFinancials ? financials : {}),
      });
      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return {
        trade: formatTradeRow(updated),
        session: await hydrateSessionDetail(session, trades, userId),
      };
    },

    async deleteTrade(userId, sessionId, tradeId) {
      const session = await requireOwnedSession(sessionId, userId);
      const deleted = await repository.deleteTradeById(tradeId, sessionId, userId);
      if (!deleted) {
        throw new AppError('Backtest trade not found.', {
          statusCode: 404,
          code: 'BACKTEST_TRADE_NOT_FOUND',
        });
      }

      if (storageService && Array.isArray(deleted.screenshots)) {
        await Promise.all(
          deleted.screenshots
            .map((s) => s?.storageKey)
            .filter(Boolean)
            .map((key) => storageService.deleteFile(key).catch(() => null))
        );
      }

      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return {
        deleted: true,
        id: deleted.id,
        session: await hydrateSessionDetail(session, trades, userId),
      };
    },

    async uploadScreenshots(userId, sessionId, tradeId, files = []) {
      if (!files || files.length === 0) {
        throw new AppError('At least one PNG, JPEG, or WebP screenshot file is required.', {
          statusCode: 400,
          code: 'MISSING_FILES',
        });
      }
      if (!storageService) {
        throw new AppError('Storage service is not configured.', {
          statusCode: 500,
          code: 'STORAGE_UNAVAILABLE',
        });
      }

      const session = await requireOwnedSession(sessionId, userId);
      const trade = await repository.findTradeByIdAndSession(tradeId, sessionId, userId);
      if (!trade) {
        throw new AppError('Backtest trade not found.', {
          statusCode: 404,
          code: 'BACKTEST_TRADE_NOT_FOUND',
        });
      }

      const currentShots = Array.isArray(trade.screenshots) ? trade.screenshots : [];
      const savedShots = [];

      try {
        for (const file of files) {
          const mimeType = file.detectedMimeType || file.mimetype;
          const stored = await storageService.saveFile({
            buffer: file.buffer,
            mimeType,
            folder: 'backtests',
            ownerId: userId,
          });
          savedShots.push({
            id: crypto.randomUUID(),
            storageProvider: stored.storageProvider,
            storageKey: stored.storageKey,
            mimeType,
            fileSizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
          });
        }

        const updatedTrade = await repository.updateTradeScreenshots(
          tradeId,
          sessionId,
          userId,
          [...currentShots, ...savedShots]
        );
        const trades = await repository.findTradesBySessionAndUser(sessionId, userId);

        return {
          screenshots: formatTradeRow(updatedTrade).screenshots,
          trade: formatTradeRow(updatedTrade),
          session: await hydrateSessionDetail(session, trades, userId),
        };
      } catch (err) {
        await Promise.all(
          savedShots.map((s) => storageService.deleteFile(s.storageKey).catch(() => null))
        );
        throw err;
      }
    },

    async getScreenshotFile(userId, sessionId, tradeId, screenshotId) {
      await requireOwnedSession(sessionId, userId);
      const trade = await repository.findTradeByIdAndSession(tradeId, sessionId, userId);
      if (!trade) {
        throw new AppError('Backtest trade not found.', {
          statusCode: 404,
          code: 'BACKTEST_TRADE_NOT_FOUND',
        });
      }
      const shots = Array.isArray(trade.screenshots) ? trade.screenshots : [];
      const shot = shots.find((s) => s.id === screenshotId);
      if (!shot) {
        throw new AppError('Screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }
      const stream = await storageService.getFileStream(shot.storageKey);
      return { stream, mimeType: shot.mimeType || 'image/png' };
    },

    async deleteScreenshot(userId, sessionId, tradeId, screenshotId) {
      const session = await requireOwnedSession(sessionId, userId);
      const trade = await repository.findTradeByIdAndSession(tradeId, sessionId, userId);
      if (!trade) {
        throw new AppError('Backtest trade not found.', {
          statusCode: 404,
          code: 'BACKTEST_TRADE_NOT_FOUND',
        });
      }
      const shots = Array.isArray(trade.screenshots) ? trade.screenshots : [];
      const shot = shots.find((s) => s.id === screenshotId);
      if (!shot) {
        throw new AppError('Screenshot not found.', {
          statusCode: 404,
          code: 'SCREENSHOT_NOT_FOUND',
        });
      }

      const nextShots = shots.filter((s) => s.id !== screenshotId);
      const updatedTrade = await repository.updateTradeScreenshots(
        tradeId,
        sessionId,
        userId,
        nextShots
      );
      if (storageService && shot.storageKey) {
        await storageService.deleteFile(shot.storageKey).catch(() => null);
      }
      const trades = await repository.findTradesBySessionAndUser(sessionId, userId);
      return {
        deletedId: screenshotId,
        trade: formatTradeRow(updatedTrade),
        session: await hydrateSessionDetail(session, trades, userId),
      };
    },
  };
}
