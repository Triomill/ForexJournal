import { AppError } from '../../utils/AppError.js';
import { assertValidUuid } from '../../utils/validators.js';

const STRATEGY_SCOPES = new Set(['LIVE_PROP', 'BACKTEST_ONLY']);
const SESSION_STATUSES = new Set(['IN_PROGRESS', 'COMPLETED', 'ARCHIVED']);
const VALID_TRADING_SESSIONS = new Set([
  'NY_AM',
  'NY_PM',
  'LONDON',
  'ASIA',
  'NO_SESSION',
  'ASIAN',
  'NEW_YORK',
  'OVERLAP',
]);
const TRADE_POSITIONS = new Set(['BUY', 'SELL']);
const TRADE_OUTCOMES = new Set(['WIN', 'LOSS', 'BREAK_EVEN', 'MISSED']);
const TRADE_GRADES = new Set(['F', 'D', 'C', 'B', 'A', 'S']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

function parseOptionalText(value, fieldName, maxLength = 4000, fallback = undefined) {
  if (value === undefined) return fallback;
  if (value === null) return '';
  if (typeof value !== 'string') {
    throw validationError(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw validationError(`${fieldName} cannot exceed ${maxLength} characters.`);
  }
  return trimmed;
}

function parseOptionalDate(value, fieldName) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const str = String(value).trim();
  if (!DATE_REGEX.test(str)) {
    throw validationError(`${fieldName} must be in YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== str) {
    throw validationError(`${fieldName} is not a valid calendar date.`);
  }
  return str;
}

function parseOptionalNumber(value, fieldName, { min = null, max = null } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw validationError(`${fieldName} must be a valid number.`);
  }
  if (min !== null && num < min) {
    throw validationError(`${fieldName} must be at least ${min}.`);
  }
  if (max !== null && num > max) {
    throw validationError(`${fieldName} cannot exceed ${max}.`);
  }
  return num;
}

function parseOptionalUuid(value, fieldName) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError(`${fieldName} must be a valid UUID.`);
  }
  return assertValidUuid(value.trim(), fieldName);
}

function parseSymbol(value, { required = false } = {}) {
  if (value === undefined) {
    if (required) throw validationError('Symbol is required.');
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 40) {
    throw validationError('Symbol must be a non-empty string up to 40 characters.');
  }
  return value.trim().toUpperCase();
}

function parseTradingSession(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError('tradingSession must be a string.');
  }
  const normalized = value.trim().toUpperCase();
  if (!VALID_TRADING_SESSIONS.has(normalized)) {
    throw validationError(
      'tradingSession must be NY_AM, NY_PM, LONDON, ASIA, NO_SESSION, ASIAN, NEW_YORK, or OVERLAP.'
    );
  }
  return normalized;
}

function parseTradeGrade(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError('tradeGrade must be a string.');
  }
  const normalized = value.trim().toUpperCase();
  if (!TRADE_GRADES.has(normalized)) {
    throw validationError('tradeGrade must be one of F, D, C, B, A, or S.');
  }
  return normalized;
}

function parseStrategyScope(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw validationError('strategyScope must be a string.');
  }
  const normalized = value.trim().toUpperCase();
  if (!STRATEGY_SCOPES.has(normalized)) {
    throw validationError('strategyScope must be LIVE_PROP or BACKTEST_ONLY.');
  }
  return normalized;
}

export function validateCreateBacktestSessionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.name !== 'string' || body.name.trim().length === 0 || body.name.trim().length > 160) {
    throw validationError('Session name is required (1 to 160 characters).');
  }

  const symbol = parseSymbol(body.symbol, { required: true });
  const timeframe = parseOptionalText(body.timeframe ?? '15m', 'timeframe', 20, '15m') || '15m';
  const rawStrategyId = parseOptionalUuid(body.strategyId, 'strategyId') ?? null;
  const strategyScope =
    parseStrategyScope(body.strategyScope) ?? (rawStrategyId ? 'LIVE_PROP' : 'BACKTEST_ONLY');

  let strategyId = null;
  let customStrategyName = null;
  if (strategyScope === 'LIVE_PROP') {
    if (!rawStrategyId) {
      throw validationError('A strategy from your Strategies menu is required for Live / Prop sessions.');
    }
    strategyId = rawStrategyId;
  } else {
    customStrategyName =
      parseOptionalText(body.customStrategyName, 'customStrategyName', 160, null) || null;
  }

  const dateFrom = parseOptionalDate(body.dateFrom, 'dateFrom') ?? null;
  const dateTo = parseOptionalDate(body.dateTo, 'dateTo') ?? null;
  if (dateFrom && dateTo && dateTo < dateFrom) {
    throw validationError('End date (dateTo) cannot be earlier than start date (dateFrom).');
  }

  const startingBalance =
    parseOptionalNumber(body.startingBalance, 'startingBalance', { min: 1 }) ?? 10000;
  const riskPerTradePercent =
    parseOptionalNumber(body.riskPerTradePercent, 'riskPerTradePercent', { min: 0.01, max: 100 }) ??
    1;
  const targetTradesRaw =
    parseOptionalNumber(body.targetTrades, 'targetTrades', { min: 1, max: 5000 }) ?? 50;
  const targetTrades = targetTradesRaw === null ? 50 : Math.round(targetTradesRaw);

  let status = 'IN_PROGRESS';
  if (body.status !== undefined && body.status !== null && body.status !== '') {
    status = String(body.status).trim().toUpperCase();
    if (!SESSION_STATUSES.has(status)) {
      throw validationError('status must be IN_PROGRESS, COMPLETED, or ARCHIVED.');
    }
  }

  return {
    name: body.name.trim(),
    strategyScope,
    strategyId,
    customStrategyName,
    symbol,
    timeframe,
    dateFrom,
    dateTo,
    startingBalance,
    riskPerTradePercent,
    targetTrades,
    status,
    notes: parseOptionalText(body.notes, 'notes', 4000, '') ?? '',
  };
}

export function validateUpdateBacktestSessionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0 || body.name.trim().length > 160) {
      throw validationError('Session name must be between 1 and 160 characters.');
    }
    updates.name = body.name.trim();
  }

  const strategyScope = parseStrategyScope(body.strategyScope);
  if (strategyScope !== undefined) updates.strategyScope = strategyScope;

  const strategyId = parseOptionalUuid(body.strategyId, 'strategyId');
  if (strategyId !== undefined) updates.strategyId = strategyId;

  if (body.customStrategyName !== undefined) {
    const customName = parseOptionalText(body.customStrategyName, 'customStrategyName', 160, null);
    updates.customStrategyName = customName || null;
  }

  const symbol = parseSymbol(body.symbol);
  if (symbol !== undefined) updates.symbol = symbol;

  if (body.timeframe !== undefined) {
    updates.timeframe = parseOptionalText(body.timeframe, 'timeframe', 20, '15m') || '15m';
  }

  const dateFrom = parseOptionalDate(body.dateFrom, 'dateFrom');
  if (dateFrom !== undefined) updates.dateFrom = dateFrom;

  const dateTo = parseOptionalDate(body.dateTo, 'dateTo');
  if (dateTo !== undefined) updates.dateTo = dateTo;

  if (updates.dateFrom && updates.dateTo && updates.dateTo < updates.dateFrom) {
    throw validationError('End date (dateTo) cannot be earlier than start date (dateFrom).');
  }

  const startingBalance = parseOptionalNumber(body.startingBalance, 'startingBalance', { min: 1 });
  if (startingBalance !== undefined) {
    if (startingBalance === null) throw validationError('startingBalance must be greater than 0.');
    updates.startingBalance = startingBalance;
  }

  const riskPerTradePercent = parseOptionalNumber(body.riskPerTradePercent, 'riskPerTradePercent', {
    min: 0.01,
    max: 100,
  });
  if (riskPerTradePercent !== undefined) {
    if (riskPerTradePercent === null) {
      throw validationError('riskPerTradePercent must be between 0.01 and 100.');
    }
    updates.riskPerTradePercent = riskPerTradePercent;
  }

  const targetTrades = parseOptionalNumber(body.targetTrades, 'targetTrades', { min: 1, max: 5000 });
  if (targetTrades !== undefined) {
    updates.targetTrades = targetTrades === null ? null : Math.round(targetTrades);
  }

  if (body.status !== undefined) {
    const status = String(body.status).trim().toUpperCase();
    if (!SESSION_STATUSES.has(status)) {
      throw validationError('status must be IN_PROGRESS, COMPLETED, or ARCHIVED.');
    }
    updates.status = status;
  }

  const notes = parseOptionalText(body.notes, 'notes', 4000);
  if (notes !== undefined) updates.notes = notes;

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid backtest session field must be provided.');
  }

  return updates;
}

export function validateBacktestFilters(query = {}) {
  const filters = {};
  if (query.strategyId) {
    filters.strategyId = assertValidUuid(String(query.strategyId).trim(), 'strategyId');
  }
  if (query.strategyScope) {
    filters.strategyScope = parseStrategyScope(String(query.strategyScope));
  }
  if (query.status) {
    const status = String(query.status).trim().toUpperCase();
    if (!SESSION_STATUSES.has(status)) {
      throw validationError('Invalid status filter.');
    }
    filters.status = status;
  }
  return filters;
}

function normalizeTradeSign(outcome, rMultiple, simulatedPnl) {
  let finalR = rMultiple;
  let finalPnl = simulatedPnl;

  if (outcome === 'MISSED') {
    return { rMultiple: 0, simulatedPnl: 0 };
  }
  if (outcome === 'WIN') {
    if (finalR !== undefined && finalR !== null) finalR = Math.abs(finalR);
    if (finalPnl !== undefined && finalPnl !== null) finalPnl = Math.abs(finalPnl);
  } else if (outcome === 'LOSS') {
    if (finalR !== undefined && finalR !== null) finalR = -Math.abs(finalR);
    if (finalPnl !== undefined && finalPnl !== null) finalPnl = -Math.abs(finalPnl);
  }

  return { rMultiple: finalR, simulatedPnl: finalPnl };
}

function parseEmotions(value) {
  if (value === undefined) return undefined;
  if (value === null) return [];
  if (!Array.isArray(value)) {
    throw validationError('emotions must be an array of emotion strings.');
  }
  return [
    ...new Set(
      value
        .map((item) => {
          if (typeof item !== 'string') {
            throw validationError('Each emotion must be a string.');
          }
          return item.trim();
        })
        .filter(Boolean)
        .slice(0, 20)
    ),
  ];
}

export function validateCreateBacktestTradeInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const symbol = parseSymbol(body.symbol, { required: false });
  const rawPos = String(body.position ?? body.direction ?? '').trim().toUpperCase();
  if (!TRADE_POSITIONS.has(rawPos)) {
    throw validationError('position must be BUY or SELL.');
  }

  const outcome = String(body.outcome || '').trim().toUpperCase();
  if (!TRADE_OUTCOMES.has(outcome)) {
    throw validationError('outcome must be WIN, LOSS, BREAK_EVEN, or MISSED.');
  }

  const tradeDate =
    parseOptionalDate(body.tradeDate, 'tradeDate') ?? new Date().toISOString().slice(0, 10);

  let rMultiple = parseOptionalNumber(body.rMultiple, 'rMultiple');
  let simulatedPnl = parseOptionalNumber(body.simulatedPnl, 'simulatedPnl');

  if (
    outcome !== 'MISSED' &&
    (rMultiple === undefined || rMultiple === null) &&
    (simulatedPnl === undefined || simulatedPnl === null)
  ) {
    if (outcome === 'WIN') rMultiple = 2;
    else if (outcome === 'LOSS') rMultiple = -1;
    else rMultiple = 0;
  }

  ({ rMultiple, simulatedPnl } = normalizeTradeSign(outcome, rMultiple, simulatedPnl));

  const strategyId = parseOptionalUuid(body.strategyId, 'strategyId') ?? null;
  const tradingSession = parseTradingSession(body.tradingSession) ?? null;
  const tradeGrade = parseTradeGrade(body.tradeGrade) ?? null;
  const confidenceRaw = parseOptionalNumber(body.entryConfidence, 'entryConfidence', {
    min: 0,
    max: 100,
  });
  const entryConfidence =
    confidenceRaw !== undefined && confidenceRaw !== null ? Math.round(confidenceRaw) : null;
  const emotions = parseEmotions(body.emotions) ?? [];
  const followedRules = body.followedRules === undefined ? true : Boolean(body.followedRules);

  return {
    tradeDate,
    symbol,
    position: rawPos,
    outcome,
    rMultiple: rMultiple === undefined ? null : rMultiple,
    simulatedPnl: simulatedPnl === undefined ? null : simulatedPnl,
    strategyId,
    tradingSession,
    tradeGrade,
    entryConfidence,
    emotions,
    followedRules,
    notes: parseOptionalText(body.notes, 'notes', 4000, '') ?? '',
  };
}

export function validateUpdateBacktestTradeInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  const symbol = parseSymbol(body.symbol);
  if (symbol !== undefined) updates.symbol = symbol;

  if (body.position !== undefined || body.direction !== undefined) {
    const rawPos = String(body.position ?? body.direction ?? '').trim().toUpperCase();
    if (!TRADE_POSITIONS.has(rawPos)) {
      throw validationError('position must be BUY or SELL.');
    }
    updates.position = rawPos;
  }

  if (body.outcome !== undefined) {
    const outcome = String(body.outcome).trim().toUpperCase();
    if (!TRADE_OUTCOMES.has(outcome)) {
      throw validationError('outcome must be WIN, LOSS, BREAK_EVEN, or MISSED.');
    }
    updates.outcome = outcome;
  }

  const tradeDate = parseOptionalDate(body.tradeDate, 'tradeDate');
  if (tradeDate !== undefined && tradeDate !== null) updates.tradeDate = tradeDate;

  const rMultiple = parseOptionalNumber(body.rMultiple, 'rMultiple');
  if (rMultiple !== undefined) updates.rMultiple = rMultiple;

  const simulatedPnl = parseOptionalNumber(body.simulatedPnl, 'simulatedPnl');
  if (simulatedPnl !== undefined) updates.simulatedPnl = simulatedPnl;

  if (updates.outcome) {
    const normalized = normalizeTradeSign(updates.outcome, updates.rMultiple, updates.simulatedPnl);
    if (normalized.rMultiple !== undefined) updates.rMultiple = normalized.rMultiple;
    if (normalized.simulatedPnl !== undefined) updates.simulatedPnl = normalized.simulatedPnl;
  }

  const strategyId = parseOptionalUuid(body.strategyId, 'strategyId');
  if (strategyId !== undefined) updates.strategyId = strategyId;

  const tradingSession = parseTradingSession(body.tradingSession);
  if (tradingSession !== undefined) updates.tradingSession = tradingSession;

  const tradeGrade = parseTradeGrade(body.tradeGrade);
  if (tradeGrade !== undefined) updates.tradeGrade = tradeGrade;

  const entryConfidence = parseOptionalNumber(body.entryConfidence, 'entryConfidence', {
    min: 0,
    max: 100,
  });
  if (entryConfidence !== undefined) {
    updates.entryConfidence = entryConfidence === null ? null : Math.round(entryConfidence);
  }

  const emotions = parseEmotions(body.emotions);
  if (emotions !== undefined) updates.emotions = emotions;

  if (body.followedRules !== undefined) {
    updates.followedRules = Boolean(body.followedRules);
  }

  const notes = parseOptionalText(body.notes, 'notes', 4000);
  if (notes !== undefined) updates.notes = notes;

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid backtest trade field must be provided.');
  }

  return updates;
}
