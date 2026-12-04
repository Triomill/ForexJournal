import { AppError } from '../../utils/AppError.js';
import { fromScaledBigInt, normalizeDecimalInput, toScaledBigInt } from '../../utils/money.js';
import { assertValidUuid, parseOptionalDate } from '../../utils/validators.js';

const POSITIONS = new Set(['BUY', 'SELL']);
const TRADE_STATUSES = new Set(['OPEN', 'CLOSED']);
const TRADE_OUTCOMES = new Set(['WIN', 'LOSS', 'BREAK_EVEN', 'MISSED', 'PENDING']);
const TRADING_SESSIONS = new Set([
  'ASIAN',
  'LONDON',
  'NEW_YORK',
  'OVERLAP',
  'NY_AM',
  'NY_PM',
  'ASIA',
  'NO_SESSION',
]);
const TRADE_GRADES = new Set(['F', 'D', 'C', 'B', 'A', 'S']);
const TRADE_SOURCES = new Set(['MANUAL', 'IMPORT']);
const SCREENSHOT_CATEGORIES = new Set([
  'BEFORE_ENTRY',
  'ENTRY',
  'DURING_TRADE',
  'EXIT',
  'POST_TRADE_ANALYSIS',
]);
const SORT_FIELDS = new Set(['tradeDate', 'netResult', 'pair', 'createdAt']);

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

function parseOptionalIsoTimestamp(value, fieldName) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError(`${fieldName} must be an ISO-8601 timestamp string.`);
  }
  const date = new Date(value.trim());
  if (Number.isNaN(date.getTime())) {
    throw validationError(`${fieldName} is not a valid timestamp.`);
  }
  return date.toISOString();
}

function parseDecimalField(value, fieldName, options) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  try {
    return normalizeDecimalInput(value, options);
  } catch (err) {
    throw validationError(`${fieldName}: ${err.message}`);
  }
}

function parseStringOrArray(value, fieldName) {
  if (value === undefined || value === null || value === '') return undefined;
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => {
    if (typeof item !== 'string' || item.trim().length === 0 || item.trim().length > 80) {
      throw validationError(`Each item in ${fieldName} must be a non-empty string up to 80 characters.`);
    }
    return item.trim();
  });
}

export function validatePsychologyInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('psychology must be a JSON object.');
  }

  let entryConfidence = null;
  if (body.entryConfidence !== undefined && body.entryConfidence !== null && body.entryConfidence !== '') {
    const num = Number(body.entryConfidence);
    if (!Number.isInteger(num) || num < 0 || num > 100) {
      throw validationError('entryConfidence must be an integer between 0 and 100.');
    }
    entryConfidence = num;
  }

  let planCompliance = null;
  if (body.planCompliance !== undefined && body.planCompliance !== null) {
    if (typeof body.planCompliance !== 'boolean') {
      throw validationError('planCompliance must be a boolean or null.');
    }
    planCompliance = body.planCompliance;
  }

  const parseText = (val, name) => {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val !== 'string') throw validationError(`${name} must be a string.`);
    return val.trim();
  };

  const rawBefore = body.emotionsBefore ?? body.preTradeEmotion ?? body.emotions;
  const emotionsBefore = parseStringOrArray(rawBefore, 'emotionsBefore') ?? [];
  const emotionsDuring =
    parseStringOrArray(body.emotionsDuring ?? body.duringTradeEmotion, 'emotionsDuring') ?? [];
  const emotionsAfter =
    parseStringOrArray(body.emotionsAfter ?? body.postTradeEmotion, 'emotionsAfter') ?? [];

  return {
    emotionsBefore,
    emotionsDuring,
    emotionsAfter,
    entryConfidence,
    mistakes: parseStringOrArray(body.mistakes, 'mistakes') ?? [],
    planCompliance,
    lessonsLearned: parseText(body.lessonsLearned, 'lessonsLearned'),
    notes: parseText(body.notes, 'notes'),
  };
}

function normalizeAccountIds(body) {
  if (Array.isArray(body.accountIds) && body.accountIds.length > 0) {
    const ids = body.accountIds.map((id) => assertValidUuid(id, 'accountIds'));
    return [...new Set(ids)];
  }
  if (body.accountId !== undefined && body.accountId !== null && body.accountId !== '') {
    return [assertValidUuid(body.accountId, 'accountId')];
  }
  throw validationError('At least one accountId is required.');
}

