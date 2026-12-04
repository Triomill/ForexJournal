import { AppError } from '../../utils/AppError.js';
import { normalizeDecimalInput } from '../../utils/money.js';
import { parseOptionalDate } from '../../utils/validators.js';

const ACCOUNT_TYPES = new Set(['LIVE', 'DEMO', 'PROP_CHALLENGE', 'PROP_FUNDED']);
const ACCOUNT_STATUSES = new Set(['ACTIVE', 'PASSED', 'FAILED', 'SUSPENDED', 'ARCHIVED']);
const EVALUATION_STAGES = new Set(['EVALUATION', 'VERIFICATION', 'PHASE_1', 'PHASE_2', 'FUNDED', 'PASSED', 'FAILED']);
const CURRENT_PHASES = new Set(['PHASE_1', 'PHASE_2', 'FUNDED']);
const DRAWDOWN_BASES = new Set(['BALANCE', 'EQUITY']);
const CONNECTION_METHODS = new Set(['MANUAL', 'MT5_AUTO']);
const MARKET_CATEGORIES = new Set(['CFD_FOREX', 'FUTURES', 'LIVE_BROKER']);
const DRAWDOWN_TYPES = new Set(['STATIC', 'EOD_TRAILING', 'INTRADAY_TRAILING']);
const CURRENCY_REGEX = /^[A-Z]{3}$/;

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

function parsePositiveDecimalOrNull(value, fieldName, maxDecimals = 4) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  try {
    return normalizeDecimalInput(value, {
      allowNegative: false,
      allowZero: false,
      maxDecimals,
    });
  } catch (err) {
    throw validationError(`${fieldName}: ${err.message}`);
  }
}

function parseNonNegativeDecimalOrNull(value, fieldName, maxDecimals = 4) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  try {
    return normalizeDecimalInput(value, {
      allowNegative: false,
      allowZero: true,
      maxDecimals,
    });
  } catch (err) {
    throw validationError(`${fieldName}: ${err.message}`);
  }
}

function parseOptionalBoundedString(value, fieldName, maxLength) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.trim().length > maxLength) {
    throw validationError(`${fieldName} must be up to ${maxLength} characters.`);
  }
  return value.trim();
}

