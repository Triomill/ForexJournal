import {
  addMoney,
  calculateMoneyRatio,
  calculatePercentage,
  compareMoney,
  divideMoneyByCount,
  fromScaledBigInt,
  subtractMoney,
  toScaledBigInt,
} from '../../utils/money.js';

export const RISK_MONITORING_DISCLAIMER =
  'Journal-based calculations reflect recorded trades only. Actual broker or prop firm equity, floating P/L, and enforced restrictions may differ.';

function formatMoney(value) {
  return fromScaledBigInt(toScaledBigInt(value ?? '0'), 2);
}

function toIsoDate(dateVal) {
  if (dateVal instanceof Date) {
    return dateVal.toISOString().slice(0, 10);
  }
  return String(dateVal).slice(0, 10);
}

function sortTradesChronologically(trades) {
  return [...trades].sort((a, b) => {
    const dateA = toIsoDate(a.trade_date);
    const dateB = toIsoDate(b.trade_date);
    if (dateA !== dateB) return dateA.localeCompare(dateB);

    const closedA = a.closed_at ? new Date(a.closed_at).getTime() : 0;
    const closedB = b.closed_at ? new Date(b.closed_at).getTime() : 0;
    if (closedA !== closedB) return closedA - closedB;

    const createdA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const createdB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return createdA - createdB;
  });
}

/**
 * Computes Section 17.1-17.7 core closed-trade performance metrics.
 * Only CLOSED trades contribute (BR-010). Missing ratios return null (Section 17.10).
 */
export function computeCoreMetrics(closedTrades, { startingBalance = null } = {}) {
  let winningTrades = 0;
  let losingTrades = 0;
  let breakEvenTrades = 0;
  let grossProfitScaled = 0n;
  let grossLossScaled = 0n;
  let netScaled = 0n;
  let bestScaled = null;
  let worstScaled = null;

  for (const trade of closedTrades) {
    if (
      trade.status !== 'CLOSED' ||
      trade.outcome === 'MISSED' ||
      trade.net_result === null ||
      trade.net_result === undefined
    ) {
      continue;
    }

    const net = toScaledBigInt(trade.net_result);
    netScaled += net;

    if (bestScaled === null || net > bestScaled) bestScaled = net;
    if (worstScaled === null || net < worstScaled) worstScaled = net;

    if (trade.outcome === 'BREAK_EVEN') {
      breakEvenTrades += 1;
      if (net > 0n) {
        grossProfitScaled += net;
      } else if (net < 0n) {
        grossLossScaled += -net;
      }
    } else if (net > 0n) {
      winningTrades += 1;
      grossProfitScaled += net;
    } else if (net < 0n) {
      losingTrades += 1;
      grossLossScaled += -net;
    } else {
      breakEvenTrades += 1;
    }
  }

  const totalClosedTrades = winningTrades + losingTrades + breakEvenTrades;
  const grossProfit = fromScaledBigInt(grossProfitScaled, 2);
  const grossLoss = fromScaledBigInt(grossLossScaled, 2);
  const netProfitLoss = fromScaledBigInt(netScaled, 2);

  let profitFactorStatus = 'OK';
  if (totalClosedTrades === 0) {
    profitFactorStatus = 'INSUFFICIENT_DATA';
  } else if (grossLossScaled === 0n) {
    profitFactorStatus = grossProfitScaled > 0n ? 'NO_LOSSES' : 'UNAVAILABLE';
  }

  const currentBalance =
    startingBalance !== null && startingBalance !== undefined
      ? addMoney(startingBalance, netProfitLoss)
      : null;

  return {
    dataStatus: totalClosedTrades > 0 ? 'OK' : 'INSUFFICIENT_DATA',
    totalClosedTrades,
    winningTrades,
    losingTrades,
    breakEvenTrades,
    netProfitLoss,
    grossProfit,
    grossLoss,
    winRate: calculatePercentage(winningTrades, totalClosedTrades, 2),
    lossRate: calculatePercentage(losingTrades, totalClosedTrades, 2),
    profitFactor: calculateMoneyRatio(grossProfit, grossLoss, 2),
    profitFactorStatus,
    averageWin: divideMoneyByCount(grossProfit, winningTrades),
    averageLoss: divideMoneyByCount(grossLoss, losingTrades),
    bestTrade: bestScaled !== null ? fromScaledBigInt(bestScaled, 2) : null,
    worstTrade: worstScaled !== null ? fromScaledBigInt(worstScaled, 2) : null,
    startingBalance: startingBalance !== null && startingBalance !== undefined ? formatMoney(startingBalance) : null,
    currentBalance,
  };
}

