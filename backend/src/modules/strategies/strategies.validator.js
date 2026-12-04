import { AppError } from '../../utils/AppError.js';

const STRATEGY_STATUSES = new Set(['ACTIVE', 'ARCHIVED']);
const VALID_SESSIONS = new Set([
  'NY_AM',
  'NY_PM',
  'LONDON',
  'ASIA',
  'NO_SESSION',
  'ASIAN',
  'NEW_YORK',
  'OVERLAP',
]);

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

function parseApplicablePairs(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw validationError('applicablePairs must be an array of currency pair strings.');
  }
  return [
    ...new Set(
      value.map((item) => {
        if (typeof item !== 'string' || item.trim().length === 0 || item.trim().length > 20) {
          throw validationError('Each applicable pair must be a non-empty string up to 20 characters.');
        }
        return item.trim().toUpperCase();
      })
    ),
  ];
}

function parseApplicableSessions(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw validationError('applicableSessions must be an array of trading sessions.');
  }
  return [
    ...new Set(
      value.map((item) => {
        if (typeof item !== 'string') {
          throw validationError('Each trading session must be a string.');
        }
        const session = item.trim().toUpperCase();
        if (!VALID_SESSIONS.has(session)) {
          throw validationError(
            'Sessions must be NY_AM, NY_PM, LONDON, ASIA, NO_SESSION, ASIAN, NEW_YORK, or OVERLAP.'
          );
        }
        return session;
      })
    ),
  ];
}

export function validateCreateStrategyInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (typeof body.name !== 'string' || body.name.trim().length === 0 || body.name.trim().length > 120) {
    throw validationError('Strategy name is required (1 to 120 characters).');
  }

  let status = 'ACTIVE';
  if (body.status !== undefined && body.status !== null && body.status !== '') {
    if (typeof body.status !== 'string') {
      throw validationError('Invalid strategy status.');
    }
    status = body.status.trim().toUpperCase();
    if (!STRATEGY_STATUSES.has(status)) {
      throw validationError('status must be ACTIVE or ARCHIVED.');
    }
  }

  return {
    name: body.name.trim(),
    description: parseOptionalText(body.description, 'description') ?? null,
    tradingRules: parseOptionalText(body.tradingRules, 'tradingRules') ?? null,
    entryConditions: parseOptionalText(body.entryConditions, 'entryConditions') ?? null,
    exitConditions: parseOptionalText(body.exitConditions, 'exitConditions') ?? null,
    riskManagementRules: parseOptionalText(body.riskManagementRules, 'riskManagementRules') ?? null,
    applicablePairs: parseApplicablePairs(body.applicablePairs) ?? [],
    applicableSessions: parseApplicableSessions(body.applicableSessions) ?? [],
    status,
  };
}

export function validateUpdateStrategyInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0 || body.name.trim().length > 120) {
      throw validationError('Strategy name must be between 1 and 120 characters.');
    }
    updates.name = body.name.trim();
  }

  const description = parseOptionalText(body.description, 'description');
  if (description !== undefined) updates.description = description;

  const tradingRules = parseOptionalText(body.tradingRules, 'tradingRules');
  if (tradingRules !== undefined) updates.tradingRules = tradingRules;

  const entryConditions = parseOptionalText(body.entryConditions, 'entryConditions');
  if (entryConditions !== undefined) updates.entryConditions = entryConditions;

  const exitConditions = parseOptionalText(body.exitConditions, 'exitConditions');
  if (exitConditions !== undefined) updates.exitConditions = exitConditions;

  const riskManagementRules = parseOptionalText(body.riskManagementRules, 'riskManagementRules');
  if (riskManagementRules !== undefined) updates.riskManagementRules = riskManagementRules;

  const applicablePairs = parseApplicablePairs(body.applicablePairs);
  if (applicablePairs !== undefined) updates.applicablePairs = applicablePairs;

  const applicableSessions = parseApplicableSessions(body.applicableSessions);
  if (applicableSessions !== undefined) updates.applicableSessions = applicableSessions;

  if (body.status !== undefined) {
    if (typeof body.status !== 'string') {
      throw validationError('Invalid strategy status.');
    }
    const status = body.status.trim().toUpperCase();
    if (!STRATEGY_STATUSES.has(status)) {
      throw validationError('status must be ACTIVE or ARCHIVED.');
    }
    updates.status = status;
  }

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid strategy field must be provided.');
  }

  return updates;
}

export function validateStrategyFilters(query = {}) {
  const filters = {};

  if (query.status !== undefined && query.status !== '') {
    const status = String(query.status).trim().toUpperCase();
    if (!STRATEGY_STATUSES.has(status)) {
      throw validationError('Invalid status filter.');
    }
    filters.status = status;
  }

  if (query.includeDeleted !== undefined && query.includeDeleted !== '') {
    if (query.includeDeleted === 'true' || query.includeDeleted === true) {
      filters.includeDeleted = true;
    } else if (query.includeDeleted === 'false' || query.includeDeleted === false) {
      filters.includeDeleted = false;
    } else {
      throw validationError('includeDeleted filter must be true or false.');
    }
  }

  return filters;
}