function normalizeOutcomeAndNetResult({ explicitOutcome, status, rawNetResult }) {
  let netResult =
    parseDecimalField(rawNetResult, 'netResult', {
      allowNegative: true,
      allowZero: true,
      maxDecimals: 4,
    }) ?? null;

  let outcome = null;
  if (explicitOutcome !== undefined && explicitOutcome !== null && explicitOutcome !== '') {
    if (typeof explicitOutcome !== 'string') {
      throw validationError('Invalid outcome.');
    }
    outcome = explicitOutcome.trim().toUpperCase();
    if (!TRADE_OUTCOMES.has(outcome)) {
      throw validationError('outcome must be WIN, LOSS, BREAK_EVEN, MISSED, or PENDING.');
    }
  }

  if (outcome === 'MISSED') {
    return {
      status: 'CLOSED',
      outcome: 'MISSED',
      netResult: '0',
    };
  }

  if (status === 'OPEN' || outcome === 'PENDING') {
    return {
      status: 'OPEN',
      outcome: 'PENDING',
      netResult,
    };
  }

  if (outcome === 'BREAK_EVEN') {
    return {
      status: 'CLOSED',
      outcome: 'BREAK_EVEN',
      netResult: netResult ?? '0',
    };
  }

  if (outcome === 'WIN') {
    if (netResult === null) {
      throw validationError('Amount is required for a Win trade.');
    }
    const scaled = toScaledBigInt(netResult);
    if (scaled === 0n) {
      throw validationError('Win amount must be greater than 0.');
    }
    const positive = scaled < 0n ? -scaled : scaled;
    return {
      status: 'CLOSED',
      outcome: 'WIN',
      netResult: fromScaledBigInt(positive, 2),
    };
  }

  if (outcome === 'LOSS') {
    if (netResult === null) {
      throw validationError('Amount is required for a Loss trade.');
    }
    const scaled = toScaledBigInt(netResult);
    if (scaled === 0n) {
      throw validationError('Loss amount must be greater than 0.');
    }
    const negative = scaled > 0n ? -scaled : scaled;
    return {
      status: 'CLOSED',
      outcome: 'LOSS',
      netResult: fromScaledBigInt(negative, 2),
    };
  }

  if (status === 'CLOSED' && netResult === null) {
    throw validationError('netResult is required when recording a CLOSED trade.');
  }

  return {
    status,
    outcome: null,
    netResult,
  };
}