function parsePositiveIntOrNull(value, fieldName, { allowZero = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const num = Number(value);
  if (!Number.isInteger(num) || (allowZero ? num < 0 : num <= 0)) {
    throw validationError(
      `${fieldName} must be ${allowZero ? 'a non-negative' : 'a positive'} integer.`
    );
  }
  return num;
}

export function validateCreateAccountInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const rawName = body.accountName !== undefined ? body.accountName : body.name;
  if (typeof rawName !== 'string' || rawName.trim().length === 0 || rawName.trim().length > 100) {
    throw validationError('accountName is required (1 to 100 characters).');
  }

  if (typeof body.accountType !== 'string') {
    throw validationError('accountType is required (LIVE, DEMO, PROP_CHALLENGE, PROP_FUNDED).');
  }
  const accountType = body.accountType.trim().toUpperCase();
  if (!ACCOUNT_TYPES.has(accountType)) {
    throw validationError('accountType must be LIVE, DEMO, PROP_CHALLENGE, or PROP_FUNDED.');
  }

  const rawBroker = body.brokerOrFirmName !== undefined ? body.brokerOrFirmName : body.brokerOrFirm;
  let brokerOrFirmName = null;
  if (rawBroker !== undefined && rawBroker !== null && rawBroker !== '') {
    if (typeof rawBroker !== 'string' || rawBroker.trim().length > 120) {
      throw validationError('brokerOrFirmName must be up to 120 characters.');
    }
    brokerOrFirmName = rawBroker.trim();
  }

  if (body.startingBalance === undefined || body.startingBalance === null || body.startingBalance === '') {
    throw validationError('startingBalance is required.');
  }
  let startingBalance;
  try {
    startingBalance = normalizeDecimalInput(body.startingBalance, {
      allowNegative: false,
      allowZero: true,
      maxDecimals: 4,
    });
  } catch (err) {
    throw validationError(`startingBalance: ${err.message}`);
  }

  let currency = 'USD';
  if (body.currency !== undefined && body.currency !== null && body.currency !== '') {
    if (typeof body.currency !== 'string' || !CURRENCY_REGEX.test(body.currency.trim().toUpperCase())) {
      throw validationError('currency must be a 3-letter ISO code (e.g., USD, EUR).');
    }
    currency = body.currency.trim().toUpperCase();
  }

  let status = 'ACTIVE';
  if (body.status !== undefined && body.status !== null && body.status !== '') {
    if (typeof body.status !== 'string') {
      throw validationError('Invalid account status.');
    }
    status = body.status.trim().toUpperCase();
    if (!ACCOUNT_STATUSES.has(status)) {
      throw validationError('status must be ACTIVE, PASSED, FAILED, SUSPENDED, or ARCHIVED.');
    }
  }

  let notes = null;
  if (body.notes !== undefined && body.notes !== null && body.notes !== '') {
    if (typeof body.notes !== 'string') {
      throw validationError('notes must be a string.');
    }
    notes = body.notes.trim();
  }

  let includeInAggregates = true;
  if (body.includeInAggregates !== undefined) {
    if (typeof body.includeInAggregates !== 'boolean') {
      throw validationError('includeInAggregates must be a boolean.');
    }
    includeInAggregates = body.includeInAggregates;
  }

  let connectionMethod = 'MANUAL';
  if (body.connectionMethod !== undefined && body.connectionMethod !== null && body.connectionMethod !== '') {
    if (typeof body.connectionMethod !== 'string') {
      throw validationError('Invalid connectionMethod.');
    }
    connectionMethod = body.connectionMethod.trim().toUpperCase();
    if (!CONNECTION_METHODS.has(connectionMethod)) {
      throw validationError('connectionMethod must be MANUAL or MT5_AUTO.');
    }
  }

  let marketCategory = null;
  if (body.marketCategory !== undefined && body.marketCategory !== null && body.marketCategory !== '') {
    if (typeof body.marketCategory !== 'string') {
      throw validationError('Invalid marketCategory.');
    }
    marketCategory = body.marketCategory.trim().toUpperCase();
    if (!MARKET_CATEGORIES.has(marketCategory)) {
      throw validationError('marketCategory must be CFD_FOREX, FUTURES, or LIVE_BROKER.');
    }
  }

  const mt5Login = parseOptionalBoundedString(body.mt5Login, 'mt5Login', 64) ?? null;
  const mt5Server = parseOptionalBoundedString(body.mt5Server, 'mt5Server', 120) ?? null;
  const targetBalance = parsePositiveDecimalOrNull(body.targetBalance, 'targetBalance', 4) ?? null;

  const riskSettings =
    body.riskSettings !== undefined ? validateRiskSettingsInput(body.riskSettings) : undefined;
  const propFirmRules =
    body.propFirmRules !== undefined ? validatePropFirmRulesInput(body.propFirmRules) : undefined;

  if (propFirmRules && accountType !== 'PROP_CHALLENGE' && accountType !== 'PROP_FUNDED') {
    throw validationError('Prop firm rules can only be attached to PROP_CHALLENGE or PROP_FUNDED accounts.');
  }

  return {
    accountName: rawName.trim(),
    accountType,
    brokerOrFirmName,
    connectionMethod,
    marketCategory,
    mt5Login,
    mt5Server,
    startingBalance,
    targetBalance,
    currency,
    status,
    notes,
    includeInAggregates,
    riskSettings,
    propFirmRules,
  };
}