/**
 * Builds chronological equity curve and balance-based drawdown metrics (Section 17.8).
 */
export function buildEquityCurveAndDrawdown(closedTrades, startingBalance = '0.00') {
  const ordered = sortTradesChronologically(
    closedTrades.filter(
      (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED' && t.net_result !== null
    )
  );

  let runningBalanceScaled = toScaledBigInt(startingBalance);
  let highWaterMarkScaled = runningBalanceScaled;
  let maxDrawdownScaled = 0n;
  let maxDrawdownPercent = null;
  let totalDrawdownScaled = 0n;
  let drawdownEvents = 0;

  let currentConsecutiveLosses = 0;
  let maxConsecutiveLosses = 0;

  const points = [];

  for (const trade of ordered) {
    const netScaled = toScaledBigInt(trade.net_result);
    runningBalanceScaled += netScaled;

    if (runningBalanceScaled > highWaterMarkScaled) {
      highWaterMarkScaled = runningBalanceScaled;
    }

    const drawdownScaled = highWaterMarkScaled - runningBalanceScaled;
    if (drawdownScaled > 0n) {
      totalDrawdownScaled += drawdownScaled;
      drawdownEvents += 1;
    }

    if (drawdownScaled > maxDrawdownScaled) {
      maxDrawdownScaled = drawdownScaled;
    }

    let ddPercent = null;
    if (highWaterMarkScaled > 0n) {
      const hwmStr = fromScaledBigInt(highWaterMarkScaled, 2);
      const ddStr = fromScaledBigInt(drawdownScaled, 2);
      const ratio = calculateMoneyRatio(ddStr, hwmStr, 4);
      if (ratio !== null) {
        const pctScaled = toScaledBigInt(ratio) * 100n;
        ddPercent = fromScaledBigInt(pctScaled, 2);
        if (maxDrawdownPercent === null || compareMoney(ddPercent, maxDrawdownPercent) > 0) {
          maxDrawdownPercent = ddPercent;
        }
      }
    }

    if (netScaled < 0n) {
      currentConsecutiveLosses += 1;
      if (currentConsecutiveLosses > maxConsecutiveLosses) {
        maxConsecutiveLosses = currentConsecutiveLosses;
      }
    } else if (netScaled > 0n) {
      currentConsecutiveLosses = 0;
    }

    points.push({
      tradeId: trade.id,
      tradeDate: toIsoDate(trade.trade_date),
      pair: trade.pair,
      netResult: fromScaledBigInt(netScaled, 2),
      balance: fromScaledBigInt(runningBalanceScaled, 2),
      highWaterMark: fromScaledBigInt(highWaterMarkScaled, 2),
      drawdownAmount: fromScaledBigInt(drawdownScaled, 2),
      drawdownPercent: ddPercent,
    });
  }

  return {
    drawdownBasis: 'BALANCE',
    equityCurve: points,
    maxDrawdownAmount: fromScaledBigInt(maxDrawdownScaled, 2),
    maxDrawdownPercent: maxDrawdownPercent ?? (ordered.length > 0 ? '0.00' : null),
    averageDrawdownAmount:
      drawdownEvents > 0
        ? divideMoneyByCount(fromScaledBigInt(totalDrawdownScaled, 2), drawdownEvents)
        : ordered.length > 0
          ? '0.00'
          : null,
    currentDrawdownAmount: fromScaledBigInt(highWaterMarkScaled - runningBalanceScaled, 2),
    maxConsecutiveLosses,
    currentConsecutiveLosses,
  };
}

/**
 * Computes planned Risk:Reward only for trades where entry_price, stop_loss, and take_profit exist (Section 17.9).
 */
export function computeRiskRewardSummary(trades) {
  let validCount = 0;
  let missingCount = 0;
  let ratioSumScaled = 0n;

  for (const t of trades) {
    if (
      t.entry_price === null ||
      t.entry_price === undefined ||
      t.stop_loss === null ||
      t.stop_loss === undefined ||
      t.take_profit === null ||
      t.take_profit === undefined
    ) {
      missingCount += 1;
      continue;
    }

    const entry = Number(t.entry_price);
    const sl = Number(t.stop_loss);
    const tp = Number(t.take_profit);
    const risk = Math.abs(entry - sl);
    const reward = Math.abs(tp - entry);

    if (risk <= 0) {
      missingCount += 1;
      continue;
    }

    const rr = reward / risk;
    ratioSumScaled += BigInt(Math.round(rr * 10000));
    validCount += 1;
  }

  return {
    status: validCount > 0 ? 'OK' : 'INSUFFICIENT_DATA',
    tradesWithRiskRewardData: validCount,
    tradesMissingRiskRewardData: missingCount,
    averagePlannedRiskReward:
      validCount > 0 ? divideMoneyByCount(fromScaledBigInt(ratioSumScaled, 4), validCount) : null,
  };
}

function getIsoWeekRange(dateStr) {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  const day = date.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  };
}

