import {
  calculateMoneyRatio,
  divideMoneyByCount,
  fromScaledBigInt,
  toScaledBigInt,
} from '../../utils/money.js';
import {
  RISK_MONITORING_DISCLAIMER,
  computeCoreMetrics,
  evaluateRiskLimits,
} from '../analytics/analytics.calculator.js';

function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function roundNum(val, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(val) + Number.EPSILON) * factor) / factor;
}

function absBigInt(val) {
  return val < 0n ? -val : val;
}

function signedCashflowDeltaScaled(cf) {
  const amtScaled = toScaledBigInt(cf.amount ?? '0');
  if (cf.flow_type === 'DEPOSIT') return amtScaled;
  if (cf.flow_type === 'WITHDRAWAL') return -amtScaled;
  return amtScaled; // ADJUSTMENT can be positive or negative
}

function resolveCreatedMs(row) {
  if (row.closed_at) return new Date(row.closed_at).getTime();
  if (row.created_at) return new Date(row.created_at).getTime();
  return 0;
}

/**
 * Builds unified chronological timeline of equity, net capital invested, and cumulative trading P/L.
 * Computes exact High-Water Mark drawdown and Time-Weighted Return (TWR %) across sub-periods.
 */
export function computeTimelineAndTwr({
  startingBalance = '0',
  createdAt = null,
  closedTrades = [],
  cashflows = [],
}) {
  const startScaled = toScaledBigInt(startingBalance ?? '0');
  const events = [];

  for (const cf of cashflows) {
    events.push({
      kind: 'CASHFLOW',
      date: toIsoDate(cf.flow_date) || toIsoDate(cf.created_at) || '1970-01-01',
      order: 0,
      createdMs: cf.created_at ? new Date(cf.created_at).getTime() : 0,
      id: String(cf.id || ''),
      flowType: cf.flow_type,
      deltaScaled: signedCashflowDeltaScaled(cf),
      investedDeltaScaled:
        cf.flow_type === 'DEPOSIT'
          ? toScaledBigInt(cf.amount ?? '0')
          : cf.flow_type === 'WITHDRAWAL'
            ? -toScaledBigInt(cf.amount ?? '0')
            : 0n,
    });
  }

  for (const t of closedTrades) {
    if (t.status !== 'CLOSED' || t.outcome === 'MISSED' || t.net_result === null) continue;
    events.push({
      kind: 'TRADE',
      date: toIsoDate(t.trade_date) || '1970-01-01',
      order: 1,
      createdMs: resolveCreatedMs(t),
      id: String(t.id || ''),
      pnlScaled: toScaledBigInt(t.net_result),
    });
  }

  events.sort((a, b) => {
    const dc = a.date.localeCompare(b.date);
    if (dc !== 0) return dc;
    if (a.order !== b.order) return a.order - b.order;
    if (a.createdMs !== b.createdMs) return a.createdMs - b.createdMs;
    return a.id.localeCompare(b.id);
  });

  let equityScaled = startScaled;
  let investedScaled = startScaled;
  let cumulativeTradingScaled = 0n;
  let hwmScaled = startScaled;

  // TWR sub-period tracking
  let periodStartEquity = Number(fromScaledBigInt(startScaled, 2));
  let twrFactor = 1;

  const startDate =
    events[0]?.date || toIsoDate(createdAt) || new Date().toISOString().slice(0, 10);

  const series = [
    {
      date: startDate,
      equity: Number(fromScaledBigInt(equityScaled, 2)),
      netCapitalInvested: Number(fromScaledBigInt(investedScaled, 2)),
      cumulativeTradingPnl: 0,
    },
  ];

  for (const ev of events) {
    if (ev.kind === 'CASHFLOW') {
      const preCashflowEq = Number(fromScaledBigInt(equityScaled, 2));
      if (periodStartEquity > 0) {
        twrFactor *= preCashflowEq / periodStartEquity;
      }

      equityScaled += ev.deltaScaled;
      investedScaled += ev.investedDeltaScaled;

      // Shift HWM by cashflow delta so deposits/withdrawals never fabricate or erase trading drawdown
      hwmScaled += ev.deltaScaled;
      if (hwmScaled < equityScaled) {
        hwmScaled = equityScaled;
      }
      if (hwmScaled < 0n) {
        hwmScaled = 0n;
      }
      periodStartEquity = Number(fromScaledBigInt(equityScaled, 2));
    } else {
      equityScaled += ev.pnlScaled;
      cumulativeTradingScaled += ev.pnlScaled;
      if (equityScaled > hwmScaled) {
        hwmScaled = equityScaled;
      }
    }

    series.push({
      date: ev.date,
      equity: Number(fromScaledBigInt(equityScaled, 2)),
      netCapitalInvested: Number(fromScaledBigInt(investedScaled, 2)),
      cumulativeTradingPnl: Number(fromScaledBigInt(cumulativeTradingScaled, 2)),
    });
  }

  // Final TWR sub-period
  const finalEquityNum = Number(fromScaledBigInt(equityScaled, 2));
  if (periodStartEquity > 0) {
    twrFactor *= finalEquityNum / periodStartEquity;
  }
  const timeWeightedReturnPercent =
    closedTrades.length > 0 ? roundNum((twrFactor - 1) * 100, 2) : 0;

  const ddScaled = hwmScaled > equityScaled ? hwmScaled - equityScaled : 0n;
  const hwmNum = Number(fromScaledBigInt(hwmScaled, 2));
  const ddAmtNum = Number(fromScaledBigInt(ddScaled, 2));
  const currentDrawdownPercent =
    hwmNum > 0 ? roundNum((ddAmtNum / hwmNum) * 100, 2) : 0;

  let requiredRecoveryGainPercent = 0;
  if (currentDrawdownPercent > 0 && currentDrawdownPercent < 100) {
    const ddRatio = currentDrawdownPercent / 100;
    requiredRecoveryGainPercent = roundNum((ddRatio / (1 - ddRatio)) * 100, 2);
  } else if (currentDrawdownPercent >= 100) {
    requiredRecoveryGainPercent = 100;
  }

  return {
    series,
    highWaterMark: hwmNum,
    currentDrawdownAmount: ddAmtNum,
    currentDrawdownPercent,
    requiredRecoveryGainPercent,
    timeWeightedReturnPercent,
  };
}

