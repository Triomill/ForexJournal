import { AppError } from '../../utils/AppError.js';
import {
  calculateMoneyRatio,
  fromScaledBigInt,
  normalizeDecimalInput,
  subtractMoney,
  toScaledBigInt,
} from '../../utils/money.js';
import { parseOptionalDate } from '../../utils/validators.js';
import {
  RISK_MONITORING_DISCLAIMER,
  buildEquityCurveAndDrawdown,
  computeCoreMetrics,
  evaluateRiskLimits,
} from '../analytics/analytics.calculator.js';

const PAYOUT_STATUSES = new Set(['REQUESTED', 'APPROVED', 'RECEIVED']);
const EXPENSE_TYPES = new Set(['CHALLENGE_FEE', 'RESET_FEE', 'ACTIVATION_FEE', 'SUBSCRIPTION']);

function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function roundNum(val, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(val) + Number.EPSILON) * factor) / factor;
}

function sortTradesChronologically(trades) {
  return [...trades].sort((a, b) => {
    const da = toIsoDate(a.trade_date) || '';
    const db = toIsoDate(b.trade_date) || '';
    if (da !== db) return da.localeCompare(db);

    const ca = a.closed_at ? new Date(a.closed_at).getTime() : 0;
    const cb = b.closed_at ? new Date(b.closed_at).getTime() : 0;
    if (ca !== cb) return ca - cb;

    const ra = a.created_at ? new Date(a.created_at).getTime() : 0;
    const rb = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (ra !== rb) return ra - rb;

    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function resolveRuleAmount(explicitAmount, explicitPercent, startingBalance) {
  if (explicitAmount !== null && explicitAmount !== undefined) {
    return fromScaledBigInt(toScaledBigInt(explicitAmount), 2);
  }
  if (explicitPercent !== null && explicitPercent !== undefined && startingBalance !== null) {
    const balScaled = toScaledBigInt(startingBalance);
    const pctScaled = toScaledBigInt(explicitPercent);
    const product = (balScaled * pctScaled) / 1000000n;
    return fromScaledBigInt(product, 2);
  }
  return null;
}

function resolveActivePhase(row) {
  if (row.current_phase) return row.current_phase;
  if (row.account_type === 'PROP_FUNDED' || row.evaluation_stage === 'FUNDED') return 'FUNDED';
  if (row.evaluation_stage === 'PHASE_2' || row.evaluation_stage === 'VERIFICATION') return 'PHASE_2';
  return 'PHASE_1';
}

function computeStaticMaxDrawdown(closedTrades, startingBalance) {
  let runningNet = 0n;
  let maxDeficit = 0n;
  for (const t of closedTrades) {
    if (t.status !== 'CLOSED' || t.outcome === 'MISSED' || t.net_result === null) continue;
    runningNet += toScaledBigInt(t.net_result);
    if (runningNet < 0n && -runningNet > maxDeficit) {
      maxDeficit = -runningNet;
    }
  }
  const amount = fromScaledBigInt(maxDeficit, 2);
  const startScaled = toScaledBigInt(startingBalance ?? '0');
  let percent = null;
  if (startScaled > 0n) {
    const ratio = calculateMoneyRatio(amount, fromScaledBigInt(startScaled, 2), 4);
    if (ratio !== null) {
      percent = fromScaledBigInt(toScaledBigInt(ratio) * 100n, 2);
    }
  }
  return { amount, percent };
}

export function formatPropPayout(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name ?? null,
    propFirmName: row.prop_firm_name ?? null,
    currency: row.currency ?? 'USD',
    grossAmount: Number(fromScaledBigInt(toScaledBigInt(row.gross_amount ?? '0'), 2)),
    profitSplitPercent: Number(fromScaledBigInt(toScaledBigInt(row.profit_split_percent ?? '80'), 2)),
    netPayoutAmount: Number(fromScaledBigInt(toScaledBigInt(row.net_payout_amount ?? '0'), 2)),
    feeRefundAmount: Number(fromScaledBigInt(toScaledBigInt(row.fee_refund_amount ?? '0'), 2)),
    payoutDate: toIsoDate(row.payout_date),
    payoutMethod: row.payout_method || 'Rise / Bank',
    status: row.status || 'RECEIVED',
    notes: row.notes || '',
    createdAt: row.created_at ?? null,
  };
}

export function formatPropExpense(row) {
  return {
    id: row.id,
    accountId: row.account_id ?? null,
    accountName: row.account_name ?? null,
    firmName: row.firm_name,
    expenseType: row.expense_type,
    amount: Number(fromScaledBigInt(toScaledBigInt(row.amount ?? '0'), 2)),
    currency: row.currency ?? 'USD',
    expenseDate: toIsoDate(row.expense_date),
    notes: row.notes || '',
    createdAt: row.created_at ?? null,
  };
}

export function evaluatePropFirmProgress(
  row,
  allTrades,
  referenceDate = new Date().toISOString().slice(0, 10),
  accountPayouts = [],
  accountExpenses = []
) {
  const activePhase = resolveActivePhase(row);
  const resetCycle = row.reset_cycle ?? 1;

  // Phase-isolated filtering: only trades in current_phase & reset_cycle count
  const phaseTrades = allTrades.filter((t) => {
    const tradePhase = t.account_phase ?? 'PHASE_1';
    const tradeCycle = t.reset_cycle ?? 1;
    return tradePhase === activePhase && tradeCycle === resetCycle;
  });

  const closedTrades = sortTradesChronologically(
    phaseTrades.filter(
      (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED' && t.net_result !== null
    )
  );
  const metrics = computeCoreMetrics(closedTrades, { startingBalance: row.starting_balance });
  const drawdownStats = buildEquityCurveAndDrawdown(closedTrades, row.starting_balance);
  const riskEval = evaluateRiskLimits({
    allTrades: phaseTrades,
    riskSettings: null,
    drawdownStats,
    referenceDate,
  });

  const drawdownType = row.drawdown_type || 'STATIC';
  const staticDd = computeStaticMaxDrawdown(closedTrades, row.starting_balance);

  const profitTargetAmount =
    activePhase === 'FUNDED'
      ? null
      : activePhase === 'PHASE_2'
        ? resolveRuleAmount(row.phase2_target_amount ?? row.profit_target_amount, null, row.starting_balance)
        : resolveRuleAmount(
            row.phase1_target_amount ?? row.profit_target_amount,
            row.profit_target_percent,
            row.starting_balance
          );
  const dailyDrawdownLimitAmount = resolveRuleAmount(
    row.daily_drawdown_limit_amount,
    row.daily_drawdown_limit_percent,
    row.starting_balance
  );
  const maxOverallDrawdownAmount = resolveRuleAmount(
    row.max_overall_drawdown_amount,
    row.max_overall_drawdown_percent,
    row.starting_balance
  );

  const startingBalScaled = toScaledBigInt(row.starting_balance ?? '0');
  const maxOverallDdScaled =
    maxOverallDrawdownAmount !== null ? toScaledBigInt(maxOverallDrawdownAmount) : null;
  const dailyDdLimitScaled =
    dailyDrawdownLimitAmount !== null ? toScaledBigInt(dailyDrawdownLimitAmount) : null;

  // Distinct trading days completed & best single day profit
  const dailyPnlMap = new Map();
  for (const t of closedTrades) {
    const d = toIsoDate(t.trade_date);
    dailyPnlMap.set(d, (dailyPnlMap.get(d) || 0n) + toScaledBigInt(t.net_result));
  }
  const tradingDaysCompleted = dailyPnlMap.size;

  let bestDayProfitScaled = 0n;
  for (const dayNet of dailyPnlMap.values()) {
    if (dayNet > bestDayProfitScaled) bestDayProfitScaled = dayNet;
  }
  const bestDayProfit = Number(fromScaledBigInt(bestDayProfitScaled, 2));

  // Track EOD high-water mark & drop for EOD_TRAILING
  let eodPeakBalScaled = startingBalScaled;
  let maxEodDropScaled = 0n;
  let runningEodBalScaled = startingBalScaled;
  for (const dayNet of dailyPnlMap.values()) {
    runningEodBalScaled += dayNet;
    const drop = eodPeakBalScaled - runningEodBalScaled;
    if (drop > maxEodDropScaled) maxEodDropScaled = drop;
    if (runningEodBalScaled > eodPeakBalScaled) eodPeakBalScaled = runningEodBalScaled;
  }

  // Track Intraday peak for INTRADAY_TRAILING
  let intradayPeakBalScaled = startingBalScaled;
  let runningIntradayBalScaled = startingBalScaled;
  for (const t of closedTrades) {
    runningIntradayBalScaled += toScaledBigInt(t.net_result);
    if (runningIntradayBalScaled > intradayPeakBalScaled) {
      intradayPeakBalScaled = runningIntradayBalScaled;
    }
  }

  // Payouts & expenses accounting for this account
  let grossPayoutsScaled = 0n;
  let netPayoutsReceivedScaled = 0n;
  let feeRefundsScaled = 0n;
  for (const p of accountPayouts) {
    grossPayoutsScaled += toScaledBigInt(p.gross_amount ?? '0');
    if (p.status === 'RECEIVED') {
      netPayoutsReceivedScaled += toScaledBigInt(p.net_payout_amount ?? '0');
      feeRefundsScaled += toScaledBigInt(p.fee_refund_amount ?? '0');
    }
  }
  const totalPayoutsOnAccountScaled = netPayoutsReceivedScaled + feeRefundsScaled;

  let totalExpensesScaled = 0n;
  let hasChallengeFeeRow = false;
  for (const e of accountExpenses) {
    totalExpensesScaled += toScaledBigInt(e.amount ?? '0');
    if (e.expense_type === 'CHALLENGE_FEE') hasChallengeFeeRow = true;
  }
  if (!hasChallengeFeeRow && row.account_fee_amount !== null && row.account_fee_amount !== undefined) {
    const ruleFeeScaled = toScaledBigInt(row.account_fee_amount);
    if (ruleFeeScaled > 0n) totalExpensesScaled += ruleFeeScaled;
  }
  const accountNetCashRoiScaled = totalPayoutsOnAccountScaled - totalExpensesScaled;

  // Funded balance reflects gross payouts withdrawn
  const rawBalScaled = toScaledBigInt(metrics.currentBalance);
  const effectiveBalScaled =
    activePhase === 'FUNDED' ? rawBalScaled - grossPayoutsScaled : rawBalScaled;
  const effectiveBalanceStr = fromScaledBigInt(effectiveBalScaled, 2);

  // Exact Drawdown Floor & Room Left
  const currentHwmScaled =
    drawdownType === 'STATIC'
      ? startingBalScaled
      : drawdownType === 'INTRADAY_TRAILING'
        ? intradayPeakBalScaled
        : eodPeakBalScaled;

  const breachFloorScaled =
    maxOverallDdScaled !== null ? currentHwmScaled - maxOverallDdScaled : null;
  const maxDdFloorBalance =
    breachFloorScaled !== null ? Number(fromScaledBigInt(breachFloorScaled, 2)) : null;

  const breachDdAmount =
    drawdownType === 'STATIC'
      ? staticDd.amount
      : drawdownType === 'EOD_TRAILING'
        ? fromScaledBigInt(maxEodDropScaled, 2)
        : drawdownStats.maxDrawdownAmount;

  const currentDdUsedScaled =
    currentHwmScaled > rawBalScaled ? currentHwmScaled - rawBalScaled : 0n;
  const maxDdRoomLeftScaled =
    breachFloorScaled !== null ? (rawBalScaled > breachFloorScaled ? rawBalScaled - breachFloorScaled : 0n) : null;

  let maxDdUsedPercent = 0;
  if (maxOverallDdScaled !== null && maxOverallDdScaled > 0n) {
    maxDdUsedPercent = roundNum(
      (Number(fromScaledBigInt(currentDdUsedScaled, 2)) /
        Number(fromScaledBigInt(maxOverallDdScaled, 2))) *
        100,
      2
    );
  }

  // Daily drawdown headroom
  const todayLossScaled =
    toScaledBigInt(riskEval.todayNetProfitLoss) < 0n
      ? -toScaledBigInt(riskEval.todayNetProfitLoss)
      : 0n;
  const todayDrawdownUsed = fromScaledBigInt(todayLossScaled, 2);
  let dailyDrawdownRemaining = null;
  let dailyDdRoomLeft = null;
  let dailyDdUsedPercent = 0;
  if (dailyDdLimitScaled !== null && dailyDdLimitScaled > 0n) {
    const rem = dailyDdLimitScaled - todayLossScaled;
    dailyDrawdownRemaining = fromScaledBigInt(rem, 2);
    dailyDdRoomLeft = Number(fromScaledBigInt(rem > 0n ? rem : 0n, 2));
    dailyDdUsedPercent = roundNum(
      (Number(todayDrawdownUsed) / Number(fromScaledBigInt(dailyDdLimitScaled, 2))) * 100,
      2
    );
  }

  // Consistency Rule & Exact Dilution Math
  const consistencyRulePercent =
    row.consistency_rule_percent !== null && row.consistency_rule_percent !== undefined
      ? fromScaledBigInt(toScaledBigInt(row.consistency_rule_percent), 2)
      : '0.00';
  const rulePercentNum = Number(consistencyRulePercent);
  const netScaled = toScaledBigInt(metrics.netProfitLoss);
  const currentPhaseNetPnlNum = Number(metrics.netProfitLoss);

  let bestDayRatioPercent = null;
  let consistencyCompliant = true;
  let additionalProfitNeededToDilute = 0;

  if (netScaled > 0n) {
    const ratio = calculateMoneyRatio(fromScaledBigInt(bestDayProfitScaled, 2), metrics.netProfitLoss, 4);
    if (ratio !== null) {
      bestDayRatioPercent = fromScaledBigInt(toScaledBigInt(ratio) * 100n, 2);
    }
    if (rulePercentNum > 0) {
      consistencyCompliant =
        bestDayProfitScaled * 1000000n <= netScaled * toScaledBigInt(consistencyRulePercent);
      if (!consistencyCompliant && bestDayProfit > 0) {
        const requiredTotal = bestDayProfit / (rulePercentNum / 100);
        additionalProfitNeededToDilute = roundNum(Math.max(0, requiredTotal - currentPhaseNetPnlNum), 2);
      }
    }
  }

  const consistencyAnalysis = {
    rulePercent: rulePercentNum,
    bestDayProfit,
    bestDaySharePercent: bestDayRatioPercent !== null ? Number(bestDayRatioPercent) : 0,
    isPassing: consistencyCompliant,
    additionalProfitNeededToDilute,
  };

  let profitTargetProgressPercent = null;
  let remainingToProfitTarget = null;
  if (profitTargetAmount !== null && toScaledBigInt(profitTargetAmount) > 0n) {
    const ratio = calculateMoneyRatio(metrics.netProfitLoss, profitTargetAmount, 4);
    if (ratio !== null) {
      profitTargetProgressPercent = fromScaledBigInt(toScaledBigInt(ratio) * 100n, 2);
    }
    const diff = toScaledBigInt(profitTargetAmount) - toScaledBigInt(metrics.netProfitLoss);
    remainingToProfitTarget = diff > 0n ? fromScaledBigInt(diff, 2) : '0.00';
  }

  let overallDrawdownRemaining = null;
  if (maxOverallDrawdownAmount !== null) {
    overallDrawdownRemaining =
      drawdownType === 'STATIC' && rulePercentNum === 0
        ? subtractMoney(maxOverallDrawdownAmount, drawdownStats.maxDrawdownAmount)
        : fromScaledBigInt(maxDdRoomLeftScaled ?? 0n, 2);
  }

  const remainingMinTradingDays =
    row.min_trading_days !== null && row.min_trading_days !== undefined
      ? Math.max(0, row.min_trading_days - tradingDaysCompleted)
      : null;

  // Hard breach & compliance status
  const worstDailyScaled = toScaledBigInt(riskEval.worstDailyLoss);
  const dailyBreached =
    dailyDdLimitScaled !== null &&
    dailyDdLimitScaled > 0n &&
    (todayLossScaled >= dailyDdLimitScaled || worstDailyScaled >= dailyDdLimitScaled);
  const overallBreached =
    maxOverallDdScaled !== null &&
    maxOverallDdScaled > 0n &&
    toScaledBigInt(breachDdAmount) >= maxOverallDdScaled;

  const dailyApproaching =
    dailyDdLimitScaled !== null &&
    dailyDdLimitScaled > 0n &&
    !dailyBreached &&
    todayLossScaled * 10n >= dailyDdLimitScaled * 8n;
  const overallApproaching =
    maxOverallDdScaled !== null &&
    maxOverallDdScaled > 0n &&
    !overallBreached &&
    currentDdUsedScaled * 10n >= maxOverallDdScaled * 8n;

  const targetReached =
    profitTargetAmount !== null &&
    toScaledBigInt(profitTargetAmount) > 0n &&
    netScaled >= toScaledBigInt(profitTargetAmount) &&
    (remainingMinTradingDays === null || remainingMinTradingDays === 0) &&
    consistencyCompliant;

  let ruleComplianceStatus = 'ON_TRACK';
  if (
    dailyBreached ||
    overallBreached ||
    row.evaluation_stage === 'FAILED' ||
    row.account_status === 'FAILED'
  ) {
    ruleComplianceStatus = 'BREACHED';
  } else if (dailyApproaching || overallApproaching) {
    ruleComplianceStatus = 'WARNING';
  } else if (targetReached || row.evaluation_stage === 'PASSED') {
    ruleComplianceStatus = 'TARGET_REACHED';
  }

  const worstDdPct = Math.max(dailyDdUsedPercent, maxDdUsedPercent);
  let riskSignal = 'SAFE';
  if (ruleComplianceStatus === 'BREACHED' || row.account_status === 'FAILED') {
    riskSignal = 'FAILED';
  } else if (worstDdPct >= 85) {
    riskSignal = 'DANGER';
  } else if (worstDdPct >= 60) {
    riskSignal = 'CAUTION';
  } else if (activePhase === 'FUNDED') {
    riskSignal = 'FUNDED';
  }

  const phaseHistory = Array.isArray(row.phase_history) ? row.phase_history : [];
  const formattedPayouts = accountPayouts.map(formatPropPayout);

  return {
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountStatus: row.account_status,
    status: row.account_status,
    currency: row.currency,
    propFirmName: row.prop_firm_name || row.broker_or_firm || 'Prop Firm',
    planName: row.plan_name ?? null,
    challengeType: row.challenge_type ?? null,
    drawdownType,
    currentPhase: activePhase,
    resetCycle,
    failureReason: row.failure_reason ?? null,
    phaseHistory,
    startingBalance: fromScaledBigInt(startingBalScaled, 2),
    currentBalance: effectiveBalanceStr,
    netProfitLoss: metrics.netProfitLoss,
    currentPhaseNetPnl: currentPhaseNetPnlNum,
    dailyLossToday: Number(todayDrawdownUsed),
    dailyDdRoomLeft,
    dailyDdUsedPercent,
    maxDdUsed: Number(fromScaledBigInt(currentDdUsedScaled, 2)),
    maxDdFloorBalance,
    maxDdRoomLeft:
      maxDdRoomLeftScaled !== null ? Number(fromScaledBigInt(maxDdRoomLeftScaled, 2)) : null,
    maxDdUsedPercent,
    riskSignal,
    profitTargetAmount: profitTargetAmount !== null ? Number(profitTargetAmount) : null,
    profitTargetRemaining:
      remainingToProfitTarget !== null ? Number(remainingToProfitTarget) : null,
    profitTargetPercent:
      profitTargetProgressPercent !== null ? Number(profitTargetProgressPercent) : null,
    tradingDaysCompleted,
    minTradingDays: row.min_trading_days ?? null,
    tradingDaysRemaining: remainingMinTradingDays,
    consistencyAnalysis,
    totalPayoutsOnAccount: Number(fromScaledBigInt(totalPayoutsOnAccountScaled, 2)),
    totalGrossPayoutsOnAccount: Number(fromScaledBigInt(grossPayoutsScaled, 2)),
    totalFeesOnAccount: Number(fromScaledBigInt(totalExpensesScaled, 2)),
    accountNetCashRoi: Number(fromScaledBigInt(accountNetCashRoiScaled, 2)),
    payouts: formattedPayouts,
    rules: row.rules_id
      ? {
          propFirmName: row.prop_firm_name,
          planName: row.plan_name ?? null,
          challengeType: row.challenge_type ?? null,
          evaluationStage: row.evaluation_stage,
          currentPhase: activePhase,
          resetCycle,
          failureReason: row.failure_reason ?? null,
          phaseHistory,
          drawdownType,
          consistencyRulePercent,
          drawdownBasis: row.drawdown_basis,
          profitTargetAmount,
          phase1TargetAmount:
            row.phase1_target_amount !== null && row.phase1_target_amount !== undefined
              ? fromScaledBigInt(toScaledBigInt(row.phase1_target_amount), 2)
              : null,
          phase2TargetAmount:
            row.phase2_target_amount !== null && row.phase2_target_amount !== undefined
              ? fromScaledBigInt(toScaledBigInt(row.phase2_target_amount), 2)
              : null,
          accountFeeAmount:
            row.account_fee_amount !== null && row.account_fee_amount !== undefined
              ? fromScaledBigInt(toScaledBigInt(row.account_fee_amount), 2)
              : null,
          profitSplitPercent:
            row.profit_split_percent !== null && row.profit_split_percent !== undefined
              ? fromScaledBigInt(toScaledBigInt(row.profit_split_percent), 2)
              : null,
          dailyDrawdownLimitAmount,
          maxOverallDrawdownAmount,
          minTradingDays: row.min_trading_days ?? null,
          maxTradingDays: row.max_trading_days ?? null,
          startedAt: row.started_at ?? null,
          endedAt: row.ended_at ?? null,
        }
      : null,
    progress: {
      profitTargetProgressPercent,
      remainingToProfitTarget,
      todayNetProfitLoss: riskEval.todayNetProfitLoss,
      todayDrawdownUsed,
      worstDailyLoss: riskEval.worstDailyLoss,
      dailyDrawdownRemaining,
      staticDrawdownUsed: staticDd.amount,
      maxOverallDrawdownRecorded: drawdownStats.maxDrawdownAmount,
      maxOverallDrawdownPercentRecorded: drawdownStats.maxDrawdownPercent,
      overallDrawdownUsed: breachDdAmount,
      overallDrawdownRemaining,
      highWaterMarkBalance: fromScaledBigInt(currentHwmScaled, 2),
      maxDdFloorBalance,
      tradingDaysCompleted,
      remainingMinTradingDays,
      bestDayProfit: fromScaledBigInt(bestDayProfitScaled, 2),
      bestDayRatioPercent,
      consistencyCompliant,
      ruleComplianceStatus,
    },
    disclaimer: RISK_MONITORING_DISCLAIMER,
  };
}

export function buildCommandCenterSummary(accounts = [], allPayouts = [], allExpenses = []) {
  const currencies = [...new Set(accounts.map((a) => a.currency).filter(Boolean))];
  const currencyConflict = currencies.length > 1;
  const primaryCurrency = currencies[0] || 'USD';

  let totalFundedCapital = 0;
  let totalEvalCapital = 0;
  let activeFundedCount = 0;
  let activeEvalCount = 0;
  let failedCount = 0;

  let totalFeesPaid = 0;
  let totalPayoutsReceived = 0;
  let payoutsCount = 0;

  let totalAttempts = 0;
  let phase1PassedCount = 0;
  let phase2PassedCount = 0;
  let fundedCount = 0;

  const firmMap = new Map();

  for (const acc of accounts) {
    const firmName = acc.propFirmName || acc.rules?.propFirmName || 'Custom Prop Firm';
    if (!firmMap.has(firmName)) {
      firmMap.set(firmName, {
        firmName,
        accountsCount: 0,
        fundedCount: 0,
        failedCount: 0,
        feesPaid: 0,
        payoutsReceived: 0,
        netCash: 0,
        roiPercent: 0,
      });
    }
    const firm = firmMap.get(firmName);
    firm.accountsCount += 1;

    const startCap = Number(acc.startingBalance ?? 0);
    const isFunded = acc.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED';

    if (acc.accountStatus === 'FAILED') {
      failedCount += 1;
      firm.failedCount += 1;
    } else if (isFunded) {
      activeFundedCount += 1;
      totalFundedCapital += startCap;
    } else if (acc.accountStatus === 'ACTIVE') {
      activeEvalCount += 1;
      totalEvalCapital += startCap;
    }

    if (isFunded) {
      fundedCount += 1;
      firm.fundedCount += 1;
    }

    totalAttempts += acc.resetCycle ?? 1;
    const hist = Array.isArray(acc.phaseHistory) ? acc.phaseHistory : [];
    const isInstant = acc.challengeType === 'INSTANT' || acc.rules?.challengeType === 'INSTANT';
    const p1Passed = hist.filter((h) => h.phase === 'PHASE_1' && h.status === 'PASSED').length;
    const p2Passed = hist.filter((h) => h.phase === 'PHASE_2' && h.status === 'PASSED').length;
    phase1PassedCount +=
      p1Passed > 0 ? p1Passed : !isInstant && (isFunded || acc.currentPhase === 'PHASE_2') ? 1 : 0;
    phase2PassedCount +=
      p2Passed > 0
        ? p2Passed
        : !isInstant && isFunded && Number(acc.rules?.phase2TargetAmount ?? 0) > 0
          ? 1
          : 0;

    totalFeesPaid += Number(acc.totalFeesOnAccount ?? 0);
    totalPayoutsReceived += Number(acc.totalPayoutsOnAccount ?? 0);
    payoutsCount += (acc.payouts || []).filter((p) => p.status === 'RECEIVED').length;

    firm.feesPaid = roundNum(firm.feesPaid + Number(acc.totalFeesOnAccount ?? 0), 2);
    firm.payoutsReceived = roundNum(firm.payoutsReceived + Number(acc.totalPayoutsOnAccount ?? 0), 2);
  }

  // Include orphan expenses (if account was deleted with ON DELETE SET NULL)
  const accountIdSet = new Set(accounts.map((a) => a.accountId));
  for (const exp of allExpenses) {
    if (!exp.account_id || !accountIdSet.has(exp.account_id)) {
      const amt = Number(fromScaledBigInt(toScaledBigInt(exp.amount ?? '0'), 2));
      totalFeesPaid = roundNum(totalFeesPaid + amt, 2);
      const fn = exp.firm_name || 'Other Firm';
      if (!firmMap.has(fn)) {
        firmMap.set(fn, {
          firmName: fn,
          accountsCount: 0,
          fundedCount: 0,
          failedCount: 0,
          feesPaid: 0,
          payoutsReceived: 0,
          netCash: 0,
          roiPercent: 0,
        });
      }
      firmMap.get(fn).feesPaid = roundNum(firmMap.get(fn).feesPaid + amt, 2);
    }
  }

  totalFeesPaid = roundNum(totalFeesPaid, 2);
  totalPayoutsReceived = roundNum(totalPayoutsReceived, 2);
  const netCashRoiDollar = roundNum(totalPayoutsReceived - totalFeesPaid, 2);
  const netCashRoiPercent =
    totalFeesPaid > 0 ? roundNum((netCashRoiDollar / totalFeesPaid) * 100, 1) : 0;

  const firmComparison = [...firmMap.values()]
    .map((f) => {
      const netCash = roundNum(f.payoutsReceived - f.feesPaid, 2);
      const roiPercent = f.feesPaid > 0 ? roundNum((netCash / f.feesPaid) * 100, 1) : 0;
      return { ...f, netCash, roiPercent };
    })
    .sort((a, b) => b.netCash - a.netCash || b.payoutsReceived - a.payoutsReceived);

  const phase1PassRate =
    totalAttempts > 0 ? roundNum(Math.min(100, (phase1PassedCount / totalAttempts) * 100), 1) : 0;
  const phase2PassRate =
    phase1PassedCount > 0 ? roundNum(Math.min(100, (phase2PassedCount / phase1PassedCount) * 100), 1) : 0;
  const fundedConversionRate =
    totalAttempts > 0 ? roundNum(Math.min(100, (fundedCount / totalAttempts) * 100), 1) : 0;

  return {
    currencyConflict,
    primaryCurrency,
    businessSummary: {
      totalFundedCapital: roundNum(totalFundedCapital, 2),
      totalEvalCapital: roundNum(totalEvalCapital, 2),
      activeFundedCount,
      activeEvalCount,
      failedCount,
      totalFeesPaid,
      totalPayoutsReceived,
      payoutsCount,
      netCashRoiDollar,
      netCashRoiPercent,
      totalAttempts,
    },
    passRateFunnel: {
      totalAttempts,
      phase1PassedCount,
      phase1PassRate,
      phase2PassedCount,
      phase2PassRate,
      fundedCount,
      fundedConversionRate,
    },
    firmComparison,
    payouts: allPayouts.map(formatPropPayout),
    expenses: allExpenses.map(formatPropExpense),
  };
}

function validationError(message) {
  return new AppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
  });
}

export function createPropFirmsService({
  analyticsRepository,
  ledgerRepository = null,
  propRefereeRepository = null,
}) {
  const hasLedger = Boolean(
    ledgerRepository && typeof ledgerRepository.isAvailable === 'function' && ledgerRepository.isAvailable()
  );

  async function requirePropAccountRow(userId, accountId) {
    const rows = await analyticsRepository.findPropFirmEvaluations(userId, accountId);
    if (!rows[0]) {
      throw new AppError('Prop firm account evaluation not found.', {
        statusCode: 404,
        code: 'PROP_EVALUATION_NOT_FOUND',
      });
    }
    return rows[0];
  }

  return {
    async listEvaluations(userId) {
      const cc = await this.getCommandCenter(userId);
      return cc.accounts;
    },

    async getCommandCenter(userId) {
      const propAccounts = await analyticsRepository.findPropFirmEvaluations(userId);
      const [allPayouts, allExpenses] = hasLedger
        ? await Promise.all([
            ledgerRepository.findPayoutsByUser(userId),
            ledgerRepository.findExpensesByUser(userId),
          ])
        : [[], []];

      const payoutsByAcc = new Map();
      for (const p of allPayouts) {
        if (!payoutsByAcc.has(p.account_id)) payoutsByAcc.set(p.account_id, []);
        payoutsByAcc.get(p.account_id).push(p);
      }

      const expensesByAcc = new Map();
      for (const e of allExpenses) {
        if (!e.account_id) continue;
        if (!expensesByAcc.has(e.account_id)) expensesByAcc.set(e.account_id, []);
        expensesByAcc.get(e.account_id).push(e);
      }

      const accounts = [];
      for (const row of propAccounts) {
        const trades = await analyticsRepository.findTradesForAnalytics(userId, {
          accountIds: [row.account_id],
        });
        accounts.push(
          evaluatePropFirmProgress(
            row,
            trades,
            undefined,
            payoutsByAcc.get(row.account_id) || [],
            expensesByAcc.get(row.account_id) || []
          )
        );
      }

      const summary = buildCommandCenterSummary(accounts, allPayouts, allExpenses);

      return {
        ...summary,
        accounts,
        evaluations: accounts,
      };
    },

    async getEvaluationByAccount(userId, accountId) {
      const row = await requirePropAccountRow(userId, accountId);
      const [trades, payouts, expenses] = await Promise.all([
        analyticsRepository.findTradesForAnalytics(userId, { accountIds: [accountId] }),
        hasLedger ? ledgerRepository.findPayoutsByUser(userId, accountId) : Promise.resolve([]),
        hasLedger ? ledgerRepository.findExpensesByUser(userId, accountId) : Promise.resolve([]),
      ]);

      return evaluatePropFirmProgress(row, trades, undefined, payouts, expenses);
    },

    async logPayout(userId, accountId, body = {}) {
      if (!hasLedger) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }

      const row = await requirePropAccountRow(userId, accountId);
      if (row.account_type !== 'PROP_FUNDED' && resolveActivePhase(row) !== 'FUNDED') {
        throw validationError('Payouts can only be logged on Funded prop accounts.');
      }

      if (body.grossAmount === undefined || body.grossAmount === null || body.grossAmount === '') {
        throw validationError('grossAmount is required.');
      }
      let grossAmount;
      try {
        grossAmount = normalizeDecimalInput(body.grossAmount, {
          allowNegative: false,
          allowZero: false,
          maxDecimals: 4,
        });
      } catch (err) {
        throw validationError(`grossAmount: ${err.message}`);
      }

      const splitInput =
        body.profitSplitPercent !== undefined &&
        body.profitSplitPercent !== null &&
        body.profitSplitPercent !== ''
          ? body.profitSplitPercent
          : row.profit_split_percent ?? '80.00';
      let profitSplitPercent;
      try {
        profitSplitPercent = normalizeDecimalInput(splitInput, {
          allowNegative: false,
          allowZero: true,
          maxDecimals: 2,
        });
      } catch (err) {
        throw validationError(`profitSplitPercent: ${err.message}`);
      }
      if (Number(profitSplitPercent) > 100) {
        throw validationError('profitSplitPercent cannot exceed 100.');
      }

      const grossScaled = toScaledBigInt(grossAmount);
      const splitScaled = toScaledBigInt(profitSplitPercent);
      const netPayoutAmount = fromScaledBigInt((grossScaled * splitScaled) / 1000000n, 4);

      let feeRefundAmount = '0.0000';
      if (body.feeRefundAmount !== undefined && body.feeRefundAmount !== null && body.feeRefundAmount !== '') {
        try {
          feeRefundAmount = normalizeDecimalInput(body.feeRefundAmount, {
            allowNegative: false,
            allowZero: true,
            maxDecimals: 4,
          });
        } catch (err) {
          throw validationError(`feeRefundAmount: ${err.message}`);
        }
      }

      const status = body.status ? String(body.status).trim().toUpperCase() : 'RECEIVED';
      if (!PAYOUT_STATUSES.has(status)) {
        throw validationError('status must be REQUESTED, APPROVED, or RECEIVED.');
      }

      const payoutDate = body.payoutDate ? parseOptionalDate(body.payoutDate, 'payoutDate') : null;
      const payoutMethod =
        typeof body.payoutMethod === 'string' && body.payoutMethod.trim()
          ? body.payoutMethod.trim().slice(0, 60)
          : 'Rise / Bank';
      const notes =
        typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';

      const created = await ledgerRepository.createPayout(userId, {
        accountId,
        grossAmount,
        profitSplitPercent,
        netPayoutAmount,
        feeRefundAmount,
        payoutDate,
        payoutMethod,
        status,
        notes,
      });

      // Automatically record PAYOUT_WITHDRAWAL milestone in achievements when received
      if (
        status === 'RECEIVED' &&
        propRefereeRepository &&
        typeof propRefereeRepository.insertAchievement === 'function'
      ) {
        const totalCash =
          toScaledBigInt(netPayoutAmount) + toScaledBigInt(feeRefundAmount);
        await propRefereeRepository.insertAchievement(userId, {
          accountId,
          title: `Payout Received — ${row.account_name}`,
          category: 'PAYOUT_WITHDRAWAL',
          firmName: row.prop_firm_name || row.broker_or_firm || null,
          amount: fromScaledBigInt(totalCash, 2),
        });
      }

      const hydrated = await ledgerRepository.findPayoutByIdAndUser(created.id, userId);
      const evaluation = await this.getEvaluationByAccount(userId, accountId);

      return {
        payout: formatPropPayout(hydrated || created),
        evaluation,
      };
    },

    async deletePayout(userId, payoutId) {
      if (!hasLedger) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }
      const deleted = await ledgerRepository.deletePayoutByIdAndUser(payoutId, userId);
      if (!deleted) {
        throw new AppError('Payout entry not found.', {
          statusCode: 404,
          code: 'PAYOUT_NOT_FOUND',
        });
      }
      return { deletedId: deleted.id };
    },

    async logExpense(userId, accountId, body = {}) {
      if (!hasLedger) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }
      const row = await requirePropAccountRow(userId, accountId);
      const expenseType = String(body.expenseType || 'CHALLENGE_FEE').trim().toUpperCase();
      if (!EXPENSE_TYPES.has(expenseType)) {
        throw validationError(
          'expenseType must be CHALLENGE_FEE, RESET_FEE, ACTIVATION_FEE, or SUBSCRIPTION.'
        );
      }

      let amount;
      try {
        amount = normalizeDecimalInput(body.amount, {
          allowNegative: false,
          allowZero: false,
          maxDecimals: 4,
        });
      } catch (err) {
        throw validationError(`amount: ${err.message}`);
      }

      const expenseDate = body.expenseDate ? parseOptionalDate(body.expenseDate, 'expenseDate') : null;
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';

      const created = await ledgerRepository.createExpense(userId, {
        accountId,
        firmName: row.prop_firm_name || row.broker_or_firm || 'Prop Firm',
        expenseType,
        amount,
        expenseDate,
        notes,
      });

      return { expense: formatPropExpense(created) };
    },

    async markBreached(userId, accountId, body = {}) {
      if (!propRefereeRepository || !propRefereeRepository.isAvailable()) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }

      const state = await propRefereeRepository.findPropAccountState(accountId, userId);
      if (!state) {
        throw new AppError('Prop firm account not found.', {
          statusCode: 404,
          code: 'PROP_EVALUATION_NOT_FOUND',
        });
      }

      const failureReason =
        typeof body.failureReason === 'string' && body.failureReason.trim()
          ? body.failureReason.trim().slice(0, 300)
          : 'Manual breach reported by trader';

      await propRefereeRepository.updateAccountAndRules(accountId, userId, {
        accountStatus: 'FAILED',
        evaluationStage: 'FAILED',
        failureReason,
        endedAt: new Date().toISOString().slice(0, 10),
      });

      const evaluation = await this.getEvaluationByAccount(userId, accountId);
      return { evaluation };
    },

    async promotePhase(userId, accountId, body = {}) {
      if (!propRefereeRepository || !propRefereeRepository.isAvailable()) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }

      const state = await propRefereeRepository.findPropAccountState(accountId, userId);
      if (!state) {
        throw new AppError('Prop firm account not found.', {
          statusCode: 404,
          code: 'PROP_EVALUATION_NOT_FOUND',
        });
      }
      if (state.account_status === 'FAILED') {
        throw validationError('Cannot promote a failed account. Reset the challenge first.');
      }

      const currentPhase = resolveActivePhase(state);
      if (currentPhase === 'FUNDED') {
        throw validationError('Account is already Funded.');
      }

      const resetCycle = state.reset_cycle ?? 1;
      const existingHistory = Array.isArray(state.phase_history) ? state.phase_history : [];
      const phaseTrades = await propRefereeRepository.findPhaseTrades(
        accountId,
        userId,
        currentPhase,
        resetCycle
      );
      const closedTrades = phaseTrades.filter(
        (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED' && t.net_result !== null
      );
      let phaseNetScaled = 0n;
      const tradingDays = new Set();
      for (const t of closedTrades) {
        phaseNetScaled += toScaledBigInt(t.net_result);
        tradingDays.add(toIsoDate(t.trade_date));
      }

      const alreadyPassed = existingHistory.some(
        (h) => h.phase === currentPhase && (h.resetCycle ?? 1) === resetCycle && h.status === 'PASSED'
      );
      const nextHistory = alreadyPassed
        ? existingHistory
        : [
            ...existingHistory,
            {
              phase: currentPhase,
              resetCycle,
              status: 'PASSED',
              netProfitLoss: Number(fromScaledBigInt(phaseNetScaled, 2)),
              tradingDays: tradingDays.size,
              completedAt: new Date().toISOString(),
            },
          ];

      const hasPhase2Target = Number(state.phase2_target_amount ?? 0) > 0;
      const requestedTarget = body.targetPhase
        ? String(body.targetPhase).trim().toUpperCase()
        : currentPhase === 'PHASE_1' && hasPhase2Target
          ? 'PHASE_2'
          : 'FUNDED';

      if (requestedTarget === 'PHASE_2' && currentPhase === 'PHASE_1') {
        const p2Amount =
          hasPhase2Target ? fromScaledBigInt(toScaledBigInt(state.phase2_target_amount), 4) : null;

        await propRefereeRepository.updateAccountAndRules(accountId, userId, {
          accountType: 'PROP_CHALLENGE',
          accountStatus: 'ACTIVE',
          currentPhase: 'PHASE_2',
          evaluationStage: 'PHASE_2',
          profitTargetAmount: p2Amount,
          failureReason: null,
          endedAt: null,
          phaseHistory: nextHistory,
        });

        if (!alreadyPassed) {
          await propRefereeRepository.insertAchievement(userId, {
            accountId,
            title: `Passed Phase 1 — ${state.name}`,
            category: 'PHASE_1_PASSED',
            firmName: state.prop_firm_name || state.broker_or_firm || null,
            amount: fromScaledBigInt(phaseNetScaled, 2),
          });
        }
      } else {
        await propRefereeRepository.updateAccountAndRules(accountId, userId, {
          accountType: 'PROP_FUNDED',
          accountStatus: 'ACTIVE',
          currentPhase: 'FUNDED',
          evaluationStage: 'FUNDED',
          profitTargetAmount: null,
          profitTargetPercent: null,
          failureReason: null,
          endedAt: null,
          phaseHistory: nextHistory,
        });

        await propRefereeRepository.insertAchievement(userId, {
          accountId,
          title:
            currentPhase === 'PHASE_2'
              ? `Passed Phase 2 & Funded — ${state.name}`
              : `Passed Phase 1 & Funded — ${state.name}`,
          category: 'FUNDED_EARNED',
          firmName: state.prop_firm_name || state.broker_or_firm || null,
          amount: fromScaledBigInt(phaseNetScaled, 2),
        });

        if (
          hasLedger &&
          body.activationFeeAmount !== undefined &&
          body.activationFeeAmount !== null &&
          body.activationFeeAmount !== '' &&
          Number(body.activationFeeAmount) > 0
        ) {
          const feeAmt = normalizeDecimalInput(body.activationFeeAmount, {
            allowNegative: false,
            allowZero: false,
            maxDecimals: 4,
          });
          await ledgerRepository.createExpense(userId, {
            accountId,
            firmName: state.prop_firm_name || state.broker_or_firm || 'Prop Firm',
            expenseType: 'ACTIVATION_FEE',
            amount: feeAmt,
            notes: 'Funded account activation fee',
          });
        }
      }

      const evaluation = await this.getEvaluationByAccount(userId, accountId);
      return { evaluation };
    },
  };
}