/**
 * Evaluates configured risk limits against recorded trading activity (FR-007 & BR-019).
 */
export function evaluateRiskLimits({
  allTrades,
  riskSettings,
  drawdownStats,
  referenceDate = new Date().toISOString().slice(0, 10),
}) {
  const closedTrades = allTrades.filter((t) => t.status === 'CLOSED' && t.net_result !== null);

  // Group daily and weekly closed P/L
  const dailyPnlMap = new Map();
  const weeklyPnlMap = new Map();
  let tradesTodayCount = 0;

  for (const t of allTrades) {
    const d = toIsoDate(t.trade_date);
    if (d === referenceDate) {
      tradesTodayCount += 1;
    }
  }

  for (const t of closedTrades) {
    const d = toIsoDate(t.trade_date);
    const prevDaily = dailyPnlMap.get(d) || 0n;
    dailyPnlMap.set(d, prevDaily + toScaledBigInt(t.net_result));

    const { weekStart } = getIsoWeekRange(d);
    const prevWeekly = weeklyPnlMap.get(weekStart) || 0n;
    weeklyPnlMap.set(weekStart, prevWeekly + toScaledBigInt(t.net_result));
  }

  const todayPnlScaled = dailyPnlMap.get(referenceDate) || 0n;
  const { weekStart: currentWeekStart } = getIsoWeekRange(referenceDate);
  const currentWeekPnlScaled = weeklyPnlMap.get(currentWeekStart) || 0n;

  let worstDailyLossScaled = 0n;
  for (const val of dailyPnlMap.values()) {
    if (val < 0n && -val > worstDailyLossScaled) {
      worstDailyLossScaled = -val;
    }
  }

  let worstWeeklyLossScaled = 0n;
  for (const val of weeklyPnlMap.values()) {
    if (val < 0n && -val > worstWeeklyLossScaled) {
      worstWeeklyLossScaled = -val;
    }
  }

  const warnings = [];

  function checkLimit(metric, currentValueScaled, limitValue, messagePrefix) {
    if (limitValue === null || limitValue === undefined) return;
    const limitScaled = toScaledBigInt(limitValue);
    if (limitScaled <= 0n) return;

    const pctScaled = (currentValueScaled * 100n * 100n) / limitScaled;
    if (currentValueScaled >= limitScaled) {
      warnings.push({
        metric,
        severity: 'BREACHED',
        currentValue: fromScaledBigInt(currentValueScaled, 2),
        limitValue: fromScaledBigInt(limitScaled, 2),
        utilizationPercent: fromScaledBigInt(pctScaled, 2),
        message: `${messagePrefix} limit reached or breached.`,
      });
    } else if (currentValueScaled * 10n >= limitScaled * 8n) {
      warnings.push({
        metric,
        severity: 'APPROACHING',
        currentValue: fromScaledBigInt(currentValueScaled, 2),
        limitValue: fromScaledBigInt(limitScaled, 2),
        utilizationPercent: fromScaledBigInt(pctScaled, 2),
        message: `${messagePrefix} is approaching configured limit (>= 80%).`,
      });
    }
  }

  if (riskSettings) {
    const todayLossScaled = todayPnlScaled < 0n ? -todayPnlScaled : 0n;
    const weekLossScaled = currentWeekPnlScaled < 0n ? -currentWeekPnlScaled : 0n;

    checkLimit('MAX_DAILY_LOSS', todayLossScaled, riskSettings.max_daily_loss_amount, 'Maximum daily loss');
    checkLimit('MAX_WEEKLY_LOSS', weekLossScaled, riskSettings.max_weekly_loss_amount, 'Maximum weekly loss');
    checkLimit(
      'MAX_OVERALL_DRAWDOWN',
      toScaledBigInt(drawdownStats.maxDrawdownAmount),
      riskSettings.max_overall_drawdown_amount,
      'Maximum overall drawdown'
    );

    if (riskSettings.max_trades_per_day !== null && riskSettings.max_trades_per_day !== undefined) {
      if (tradesTodayCount >= riskSettings.max_trades_per_day) {
        warnings.push({
          metric: 'MAX_TRADES_PER_DAY',
          severity: 'BREACHED',
          currentValue: tradesTodayCount,
          limitValue: riskSettings.max_trades_per_day,
          message: 'Maximum trades per day limit reached or exceeded.',
        });
      }
    }

    if (
      riskSettings.max_consecutive_losses !== null &&
      riskSettings.max_consecutive_losses !== undefined &&
      drawdownStats.currentConsecutiveLosses >= riskSettings.max_consecutive_losses
    ) {
      warnings.push({
        metric: 'MAX_CONSECUTIVE_LOSSES',
        severity: 'BREACHED',
        currentValue: drawdownStats.currentConsecutiveLosses,
        limitValue: riskSettings.max_consecutive_losses,
        message: 'Maximum consecutive losses limit reached.',
      });
    }
  }

    return {
      referenceDate,
      todayNetProfitLoss: fromScaledBigInt(todayPnlScaled, 2),
      currentWeekNetProfitLoss: fromScaledBigInt(currentWeekPnlScaled, 2),
      worstDailyLoss: fromScaledBigInt(worstDailyLossScaled, 2),
      worstWeeklyLoss: fromScaledBigInt(worstWeeklyLossScaled, 2),
      tradesTodayCount,
      dailyLossAnalysis: {
        todayNetProfitLoss: fromScaledBigInt(todayPnlScaled, 2),
        worstDailyLoss: fromScaledBigInt(worstDailyLossScaled, 2),
        dailyLimit: riskSettings?.max_daily_loss_amount ?? null,
      },
      weeklyLossAnalysis: {
        currentWeekNetProfitLoss: fromScaledBigInt(currentWeekPnlScaled, 2),
        worstWeeklyLoss: fromScaledBigInt(worstWeeklyLossScaled, 2),
        weeklyLimit: riskSettings?.max_weekly_loss_amount ?? null,
      },
      warnings,
      disclaimer: RISK_MONITORING_DISCLAIMER,
    };
}