export function validateUpdateAccountInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object.');
  }

  const updates = {};
  const rawName = body.accountName !== undefined ? body.accountName : body.name;

  if (rawName !== undefined) {
    if (typeof rawName !== 'string' || rawName.trim().length === 0 || rawName.trim().length > 100) {
      throw validationError('accountName must be between 1 and 100 characters.');
    }
    updates.accountName = rawName.trim();
  }

  if (body.accountType !== undefined) {
    if (typeof body.accountType !== 'string') {
      throw validationError('Invalid accountType.');
    }
    const accountType = body.accountType.trim().toUpperCase();
    if (!ACCOUNT_TYPES.has(accountType)) {
      throw validationError('accountType must be LIVE, DEMO, PROP_CHALLENGE, or PROP_FUNDED.');
    }
    updates.accountType = accountType;
  }

  const rawBroker = body.brokerOrFirmName !== undefined ? body.brokerOrFirmName : body.brokerOrFirm;
  if (rawBroker !== undefined) {
    if (rawBroker === null || rawBroker === '') {
      updates.brokerOrFirmName = null;
    } else if (typeof rawBroker !== 'string' || rawBroker.trim().length > 120) {
      throw validationError('brokerOrFirmName must be up to 120 characters.');
    } else {
      updates.brokerOrFirmName = rawBroker.trim();
    }
  }

  if (body.startingBalance !== undefined) {
    if (body.startingBalance === null || body.startingBalance === '') {
      throw validationError('startingBalance cannot be null.');
    }
    try {
      updates.startingBalance = normalizeDecimalInput(body.startingBalance, {
        allowNegative: false,
        allowZero: true,
        maxDecimals: 4,
      });
    } catch (err) {
      throw validationError(`startingBalance: ${err.message}`);
    }
  }

  if (body.currency !== undefined) {
    if (typeof body.currency !== 'string' || !CURRENCY_REGEX.test(body.currency.trim().toUpperCase())) {
      throw validationError('currency must be a 3-letter ISO code (e.g., USD, EUR).');
    }
    updates.currency = body.currency.trim().toUpperCase();
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string') {
      throw validationError('Invalid status.');
    }
    const status = body.status.trim().toUpperCase();
    if (!ACCOUNT_STATUSES.has(status)) {
      throw validationError('status must be ACTIVE, PASSED, FAILED, SUSPENDED, or ARCHIVED.');
    }
    updates.status = status;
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

  if (body.includeInAggregates !== undefined) {
    if (typeof body.includeInAggregates !== 'boolean') {
      throw validationError('includeInAggregates must be a boolean.');
    }
    updates.includeInAggregates = body.includeInAggregates;
  }

  if (body.connectionMethod !== undefined) {
    if (body.connectionMethod === null || body.connectionMethod === '') {
      updates.connectionMethod = 'MANUAL';
    } else if (typeof body.connectionMethod !== 'string') {
      throw validationError('Invalid connectionMethod.');
    } else {
      const method = body.connectionMethod.trim().toUpperCase();
      if (!CONNECTION_METHODS.has(method)) {
        throw validationError('connectionMethod must be MANUAL or MT5_AUTO.');
      }
      updates.connectionMethod = method;
    }
  }

  if (body.marketCategory !== undefined) {
    if (body.marketCategory === null || body.marketCategory === '') {
      updates.marketCategory = null;
    } else if (typeof body.marketCategory !== 'string') {
      throw validationError('Invalid marketCategory.');
    } else {
      const cat = body.marketCategory.trim().toUpperCase();
      if (!MARKET_CATEGORIES.has(cat)) {
        throw validationError('marketCategory must be CFD_FOREX, FUTURES, or LIVE_BROKER.');
      }
      updates.marketCategory = cat;
    }
  }

  const mt5Login = parseOptionalBoundedString(body.mt5Login, 'mt5Login', 64);
  if (mt5Login !== undefined) updates.mt5Login = mt5Login;

  const mt5Server = parseOptionalBoundedString(body.mt5Server, 'mt5Server', 120);
  if (mt5Server !== undefined) updates.mt5Server = mt5Server;

  const targetBalance = parsePositiveDecimalOrNull(body.targetBalance, 'targetBalance', 4);
  if (targetBalance !== undefined) updates.targetBalance = targetBalance;

  if (body.riskSettings !== undefined) {
    updates.riskSettings = validateRiskSettingsInput(body.riskSettings);
  }

  if (body.propFirmRules !== undefined) {
    updates.propFirmRules = validatePropFirmRulesInput(body.propFirmRules);
  }

  if (Object.keys(updates).length === 0) {
    throw validationError('At least one valid account field must be provided.');
  }

  return updates;
}

export function validateAccountListFilters(query = {}) {
  const filters = {};

  if (query.status !== undefined && query.status !== '') {
    const status = String(query.status).trim().toUpperCase();
    if (!ACCOUNT_STATUSES.has(status)) {
      throw validationError('Invalid status filter.');
    }
    filters.status = status;
  }

  if (query.accountType !== undefined && query.accountType !== '') {
    const accountType = String(query.accountType).trim().toUpperCase();
    if (!ACCOUNT_TYPES.has(accountType)) {
      throw validationError('Invalid accountType filter.');
    }
    filters.accountType = accountType;
  }

  if (query.currency !== undefined && query.currency !== '') {
    const currency = String(query.currency).trim().toUpperCase();
    if (!CURRENCY_REGEX.test(currency)) {
      throw validationError('Invalid currency filter.');
    }
    filters.currency = currency;
  }

  if (query.includeArchived !== undefined && query.includeArchived !== '') {
    if (query.includeArchived === 'true' || query.includeArchived === true) {
      filters.includeArchived = true;
    } else if (query.includeArchived === 'false' || query.includeArchived === false) {
      filters.includeArchived = false;
    } else {
      throw validationError('includeArchived filter must be true or false.');
    }
  }

  return filters;
}

