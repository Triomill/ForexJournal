import { AppError } from '../../utils/AppError.js';
import { fromScaledBigInt, toScaledBigInt } from '../../utils/money.js';

function isPropAccountType(accountType) {
  return accountType === 'PROP_CHALLENGE' || accountType === 'PROP_FUNDED';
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
    if (createdA !== createdB) return createdA - createdB;

    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function resolveLimitScaled(explicitAmount, explicitPercent, startingBalance) {
  if (explicitAmount !== null && explicitAmount !== undefined) {
    return toScaledBigInt(explicitAmount);
  }
  if (explicitPercent !== null && explicitPercent !== undefined && startingBalance !== null && startingBalance !== undefined) {
    const balScaled = toScaledBigInt(startingBalance);
    const pctScaled = toScaledBigInt(explicitPercent);
    return (balScaled * pctScaled) / 1000000n;
  }
  return null;
}

function resolveActivePhase(state) {
  if (state.current_phase) return state.current_phase;
  if (state.account_type === 'PROP_FUNDED' || state.evaluation_stage === 'FUNDED') return 'FUNDED';
  if (state.evaluation_stage === 'PHASE_2' || state.evaluation_stage === 'VERIFICATION') return 'PHASE_2';
  return 'PHASE_1';
}

function resolveActiveTargetScaled(state, currentPhase) {
  if (currentPhase === 'FUNDED') return null;
  if (currentPhase === 'PHASE_2') {
    const raw = state.phase2_target_amount ?? state.profit_target_amount;
    if (raw === null || raw === undefined) return null;
    const scaled = toScaledBigInt(raw);
    return scaled > 0n ? scaled : null;
  }
  const explicitP1 = state.phase1_target_amount ?? state.profit_target_amount;
  const scaled = resolveLimitScaled(explicitP1, state.profit_target_percent, state.starting_balance);
  return scaled !== null && scaled > 0n ? scaled : null;
}

/**
 * Pure referee evaluator for a single prop firm account phase & cycle.
 * Computes hard drawdown breaches first, then checks phase promotion & graduation.
 */
export function computePhaseRefereeDecision({ state, phaseTrades, trigger = 'CREATE' }) {
  const currentPhase = resolveActivePhase(state);
  const resetCycle = state.reset_cycle ?? 1;
  const startingBalanceScaled = toScaledBigInt(state.starting_balance ?? '0');

  const closedTrades = sortTradesChronologically(
    phaseTrades.filter(
      (t) =>
        t.status === 'CLOSED' &&
        t.outcome !== 'MISSED' &&
        t.net_result !== null &&
        t.net_result !== undefined
    )
  );

  // Aggregate daily P/L in chronological order
  const dailyPnlMap = new Map();
  let currentPhaseNetScaled = 0n;

  for (const t of closedTrades) {
    const d = toIsoDate(t.trade_date);
    const netScaled = toScaledBigInt(t.net_result);
    currentPhaseNetScaled += netScaled;
    dailyPnlMap.set(d, (dailyPnlMap.get(d) || 0n) + netScaled);
  }

  const tradingDaysCompleted = dailyPnlMap.size;
  let bestDayProfitScaled = 0n;
  for (const dayNet of dailyPnlMap.values()) {
    if (dayNet > bestDayProfitScaled) {
      bestDayProfitScaled = dayNet;
    }
  }

  const dailyLimitScaled = resolveLimitScaled(
    state.daily_drawdown_limit_amount,
    state.daily_drawdown_limit_percent,
    state.starting_balance
  );
  const maxOverallDdScaled = resolveLimitScaled(
    state.max_overall_drawdown_amount,
    state.max_overall_drawdown_percent,
    state.starting_balance
  );

  // 1. Check hard drawdown breaches
  let breachReason = null;

  if (dailyLimitScaled !== null && dailyLimitScaled > 0n) {
    for (const [date, dayNetScaled] of dailyPnlMap.entries()) {
      if (dayNetScaled <= -dailyLimitScaled) {
        const lossStr = fromScaledBigInt(-dayNetScaled, 2);
        const limitStr = fromScaledBigInt(dailyLimitScaled, 2);
        breachReason = `Daily Drawdown Breached (-$${lossStr} / -$${limitStr} limit on ${date})`;
        break;
      }
    }
  }

  if (!breachReason && maxOverallDdScaled !== null && maxOverallDdScaled > 0n) {
    const drawdownType = state.drawdown_type || 'STATIC';

    if (drawdownType === 'STATIC') {
      let runningNetScaled = 0n;
      for (const t of closedTrades) {
        runningNetScaled += toScaledBigInt(t.net_result);
        if (runningNetScaled <= -maxOverallDdScaled) {
          const lossStr = fromScaledBigInt(-runningNetScaled, 2);
          const limitStr = fromScaledBigInt(maxOverallDdScaled, 2);
          breachReason = `Static Max Drawdown Breached (-$${lossStr} / -$${limitStr} limit on ${toIsoDate(t.trade_date)})`;
          break;
        }
      }
    } else if (drawdownType === 'INTRADAY_TRAILING') {
      let runningBalScaled = startingBalanceScaled;
      let peakBalScaled = startingBalanceScaled;
      for (const t of closedTrades) {
        runningBalScaled += toScaledBigInt(t.net_result);
        if (runningBalScaled > peakBalScaled) {
          peakBalScaled = runningBalScaled;
        }
        const dropScaled = peakBalScaled - runningBalScaled;
        if (dropScaled >= maxOverallDdScaled) {
          const dropStr = fromScaledBigInt(dropScaled, 2);
          const limitStr = fromScaledBigInt(maxOverallDdScaled, 2);
          breachReason = `Trailing Max Drawdown Breached (-$${dropStr} / -$${limitStr} limit on ${toIsoDate(t.trade_date)})`;
          break;
        }
      }
    } else {
      // EOD_TRAILING: high-water mark updates at end of each trading day
      let runningBalScaled = startingBalanceScaled;
      let peakEodBalScaled = startingBalanceScaled;
      for (const [date, dayNetScaled] of dailyPnlMap.entries()) {
        runningBalScaled += dayNetScaled;
        const dropScaled = peakEodBalScaled - runningBalScaled;
        if (dropScaled >= maxOverallDdScaled) {
          const dropStr = fromScaledBigInt(dropScaled, 2);
          const limitStr = fromScaledBigInt(maxOverallDdScaled, 2);
          breachReason = `Trailing Max Drawdown Breached (-$${dropStr} / -$${limitStr} limit on ${date})`;
          break;
        }
        if (runningBalScaled > peakEodBalScaled) {
          peakEodBalScaled = runningBalScaled;
        }
      }
    }
  }

  if (breachReason) {
    return {
      outcome: 'BREACHED',
      currentPhase,
      resetCycle,
      accountUpdate: {
        accountStatus: 'FAILED',
        evaluationStage: 'FAILED',
        failureReason: breachReason,
        endedAt: state.ended_at || new Date().toISOString().slice(0, 10),
      },
      achievements: [],
    };
  }

  // If already FAILED and a new trade is added, do not auto-revive or promote
  if (state.account_status === 'FAILED' && trigger === 'CREATE') {
    return {
      outcome: 'STILL_FAILED',
      currentPhase,
      resetCycle,
      accountUpdate: null,
      achievements: [],
    };
  }

  const existingHistory = Array.isArray(state.phase_history) ? state.phase_history : [];
  const shouldRecoverFromFailed =
    state.account_status === 'FAILED' && (trigger === 'UPDATE' || trigger === 'DELETE');

  // 2. Check automatic phase promotion (only if not breached and currently in PHASE_1 or PHASE_2)
  const activeTargetScaled = resolveActiveTargetScaled(state, currentPhase);
  if ((currentPhase === 'PHASE_1' || currentPhase === 'PHASE_2') && activeTargetScaled !== null) {
    const targetMet = currentPhaseNetScaled >= activeTargetScaled;
    const minDays = state.min_trading_days ?? 0;
    const minDaysMet = tradingDaysCompleted >= minDays;

    const consistencyPct =
      state.consistency_rule_percent !== null && state.consistency_rule_percent !== undefined
        ? Number(state.consistency_rule_percent)
        : 0;
    const consistencyMet =
      consistencyPct <= 0 ||
      currentPhaseNetScaled <= 0n ||
      bestDayProfitScaled * 1000000n <= currentPhaseNetScaled * toScaledBigInt(consistencyPct);

    const alreadyPassedThisPhase = existingHistory.some(
      (entry) =>
        entry.phase === currentPhase &&
        (entry.resetCycle ?? 1) === resetCycle &&
        entry.status === 'PASSED'
    );

    if (targetMet && minDaysMet && consistencyMet && !alreadyPassedThisPhase) {
      const completedEntry = {
        phase: currentPhase,
        resetCycle,
        status: 'PASSED',
        netProfitLoss: Number(fromScaledBigInt(currentPhaseNetScaled, 2)),
        tradingDays: tradingDaysCompleted,
        completedAt: new Date().toISOString(),
      };
      const nextPhaseHistory = [...existingHistory, completedEntry];
      const firmName = state.prop_firm_name || state.broker_or_firm || null;
      const netStr = fromScaledBigInt(currentPhaseNetScaled, 2);

      if (currentPhase === 'PHASE_1') {
        const p2Raw = state.phase2_target_amount;
        const p2Scaled = p2Raw !== null && p2Raw !== undefined ? toScaledBigInt(p2Raw) : 0n;

        if (p2Scaled > 0n) {
          // 2-Step Challenge -> Passed Phase 1 & advance to Phase 2 (1 card)
          return {
            outcome: 'PROMOTED_TO_PHASE_2',
            currentPhase: 'PHASE_2',
            resetCycle,
            accountUpdate: {
              accountType: 'PROP_CHALLENGE',
              accountStatus: 'ACTIVE',
              currentPhase: 'PHASE_2',
              evaluationStage: 'PHASE_2',
              profitTargetAmount: fromScaledBigInt(p2Scaled, 4),
              failureReason: null,
              endedAt: null,
              phaseHistory: nextPhaseHistory,
            },
            achievements: [
              {
                accountId: state.account_id,
                title: `Passed Phase 1 — ${state.name}`,
                category: 'PHASE_1_PASSED',
                firmName,
                amount: netStr,
              },
            ],
          };
        }

        // 1-Step Challenge -> Passed Evaluation & Graduated to Funded (1 card)
        return {
          outcome: 'GRADUATED_TO_FUNDED',
          currentPhase: 'FUNDED',
          resetCycle,
          accountUpdate: {
            accountType: 'PROP_FUNDED',
            accountStatus: 'ACTIVE',
            currentPhase: 'FUNDED',
            evaluationStage: 'FUNDED',
            profitTargetAmount: null,
            profitTargetPercent: null,
            failureReason: null,
            endedAt: null,
            phaseHistory: nextPhaseHistory,
          },
          achievements: [
            {
              accountId: state.account_id,
              title: `Passed Phase 1 & Funded — ${state.name}`,
              category: 'FUNDED_EARNED',
              firmName,
              amount: netStr,
            },
          ],
        };
      }

      // PHASE_2 Passed -> Graduate to Funded (1 card)
      return {
        outcome: 'GRADUATED_TO_FUNDED',
        currentPhase: 'FUNDED',
        resetCycle,
        accountUpdate: {
          accountType: 'PROP_FUNDED',
          accountStatus: 'ACTIVE',
          currentPhase: 'FUNDED',
          evaluationStage: 'FUNDED',
          profitTargetAmount: null,
          profitTargetPercent: null,
          failureReason: null,
          endedAt: null,
          phaseHistory: nextPhaseHistory,
        },
        achievements: [
          {
            accountId: state.account_id,
            title: `Passed Phase 2 & Funded — ${state.name}`,
            category: 'FUNDED_EARNED',
            firmName,
            amount: netStr,
          },
        ],
      };
    }
  }

  if (shouldRecoverFromFailed) {
    const recoveredStage =
      currentPhase === 'FUNDED'
        ? 'FUNDED'
        : currentPhase === 'PHASE_2'
          ? 'PHASE_2'
          : 'EVALUATION';
    return {
      outcome: 'RECOVERED_ACTIVE',
      currentPhase,
      resetCycle,
      accountUpdate: {
        accountStatus: 'ACTIVE',
        evaluationStage: recoveredStage,
        failureReason: null,
        endedAt: null,
      },
      achievements: [],
    };
  }

  return {
    outcome: 'NO_CHANGE',
    currentPhase,
    resetCycle,
    accountUpdate: null,
    achievements: [],
  };
}

export function createPropRefereeService({ repository }) {
  return {
    isAvailable() {
      return Boolean(repository && typeof repository.isAvailable === 'function' && repository.isAvailable());
    },

    async getTradePhaseContext(accountId, userId, client = null) {
      if (!this.isAvailable() || (client && typeof client.query !== 'function')) {
        return { accountPhase: 'PHASE_1', resetCycle: 1 };
      }

      const state = await repository.findPropAccountState(accountId, userId, client);
      if (!state) {
        return { accountPhase: 'PHASE_1', resetCycle: 1 };
      }
      if (!isPropAccountType(state.account_type)) {
        return { accountPhase: 'LIVE', resetCycle: 1 };
      }

      return {
        accountPhase: resolveActivePhase(state),
        resetCycle: state.reset_cycle ?? 1,
      };
    },

    async evaluateAccount(accountId, userId, { trigger = 'CREATE', client = null } = {}) {
      if (!this.isAvailable() || (client && typeof client.query !== 'function')) {
        return null;
      }

      const state = await repository.findPropAccountState(accountId, userId, client);
      if (!state || !isPropAccountType(state.account_type) || !state.rules_id) {
        return null;
      }

      const currentPhase = resolveActivePhase(state);
      const resetCycle = state.reset_cycle ?? 1;
      const phaseTrades = await repository.findPhaseTrades(
        accountId,
        userId,
        currentPhase,
        resetCycle,
        client
      );

      const decision = computePhaseRefereeDecision({ state, phaseTrades, trigger });

      if (decision.accountUpdate) {
        await repository.updateAccountAndRules(accountId, userId, decision.accountUpdate, client);
      }

      for (const achievement of decision.achievements) {
        await repository.insertAchievement(userId, achievement, client);
      }

      return decision;
    },

    async resetChallenge(accountId, userId, client = null) {
      if (!this.isAvailable()) {
        throw new AppError('Database is not configured.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }

      const runReset = async (txClient) => {
        const state = await repository.findPropAccountState(accountId, userId, txClient);
        if (!state) {
          throw new AppError('Trading account not found.', {
            statusCode: 404,
            code: 'ACCOUNT_NOT_FOUND',
          });
        }
        if (!isPropAccountType(state.account_type)) {
          throw new AppError(
            'Challenge reset is only available for PROP_CHALLENGE or PROP_FUNDED accounts.',
            {
              statusCode: 400,
              code: 'INVALID_ACCOUNT_TYPE_FOR_PROP_RULES',
            }
          );
        }

        const nextResetCycle = (state.reset_cycle ?? 1) + 1;
        const hasPhase1Target =
          state.phase1_target_amount !== null &&
          state.phase1_target_amount !== undefined &&
          Number(state.phase1_target_amount) > 0;
        const hasPhaseHistory =
          Array.isArray(state.phase_history) && state.phase_history.length > 0;
        const wasInstantFunded =
          state.challenge_type === 'INSTANT' ||
          (state.account_type === 'PROP_FUNDED' && !hasPhase1Target && !hasPhaseHistory);

        const targetPhase = wasInstantFunded ? 'FUNDED' : 'PHASE_1';
        const targetStage = wasInstantFunded ? 'FUNDED' : 'EVALUATION';
        const targetAccountType = wasInstantFunded ? 'PROP_FUNDED' : 'PROP_CHALLENGE';
        const restoredProfitTarget = wasInstantFunded
          ? null
          : state.phase1_target_amount ?? state.profit_target_amount ?? null;

        await repository.updateAccountAndRules(
          accountId,
          userId,
          {
            accountType: targetAccountType,
            accountStatus: 'ACTIVE',
            currentPhase: targetPhase,
            evaluationStage: targetStage,
            profitTargetAmount: restoredProfitTarget,
            failureReason: null,
            endedAt: null,
            resetCycle: nextResetCycle,
          },
          txClient
        );

        return {
          accountId,
          resetCycle: nextResetCycle,
          currentPhase: targetPhase,
        };
      };

      if (client) {
        return runReset(client);
      }
      return repository.withTransaction(runReset);
    },
  };
}
