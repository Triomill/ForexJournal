import { AppError } from '../../utils/AppError.js';
import { normalizeDecimalInput, toScaledBigInt } from '../../utils/money.js';
import { parseOptionalDate } from '../../utils/validators.js';

const SCOPES = new Set(['ALL_PERSONAL', 'LIVE', 'DEMO']);
const FLOW_TYPES = new Set(['DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT']);

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

export function validateCommandCenterQuery(query = {}) {
  let scope = 'ALL_PERSONAL';
  if (query.scope !== undefined && query.scope !== null && query.scope !== '') {
    const raw = String(query.scope).trim().toUpperCase();
    if (!SCOPES.has(raw)) {
      throw validationError('scope must be ALL_PERSONAL, LIVE, or DEMO.');
    }
    scope = raw;
  }

  let includeArchived = false;
  if (query.includeArchived !== undefined && query.includeArchived !== '') {
    const raw = String(query.includeArchived).trim().toLowerCase();
    if (raw === 'true') includeArchived = true;
    else if (raw === 'false') includeArchived = false;
    else throw validationError('includeArchived must be true or false.');
  }

  return { scope, includeArchived };
}

export function validateCashflowInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const flowType = String(body.flowType || '').trim().toUpperCase();
  if (!FLOW_TYPES.has(flowType)) {
    throw validationError('flowType must be DEPOSIT, WITHDRAWAL, or ADJUSTMENT.');
  }

  if (body.amount === undefined || body.amount === null || body.amount === '') {
    throw validationError('amount is required.');
  }

  let amount;
  try {
    amount = normalizeDecimalInput(body.amount, {
      allowNegative: flowType === 'ADJUSTMENT',
      allowZero: false,
      maxDecimals: 4,
    });
  } catch (err) {
    throw validationError(`amount: ${err.message}`);
  }

  if (flowType !== 'ADJUSTMENT' && toScaledBigInt(amount) <= 0n) {
    throw validationError('amount must be greater than zero for DEPOSIT and WITHDRAWAL.');
  }

  const flowDate =
    parseOptionalDate(body.flowDate, 'flowDate') || new Date().toISOString().slice(0, 10);

  let method = null;
  if (body.method !== undefined && body.method !== null && body.method !== '') {
    if (typeof body.method !== 'string' || body.method.trim().length > 60) {
      throw validationError('method must be up to 60 characters.');
    }
    method = body.method.trim();
  }

  let notes = null;
  if (body.notes !== undefined && body.notes !== null && body.notes !== '') {
    if (typeof body.notes !== 'string' || body.notes.trim().length > 1000) {
      throw validationError('notes must be up to 1000 characters.');
    }
    notes = body.notes.trim();
  }

  return {
    flowType,
    amount,
    flowDate,
    method,
    notes,
  };
}

export function validateGoalInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  if (
    body.targetBalance === undefined ||
    body.targetBalance === null ||
    body.targetBalance === ''
  ) {
    return { targetBalance: null };
  }

  let targetBalance;
  try {
    targetBalance = normalizeDecimalInput(body.targetBalance, {
      allowNegative: false,
      allowZero: false,
      maxDecimals: 4,
    });
  } catch (err) {
    throw validationError(`targetBalance: ${err.message}`);
  }

  return { targetBalance };
}