/**
 * Builds monthly return heatmap grouped by year -> months (1..12) + YTD totals.
 */
export function buildMonthlyReturnHeatmap(closedTrades = [], baseCapitalNum = 0) {
  const yearMap = new Map();

  for (const t of closedTrades) {
    if (t.status !== 'CLOSED' || t.outcome === 'MISSED' || t.net_result === null) continue;
    const d = toIsoDate(t.trade_date);
    if (!d || d.length < 7) continue;
    const year = Number(d.slice(0, 4));
    const month = Number(d.slice(5, 7));
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) continue;

    if (!yearMap.has(year)) {
      const months = {};
      for (let m = 1; m <= 12; m += 1) {
        months[m] = { pnlScaled: 0n, tradesCount: 0 };
      }
      yearMap.set(year, { year, months, ytdScaled: 0n });
    }
    const entry = yearMap.get(year);
    const netScaled = toScaledBigInt(t.net_result);
    entry.months[month].pnlScaled += netScaled;
    entry.months[month].tradesCount += 1;
    entry.ytdScaled += netScaled;
  }

  return [...yearMap.values()]
    .sort((a, b) => b.year - a.year)
    .map((yr) => {
      const months = {};
      for (let m = 1; m <= 12; m += 1) {
        const cell = yr.months[m];
        const pnl = Number(fromScaledBigInt(cell.pnlScaled, 2));
        const returnPercent =
          baseCapitalNum > 0 && cell.tradesCount > 0
            ? roundNum((pnl / baseCapitalNum) * 100, 2)
            : 0;
        months[m] = {
          pnl,
          returnPercent,
          tradesCount: cell.tradesCount,
        };
      }
      const ytdPnl = Number(fromScaledBigInt(yr.ytdScaled, 2));
      const ytdReturnPercent =
        baseCapitalNum > 0 ? roundNum((ytdPnl / baseCapitalNum) * 100, 2) : 0;
      return {
        year: yr.year,
        months,
        ytdPnl,
        ytdReturnPercent,
      };
    });
}

/**
 * Computes Broker Fee & Swap Drag using exact BigInt arithmetic.
 */
export function computeBrokerFees(closedTrades = [], netTradingPnlStr = '0.00') {
  let commScaled = 0n;
  let swapScaled = 0n;

  for (const t of closedTrades) {
    if (t.status !== 'CLOSED' || t.outcome === 'MISSED') continue;
    if (t.commission !== null && t.commission !== undefined) {
      commScaled += absBigInt(toScaledBigInt(t.commission));
    }
    if (t.swap !== null && t.swap !== undefined) {
      swapScaled += absBigInt(toScaledBigInt(t.swap));
    }
  }

  const totalFeesScaled = commScaled + swapScaled;
  const netScaled = toScaledBigInt(netTradingPnlStr);
  const grossScaled = netScaled + totalFeesScaled;

  const totalCommission = Number(fromScaledBigInt(commScaled, 2));
  const totalSwap = Number(fromScaledBigInt(swapScaled, 2));
  const totalFees = Number(fromScaledBigInt(totalFeesScaled, 2));
  const grossTradingPnl = Number(fromScaledBigInt(grossScaled, 2));

  let feeDragPercent = 0;
  if (totalFees > 0) {
    if (grossTradingPnl > 0) {
      feeDragPercent = roundNum((totalFees / grossTradingPnl) * 100, 2);
    } else {
      feeDragPercent = 100;
    }
  }

  return {
    totalCommission,
    totalSwap,
    totalFees,
    grossTradingPnl,
    feeDragPercent,
  };
}

/**
 * Computes Personal Growth Target progress, 25/50/75/100% milestones, and estimated trades to goal.
 */
