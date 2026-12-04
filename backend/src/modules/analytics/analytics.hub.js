import {
  addMoney,
  calculateMoneyRatio,
  calculatePercentage,
  divideMoneyByCount,
  fromScaledBigInt,
  toScaledBigInt,
} from '../../utils/money.js';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const GRADE_ORDER = ['S', 'A', 'B', 'C', 'D', 'F'];
const SESSION_LIST = [
  { key: 'NY_AM', label: 'NY AM' },
  { key: 'NY_PM', label: 'NY PM' },
  { key: 'LONDON', label: 'London' },
  { key: 'ASIA', label: 'Asia' },
  { key: 'NO_SESSION', label: 'No session' },
];

const NEGATIVE_HABIT_SET = new Set([
  'fomo',
  'revenge urge',
  'revenge',
  'angry',
  'greedy',
  'impatient',
  'anxious',
  'distracted',
  'frustrated',
  'hesitant',
  'doubtful',
]);

function toIsoDate(dateVal) {
  if (!dateVal) return null;
  if (dateVal instanceof Date) return dateVal.toISOString().slice(0, 10);
  return String(dateVal).slice(0, 10);
}

function roundNum(val, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(val) + Number.EPSILON) * factor) / factor;
}

function normalizeSession(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'NO_SESSION';
  if (s === 'ASIAN') return 'ASIA';
  if (s === 'NEW_YORK') return 'NY_AM';
  return s;
}

function summarizeTradeGroup(trades, { currencyConflict = false } = {}) {
  let wins = 0;
  let losses = 0;
  let breakEvens = 0;
  let netScaled = 0n;
  let grossProfitScaled = 0n;
  let grossLossScaled = 0n;
  let totalR = 0;

  for (const t of trades) {
    if (
      t.status !== 'CLOSED' ||
      t.outcome === 'MISSED' ||
      t.net_result === null ||
      t.net_result === undefined
    ) {
      continue;
    }

    const net = toScaledBigInt(t.net_result);
    netScaled += net;
    totalR += Number(t.r_multiple ?? 0);

    if (t.outcome === 'WIN' || (t.outcome !== 'BREAK_EVEN' && net > 0n)) {
      wins += 1;
      if (net > 0n) grossProfitScaled += net;
    } else if (t.outcome === 'LOSS' || (t.outcome !== 'BREAK_EVEN' && net < 0n)) {
      losses += 1;
      if (net < 0n) grossLossScaled += -net;
    } else {
      breakEvens += 1;
      if (net > 0n) grossProfitScaled += net;
      else if (net < 0n) grossLossScaled += -net;
    }
  }

  const count = wins + losses + breakEvens;
  const grossProfit = currencyConflict ? null : fromScaledBigInt(grossProfitScaled, 2);
  const grossLoss = currencyConflict ? null : fromScaledBigInt(grossLossScaled, 2);
  const netPnl = currencyConflict ? null : Number(fromScaledBigInt(netScaled, 2));
  const profitFactor =
    currencyConflict || grossLossScaled === 0n
      ? null
      : Number(calculateMoneyRatio(grossProfit, grossLoss, 2));
  const profitFactorStatus =
    count === 0
      ? 'INSUFFICIENT_DATA'
      : grossLossScaled === 0n
        ? grossProfitScaled > 0n
          ? 'NO_LOSSES'
          : 'UNAVAILABLE'
        : 'OK';

  return {
    trades: count,
    wins,
    losses,
    breakEvens,
    winRate: count > 0 ? Number(calculatePercentage(wins, count, 1)) : 0,
    netPnl,
    totalR: roundNum(totalR, 2),
    avgR: count > 0 ? roundNum(totalR / count, 2) : 0,
    avgWin: currencyConflict ? null : wins > 0 ? Number(divideMoneyByCount(grossProfit, wins)) : 0,
    avgLoss: currencyConflict ? null : losses > 0 ? Number(divideMoneyByCount(grossLoss, losses)) : 0,
    profitFactor,
    profitFactorStatus,
  };
}

