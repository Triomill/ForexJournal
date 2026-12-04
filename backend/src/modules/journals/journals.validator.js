import { AppError } from '../../utils/AppError.js';
import { assertValidUuid, parseOptionalDate } from '../../utils/validators.js';

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

function parseOptionalText(value, fieldName) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw validationError(`${fieldName} must be a string.`);
  }
  return value.trim();
}

function parseStringArray(value, fieldName) {
  if (value === undefined || value === null || value === '') return undefined;
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => {
    if (typeof item !== 'string' || item.trim().length === 0 || item.trim().length > 100) {
      throw validationError(`Each item in ${fieldName} must be a non-empty string up to 100 characters.`);
    }
    return item.trim();
  });
}

function normalizeJournalAccountIds(body) {
  if (Array.isArray(body.accountIds) && body.accountIds.length > 0) {
    const ids = body.accountIds.map((id) => assertValidUuid(id, 'accountIds'));
    return [...new Set(ids)];
  }
  return [assertValidUuid(body.accountId, 'accountId')];
}

export function validateCreateJournalInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const accountIds = normalizeJournalAccountIds(body);
  const accountId = accountIds[0];
  const rawDate = body.journalDate ?? body.date;
  const journalDate = parseOptionalDate(rawDate, 'journalDate');
  if (!journalDate) {
    throw validationError('journalDate is required (YYYY-MM-DD).');
  }

  let isNoTradeDay = false;
  if (body.isNoTradeDay !== undefined) {
    if (typeof body.isNoTradeDay !== 'boolean') {
      throw validationError('isNoTradeDay must be a boolean.');
    }
    isNoTradeDay = body.isNoTradeDay;
  }

  const rawGoals = body.tradingGoals !== undefined ? body.tradingGoals : body.goals;
  const sitOutAssessment = parseOptionalText(body.sitOutAssessment, 'sitOutAssessment') ?? null;
  if (sitOutAssessment && sitOutAssessment.length > 120) {
    throw validationError('sitOutAssessment must be up to 120 characters.');
  }

  return {
    accountId,
    accountIds,
    journalDate,
    isNoTradeDay,
    sitOutAssessment,
    noTradeReasons: parseStringArray(body.noTradeReasons, 'noTradeReasons') ?? [],
    goals: parseOptionalText(rawGoals, 'tradingGoals') ?? null,
    marketObservations: parseOptionalText(body.marketObservations, 'marketObservations') ?? null,
    emotions: parseStringArray(body.emotions, 'emotions') ?? [],
    performanceReflection: parseOptionalText(body.performanceReflection, 'performanceReflection') ?? null,
    mistakes: parseStringArray(body.mistakes, 'mistakes') ?? [],
    lessons: parseOptionalText(body.lessons, 'lessons') ?? null,
    notes: parseOptionalText(body.notes, 'notes') ?? null,
  };
}

export function validateUpdateJournalInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  const rawDate = body.journalDate ?? body.date;
  if (rawDate !== undefined) {
    const journalDate = parseOptionalDate(rawDate, 'journalDate');
    if (!journalDate) throw validationError('journalDate cannot be null.');
    updates.journalDate = journalDate;
  }

  if (body.isNoTradeDay !== undefined) {
    if (typeof body.isNoTradeDay !== 'boolean') {
      throw validationError('isNoTradeDay must be a boolean.');
    }
    updates.isNoTradeDay = body.isNoTradeDay;
  }

  const rawGoals = body.tradingGoals !== undefined ? body.tradingGoals : body.goals;
  const goals = parseOptionalText(rawGoals, 'tradingGoals');
  if (goals !== undefined) updates.goals = goals;

  const sitOutAssessment = parseOptionalText(body.sitOutAssessment, 'sitOutAssessment');
  if (sitOutAssessment !== undefined) {
    if (sitOutAssessment && sitOutAssessment.length > 120) {
      throw validationError('sitOutAssessment must be up to 120 characters.');
    }
    updates.sitOutAssessment = sitOutAssessment;
  }

  const noTradeReasons = parseStringArray(body.noTradeReasons, 'noTradeReasons');
  if (noTradeReasons !== undefined) updates.noTradeReasons = noTradeReasons;

  const marketObservations = parseOptionalText(body.marketObservations, 'marketObservations');
  if (marketObservations !== undefined) updates.marketObservations = marketObservations;

  const emotions = parseStringArray(body.emotions, 'emotions');
  if (emotions !== undefined) updates.emotions = emotions;

  const performanceReflection = parseOptionalText(body.performanceReflection, 'performanceReflection');
  if (performanceReflection !== undefined) updates.performanceReflection = performanceReflection;

  const mistakes = parseStringArray(body.mistakes, 'mistakes');
  if (mistakes !== undefined) updates.mistakes = mistakes;

  const lessons = parseOptionalText(body.lessons, 'lessons');
  if (lessons !== undefined) updates.lessons = lessons;

  const notes = parseOptionalText(body.notes, 'notes');
  if (notes !== undefined) updates.notes = notes;

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid journal field must be provided.');
  }

  return updates;
}

export function validateJournalFilters(query = {}) {
  const filters = {};

  if (query.accountId) {
    filters.accountId = assertValidUuid(query.accountId, 'accountId');
  }

  const startDate = query.startDate ?? query.dateFrom;
  const endDate = query.endDate ?? query.dateTo;
  if (startDate) filters.startDate = parseOptionalDate(startDate, 'startDate');
  if (endDate) filters.endDate = parseOptionalDate(endDate, 'endDate');
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    throw validationError('startDate cannot be later than endDate.');
  }

  if (query.isNoTradeDay !== undefined && query.isNoTradeDay !== '') {
    if (query.isNoTradeDay === 'true' || query.isNoTradeDay === true) {
      filters.isNoTradeDay = true;
    } else if (query.isNoTradeDay === 'false' || query.isNoTradeDay === false) {
      filters.isNoTradeDay = false;
    } else {
      throw validationError('isNoTradeDay filter must be true or false.');
    }
  }

  return filters;
}