export function validateRiskSettingsInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('riskSettings must be a JSON object.');
  }

  // Missing optional risk settings stay NULL (never defaulted to 0 per BR-006)
  return {
    maxRiskPerTradePercent: parsePositiveDecimalOrNull(body.maxRiskPerTradePercent, 'maxRiskPerTradePercent', 3) ?? null,
    maxRiskPerTradeAmount: parsePositiveDecimalOrNull(body.maxRiskPerTradeAmount, 'maxRiskPerTradeAmount', 4) ?? null,
    maxDailyLossAmount: parsePositiveDecimalOrNull(body.maxDailyLossAmount, 'maxDailyLossAmount', 4) ?? null,
    maxDailyLossPercent: parsePositiveDecimalOrNull(body.maxDailyLossPercent, 'maxDailyLossPercent', 3) ?? null,
    maxWeeklyLossAmount: parsePositiveDecimalOrNull(body.maxWeeklyLossAmount, 'maxWeeklyLossAmount', 4) ?? null,
    maxOverallDrawdownAmount: parsePositiveDecimalOrNull(body.maxOverallDrawdownAmount, 'maxOverallDrawdownAmount', 4) ?? null,
    maxOverallDrawdownPercent: parsePositiveDecimalOrNull(body.maxOverallDrawdownPercent, 'maxOverallDrawdownPercent', 3) ?? null,
    maxTradesPerDay: parsePositiveIntOrNull(body.maxTradesPerDay, 'maxTradesPerDay') ?? null,
    maxConsecutiveLosses: parsePositiveIntOrNull(body.maxConsecutiveLosses, 'maxConsecutiveLosses') ?? null,
    minRiskRewardTarget: parsePositiveDecimalOrNull(body.minRiskRewardTarget, 'minRiskRewardTarget', 2) ?? null,
  };
}