export function validateCreateTradeInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const accountIds = normalizeAccountIds(body);
  const accountId = accountIds[0];
  const tradeDate = parseOptionalDate(body.tradeDate, 'tradeDate');
  if (!tradeDate) {
    throw validationError('tradeDate is required (YYYY-MM-DD).');
  }

  const rawPair = body.pair !== undefined ? body.pair : body.currencyPair;
  if (typeof rawPair !== 'string' || rawPair.trim().length === 0 || rawPair.trim().length > 20) {
    throw validationError('pair is required (1 to 20 characters, e.g., EUR/USD).');
  }
  const pair = rawPair.trim().toUpperCase();

  if (typeof body.position !== 'string') {
    throw validationError('position is required (BUY or SELL).');
  }
  const position = body.position.trim().toUpperCase();
  if (!POSITIONS.has(position)) {
    throw validationError('position must be BUY or SELL.');
  }

  const rawStatus = body.tradeStatus !== undefined ? body.tradeStatus : body.status;
  let requestedStatus = 'CLOSED';
  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    if (typeof rawStatus !== 'string') {
      throw validationError('Invalid trade status.');
    }
    requestedStatus = rawStatus.trim().toUpperCase();
    if (!TRADE_STATUSES.has(requestedStatus)) {
      throw validationError('tradeStatus must be OPEN or CLOSED.');
    }
  }

  const { status, outcome, netResult } = normalizeOutcomeAndNetResult({
    explicitOutcome: body.outcome,
    status: requestedStatus,
    rawNetResult: body.netResult,
  });

  let strategyId = null;
  if (body.strategyId !== undefined && body.strategyId !== null && body.strategyId !== '') {
    strategyId = assertValidUuid(body.strategyId, 'strategyId');
  }

  let source = 'MANUAL';
  if (body.source !== undefined && body.source !== null && body.source !== '') {
    if (typeof body.source !== 'string') throw validationError('Invalid source.');
    source = body.source.trim().toUpperCase();
    if (!TRADE_SOURCES.has(source)) {
      throw validationError('source must be MANUAL or IMPORT.');
    }
  }

  let externalTransactionId = null;
  if (body.externalTransactionId !== undefined && body.externalTransactionId !== null && body.externalTransactionId !== '') {
    if (typeof body.externalTransactionId !== 'string' || body.externalTransactionId.trim().length > 120) {
      throw validationError('externalTransactionId must be up to 120 characters.');
    }
    externalTransactionId = body.externalTransactionId.trim();
  }

  let tradingSession = null;
  if (body.tradingSession !== undefined && body.tradingSession !== null && body.tradingSession !== '') {
    if (typeof body.tradingSession !== 'string') throw validationError('Invalid tradingSession.');
    tradingSession = body.tradingSession.trim().toUpperCase();
    if (!TRADING_SESSIONS.has(tradingSession)) {
      throw validationError('Invalid tradingSession value.');
    }
  }

  let tradeGrade = null;
  if (body.tradeGrade !== undefined && body.tradeGrade !== null && body.tradeGrade !== '') {
    if (typeof body.tradeGrade !== 'string' || body.tradeGrade.trim().length > 10) {
      throw validationError('tradeGrade must be up to 10 characters.');
    }
    tradeGrade = body.tradeGrade.trim().toUpperCase();
    if (tradeGrade.length === 1 && !TRADE_GRADES.has(tradeGrade)) {
      throw validationError('tradeGrade must be F, D, C, B, A, or S.');
    }
  }

  let notes = null;
  if (body.notes !== undefined && body.notes !== null && body.notes !== '') {
    if (typeof body.notes !== 'string') throw validationError('notes must be a string.');
    notes = body.notes.trim();
  }

  let psychology =
    body.psychology !== undefined ? validatePsychologyInput(body.psychology) : undefined;

  if (body.entryConfidence !== undefined && body.entryConfidence !== null && body.entryConfidence !== '') {
    const conf = Number(body.entryConfidence);
    if (!Number.isInteger(conf) || conf < 0 || conf > 100) {
      throw validationError('entryConfidence must be an integer between 0 and 100.');
    }
    if (!psychology) {
      psychology = validatePsychologyInput({ entryConfidence: conf });
    } else if (psychology.entryConfidence === null) {
      psychology.entryConfidence = conf;
    }
  }

  const rMultiple =
    parseDecimalField(body.rMultiple ?? body.rr, 'rMultiple', {
      allowNegative: true,
      allowZero: true,
      maxDecimals: 4,
    }) ?? null;

  // All optional technical fields stay NULL when omitted (BR-005 & BR-006)
  return {
    accountId,
    accountIds,
    strategyId,
    source,
    externalTransactionId,
    tradeDate,
    openedAt: parseOptionalIsoTimestamp(body.openedAt, 'openedAt') ?? null,
    closedAt: parseOptionalIsoTimestamp(body.closedAt, 'closedAt') ?? null,
    pair,
    position,
    status,
    outcome,
    netResult,
    rMultiple,
    entryPrice: parseDecimalField(body.entryPrice, 'entryPrice', { allowNegative: false, allowZero: false, maxDecimals: 6 }) ?? null,
    exitPrice: parseDecimalField(body.exitPrice, 'exitPrice', { allowNegative: false, allowZero: false, maxDecimals: 6 }) ?? null,
    lotSize: parseDecimalField(body.lotSize, 'lotSize', { allowNegative: false, allowZero: false, maxDecimals: 4 }) ?? null,
    stopLoss: parseDecimalField(body.stopLoss, 'stopLoss', { allowNegative: false, allowZero: false, maxDecimals: 6 }) ?? null,
    takeProfit: parseDecimalField(body.takeProfit, 'takeProfit', { allowNegative: false, allowZero: false, maxDecimals: 6 }) ?? null,
    commission: parseDecimalField(body.commission, 'commission', { allowNegative: true, allowZero: true, maxDecimals: 4 }) ?? null,
    swap: parseDecimalField(body.swap, 'swap', { allowNegative: true, allowZero: true, maxDecimals: 4 }) ?? null,
    tradingSession,
    tradeGrade,
    notes,
    psychology,
  };
}

