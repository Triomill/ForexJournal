function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SESSION_KEYS = ['NY_AM', 'NY_PM', 'LONDON', 'ASIA', 'NO_SESSION'];
const GRADE_ORDER = ['S', 'A', 'B', 'C', 'D', 'F'];

function normalizeSessionKey(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'NO_SESSION';
  if (s === 'ASIAN') return 'ASIA';
  if (s === 'NEW_YORK') return 'NY_AM';
  return s;
}

function summarizeGroup(rows) {
  let wins = 0;
  let losses = 0;
  let breakEvens = 0;
  let missed = 0;
  let totalR = 0;
  let simulatedNetPnl = 0;

  for (const row of rows) {
    if (row.outcome === 'MISSED') {
      missed += 1;
      continue;
    }
    if (row.outcome === 'WIN') wins += 1;
    else if (row.outcome === 'LOSS') losses += 1;
    else breakEvens += 1;

    totalR += Number(row.rMultiple ?? row.r_multiple ?? 0);
    simulatedNetPnl += Number(row.simulatedPnl ?? row.simulated_pnl ?? 0);
  }

  const trades = wins + losses + breakEvens;
  return {
    trades,
    totalTrades: trades,
    wins,
    losses,
    breakEvens,
    missed,
    winRate: trades > 0 ? round((wins / trades) * 100, 1) : 0,
    totalR: round(totalR, 2),
    netPnl: round(simulatedNetPnl, 2),
    simulatedNetPnl: round(simulatedNetPnl, 2),
    avgR: trades > 0 ? round(totalR / trades, 2) : 0,
  };
}

/**
 * Pure statistical, equity curve & Multi-Metric Analytics Matrix engine
 * for a single backtest session. Strictly isolated from live/prop accounts.
 */