function collectUniqueTradeEmotions(trade) {
  const all = [
    ...(Array.isArray(trade.emotions_before) ? trade.emotions_before : []),
    ...(Array.isArray(trade.emotions_during) ? trade.emotions_during : []),
    ...(Array.isArray(trade.emotions_after) ? trade.emotions_after : []),
  ]
    .map((e) => String(e || '').trim())
    .filter(Boolean);
  return [...new Set(all)];
}

/**
 * Computes the complete institutional Truth & Edge Analytics Hub payload.
 */
export function computeTruthAnalyticsHub({
  allTrades = [],
  journals = [],
  startingBalance = '0.00',
  currency = 'USD',
  currencyConflict = false,
}) {
  const missedTradesCount = allTrades.filter((t) => t.outcome === 'MISSED').length;

  const closedTrades = [...allTrades]
    .filter(
      (t) =>
        t.status === 'CLOSED' &&
        t.outcome !== 'MISSED' &&
        t.net_result !== null &&
        t.net_result !== undefined
    )
    .sort((a, b) => {
      const da = toIsoDate(a.trade_date) || '';
      const db = toIsoDate(b.trade_date) || '';
      if (da !== db) return da.localeCompare(db);
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });

  // 1. Overview & Equity + Underwater Drawdown Curve
  let winningTrades = 0;
  let losingTrades = 0;
  let breakEvenTrades = 0;
  let grossProfitScaled = 0n;
  let grossLossScaled = 0n;
  let netScaled = 0n;
  let bestScaled = null;
  let worstScaled = null;
  let totalR = 0;

  let curWinStreak = 0;
  let curLossStreak = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let currentStreak = 0;

  const startNum = startingBalance !== null ? Number(startingBalance) : 0;
  let runningNetScaled = 0n;
  let peakEquityScaled = toScaledBigInt(startingBalance ?? '0');
  let maxDrawdownScaled = 0n;
  let maxDrawdownPercent = 0;

  const equityCurve = [
    {
      index: 0,
      label: 'Start',
      tradeDate: null,
      symbol: null,
      position: null,
      accountName: null,
      strategyName: null,
      outcome: null,
      rMultiple: 0,
      pnl: 0,
      cumulativePnl: 0,
      equity: currencyConflict ? null : startNum,
      cumulativeR: 0,
    },
  ];
  const drawdownCurve = [
    {
      index: 0,
      label: 'Start',
      tradeDate: null,
      drawdownAmount: 0,
      drawdownPercent: 0,
    },
  ];

  closedTrades.forEach((trade, idx) => {
    const net = toScaledBigInt(trade.net_result);
    const rVal = Number(trade.r_multiple ?? 0);
    const tDate = toIsoDate(trade.trade_date);

    netScaled += net;
    runningNetScaled += net;
    totalR += rVal;

    if (bestScaled === null || net > bestScaled) bestScaled = net;
    if (worstScaled === null || net < worstScaled) worstScaled = net;

    if (trade.outcome === 'WIN' || (trade.outcome !== 'BREAK_EVEN' && net > 0n)) {
      winningTrades += 1;
      if (net > 0n) grossProfitScaled += net;
      curWinStreak += 1;
      curLossStreak = 0;
      if (curWinStreak > maxWinStreak) maxWinStreak = curWinStreak;
      currentStreak = curWinStreak;
    } else if (trade.outcome === 'LOSS' || (trade.outcome !== 'BREAK_EVEN' && net < 0n)) {
      losingTrades += 1;
      if (net < 0n) grossLossScaled += -net;
      curLossStreak += 1;
      curWinStreak = 0;
      if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
      currentStreak = -curLossStreak;
    } else {
      breakEvenTrades += 1;
      if (net > 0n) grossProfitScaled += net;
      else if (net < 0n) grossLossScaled += -net;
      curWinStreak = 0;
      curLossStreak = 0;
      currentStreak = 0;
    }

    const eqScaled = toScaledBigInt(startingBalance ?? '0') + runningNetScaled;
    if (eqScaled > peakEquityScaled) peakEquityScaled = eqScaled;
    const ddScaled = peakEquityScaled > eqScaled ? peakEquityScaled - eqScaled : 0n;
    if (ddScaled > maxDrawdownScaled) maxDrawdownScaled = ddScaled;

    const ddPct =
      peakEquityScaled > 0n
        ? Number(
            calculatePercentage(
              Number(fromScaledBigInt(ddScaled, 2)),
              Number(fromScaledBigInt(peakEquityScaled, 2)),
              2
            )
          )
        : 0;
    if (ddPct > maxDrawdownPercent) maxDrawdownPercent = ddPct;

    equityCurve.push({
      index: idx + 1,
      label: tDate || `#${idx + 1}`,
      tradeDate: tDate,
      symbol: trade.pair ? String(trade.pair).toUpperCase() : null,
      position: trade.position || null,
      accountName: trade.account_name || null,
      strategyName: trade.strategy_name || null,
      outcome: trade.outcome || null,
      rMultiple: roundNum(rVal, 2),
      pnl: currencyConflict ? null : Number(fromScaledBigInt(net, 2)),
      cumulativePnl: currencyConflict ? null : Number(fromScaledBigInt(runningNetScaled, 2)),
      equity: currencyConflict ? null : Number(fromScaledBigInt(eqScaled, 2)),
      cumulativeR: roundNum(totalR, 2),
    });

    drawdownCurve.push({
      index: idx + 1,
      label: tDate || `#${idx + 1}`,
      tradeDate: tDate,
      drawdownAmount: currencyConflict ? null : -Number(fromScaledBigInt(ddScaled, 2)),
      drawdownPercent: currencyConflict ? 0 : -ddPct,
    });
  });

  const totalClosedTrades = winningTrades + losingTrades + breakEvenTrades;
  const grossProfit = fromScaledBigInt(grossProfitScaled, 2);
  const grossLoss = fromScaledBigInt(grossLossScaled, 2);
  const netProfitLossStr = fromScaledBigInt(netScaled, 2);
  const netProfitLoss = currencyConflict ? null : Number(netProfitLossStr);

  let profitFactorStatus = 'OK';
  if (totalClosedTrades === 0) profitFactorStatus = 'INSUFFICIENT_DATA';
  else if (grossLossScaled === 0n) profitFactorStatus = grossProfitScaled > 0n ? 'NO_LOSSES' : 'UNAVAILABLE';

  const profitFactor =
    currencyConflict || grossLossScaled === 0n
      ? null
      : Number(calculateMoneyRatio(grossProfit, grossLoss, 2));

  const overview = {
    currency: currencyConflict ? null : currency,
    currencyConflict,
    startingBalance: currencyConflict ? null : startNum,
    currentBalance: currencyConflict ? null : Number(addMoney(startingBalance ?? '0', netProfitLossStr)),
    netProfitLoss,
    totalClosedTrades,
    winningTrades,
    losingTrades,
    breakEvenTrades,
    missedTradesCount,
    winRate: totalClosedTrades > 0 ? Number(calculatePercentage(winningTrades, totalClosedTrades, 1)) : 0,
    profitFactor,
    profitFactorStatus,
    expectancyDollar:
      currencyConflict || totalClosedTrades === 0
        ? null
        : Number(divideMoneyByCount(netProfitLossStr, totalClosedTrades)),
    expectancyR: totalClosedTrades > 0 ? roundNum(totalR / totalClosedTrades, 2) : 0,
    totalR: roundNum(totalR, 2),
    avgWin:
      currencyConflict || winningTrades === 0
        ? null
        : Number(divideMoneyByCount(grossProfit, winningTrades)),
    avgLoss:
      currencyConflict || losingTrades === 0
        ? null
        : Number(divideMoneyByCount(grossLoss, losingTrades)),
    bestTrade:
      currencyConflict || bestScaled === null ? null : Number(fromScaledBigInt(bestScaled, 2)),
    worstTrade:
      currencyConflict || worstScaled === null ? null : Number(fromScaledBigInt(worstScaled, 2)),
    maxWinStreak,
    maxLossStreak,
    currentStreak,
    maxDrawdownAmount: currencyConflict ? null : Number(fromScaledBigInt(maxDrawdownScaled, 2)),
    maxDrawdownPercent: currencyConflict ? 0 : roundNum(maxDrawdownPercent, 2),
  };

  // 2. Discipline & Psychology
  const followedList = [];
  const brokeList = [];
  const convictionGroups = {
    LOW: [],
    MODERATE: [],
    HIGH: [],
  };
  const emotionMap = new Map();
  const habitMap = new Map();
  const gradeMap = new Map(GRADE_ORDER.map((g) => [g, []]));

  for (const trade of closedTrades) {
    const net = toScaledBigInt(trade.net_result);
    if (trade.plan_compliance === false) {
      brokeList.push(trade);
      const list = habitMap.get('Broke a rule') || [];
      list.push(trade);
      habitMap.set('Broke a rule', list);
    } else {
      followedList.push(trade);
    }

    if (trade.entry_confidence !== null && trade.entry_confidence !== undefined) {
      const conf = Number(trade.entry_confidence);
      if (conf >= 70) convictionGroups.HIGH.push(trade);
      else if (conf >= 40) convictionGroups.MODERATE.push(trade);
      else if (conf >= 0) convictionGroups.LOW.push(trade);
    }

    const grade = String(trade.trade_grade || '').toUpperCase();
    if (gradeMap.has(grade)) gradeMap.get(grade).push(trade);

    const emotions = collectUniqueTradeEmotions(trade);
    for (const emo of emotions) {
      if (!emotionMap.has(emo)) emotionMap.set(emo, []);
      emotionMap.get(emo).push(trade);

      if (NEGATIVE_HABIT_SET.has(emo.toLowerCase()) || net < 0n) {
        if (NEGATIVE_HABIT_SET.has(emo.toLowerCase())) {
          const hList = habitMap.get(emo) || [];
          hList.push(trade);
          habitMap.set(emo, hList);
        }
      }
    }

    const mistakes = Array.isArray(trade.mistakes) ? trade.mistakes : [];
    for (const m of mistakes) {
      const label = String(m || '').trim();
      if (!label) continue;
      const hList = habitMap.get(label) || [];
      hList.push(trade);
      habitMap.set(label, hList);
    }
  }

  const followedSummary = summarizeTradeGroup(followedList, { currencyConflict });
  const brokeSummary = summarizeTradeGroup(brokeList, { currencyConflict });
  const ruleComplianceRate =
    totalClosedTrades > 0
      ? Number(calculatePercentage(followedSummary.trades, totalClosedTrades, 1))
      : 100;

  const costliestHabits = [...habitMap.entries()]
    .map(([habit, rows]) => ({
      habit,
      ...summarizeTradeGroup(rows, { currencyConflict }),
    }))
    .sort((a, b) => (a.netPnl ?? 0) - (b.netPnl ?? 0) || b.trades - a.trades);

  const disciplineAndPsychology = {
    ruleAdherence: {
      followedRules: followedSummary,
      brokeRules: brokeSummary,
      ruleComplianceRate,
    },
    costliestHabit: costliestHabits[0] || null,
    costliestHabits,
    convictionBuckets: [
      {
        key: 'LOW',
        label: 'Low / Gut Feel (0–39)',
        ...summarizeTradeGroup(convictionGroups.LOW, { currencyConflict }),
      },
      {
        key: 'MODERATE',
        label: 'Moderate / Decent (40–69)',
        ...summarizeTradeGroup(convictionGroups.MODERATE, { currencyConflict }),
      },
      {
        key: 'HIGH',
        label: 'High Conviction (70–100)',
        ...summarizeTradeGroup(convictionGroups.HIGH, { currencyConflict }),
      },
    ],
    emotionMatrix: [...emotionMap.entries()]
      .map(([emotion, rows]) => ({
        emotion,
        ...summarizeTradeGroup(rows, { currencyConflict }),
      }))
      .sort((a, b) => b.trades - a.trades || (b.netPnl ?? 0) - (a.netPnl ?? 0)),
    gradeBreakdown: GRADE_ORDER.map((grade) => ({
      grade,
      ...summarizeTradeGroup(gradeMap.get(grade), { currencyConflict }),
    })),
  };

  // 3. Edge Breakdowns
  const weekdayMap = new Map(WEEKDAY_ORDER.map((d) => [d, []]));
  const sessionMap = new Map(SESSION_LIST.map((s) => [s.key, []]));
  const longRows = [];
  const shortRows = [];
  const symbolMap = new Map();
  const strategyMap = new Map();

  for (const trade of closedTrades) {
    const tDate = toIsoDate(trade.trade_date);
    if (tDate && /^\d{4}-\d{2}-\d{2}$/.test(tDate)) {
      const dt = new Date(`${tDate}T00:00:00Z`);
      const dayName = WEEKDAY_NAMES[dt.getUTCDay()];
      if (weekdayMap.has(dayName)) weekdayMap.get(dayName).push(trade);
    }

    const sessKey = normalizeSession(trade.trading_session);
    if (!sessionMap.has(sessKey)) sessionMap.set(sessKey, []);
    sessionMap.get(sessKey).push(trade);

    if (trade.position === 'BUY') longRows.push(trade);
    else if (trade.position === 'SELL') shortRows.push(trade);

    const sym = String(trade.pair || 'UNKNOWN').toUpperCase();
    if (!symbolMap.has(sym)) symbolMap.set(sym, []);
    symbolMap.get(sym).push(trade);

    const stratKey = trade.strategy_id || 'UNASSIGNED';
    if (!strategyMap.has(stratKey)) {
      strategyMap.set(stratKey, {
        strategyId: trade.strategy_id || null,
        strategyName: trade.strategy_name || 'Unassigned / Discretionary',
        rows: [],
      });
    }
    strategyMap.get(stratKey).rows.push(trade);
  }

  const byWeekday = WEEKDAY_ORDER.map((day) => ({
    day,
    ...summarizeTradeGroup(weekdayMap.get(day), { currencyConflict }),
  }));
  const activeWeekdays = byWeekday.filter((w) => w.trades > 0);
  const sortedWeekdays = [...activeWeekdays].sort((a, b) => (b.netPnl ?? 0) - (a.netPnl ?? 0));

  const edgeBreakdowns = {
    byWeekday,
    bestWeekday: sortedWeekdays[0] || null,
    worstWeekday: sortedWeekdays.length > 0 ? sortedWeekdays[sortedWeekdays.length - 1] : null,
    bySession: SESSION_LIST.map((s) => ({
      session: s.key,
      label: s.label,
      ...summarizeTradeGroup(sessionMap.get(s.key) || [], { currencyConflict }),
    })),
    byDirection: {
      LONG: {
        direction: 'LONG',
        label: 'Long (BUY)',
        ...summarizeTradeGroup(longRows, { currencyConflict }),
      },
      SHORT: {
        direction: 'SHORT',
        label: 'Short (SELL)',
        ...summarizeTradeGroup(shortRows, { currencyConflict }),
      },
    },
    bySymbol: [...symbolMap.entries()]
      .map(([symbol, rows]) => ({
        symbol,
        ...summarizeTradeGroup(rows, { currencyConflict }),
      }))
      .sort((a, b) => (b.netPnl ?? 0) - (a.netPnl ?? 0)),
    byStrategy: [...strategyMap.values()]
      .map((entry) => ({
        strategyId: entry.strategyId,
        strategyName: entry.strategyName,
        ...summarizeTradeGroup(entry.rows, { currencyConflict }),
      }))
      .sort((a, b) => (b.netPnl ?? 0) - (a.netPnl ?? 0)),
  };

  // 4. No-Trade Day Intelligence
  const noTradeJournals = journals.filter((j) => j.is_no_trade_day === true);
  const uniqueNoTradeDates = [...new Set(noTradeJournals.map((j) => toIsoDate(j.journal_date)).filter(Boolean))].sort();

  const assessments = {
    discipline: 0,
    avoidance: 0,
    marketClosed: 0,
    unspecified: 0,
  };
  const reasonsCounts = new Map();

  for (const j of noTradeJournals) {
    const assess = String(j.sit_out_assessment || '').trim().toLowerCase();
    if (assess.includes('discipline') || assess.includes('good') || assess.includes('proud')) {
      assessments.discipline += 1;
    } else if (assess.includes('avoid') || assess.includes('fear') || assess.includes('hesitat') || assess.includes('missed')) {
      assessments.avoidance += 1;
    } else if (assess.includes('closed') || assess.includes('holiday') || assess.includes('weekend')) {
      assessments.marketClosed += 1;
    } else if (assess) {
      assessments.discipline += 1;
    } else {
      assessments.unspecified += 1;
    }

    const reasons = Array.isArray(j.no_trade_reasons) ? j.no_trade_reasons : [];
    for (const r of reasons) {
      const label = String(r || '').trim();
      if (!label) continue;
      reasonsCounts.set(label, (reasonsCounts.get(label) || 0) + 1);
    }
  }

  // Group closed trades by date for Day After Sitting Out Avg P&L
  const dailyPnlMap = new Map();
  for (const t of closedTrades) {
    const d = toIsoDate(t.trade_date);
    if (!d) continue;
    dailyPnlMap.set(d, (dailyPnlMap.get(d) || 0n) + toScaledBigInt(t.net_result));
  }
  const tradedDatesAsc = [...dailyPnlMap.keys()].sort();
  const nextDaysCaptured = new Set();

  for (const ntDate of uniqueNoTradeDates) {
    const nextTradeDay = tradedDatesAsc.find((d) => d > ntDate);
    if (nextTradeDay) {
      nextDaysCaptured.add(nextTradeDay);
    }
  }

  let dayAfterSumScaled = 0n;
  for (const d of nextDaysCaptured) {
    dayAfterSumScaled += dailyPnlMap.get(d) || 0n;
  }
  const dayAfterSittingOutAvgPnl =
    currencyConflict || nextDaysCaptured.size === 0
      ? null
      : Number(
          divideMoneyByCount(
            fromScaledBigInt(dayAfterSumScaled, 2),
            nextDaysCaptured.size
          )
        );

  const reasonsBreakdown = [...reasonsCounts.entries()]
    .map(([reason, count]) => ({
      reason,
      count,
      percent:
        noTradeJournals.length > 0
          ? Number(calculatePercentage(count, noTradeJournals.length, 1))
          : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const noTradeDayIntelligence = {
    totalNoTradeDays: uniqueNoTradeDates.length || noTradeJournals.length,
    assessmentBreakdown: assessments,
    reasonsBreakdown,
    dayAfterSittingOutAvgPnl,
    dayAfterSittingOutDays: nextDaysCaptured.size,
  };

  const dailyTradesMap = new Map();
  for (const t of closedTrades) {
    const d = toIsoDate(t.trade_date);
    if (!d) continue;
    if (!dailyTradesMap.has(d)) dailyTradesMap.set(d, []);
    dailyTradesMap.get(d).push(t);
  }
  const dailyPerformance = [...dailyTradesMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, rows]) => ({
      date,
      label: date.slice(5),
      ...summarizeTradeGroup(rows, { currencyConflict }),
    }));

  return {
    overview,
    equity: {
      equityCurve,
      drawdownCurve,
      dailyPerformance,
    },
    disciplineAndPsychology,
    edgeBreakdowns,
    noTradeDayIntelligence,
  };
}