export function validateUpdateTradeInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  if (body.accountId !== undefined) {
    updates.accountId = assertValidUuid(body.accountId, 'accountId');
  }

  if (body.strategyId !== undefined) {
    updates.strategyId =
      body.strategyId === null || body.strategyId === ''
        ? null
        : assertValidUuid(body.strategyId, 'strategyId');
  }

  if (body.tradeDate !== undefined) {
    const tradeDate = parseOptionalDate(body.tradeDate, 'tradeDate');
    if (!tradeDate) throw validationError('tradeDate cannot be null.');
    updates.tradeDate = tradeDate;
  }

  const openedAt = parseOptionalIsoTimestamp(body.openedAt, 'openedAt');
  if (openedAt !== undefined) updates.openedAt = openedAt;

  const closedAt = parseOptionalIsoTimestamp(body.closedAt, 'closedAt');
  if (closedAt !== undefined) updates.closedAt = closedAt;

  const rawPair = body.pair !== undefined ? body.pair : body.currencyPair;
  if (rawPair !== undefined) {
    if (typeof rawPair !== 'string' || rawPair.trim().length === 0 || rawPair.trim().length > 20) {
      throw validationError('pair must be between 1 and 20 characters.');
    }
    updates.pair = rawPair.trim().toUpperCase();
  }

  if (body.position !== undefined) {
    if (typeof body.position !== 'string') throw validationError('Invalid position.');
    const position = body.position.trim().toUpperCase();
    if (!POSITIONS.has(position)) throw validationError('position must be BUY or SELL.');
    updates.position = position;
  }

  const rawStatus = body.tradeStatus !== undefined ? body.tradeStatus : body.status;
  if (rawStatus !== undefined) {
    if (typeof rawStatus !== 'string') throw validationError('Invalid tradeStatus.');
    const status = rawStatus.trim().toUpperCase();
    if (!TRADE_STATUSES.has(status)) throw validationError('tradeStatus must be OPEN or CLOSED.');
    updates.status = status;
  }

  if (body.netResult !== undefined) {
    updates.netResult = parseDecimalField(body.netResult, 'netResult', {
      allowNegative: true,
      allowZero: true,
      maxDecimals: 4,
    });
  }

  if (body.outcome !== undefined && body.outcome !== null && body.outcome !== '') {
    if (typeof body.outcome !== 'string') throw validationError('Invalid outcome.');
    const outcome = body.outcome.trim().toUpperCase();
    if (!TRADE_OUTCOMES.has(outcome)) {
      throw validationError('outcome must be WIN, LOSS, BREAK_EVEN, MISSED, or PENDING.');
    }
    updates.outcome = outcome;
  }

  const rMultiple = parseDecimalField(body.rMultiple ?? body.rr, 'rMultiple', {
    allowNegative: true,
    allowZero: true,
    maxDecimals: 4,
  });
  if (rMultiple !== undefined) updates.rMultiple = rMultiple;

  const entryPrice = parseDecimalField(body.entryPrice, 'entryPrice', { allowNegative: false, allowZero: false, maxDecimals: 6 });
  if (entryPrice !== undefined) updates.entryPrice = entryPrice;

  const exitPrice = parseDecimalField(body.exitPrice, 'exitPrice', { allowNegative: false, allowZero: false, maxDecimals: 6 });
  if (exitPrice !== undefined) updates.exitPrice = exitPrice;

  const lotSize = parseDecimalField(body.lotSize, 'lotSize', { allowNegative: false, allowZero: false, maxDecimals: 4 });
  if (lotSize !== undefined) updates.lotSize = lotSize;

  const stopLoss = parseDecimalField(body.stopLoss, 'stopLoss', { allowNegative: false, allowZero: false, maxDecimals: 6 });
  if (stopLoss !== undefined) updates.stopLoss = stopLoss;

  const takeProfit = parseDecimalField(body.takeProfit, 'takeProfit', { allowNegative: false, allowZero: false, maxDecimals: 6 });
  if (takeProfit !== undefined) updates.takeProfit = takeProfit;

  const commission = parseDecimalField(body.commission, 'commission', { allowNegative: true, allowZero: true, maxDecimals: 4 });
  if (commission !== undefined) updates.commission = commission;

  const swap = parseDecimalField(body.swap, 'swap', { allowNegative: true, allowZero: true, maxDecimals: 4 });
  if (swap !== undefined) updates.swap = swap;

  if (body.tradingSession !== undefined) {
    if (body.tradingSession === null || body.tradingSession === '') {
      updates.tradingSession = null;
    } else if (typeof body.tradingSession !== 'string') {
      throw validationError('Invalid tradingSession.');
    } else {
      const session = body.tradingSession.trim().toUpperCase();
      if (!TRADING_SESSIONS.has(session)) {
        throw validationError('Invalid tradingSession value.');
      }
      updates.tradingSession = session;
    }
  }

  if (body.tradeGrade !== undefined) {
    if (body.tradeGrade === null || body.tradeGrade === '') {
      updates.tradeGrade = null;
    } else if (typeof body.tradeGrade !== 'string' || body.tradeGrade.trim().length > 10) {
      throw validationError('tradeGrade must be up to 10 characters.');
    } else {
      updates.tradeGrade = body.tradeGrade.trim().toUpperCase();
    }
  }

  if (body.notes !== undefined) {
    if (body.notes === null || body.notes === '') {
      updates.notes = null;
    } else if (typeof body.notes !== 'string') {
      throw validationError('notes must be a string.');
    } else {
      updates.notes = body.notes.trim();
    }
  }

  if (body.psychology !== undefined) {
    updates.psychology = validatePsychologyInput(body.psychology);
  }

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid trade field must be provided.');
  }

  return updates;
}