export function computeGoalProgress({
  targetBalanceRaw,
  startingBalanceNum,
  currentBalanceNum,
  expectancyDollar,
  totalClosedTrades,
}) {
  if (targetBalanceRaw === null || targetBalanceRaw === undefined || targetBalanceRaw === '') {
    return null;
  }

  const targetBalance = Number(fromScaledBigInt(toScaledBigInt(targetBalanceRaw), 2));
  const baseline = targetBalance > startingBalanceNum ? startingBalanceNum : 0;
  const span = targetBalance - baseline;
  const rawPct =
    span > 0
      ? ((currentBalanceNum - baseline) / span) * 100
      : currentBalanceNum >= targetBalance
        ? 100
        : 0;

  const progressPercent = roundNum(Math.max(0, Math.min(100, rawPct)), 1);
  const amountRemaining = roundNum(Math.max(0, targetBalance - currentBalanceNum), 2);
  const milestones = [25, 50, 75, 100];
  const milestoneCheckpoints = milestones.map((percent) => {
    const targetAmount = roundNum(baseline + span * (percent / 100), 2);
    return {
      percent,
      targetAmount,
      reached: currentBalanceNum >= targetAmount,
    };
  });

  let estimatedTradesToGoal = null;
  let estimateStatus = 'OK';
  if (amountRemaining <= 0) {
    estimatedTradesToGoal = 0;
    estimateStatus = 'GOAL_REACHED';
  } else if (!totalClosedTrades || totalClosedTrades <= 0 || expectancyDollar === null) {
    estimateStatus = 'INSUFFICIENT_DATA';
  } else if (expectancyDollar <= 0) {
    estimateStatus = 'NEGATIVE_EXPECTANCY';
  } else {
    estimatedTradesToGoal = Math.ceil(amountRemaining / expectancyDollar);
  }

  return {
    targetBalance,
    baselineBalance: baseline,
    amountRemaining,
    progressPercent,
    rawProgressPercent: roundNum(Math.max(0, rawPct), 1),
    milestones,
    milestoneCheckpoints,
    expectancyDollar,
    estimatedTradesToGoal,
    estimateStatus,
  };
}

function buildRiskSettingsRow(row) {
  if (!row.risk_settings_id) return null;
  return {
    id: row.risk_settings_id,
    max_risk_per_trade_percent: row.max_risk_per_trade_percent,
    max_risk_per_trade_amount: row.max_risk_per_trade_amount,
    max_daily_loss_amount: row.max_daily_loss_amount,
    max_daily_loss_percent: row.max_daily_loss_percent,
    max_weekly_loss_amount: row.max_weekly_loss_amount,
    max_overall_drawdown_amount: row.max_overall_drawdown_amount,
    max_overall_drawdown_percent: row.max_overall_drawdown_percent,
    max_trades_per_day: row.max_trades_per_day,
    max_consecutive_losses: row.max_consecutive_losses,
    min_risk_reward_target: row.min_risk_reward_target,
  };
}

function resolveLimitNum(explicitAmount, explicitPercent, baseBalance) {
  if (explicitAmount !== null && explicitAmount !== undefined) {
    return Number(fromScaledBigInt(toScaledBigInt(explicitAmount), 2));
  }
  if (explicitPercent !== null && explicitPercent !== undefined && baseBalance > 0) {
    return roundNum((baseBalance * Number(explicitPercent)) / 100, 2);
  }
  return null;
}

function guardrailStatus(used, limit) {
  if (limit === null || limit === undefined || limit <= 0) return 'UNCONFIGURED';
  if (used >= limit) return 'BREACHED';
  if (used >= limit * 0.8) return 'CAUTION';
  return 'OK';
}

export function formatCashflowRow(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name ?? null,
    accountType: row.account_type ?? null,
    brokerOrFirmName: row.broker_or_firm ?? null,
    currency: row.currency ?? 'USD',
    flowType: row.flow_type,
    amount: Number(fromScaledBigInt(toScaledBigInt(row.amount ?? '0'), 2)),
    flowDate: toIsoDate(row.flow_date),
    method: row.method || null,
    notes: row.notes || null,
    createdAt: row.created_at ?? null,
  };
}

/**
 * Evaluates one personal LIVE or DEMO account into the full enriched Command Center payload.
 */