function groupTradesAndCompute(closedTrades, keySelector) {
  const groups = new Map();
  for (const t of closedTrades) {
    const keys = keySelector(t);
    for (const key of keys) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
  }

  const output = [];
  for (const [label, list] of groups.entries()) {
    output.push({
      label,
      ...computeCoreMetrics(list),
    });
  }
  return output;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function computeTimeAndPairAnalysis(closedTrades) {
  let missingHourCount = 0;
  const tradesWithHour = [];

  for (const t of closedTrades) {
    if (t.opened_at) {
      tradesWithHour.push(t);
    } else {
      missingHourCount += 1;
    }
  }

  return {
    bySession: groupTradesAndCompute(closedTrades, (t) => [t.trading_session || 'UNSPECIFIED']),
    byDayOfWeek: groupTradesAndCompute(closedTrades, (t) => {
      const d = new Date(`${toIsoDate(t.trade_date)}T00:00:00.000Z`);
      return [DAY_NAMES[d.getUTCDay()]];
    }),
    byHourUtc: groupTradesAndCompute(tradesWithHour, (t) => {
      const hour = new Date(t.opened_at).getUTCHours().toString().padStart(2, '0');
      return [`${hour}:00`];
    }).sort((a, b) => a.label.localeCompare(b.label)),
    tradesMissingExecutionHour: missingHourCount,
    byMonth: groupTradesAndCompute(closedTrades, (t) => [toIsoDate(t.trade_date).slice(0, 7)]).sort(
      (a, b) => a.label.localeCompare(b.label)
    ),
    byPair: groupTradesAndCompute(closedTrades, (t) => [t.pair]).sort((a, b) =>
      compareMoney(b.netProfitLoss, a.netProfitLoss)
    ),
  };
}

export function computePsychologyAnalytics(closedTrades) {
  const byPreTradeEmotion = groupTradesAndCompute(closedTrades, (t) =>
    t.emotions_before && t.emotions_before.length > 0 ? t.emotions_before : ['UNSPECIFIED']
  );
  const byDuringTradeEmotion = groupTradesAndCompute(closedTrades, (t) =>
    t.emotions_during && t.emotions_during.length > 0 ? t.emotions_during : ['UNSPECIFIED']
  );
  const byPostTradeEmotion = groupTradesAndCompute(closedTrades, (t) =>
    t.emotions_after && t.emotions_after.length > 0 ? t.emotions_after : ['UNSPECIFIED']
  );
  const byMistake = groupTradesAndCompute(closedTrades, (t) =>
    t.mistakes && t.mistakes.length > 0 ? t.mistakes : []
  ).sort((a, b) => b.totalClosedTrades - a.totalClosedTrades);

  const byPlanCompliance = groupTradesAndCompute(closedTrades, (t) => {
    if (t.plan_compliance === true) return ['FOLLOWED_PLAN'];
    if (t.plan_compliance === false) return ['DEVIATED_FROM_PLAN'];
    return ['UNSPECIFIED'];
  });

  const byEntryConfidence = groupTradesAndCompute(closedTrades, (t) =>
    t.entry_confidence !== null && t.entry_confidence !== undefined
      ? [String(t.entry_confidence)]
      : ['UNSPECIFIED']
  );

  return {
    byPreTradeEmotion,
    byDuringTradeEmotion,
    byPostTradeEmotion,
    byMistake,
    byPlanCompliance,
    byEntryConfidence,
  };
}

/**
 * Builds monthly trading calendar with daily cells, weekly totals, and no-trade vs missing-data status (FR-009).
 */
export function buildTradingCalendar({ month, closedTrades, journals, currency = null }) {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1; // 0-indexed
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const tradesByDate = new Map();
  for (const t of closedTrades) {
    if (
      t.status !== 'CLOSED' ||
      t.outcome === 'MISSED' ||
      t.net_result === null ||
      t.net_result === undefined
    ) {
      continue;
    }
    const d = toIsoDate(t.trade_date);
    if (!d.startsWith(month)) continue;
    if (!tradesByDate.has(d)) tradesByDate.set(d, []);
    tradesByDate.get(d).push(t);
  }

  const journalsByDate = new Map();
  for (const j of journals) {
    const d = toIsoDate(j.journal_date);
    if (!d.startsWith(month)) continue;
    if (!journalsByDate.has(d)) journalsByDate.set(d, []);
    journalsByDate.get(d).push(j);
  }

  const days = [];
  const weeklyMap = new Map();
  let monthlyNetScaled = 0n;
  let monthlyRScaled = 0n;
  let totalTrades = 0;
  let tradingDaysCount = 0;
  let noTradeDaysCount = 0;
  let winningDays = 0;
  let losingDays = 0;

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const dateStr = `${month}-${String(dayNum).padStart(2, '0')}`;
    const dateObj = new Date(`${dateStr}T00:00:00.000Z`);
    const dayTrades = tradesByDate.get(dateStr) || [];
    const dayJournals = journalsByDate.get(dateStr) || [];

    let dayNetScaled = 0n;
    let dayRScaled = 0n;
    let wins = 0;
    let losses = 0;
    let breakEvens = 0;

    for (const t of dayTrades) {
      const val = toScaledBigInt(t.net_result);
      dayNetScaled += val;
      dayRScaled += toScaledBigInt(t.r_multiple ?? 0);
      if (val > 0n) wins += 1;
      else if (val < 0n) losses += 1;
      else breakEvens += 1;
    }

    const hasJournal = dayJournals.length > 0;
    const isNoTradeDay = dayTrades.length === 0 && dayJournals.some((j) => j.is_no_trade_day);

    let dayStatus = 'NO_ACTIVITY';
    if (dayTrades.length > 0) {
      tradingDaysCount += 1;
      if (dayNetScaled > 0n) {
        dayStatus = 'PROFIT';
        winningDays += 1;
      } else if (dayNetScaled < 0n) {
        dayStatus = 'LOSS';
        losingDays += 1;
      } else {
        dayStatus = 'BREAK_EVEN';
      }
    } else if (isNoTradeDay || hasJournal) {
      dayStatus = 'NO_TRADE_JOURNALED';
      if (isNoTradeDay) noTradeDaysCount += 1;
    }

    monthlyNetScaled += dayNetScaled;
    monthlyRScaled += dayRScaled;
    totalTrades += dayTrades.length;

    days.push({
      date: dateStr,
      dayOfWeek: DAY_NAMES[dateObj.getUTCDay()],
      netProfitLoss: dayTrades.length > 0 ? fromScaledBigInt(dayNetScaled, 2) : null,
      totalR: dayTrades.length > 0 ? fromScaledBigInt(dayRScaled, 2) : null,
      tradeCount: dayTrades.length,
      wins,
      losses,
      breakEvens,
      hasJournal,
      hasJournalEntry: hasJournal,
      isNoTradeDay,
      dayStatus,
    });

    const { weekStart, weekEnd } = getIsoWeekRange(dateStr);
    if (!weeklyMap.has(weekStart)) {
      weeklyMap.set(weekStart, {
        weekStart,
        weekEnd,
        netScaled: 0n,
        rScaled: 0n,
        tradeCount: 0,
        tradingDays: 0,
      });
    }
    const wk = weeklyMap.get(weekStart);
    wk.netScaled += dayNetScaled;
    wk.rScaled += dayRScaled;
    wk.tradeCount += dayTrades.length;
    if (dayTrades.length > 0) wk.tradingDays += 1;
  }

  const weeklyTotals = [...weeklyMap.values()].map((wk, index) => ({
    weekNumber: index + 1,
    weekStart: wk.weekStart,
    weekEnd: wk.weekEnd,
    netProfitLoss: fromScaledBigInt(wk.netScaled, 2),
    totalR: fromScaledBigInt(wk.rScaled, 2),
    tradeCount: wk.tradeCount,
    tradingDays: wk.tradingDays,
  }));

  return {
    month,
    currency,
    days,
    weeklyTotals,
    weeklySummaries: weeklyTotals,
    monthlySummary: {
      netProfitLoss: fromScaledBigInt(monthlyNetScaled, 2),
      totalR: fromScaledBigInt(monthlyRScaled, 2),
      totalTrades,
      tradingDaysCount,
      noTradeDaysCount,
      winningDays,
      losingDays,
    },
  };
}
