import { AppError } from './AppError.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/;

export function assertValidUuid(value, label = 'ID') {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new AppError(`Invalid ${label} format.`, {
      statusCode: 400,
      code: 'INVALID_ID',
    });
  }
  return value.trim().toLowerCase();
}

export function parseOptionalDate(value, fieldName = 'date') {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !DATE_YYYY_MM_DD.test(value.trim())) {
    throw new AppError(`${fieldName} must be formatted as YYYY-MM-DD.`, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new AppError(`${fieldName} is not a valid calendar date.`, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  return trimmed;
}