export function evaluatePersonalAccount(
  row,
  allTrades = [],
  accountCashflows = [],
  referenceDate = new Date().toISOString().slice(0, 10)
) {
  const closedTrades = allTrades.filter(
    (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED' && t.net_result !== null
  );

  const startingBalScaled = toScaledBigInt(row.starting_balance ?? '0');
  const startingBalanceStr = fromScaledBigInt(startingBalScaled, 2);
  const startingBalanceNum = Number(startingBalanceStr);

  let addDepositsScaled = 0n;
  let withdrawalsScaled = 0n;
  let adjustmentsScaled = 0n;

  for (const cf of accountCashflows) {
    const amtScaled = toScaledBigInt(cf.amount ?? '0');
    if (cf.flow_type === 'DEPOSIT') addDepositsScaled += amtScaled;
    else if (cf.flow_type === 'WITHDRAWAL') withdrawalsScaled += amtScaled;
    else if (cf.flow_type === 'ADJUSTMENT') adjustmentsScaled += amtScaled;
  }

  const totalDepositedScaled = startingBalScaled + addDepositsScaled;
  const netCapitalInvestedScaled = totalDepositedScaled - withdrawalsScaled;
  const netCashflowScaled = addDepositsScaled - withdrawalsScaled + adjustmentsScaled;

  const core = computeCoreMetrics(closedTrades, { startingBalance: startingBalanceStr });
  const tradingNetScaled = toScaledBigInt(core.netProfitLoss ?? '0');
  const currentBalanceScaled = startingBalScaled + netCashflowScaled + tradingNetScaled;

  const currentBalanceStr = fromScaledBigInt(currentBalanceScaled, 2);
  const currentBalanceNum = Number(currentBalanceStr);
  const netTradingPnlNum = Number(core.netProfitLoss ?? 0);

  const additionalDeposits = Number(fromScaledBigInt(addDepositsScaled, 2));
  const totalDeposited = Number(fromScaledBigInt(totalDepositedScaled, 2));
  const totalWithdrawn = Number(fromScaledBigInt(withdrawalsScaled, 2));
  const netAdjustments = Number(fromScaledBigInt(adjustmentsScaled, 2));
  const netCapitalInvested = Number(fromScaledBigInt(netCapitalInvestedScaled, 2));
  const netCashflow = Number(fromScaledBigInt(netCashflowScaled, 2));

  const principalRecoveryPercent =
    totalDeposited > 0 ? roundNum((totalWithdrawn / totalDeposited) * 100, 1) : 0;
  const isHouseMoney = totalDeposited > 0 && totalWithdrawn >= totalDeposited;

  const cashflowsSummary = {
    startingBalance: startingBalanceNum,
    additionalDeposits,
    totalDeposited,
    totalWithdrawn,
    netAdjustments,
    netCashflow,
    netCapitalInvested,
    principalRecoveryPercent,
    isHouseMoney,
  };

  // Timeline, TWR %, HWM & Drawdown Recovery
  const timeline = computeTimelineAndTwr({
    startingBalance: startingBalanceStr,
    createdAt: row.created_at,
    closedTrades,
    cashflows: accountCashflows,
  });

  const absoluteReturnPercent =
    totalDeposited > 0 ? roundNum((netTradingPnlNum / totalDeposited) * 100, 2) : 0;

  let totalR = 0;
  let rCount = 0;
  for (const t of closedTrades) {
    if (t.r_multiple !== null && t.r_multiple !== undefined) {
      totalR += Number(t.r_multiple);
      rCount += 1;
    }
  }
  const avgR = rCount > 0 ? roundNum(totalR / rCount, 2) : null;

  const expectancyStr =
    core.totalClosedTrades > 0
      ? divideMoneyByCount(core.netProfitLoss, core.totalClosedTrades)
      : null;
  const expectancyDollar = expectancyStr !== null ? Number(expectancyStr) : null;

  const returns = {
    absoluteReturnPercent,
    timeWeightedReturnPercent: timeline.timeWeightedReturnPercent,
    profitFactor: core.profitFactor !== null ? Number(core.profitFactor) : null,
    profitFactorStatus: core.profitFactorStatus,
    winRate: core.winRate !== null ? Number(core.winRate) : 0,
    totalClosedTrades: core.totalClosedTrades,
    avgWin: core.averageWin !== null ? Number(core.averageWin) : null,
    avgLoss: core.averageLoss !== null ? Number(core.averageLoss) : null,
    avgR,
    expectancyDollar,
  };

  const fees = computeBrokerFees(closedTrades, core.netProfitLoss);

  // Risk Guardrails from risk_settings
  const riskSettings = buildRiskSettingsRow(row);
  const drawdownStats = {
    maxDrawdownAmount: timeline.currentDrawdownAmount.toFixed(2),
    maxDrawdownPercent: timeline.currentDrawdownPercent.toFixed(2),
    currentDrawdownAmount: timeline.currentDrawdownAmount.toFixed(2),
    currentConsecutiveLosses: 0,
    maxConsecutiveLosses: 0,
  };

  // Compute current & max consecutive losses chronologically
  const orderedTrades = [...closedTrades].sort((a, b) => {
    const dc = (toIsoDate(a.trade_date) || '').localeCompare(toIsoDate(b.trade_date) || '');
    return dc !== 0 ? dc : resolveCreatedMs(a) - resolveCreatedMs(b);
  });
  let curConsec = 0;
  let maxConsec = 0;
  for (const t of orderedTrades) {
    const n = toScaledBigInt(t.net_result);
    if (n < 0n) {
      curConsec += 1;
      if (curConsec > maxConsec) maxConsec = curConsec;
    } else if (n > 0n) {
      curConsec = 0;
    }
  }
  drawdownStats.currentConsecutiveLosses = curConsec;
  drawdownStats.maxConsecutiveLosses = maxConsec;

  const riskEval = evaluateRiskLimits({
    allTrades,
    riskSettings,
    drawdownStats,
    referenceDate,
  });

  const todayLossScaled =
    toScaledBigInt(riskEval.todayNetProfitLoss) < 0n
      ? -toScaledBigInt(riskEval.todayNetProfitLoss)
      : 0n;
  const weekLossScaled =
    toScaledBigInt(riskEval.currentWeekNetProfitLoss) < 0n
      ? -toScaledBigInt(riskEval.currentWeekNetProfitLoss)
      : 0n;

  const dailyUsed = Number(fromScaledBigInt(todayLossScaled, 2));
  const weeklyUsed = Number(fromScaledBigInt(weekLossScaled, 2));
  const dailyLimitAmt = resolveLimitNum(
    row.max_daily_loss_amount,
    row.max_daily_loss_percent,
    startingBalanceNum
  );
  const dailyLimitPct =
    row.max_daily_loss_percent !== null && row.max_daily_loss_percent !== undefined
      ? Number(row.max_daily_loss_percent)
      : dailyLimitAmt && startingBalanceNum > 0
        ? roundNum((dailyLimitAmt / startingBalanceNum) * 100, 2)
        : null;

  const weeklyLimitAmt = resolveLimitNum(row.max_weekly_loss_amount, null, startingBalanceNum);
  const overallLimitAmt = resolveLimitNum(
    row.max_overall_drawdown_amount,
    row.max_overall_drawdown_percent,
    timeline.highWaterMark || startingBalanceNum
  );
  const overallLimitPct =
    row.max_overall_drawdown_percent !== null && row.max_overall_drawdown_percent !== undefined
      ? Number(row.max_overall_drawdown_percent)
      : overallLimitAmt && (timeline.highWaterMark || startingBalanceNum) > 0
        ? roundNum((overallLimitAmt / (timeline.highWaterMark || startingBalanceNum)) * 100, 2)
        : null;

  const riskGuardrails = {
    dailyLoss: {
      usedAmount: dailyUsed,
      usedPercent:
        dailyLimitAmt && dailyLimitAmt > 0 ? roundNum((dailyUsed / dailyLimitAmt) * 100, 1) : 0,
      limitAmount: dailyLimitAmt,
      limitPercent: dailyLimitPct,
      status: guardrailStatus(dailyUsed, dailyLimitAmt),
    },
    weeklyLoss: {
      usedAmount: weeklyUsed,
      limitAmount: weeklyLimitAmt,
      status: guardrailStatus(weeklyUsed, weeklyLimitAmt),
    },
    overallDrawdown: {
      usedAmount: timeline.currentDrawdownAmount,
      usedPercent:
        overallLimitAmt && overallLimitAmt > 0
          ? roundNum((timeline.currentDrawdownAmount / overallLimitAmt) * 100, 1)
          : timeline.currentDrawdownPercent,
      limitAmount: overallLimitAmt,
      limitPercent: overallLimitPct,
      status: guardrailStatus(timeline.currentDrawdownAmount, overallLimitAmt),
    },
    tradesToday: {
      count: riskEval.tradesTodayCount,
      limit: row.max_trades_per_day ?? null,
      status: guardrailStatus(riskEval.tradesTodayCount, row.max_trades_per_day),
    },
    consecutiveLosses: {
      current: curConsec,
      limit: row.max_consecutive_losses ?? null,
      status: guardrailStatus(curConsec, row.max_consecutive_losses),
    },
  };

  const guardrailStatuses = [
    riskGuardrails.dailyLoss.status,
    riskGuardrails.weeklyLoss.status,
    riskGuardrails.overallDrawdown.status,
    riskGuardrails.tradesToday.status,
    riskGuardrails.consecutiveLosses.status,
  ];
  const breachedCount = guardrailStatuses.filter((s) => s === 'BREACHED').length;
  const cautionCount = guardrailStatuses.filter((s) => s === 'CAUTION').length;

  let healthStatus = 'HEALTHY';
  if (riskGuardrails.consecutiveLosses.status === 'BREACHED' || breachedCount >= 2) {
    healthStatus = 'COOL_OFF';
  } else if (breachedCount >= 1) {
    healthStatus = 'AT_LIMIT';
  } else if (cautionCount >= 1 || timeline.currentDrawdownPercent >= 10) {
    healthStatus = 'CAUTION';
  }

  // Position sizing & survival strip
  let riskPerTradePercent =
    row.max_risk_per_trade_percent !== null && row.max_risk_per_trade_percent !== undefined
      ? Number(row.max_risk_per_trade_percent)
      : null;
  let oneRDollarRisk =
    row.max_risk_per_trade_amount !== null && row.max_risk_per_trade_amount !== undefined
      ? Number(fromScaledBigInt(toScaledBigInt(row.max_risk_per_trade_amount), 2))
      : null;

  if (oneRDollarRisk === null && riskPerTradePercent !== null && currentBalanceNum > 0) {
    oneRDollarRisk = roundNum((currentBalanceNum * riskPerTradePercent) / 100, 2);
  }
  if (riskPerTradePercent === null && oneRDollarRisk !== null && currentBalanceNum > 0) {
    riskPerTradePercent = roundNum((oneRDollarRisk / currentBalanceNum) * 100, 2);
  }

  const remainingDdBudget =
    overallLimitAmt !== null
      ? Math.max(0, overallLimitAmt - timeline.currentDrawdownAmount)
      : Math.max(0, currentBalanceNum);
  const lossStreakBufferCount =
    oneRDollarRisk && oneRDollarRisk > 0 ? Math.floor(remainingDdBudget / oneRDollarRisk) : null;

  let estimatedRiskOfRuinPercent = null;
  if (core.totalClosedTrades >= 3 && oneRDollarRisk && oneRDollarRisk > 0) {
    const p = returns.winRate / 100;
    const payoff =
      returns.avgWin && returns.avgLoss && returns.avgLoss > 0
        ? returns.avgWin / returns.avgLoss
        : 1;
    const edge = p * payoff - (1 - p);
    const units = Math.max(5, Math.min(40, lossStreakBufferCount || 20));
    if (edge <= 0) {
      estimatedRiskOfRuinPercent = 99.9;
    } else if (edge >= 1) {
      estimatedRiskOfRuinPercent = 0;
    } else {
      const ror = ((1 - edge) / (1 + edge)) ** units;
      estimatedRiskOfRuinPercent = roundNum(Math.max(0, Math.min(99.9, ror * 100)), 2);
    }
  }

  const positionSizing = {
    riskPerTradePercent,
    oneRDollarRisk,
    lossStreakBufferCount,
    estimatedRiskOfRuinPercent,
  };

  const drawdownAndHealth = {
    highWaterMark: timeline.highWaterMark,
    currentDrawdownAmount: timeline.currentDrawdownAmount,
    currentDrawdownPercent: timeline.currentDrawdownPercent,
    requiredRecoveryGainPercent: timeline.requiredRecoveryGainPercent,
    healthStatus,
    riskGuardrails,
    positionSizing,
  };

  const goalProgress = computeGoalProgress({
    targetBalanceRaw: row.target_balance,
    startingBalanceNum,
    currentBalanceNum,
    expectancyDollar,
    totalClosedTrades: core.totalClosedTrades,
  });

  const sparkline = timeline.series.slice(-25).map((pt) => ({
    date: pt.date,
    equity: pt.equity,
  }));

  return {
    id: row.account_id,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    brokerOrFirmName: row.broker_or_firm || null,
    connectionMethod: row.connection_method || 'MANUAL',
    marketCategory: row.market_category ?? null,
    mt5Login: row.mt5_login ?? null,
    mt5Server: row.mt5_server ?? null,
    currency: row.currency || 'USD',
    status: row.account_status,
    notes: row.notes ?? null,
    includeInAggregates: row.include_in_aggregates !== false,
    createdAt: row.created_at ?? null,
    startingBalance: startingBalanceStr,
    initialBalance: startingBalanceStr,
    targetBalance: goalProgress ? goalProgress.targetBalance : null,
    currentBalance: currentBalanceStr,
    netProfitLoss: core.netProfitLoss,
    openTradesCount: allTrades.filter((t) => t.status === 'OPEN').length,
    cashflowsSummary,
    returns,
    fees,
    drawdownAndHealth,
    goalProgress,
    sparkline,
    riskSettings: riskSettings
      ? {
          maxRiskPerTradePercent: row.max_risk_per_trade_percent,
          maxRiskPerTradeAmount: row.max_risk_per_trade_amount,
          maxDailyLossAmount: row.max_daily_loss_amount,
          maxDailyLossPercent: row.max_daily_loss_percent,
          maxWeeklyLossAmount: row.max_weekly_loss_amount,
          maxOverallDrawdownAmount: row.max_overall_drawdown_amount,
          maxOverallDrawdownPercent: row.max_overall_drawdown_percent,
          maxTradesPerDay: row.max_trades_per_day,
          maxConsecutiveLosses: row.max_consecutive_losses,
          minRiskRewardTarget: row.min_risk_reward_target,
        }
      : null,
    disclaimer: RISK_MONITORING_DISCLAIMER,
    _timelineSeries: timeline.series,
  };
}

function summarizeGroupStats(accountRows, tradesByAccount) {
  let closedTradesCount = 0;
  let wins = 0;
  let netScaled = 0n;
  let grossProfitScaled = 0n;
  let grossLossScaled = 0n;
  let totalR = 0;
  let rCount = 0;
  let complianceTracked = 0;
  let complianceFollowed = 0;

  for (const acc of accountRows) {
    const list = tradesByAccount.get(acc.accountId) || [];
    for (const t of list) {
      if (t.status !== 'CLOSED' || t.outcome === 'MISSED' || t.net_result === null) continue;
      closedTradesCount += 1;
      const n = toScaledBigInt(t.net_result);
      netScaled += n;
      if (t.outcome === 'WIN' || (t.outcome !== 'BREAK_EVEN' && n > 0n)) {
        wins += 1;
        if (n > 0n) grossProfitScaled += n;
      } else if (t.outcome === 'LOSS' || (t.outcome !== 'BREAK_EVEN' && n < 0n)) {
        if (n < 0n) grossLossScaled += -n;
      } else if (n > 0n) {
        grossProfitScaled += n;
      } else if (n < 0n) {
        grossLossScaled += -n;
      }

      if (t.r_multiple !== null && t.r_multiple !== undefined) {
        totalR += Number(t.r_multiple);
        rCount += 1;
      }
      if (t.plan_compliance === true || t.plan_compliance === false) {
        complianceTracked += 1;
        if (t.plan_compliance === true) complianceFollowed += 1;
      }
    }
  }

  const netPnl = Number(fromScaledBigInt(netScaled, 2));
  const winRate = closedTradesCount > 0 ? roundNum((wins / closedTradesCount) * 100, 1) : 0;
  const expectancy = closedTradesCount > 0 ? roundNum(netPnl / closedTradesCount, 2) : 0;
  const avgR = rCount > 0 ? roundNum(totalR / rCount, 2) : null;
  const profitFactor =
    grossLossScaled > 0n
      ? Number(
          calculateMoneyRatio(
            fromScaledBigInt(grossProfitScaled, 2),
            fromScaledBigInt(grossLossScaled, 2),
            2
          )
        )
      : null;
  const ruleAdherencePercent =
    complianceTracked > 0 ? roundNum((complianceFollowed / complianceTracked) * 100, 1) : null;

  return {
    accounts: accountRows.length,
    closedTrades: closedTradesCount,
    winRate,
    netPnl,
    expectancy,
    avgR,
    profitFactor,
    ruleAdherencePercent,
  };
}

/**
 * Builds Portfolio Summary, Currency Conflict grouping (BR-012), Broker Comparison,
 * Demo vs Live Psychology Gap, Equity vs Deposits, and Monthly Heatmap.
 */
export function buildCommandCenterPayload({
  evaluatedAccounts = [],
  rawAccountRows = [],
  tradesByAccount = new Map(),
  cashflowsByAccount = new Map(),
}) {
  const activeAccounts = evaluatedAccounts.filter((a) => a.status !== 'ARCHIVED');
  const liveCount = activeAccounts.filter((a) => a.accountType === 'LIVE').length;
  const demoCount = activeAccounts.filter((a) => a.accountType === 'DEMO').length;

  // Respect includeInAggregates when computing combined monetary aggregates (fallback to all scoped if none included)
  const aggregateAccounts = evaluatedAccounts.filter((a) => a.includeInAggregates !== false);
  const poolForMoney = aggregateAccounts.length > 0 ? aggregateAccounts : evaluatedAccounts;

  const currencies = [...new Set(poolForMoney.map((a) => a.currency).filter(Boolean))];
  const currencyConflict = currencies.length > 1;
  const singleCurrency = currencyConflict ? null : currencies[0] || 'USD';

  // Group byCurrency for BR-012
  const byCurrency = {};
  for (const curr of currencies) {
    const currAccs = poolForMoney.filter((a) => a.currency === curr);
    let bal = 0n;
    let pnl = 0n;
    let dep = 0n;
    let wdr = 0n;
    for (const a of currAccs) {
      bal += toScaledBigInt(a.currentBalance);
      pnl += toScaledBigInt(a.netProfitLoss);
      dep += toScaledBigInt(a.cashflowsSummary.totalDeposited);
      wdr += toScaledBigInt(a.cashflowsSummary.totalWithdrawn);
    }
    byCurrency[curr] = {
      currency: curr,
      accountCount: currAccs.length,
      combinedCurrentBalance: Number(fromScaledBigInt(bal, 2)),
      combinedNetTradingPnl: Number(fromScaledBigInt(pnl, 2)),
      totalDeposited: Number(fromScaledBigInt(dep, 2)),
      totalWithdrawn: Number(fromScaledBigInt(wdr, 2)),
      netCapitalInvested: Number(fromScaledBigInt(dep - wdr, 2)),
    };
  }

  let combinedStartingScaled = 0n;
  let combinedBalScaled = 0n;
  let combinedPnlScaled = 0n;
  let totalDepositedScaled = 0n;
  let totalWithdrawnScaled = 0n;

  const scopedTrades = [];
  const scopedCashflows = [];
  for (const acc of poolForMoney) {
    combinedStartingScaled += toScaledBigInt(acc.startingBalance);
    combinedBalScaled += toScaledBigInt(acc.currentBalance);
    combinedPnlScaled += toScaledBigInt(acc.netProfitLoss);
    totalDepositedScaled += toScaledBigInt(acc.cashflowsSummary.totalDeposited);
    totalWithdrawnScaled += toScaledBigInt(acc.cashflowsSummary.totalWithdrawn);
    scopedTrades.push(...(tradesByAccount.get(acc.accountId) || []));
    scopedCashflows.push(...(cashflowsByAccount.get(acc.accountId) || []));
  }

  const combinedCurrentBalance = currencyConflict
    ? null
    : Number(fromScaledBigInt(combinedBalScaled, 2));
  const combinedNetTradingPnl = currencyConflict
    ? null
    : Number(fromScaledBigInt(combinedPnlScaled, 2));
  const combinedStartingCapital = currencyConflict
    ? null
    : Number(fromScaledBigInt(combinedStartingScaled, 2));
  const totalDeposited = currencyConflict ? null : Number(fromScaledBigInt(totalDepositedScaled, 2));
  const totalWithdrawn = currencyConflict ? null : Number(fromScaledBigInt(totalWithdrawnScaled, 2));
  const netCapitalInvested =
    totalDeposited !== null && totalWithdrawn !== null
      ? roundNum(totalDeposited - totalWithdrawn, 2)
      : null;

  const principalRecoveryPercent =
    !currencyConflict && totalDeposited > 0
      ? roundNum((totalWithdrawn / totalDeposited) * 100, 1)
      : 0;
  const isHouseMoney = !currencyConflict && totalDeposited > 0 && totalWithdrawn >= totalDeposited;
  const absoluteReturnPercent =
    !currencyConflict && totalDeposited > 0
      ? roundNum((combinedNetTradingPnl / totalDeposited) * 100, 2)
      : 0;

  const portfolioTimeline =
    !currencyConflict && poolForMoney.length > 0
      ? computeTimelineAndTwr({
          startingBalance: fromScaledBigInt(combinedStartingScaled, 2),
          createdAt: rawAccountRows[0]?.created_at,
          closedTrades: scopedTrades,
          cashflows: scopedCashflows,
        })
      : {
          series: [],
          timeWeightedReturnPercent: 0,
        };

  const brokerFees = currencyConflict
    ? {
        totalCommission: null,
        totalSwap: null,
        totalFees: null,
        grossTradingPnl: null,
        feeDragPercent: null,
      }
    : computeBrokerFees(scopedTrades, fromScaledBigInt(combinedPnlScaled, 2));

  const monthlyHeatmap =
    !currencyConflict
      ? buildMonthlyReturnHeatmap(scopedTrades, totalDeposited || combinedStartingCapital || 0)
      : [];

  // Broker Comparison (grouped by brokerOrFirmName)
  const brokerMap = new Map();
  for (const acc of evaluatedAccounts) {
    const brokerName = acc.brokerOrFirmName || 'Personal Broker';
    if (!brokerMap.has(brokerName)) {
      brokerMap.set(brokerName, {
        brokerName,
        accounts: [],
        trades: [],
      });
    }
    brokerMap.get(brokerName).accounts.push(acc);
    brokerMap.get(brokerName).trades.push(...(tradesByAccount.get(acc.accountId) || []));
  }

  const brokerComparison = [...brokerMap.values()].map((b) => {
    const bCurrencies = [...new Set(b.accounts.map((a) => a.currency))];
    const mixed = bCurrencies.length > 1;
    let bal = 0n;
    let pnl = 0n;
    let wins = 0;
    let totalTrades = 0;
    let gp = 0n;
    let gl = 0n;

    for (const a of b.accounts) {
      bal += toScaledBigInt(a.currentBalance);
      pnl += toScaledBigInt(a.netProfitLoss);
    }
    for (const t of b.trades) {
      if (t.status !== 'CLOSED' || t.outcome === 'MISSED' || t.net_result === null) continue;
      totalTrades += 1;
      const n = toScaledBigInt(t.net_result);
      if (t.outcome === 'WIN' || (t.outcome !== 'BREAK_EVEN' && n > 0n)) {
        wins += 1;
        if (n > 0n) gp += n;
      } else if (t.outcome === 'LOSS' || (t.outcome !== 'BREAK_EVEN' && n < 0n)) {
        if (n < 0n) gl += -n;
      } else if (n > 0n) {
        gp += n;
      } else if (n < 0n) {
        gl += -n;
      }
    }

    const fees = mixed
      ? { totalCommission: null, totalSwap: null, totalFees: null, feeDragPercent: null }
      : computeBrokerFees(b.trades, fromScaledBigInt(pnl, 2));

    const winRate = totalTrades > 0 ? roundNum((wins / totalTrades) * 100, 1) : 0;
    const profitFactor =
      !mixed && gl > 0n
        ? Number(calculateMoneyRatio(fromScaledBigInt(gp, 2), fromScaledBigInt(gl, 2), 2))
        : null;
    const avgFeePerTrade =
      !mixed && totalTrades > 0 && fees.totalFees !== null
        ? roundNum(fees.totalFees / totalTrades, 2)
        : 0;

    return {
      brokerName: b.brokerName,
      currency: mixed ? null : bCurrencies[0] || 'USD',
      currencyConflict: mixed,
      accountCount: b.accounts.length,
      combinedBalance: mixed ? null : Number(fromScaledBigInt(bal, 2)),
      netPnl: mixed ? null : Number(fromScaledBigInt(pnl, 2)),
      winRate,
      profitFactor,
      totalTrades,
      totalCommission: fees.totalCommission,
      totalSwap: fees.totalSwap,
      totalFees: fees.totalFees,
      avgFeePerTrade,
      feeDragPercent: fees.feeDragPercent,
    };
  });

  // Demo vs Live Psychology Gap (always uses all user's LIVE vs DEMO accounts)
  const allLiveAccs = evaluatedAccounts.filter((a) => a.accountType === 'LIVE');
  const allDemoAccs = evaluatedAccounts.filter((a) => a.accountType === 'DEMO');
  const demoVsLiveComparison = {
    hasBoth: allLiveAccs.length > 0 && allDemoAccs.length > 0,
    demo: summarizeGroupStats(allDemoAccs, tradesByAccount),
    live: summarizeGroupStats(allLiveAccs, tradesByAccount),
  };

  const sortedScopedCashflows = [...scopedCashflows]
    .sort((a, b) => {
      const da = toIsoDate(a.flow_date) || '';
      const db = toIsoDate(b.flow_date) || '';
      if (da !== db) return db.localeCompare(da);
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    })
    .map(formatCashflowRow);

  return {
    disclaimer: RISK_MONITORING_DISCLAIMER,
    currencyConflict,
    currency: singleCurrency,
    byCurrency,
    summary: {
      activeAccountCount: activeAccounts.length,
      liveAccountCount: liveCount,
      demoAccountCount: demoCount,
      combinedCurrentBalance,
      combinedNetTradingPnl,
      combinedStartingCapital,
      totalDeposited,
      totalWithdrawn,
      netCapitalInvested,
      principalRecoveryPercent,
      isHouseMoney,
      absoluteReturnPercent,
      timeWeightedReturnPercent: portfolioTimeline.timeWeightedReturnPercent,
      brokerFees,
    },
    equityVsDepositsSeries: portfolioTimeline.series,
    monthlyHeatmap,
    brokerComparison,
    demoVsLiveComparison,
    cashflows: sortedScopedCashflows,
    accounts: evaluatedAccounts.map(({ _timelineSeries, ...rest }) => rest),
  };
}
