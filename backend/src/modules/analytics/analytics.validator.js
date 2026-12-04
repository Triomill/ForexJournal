import { AppError } from '../../utils/AppError.js';
import { assertValidUuid, parseOptionalDate } from '../../utils/validators.js';

const POSITIONS = new Set(['BUY', 'SELL']);
const OUTCOMES = new Set(['WIN', 'LOSS', 'BREAK_EVEN', 'MISSED', 'PENDING']);
const ACCOUNT_CATEGORIES = new Set(['ALL', 'REAL', 'FUNDED', 'EVAL']);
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
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

export function validateAnalyticsFilters(query = {}) {
  const filters = {};

  if (query.accountId) {
    filters.accountIds = [assertValidUuid(query.accountId, 'accountId')];
  } else if (query.accountIds) {
    const rawList = String(query.accountIds)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (rawList.length > 0) {
      filters.accountIds = [...new Set(rawList.map((id) => assertValidUuid(id, 'accountIds')))];
    }
  }

  if (query.category) {
    const cat = String(query.category).trim().toUpperCase();
    if (!ACCOUNT_CATEGORIES.has(cat)) {
      throw validationError('category must be ALL, REAL, FUNDED, or EVAL.');
    }
    if (cat !== 'ALL') filters.category = cat;
  }

  const startDate = query.startDate ?? query.dateFrom;
  const endDate = query.endDate ?? query.dateTo;
  if (startDate) filters.startDate = parseOptionalDate(startDate, 'startDate');
  if (endDate) filters.endDate = parseOptionalDate(endDate, 'endDate');
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw validationError('startDate cannot be later than endDate.');
  }

  if (query.pair) {
    filters.pair = String(query.pair).trim().toUpperCase();
  }
  if (query.strategyId) {
    filters.strategyId = assertValidUuid(query.strategyId, 'strategyId');
  }
  if (query.position) {
    const position = String(query.position).trim().toUpperCase();
    if (!POSITIONS.has(position)) throw validationError('Invalid position filter.');
    filters.position = position;
  }
  if (query.outcome) {
    const outcome = String(query.outcome).trim().toUpperCase();
    if (!OUTCOMES.has(outcome)) throw validationError('Invalid outcome filter.');
    filters.outcome = outcome;
  }
  if (query.tradingSession) {
    const session = String(query.tradingSession).trim().toUpperCase();
    if (!TRADING_SESSIONS.has(session)) throw validationError('Invalid tradingSession filter.');
    filters.tradingSession = session;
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

  if (query.reportingCurrency) {
    const rc = String(query.reportingCurrency).trim().toUpperCase();
    if (!CURRENCY_REGEX.test(rc)) {
      throw validationError('reportingCurrency must be a 3-letter ISO currency code.');
    }
    filters.reportingCurrency = rc;
  }

  if (query.year !== undefined || (query.month !== undefined && /^\d{1,2}$/.test(String(query.month).trim()))) {
    const now = new Date();
    const yearNum = query.year !== undefined ? Number(query.year) : now.getUTCFullYear();
    const monthNum = query.month !== undefined ? Number(query.month) : now.getUTCMonth() + 1;
    if (!Number.isInteger(yearNum) || yearNum < 1970 || yearNum > 2100) {
      throw validationError('year must be a valid 4-digit year.');
    }
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      throw validationError('month must be between 1 and 12 (or YYYY-MM).');
    }
    filters.month = `${yearNum}-${String(monthNum).padStart(2, '0')}`;
  } else if (query.month !== undefined && query.month !== '') {
    const month = String(query.month).trim();
    if (!MONTH_REGEX.test(month)) {
      throw validationError('month must be formatted as YYYY-MM (or provide year & month 1..12).');
    }
    filters.month = month;
  } else {
    filters.month = new Date().toISOString().slice(0, 7);
  }

  return filters;
}