export function validatePropFirmRulesInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('propFirmRules must be a JSON object.');
  }

  if (
    typeof body.propFirmName !== 'string' ||
    body.propFirmName.trim().length === 0 ||
    body.propFirmName.trim().length > 120
  ) {
    throw validationError('propFirmName is required (1 to 120 characters).');
  }

  let challengeType = null;
  if (body.challengeType !== undefined && body.challengeType !== null && body.challengeType !== '') {
    if (typeof body.challengeType !== 'string' || body.challengeType.trim().length > 100) {
      throw validationError('challengeType must be up to 100 characters.');
    }
    challengeType = body.challengeType.trim();
  }

  let evaluationStage = 'EVALUATION';
  if (body.evaluationStage !== undefined && body.evaluationStage !== null && body.evaluationStage !== '') {
    if (typeof body.evaluationStage !== 'string') {
      throw validationError('Invalid evaluationStage.');
    }
    evaluationStage = body.evaluationStage.trim().toUpperCase();
    if (!EVALUATION_STAGES.has(evaluationStage)) {
      throw validationError('evaluationStage must be EVALUATION, VERIFICATION, PHASE_1, PHASE_2, FUNDED, PASSED, or FAILED.');
    }
  }

  let currentPhase;
  if (body.currentPhase !== undefined && body.currentPhase !== null && body.currentPhase !== '') {
    if (typeof body.currentPhase !== 'string') {
      throw validationError('Invalid currentPhase.');
    }
    const parsedPhase = body.currentPhase.trim().toUpperCase();
    if (!CURRENT_PHASES.has(parsedPhase)) {
      throw validationError('currentPhase must be PHASE_1, PHASE_2, or FUNDED.');
    }
    currentPhase = parsedPhase;
  }

  let drawdownBasis = 'BALANCE';
  if (body.drawdownBasis !== undefined && body.drawdownBasis !== null && body.drawdownBasis !== '') {
    if (typeof body.drawdownBasis !== 'string') {
      throw validationError('Invalid drawdownBasis.');
    }
    drawdownBasis = body.drawdownBasis.trim().toUpperCase();
    if (!DRAWDOWN_BASES.has(drawdownBasis)) {
      throw validationError('drawdownBasis must be BALANCE or EQUITY.');
    }
  }

  const minTradingDays = parsePositiveIntOrNull(body.minTradingDays, 'minTradingDays', { allowZero: true }) ?? null;
  const maxTradingDays = parsePositiveIntOrNull(body.maxTradingDays, 'maxTradingDays') ?? null;

  if (minTradingDays !== null && maxTradingDays !== null && minTradingDays > maxTradingDays) {
    throw validationError('minTradingDays cannot exceed maxTradingDays.');
  }

  const startedAt = parseOptionalDate(body.startedAt, 'startedAt');
  const endedAt = parseOptionalDate(body.endedAt, 'endedAt');
  if (startedAt && endedAt && endedAt < startedAt) {
    throw validationError('endedAt cannot be earlier than startedAt.');
  }

  const planName = parseOptionalBoundedString(body.planName, 'planName', 120) ?? null;

  let drawdownType = 'STATIC';
  if (body.drawdownType !== undefined && body.drawdownType !== null && body.drawdownType !== '') {
    if (typeof body.drawdownType !== 'string') {
      throw validationError('Invalid drawdownType.');
    }
    drawdownType = body.drawdownType.trim().toUpperCase();
    if (!DRAWDOWN_TYPES.has(drawdownType)) {
      throw validationError('drawdownType must be STATIC, EOD_TRAILING, or INTRADAY_TRAILING.');
    }
  }

  const consistencyRulePercent =
    parseNonNegativeDecimalOrNull(body.consistencyRulePercent, 'consistencyRulePercent', 2) ?? '0';
  const phase1TargetAmount =
    parseNonNegativeDecimalOrNull(body.phase1TargetAmount, 'phase1TargetAmount', 4) ?? null;
  const phase2TargetAmount =
    parseNonNegativeDecimalOrNull(body.phase2TargetAmount, 'phase2TargetAmount', 4) ?? null;
  const accountFeeAmount =
    parseNonNegativeDecimalOrNull(body.accountFeeAmount, 'accountFeeAmount', 4) ?? null;
  const profitSplitPercent =
    parseNonNegativeDecimalOrNull(body.profitSplitPercent, 'profitSplitPercent', 2) ?? null;
  if (profitSplitPercent !== null && Number(profitSplitPercent) > 100) {
    throw validationError('profitSplitPercent cannot exceed 100.');
  }

  const rawProfitTarget =
    parseNonNegativeDecimalOrNull(body.profitTargetAmount, 'profitTargetAmount', 4) ?? null;
  const resolvedProfitTarget =
    rawProfitTarget && Number(rawProfitTarget) > 0
      ? rawProfitTarget
      : phase1TargetAmount && Number(phase1TargetAmount) > 0
        ? phase1TargetAmount
        : null;

  const rawDailyDd =
    parseNonNegativeDecimalOrNull(body.dailyDrawdownLimitAmount, 'dailyDrawdownLimitAmount', 4) ?? null;
  const dailyDrawdownLimitAmount = rawDailyDd && Number(rawDailyDd) > 0 ? rawDailyDd : null;

  const rawOverallDd =
    parseNonNegativeDecimalOrNull(body.maxOverallDrawdownAmount, 'maxOverallDrawdownAmount', 4) ?? null;
  const maxOverallDrawdownAmount = rawOverallDd && Number(rawOverallDd) > 0 ? rawOverallDd : null;

  return {
    propFirmName: body.propFirmName.trim(),
    challengeType,
    planName,
    evaluationStage,
    ...(currentPhase !== undefined ? { currentPhase } : {}),
    drawdownType,
    consistencyRulePercent,
    profitTargetAmount: resolvedProfitTarget,
    phase1TargetAmount: phase1TargetAmount ?? resolvedProfitTarget,
    phase2TargetAmount,
    accountFeeAmount,
    profitSplitPercent,
    profitTargetPercent: parsePositiveDecimalOrNull(body.profitTargetPercent, 'profitTargetPercent', 3) ?? null,
    dailyDrawdownLimitAmount,
    dailyDrawdownLimitPercent: parsePositiveDecimalOrNull(body.dailyDrawdownLimitPercent, 'dailyDrawdownLimitPercent', 3) ?? null,
    maxOverallDrawdownAmount,
    maxOverallDrawdownPercent: parsePositiveDecimalOrNull(body.maxOverallDrawdownPercent, 'maxOverallDrawdownPercent', 3) ?? null,
    drawdownBasis,
    minTradingDays,
    maxTradingDays,
    startedAt,
    endedAt,
  };
}