export function validateTradeListFilters(query = {}) {
  const filters = {};

  if (query.accountId) {
    filters.accountId = assertValidUuid(query.accountId, 'accountId');
  }
  if (query.strategyId) {
    filters.strategyId = assertValidUuid(query.strategyId, 'strategyId');
  }
  const rawDateFrom = query.startDate ?? query.dateFrom;
  const rawDateTo = query.endDate ?? query.dateTo;
  if (rawDateFrom) {
    filters.dateFrom = parseOptionalDate(rawDateFrom, 'startDate');
  }
  if (rawDateTo) {
    filters.dateTo = parseOptionalDate(rawDateTo, 'endDate');
  }
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    throw validationError('startDate cannot be later than endDate.');
  }

  if (query.pair) {
    filters.pair = String(query.pair).trim().toUpperCase();
  }
  if (query.position) {
    const position = String(query.position).trim().toUpperCase();
    if (!POSITIONS.has(position)) throw validationError('Invalid position filter.');
    filters.position = position;
  }
  const rawStatusFilter = query.tradeStatus ?? query.status;
  if (rawStatusFilter) {
    const status = String(rawStatusFilter).trim().toUpperCase();
    if (!TRADE_STATUSES.has(status)) throw validationError('Invalid tradeStatus filter.');
    filters.status = status;
  }
  if (query.outcome) {
    const outcome = String(query.outcome).trim().toUpperCase();
    if (!TRADE_OUTCOMES.has(outcome)) throw validationError('Invalid outcome filter.');
    filters.outcome = outcome;
  }
  if (query.tradingSession) {
    const session = String(query.tradingSession).trim().toUpperCase();
    if (!TRADING_SESSIONS.has(session)) throw validationError('Invalid tradingSession filter.');
    filters.tradingSession = session;
  }
  if (query.tradeGrade) {
    filters.tradeGrade = String(query.tradeGrade).trim().toUpperCase();
  }
  if (query.planCompliance !== undefined && query.planCompliance !== '') {
    if (query.planCompliance === 'true' || query.planCompliance === true) {
      filters.planCompliance = true;
    } else if (query.planCompliance === 'false' || query.planCompliance === false) {
      filters.planCompliance = false;
    } else {
      throw validationError('planCompliance filter must be true or false.');
    }
  }
  if (query.emotion) {
    filters.emotion = String(query.emotion).trim();
  }
  if (query.search) {
    filters.search = String(query.search).trim();
  }

  const sortBy = query.sortBy ? String(query.sortBy).trim() : 'tradeDate';
  if (!SORT_FIELDS.has(sortBy)) {
    throw validationError('sortBy must be tradeDate, netResult, pair, or createdAt.');
  }
  filters.sortBy = sortBy;

  const sortOrder = query.sortOrder ? String(query.sortOrder).trim().toLowerCase() : 'desc';
  if (sortOrder !== 'asc' && sortOrder !== 'desc') {
    throw validationError('sortOrder must be asc or desc.');
  }
  filters.sortOrder = sortOrder;

  const page = query.page !== undefined ? Number(query.page) : 1;
  const limit = query.limit !== undefined ? Number(query.limit) : 25;
  if (!Number.isInteger(page) || page < 1) {
    throw validationError('page must be a positive integer.');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw validationError('limit must be an integer between 1 and 1000.');
  }

  filters.page = page;
  filters.limit = limit;

  return filters;
}

export function validateScreenshotMetadataInput(body = {}) {
  let category = 'ENTRY';
  if (body.category !== undefined && body.category !== null && body.category !== '') {
    if (typeof body.category !== 'string') {
      throw validationError('Invalid screenshot category.');
    }
    category = body.category.trim().toUpperCase();
    if (!SCREENSHOT_CATEGORIES.has(category)) {
      throw validationError(
        'category must be BEFORE_ENTRY, ENTRY, DURING_TRADE, EXIT, or POST_TRADE_ANALYSIS.'
      );
    }
  }

  let caption = null;
  if (body.caption !== undefined && body.caption !== null && body.caption !== '') {
    if (typeof body.caption !== 'string') {
      throw validationError('caption must be a string.');
    }
    caption = body.caption.trim();
  }

  return { category, caption };
}