export function computeBacktestStats(session, trades = []) {
  const startingBalance = Number(session?.startingBalance ?? session?.starting_balance ?? 10000);

  let wins = 0;
  let losses = 0;
  let breakEvens = 0;
  let missed = 0;

  let totalR = 0;
  let simulatedNetPnl = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let grossWinR = 0;
  let grossLossR = 0;

  let curWinStreak = 0;
  let curLossStreak = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;

  let runningBalance = startingBalance;
  let runningR = 0;
  let peakR = 0;
  let peakBalance = startingBalance;
  let maxDrawdownR = 0;
  let maxDrawdownAmount = 0;
  let maxDrawdownPercent = 0;

  const equityPoints = [
    {
      index: 0,
      tradeId: null,
      label: 'Start',
      outcome: null,
      rMultiple: 0,
      pnl: 0,
      cumulativeR: 0,
      simulatedBalance: round(startingBalance, 2),
      drawdownR: 0,
      drawdownPercent: 0,
    },
  ];

  const hydratedTrades = [];
  const longRows = [];
  const shortRows = [];
  const followedRows = [];
  const brokeRows = [];
  const bySessionMap = new Map(SESSION_KEYS.map((k) => [k, []]));
  const bySymbolMap = new Map();
  const byDayMap = new Map(WEEKDAY_ORDER.map((d) => [d, []]));
  const byGradeMap = new Map(GRADE_ORDER.map((g) => [g, []]));
  const emotionsMap = new Map();

  let executedIndex = 0;

  for (const trade of trades) {
    const outcome = trade.outcome;
    const position = trade.position;
    const rMult = outcome === 'MISSED' ? 0 : Number(trade.rMultiple ?? trade.r_multiple ?? 0);
    const simPnl = outcome === 'MISSED' ? 0 : Number(trade.simulatedPnl ?? trade.simulated_pnl ?? 0);
    const followed =
      trade.followedRules !== undefined
        ? Boolean(trade.followedRules)
        : Boolean(trade.followed_rules ?? true);

    if (position === 'BUY') longRows.push(trade);
    else if (position === 'SELL') shortRows.push(trade);

    if (followed) followedRows.push(trade);
    else brokeRows.push(trade);

    const sessionKey = normalizeSessionKey(trade.tradingSession ?? trade.trading_session);
    if (!bySessionMap.has(sessionKey)) bySessionMap.set(sessionKey, []);
    bySessionMap.get(sessionKey).push(trade);

    const symKey = String(trade.symbol || session?.symbol || 'UNKNOWN').toUpperCase();
    if (!bySymbolMap.has(symKey)) bySymbolMap.set(symKey, []);
    bySymbolMap.get(symKey).push(trade);

    const tradeDateStr = trade.tradeDate ? String(trade.tradeDate).slice(0, 10) : null;
    if (tradeDateStr && /^\d{4}-\d{2}-\d{2}$/.test(tradeDateStr)) {
      const dt = new Date(`${tradeDateStr}T00:00:00Z`);
      const dayName = WEEKDAY_NAMES[dt.getUTCDay()];
      if (byDayMap.has(dayName)) byDayMap.get(dayName).push(trade);
    }

    const gradeKey = String(trade.tradeGrade ?? trade.trade_grade ?? '').toUpperCase();
    if (byGradeMap.has(gradeKey)) {
      byGradeMap.get(gradeKey).push(trade);
    }

    const emotions = Array.isArray(trade.emotions) ? trade.emotions : [];
    for (const emotion of emotions) {
      if (!emotionsMap.has(emotion)) emotionsMap.set(emotion, []);
      emotionsMap.get(emotion).push(trade);
    }

    if (outcome === 'MISSED') {
      missed += 1;
      hydratedTrades.push({
        ...trade,
        rMultiple: 0,
        simulatedPnl: 0,
        cumulativeR: round(runningR, 2),
        runningBalance: round(runningBalance, 2),
      });
      continue;
    }

    executedIndex += 1;
    totalR += rMult;
    simulatedNetPnl += simPnl;
    runningR += rMult;
    runningBalance += simPnl;

    if (runningR > peakR) peakR = runningR;
    if (runningBalance > peakBalance) peakBalance = runningBalance;

    const ddR = Math.max(0, peakR - runningR);
    const ddAmount = Math.max(0, peakBalance - runningBalance);
    const ddPct = peakBalance > 0 ? (ddAmount / peakBalance) * 100 : 0;

    if (ddR > maxDrawdownR) maxDrawdownR = ddR;
    if (ddAmount > maxDrawdownAmount) maxDrawdownAmount = ddAmount;
    if (ddPct > maxDrawdownPercent) maxDrawdownPercent = ddPct;

    if (simPnl > 0) grossProfit += simPnl;
    else if (simPnl < 0) grossLoss += Math.abs(simPnl);

    if (rMult > 0) grossWinR += rMult;
    else if (rMult < 0) grossLossR += Math.abs(rMult);

    if (outcome === 'WIN') {
      wins += 1;
      curWinStreak += 1;
      curLossStreak = 0;
      if (curWinStreak > maxWinStreak) maxWinStreak = curWinStreak;
    } else if (outcome === 'LOSS') {
      losses += 1;
      curLossStreak += 1;
      curWinStreak = 0;
      if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
    } else {
      breakEvens += 1;
      curWinStreak = 0;
      curLossStreak = 0;
    }

    equityPoints.push({
      index: executedIndex,
      tradeId: trade.id,
      label: trade.tradeDate || `#${executedIndex}`,
      symbol: trade.symbol,
      position,
      outcome,
      rMultiple: round(rMult, 2),
      pnl: round(simPnl, 2),
      cumulativeR: round(runningR, 2),
      simulatedBalance: round(runningBalance, 2),
      drawdownR: round(ddR, 2),
      drawdownPercent: round(ddPct, 2),
    });

    hydratedTrades.push({
      ...trade,
      cumulativeR: round(runningR, 2),
      runningBalance: round(runningBalance, 2),
    });
  }

  const totalTrades = wins + losses + breakEvens;
  const totalLogged = trades.length;
  const winRate = totalTrades > 0 ? round((wins / totalTrades) * 100, 1) : 0;
  const currentSimulatedBalance = round(startingBalance + simulatedNetPnl, 2);
  const expectancyR = totalTrades > 0 ? round(totalR / totalTrades, 2) : 0;
  const expectancyDollar = totalTrades > 0 ? round(simulatedNetPnl / totalTrades, 2) : 0;
  const profitFactor =
    grossLoss > 0
      ? round(grossProfit / grossLoss, 2)
      : grossLossR > 0
        ? round(grossWinR / grossLossR, 2)
        : grossProfit > 0 || grossWinR > 0
          ? null
          : 0;

  const avgWinDollar = wins > 0 ? round(grossProfit / wins, 2) : 0;
  const avgLossDollar = losses > 0 ? round(grossLoss / losses, 2) : 0;
  const avgWinR = wins > 0 ? round(grossWinR / wins, 2) : 0;
  const avgLossR = losses > 0 ? round(grossLossR / losses, 2) : 0;

  const followedSummary = summarizeGroup(followedRows);
  const brokeSummary = summarizeGroup(brokeRows);
  const ruleComplianceRate =
    totalTrades > 0 ? round((followedSummary.trades / totalTrades) * 100, 1) : 100;

  const kpis = {
    totalTrades,
    totalLogged,
    wins,
    losses,
    breakEvens,
    missed,
    winRate,
    totalR: round(totalR, 2),
    simulatedNetPnl: round(simulatedNetPnl, 2),
    startingBalance: round(startingBalance, 2),
    currentSimulatedBalance,
    returnPercent: startingBalance > 0 ? round((simulatedNetPnl / startingBalance) * 100, 2) : 0,
    profitFactor,
    expectancyR,
    expectancyDollar,
    avgWinR,
    avgLossR,
    avgWinDollar,
    avgLossDollar,
    avgWinPnl: avgWinDollar,
    avgLossPnl: avgLossDollar,
    maxDrawdownR: round(maxDrawdownR, 2),
    maxDrawdownAmount: round(maxDrawdownAmount, 2),
    maxDrawdownPercent: round(maxDrawdownPercent, 2),
    maxWinStreak,
    maxLossStreak,
    ruleComplianceRate,
  };

  const sessionBreakdown = {};
  const sessionMatrix = [];
  for (const [sessCode, rows] of bySessionMap.entries()) {
    const summary = summarizeGroup(rows);
    if (rows.length > 0) {
      sessionBreakdown[sessCode] = summary;
    }
    sessionMatrix.push({ session: sessCode, ...summary });
  }

  const symbolMatrix = [...bySymbolMap.entries()]
    .map(([sym, rows]) => ({ symbol: sym, ...summarizeGroup(rows) }))
    .sort((a, b) => b.trades - a.trades || b.totalR - a.totalR);

  const dayOfWeekMatrix = WEEKDAY_ORDER.map((day) => ({
    day,
    ...summarizeGroup(byDayMap.get(day) || []),
  }));

  const gradeMatrix = GRADE_ORDER.map((grade) => ({
    grade,
    ...summarizeGroup(byGradeMap.get(grade) || []),
  }));

  const emotionMatrix = [...emotionsMap.entries()]
    .map(([emotion, rows]) => ({
      emotion,
      count: rows.length,
      ...summarizeGroup(rows),
    }))
    .sort((a, b) => b.count - a.count || b.totalR - a.totalR);

  const outcomeDistribution = {
    totalLogged,
    items: [
      {
        outcome: 'WIN',
        label: 'Wins',
        count: wins,
        percent: totalLogged > 0 ? round((wins / totalLogged) * 100, 1) : 0,
      },
      {
        outcome: 'LOSS',
        label: 'Losses',
        count: losses,
        percent: totalLogged > 0 ? round((losses / totalLogged) * 100, 1) : 0,
      },
      {
        outcome: 'BREAK_EVEN',
        label: 'Break-Even',
        count: breakEvens,
        percent: totalLogged > 0 ? round((breakEvens / totalLogged) * 100, 1) : 0,
      },
      {
        outcome: 'MISSED',
        label: 'Missed',
        count: missed,
        percent: totalLogged > 0 ? round((missed / totalLogged) * 100, 1) : 0,
      },
    ],
  };

  const longSummary = summarizeGroup(longRows);
  const shortSummary = summarizeGroup(shortRows);

  const matrices = {
    byDirection: {
      LONG: { direction: 'LONG', ...longSummary },
      SHORT: { direction: 'SHORT', ...shortSummary },
    },
    bySession: sessionMatrix,
    bySymbol: symbolMatrix,
    byDayOfWeek: dayOfWeekMatrix,
    byGrade: gradeMatrix,
    byDiscipline: {
      followedRules: { followedRules: true, label: 'Followed Rules', ...followedSummary },
      brokeRules: { followedRules: false, label: 'Broke a Rule', ...brokeSummary },
    },
    byEmotion: emotionMatrix,
    outcomeDistribution,
  };

  return {
    kpis,
    metrics: {
      ...kpis,
      equityPoints,
    },
    matrices,
    breakdown: {
      long: longSummary,
      short: shortSummary,
      bySession: sessionBreakdown,
      discipline: {
        followedRules: followedSummary,
        brokeRules: brokeSummary,
        topEmotions: emotionMatrix.slice(0, 6),
      },
    },
    hydratedTrades,
  };
}
