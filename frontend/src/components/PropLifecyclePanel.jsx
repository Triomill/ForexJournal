import { AlertTriangle, Check, RefreshCw, ShieldAlert, Trophy, X, Zap } from 'lucide-react';
import { formatCurrencyAmount } from '../utils/formatters.js';

function clampPercent(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function formatSignedAmount(val, currency = 'USD') {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return formatCurrencyAmount(0, currency);
  const absFormatted = formatCurrencyAmount(Math.abs(num), currency);
  if (num > 0) return `+${absFormatted}`;
  if (num < 0) return `-${absFormatted}`;
  return absFormatted;
}

export function getPropPhaseBadgeLabel(account) {
  if (!account) return null;
  const rules = account.propFirmRules;
  if (account.status === 'FAILED') return 'FAILED';
  const phase =
    rules?.currentPhase || (account.accountType === 'PROP_FUNDED' ? 'FUNDED' : 'PHASE_1');
  if (phase === 'FUNDED') {
    return rules?.challengeType === 'INSTANT' ? 'Instant Funded' : 'Funded';
  }
  if (phase === 'PHASE_2') return 'Phase 2';
  return 'Phase 1';
}

export default function PropLifecyclePanel({
  account,
  evaluation = null,
  onResetChallenge = null,
  resetting = false,
  compact = false,
}) {
  const rules = evaluation?.rules || account?.propFirmRules || {};
  const progress = evaluation?.progress || null;
  const currency = evaluation?.currency || account?.currency || 'USD';
  const accountId = evaluation?.accountId || account?.id;
  const accountStatus = evaluation?.accountStatus || account?.status || 'ACTIVE';
  const accountType = evaluation?.accountType || account?.accountType || 'PROP_CHALLENGE';

  const currentPhase =
    evaluation?.currentPhase ||
    rules.currentPhase ||
    (accountType === 'PROP_FUNDED' ? 'FUNDED' : 'PHASE_1');
  const resetCycle = evaluation?.resetCycle ?? rules.resetCycle ?? 1;
  const failureReason = evaluation?.failureReason ?? rules.failureReason ?? null;
  const phaseHistory = Array.isArray(evaluation?.phaseHistory)
    ? evaluation.phaseHistory
    : Array.isArray(rules.phaseHistory)
      ? rules.phaseHistory
      : [];

  const phase2TargetNum = Number(rules.phase2TargetAmount ?? 0);
  const isTwoStep =
    phase2TargetNum > 0 ||
    currentPhase === 'PHASE_2' ||
    phaseHistory.some((h) => h.phase === 'PHASE_2');

  const isFailed = accountStatus === 'FAILED' || rules.evaluationStage === 'FAILED';
  const isFunded = currentPhase === 'FUNDED' || accountType === 'PROP_FUNDED';
  const isInstant =
    isFunded &&
    rules.challengeType === 'INSTANT' &&
    !phaseHistory.some((h) => h.phase === 'PHASE_1' || h.phase === 'PHASE_2');

  const steps = isInstant
    ? [{ key: 'FUNDED', label: 'Instant Funded', Icon: Zap }]
    : isTwoStep
      ? [
          { key: 'PHASE_1', label: 'Phase 1' },
          { key: 'PHASE_2', label: 'Phase 2' },
          { key: 'FUNDED', label: 'Funded', Icon: Trophy },
        ]
      : [
          { key: 'PHASE_1', label: '1-Step Eval' },
          { key: 'FUNDED', label: 'Funded', Icon: Trophy },
        ];

  function getStepStatus(stepKey) {
    const passedInCycle = phaseHistory.some(
      (h) =>
        h.phase === stepKey &&
        (h.resetCycle ?? 1) === resetCycle &&
        h.status === 'PASSED'
    );
    if (passedInCycle) return 'completed';
    if (currentPhase === 'PHASE_2' && stepKey === 'PHASE_1') return 'completed';
    if (isFunded && stepKey !== 'FUNDED') return 'completed';
    if (isFailed && stepKey === currentPhase) return 'failed';
    if (stepKey === currentPhase) return isFunded ? 'active-funded' : 'active';
    return 'upcoming';
  }

  // Active phase target & P/L
  const activeNetPL = Number(evaluation?.netProfitLoss ?? account?.netProfitLoss ?? 0);
  const activeTargetAmount =
    isFunded
      ? null
      : currentPhase === 'PHASE_2'
        ? Number(rules.phase2TargetAmount ?? rules.profitTargetAmount ?? 0)
        : Number(rules.profitTargetAmount ?? rules.phase1TargetAmount ?? 0);
  const profitTargetPct =
    activeTargetAmount && activeTargetAmount > 0
      ? progress?.profitTargetProgressPercent ?? ((activeNetPL / activeTargetAmount) * 100).toFixed(2)
      : null;

  // Daily drawdown used today
  const dailyDdLimit = Number(rules.dailyDrawdownLimitAmount ?? 0);
  const todayDdUsed = Number(progress?.todayDrawdownUsed ?? 0);
  const dailyDdPct = dailyDdLimit > 0 ? (todayDdUsed / dailyDdLimit) * 100 : 0;

  // Max overall drawdown used
  const maxDdLimit = Number(rules.maxOverallDrawdownAmount ?? 0);
  const maxDdUsed = Number(
    progress?.overallDrawdownUsed ?? progress?.maxOverallDrawdownRecorded ?? 0
  );
  const maxDdPct = maxDdLimit > 0 ? (maxDdUsed / maxDdLimit) * 100 : 0;
  const drawdownTypeLabel = (rules.drawdownType || 'STATIC').replace(/_/g, ' ');

  // Min trading days & consistency rule
  const tradingDaysCompleted = progress?.tradingDaysCompleted ?? 0;
  const minTradingDays = rules.minTradingDays;
  const minDaysMet =
    minTradingDays === null || minTradingDays === undefined || tradingDaysCompleted >= minTradingDays;

  const consistencyRulePct = Number(rules.consistencyRulePercent ?? 0);
  const bestDayRatioPct = progress?.bestDayRatioPercent;
  const consistencyCompliant = progress?.consistencyCompliant ?? true;

  const currentCycleBadges = phaseHistory.filter((h) => h.status === 'PASSED');

  return (
    <div className={`prop-lifecycle-panel ${compact ? 'compact' : ''}`}>
      {/* Visual Lifecycle Pipeline Stepper */}
      <div className="prop-stepper-row">
        <div className="prop-stepper" role="list" aria-label="Prop firm evaluation pipeline">
          {steps.map((st, idx) => {
            const stStatus = getStepStatus(st.key);
            return (
              <div key={st.key} className="prop-step-item" role="listitem">
                <div className={`prop-step-pill ${stStatus}`}>
                  <span className={`prop-step-indicator ${stStatus}`} aria-hidden="true">
                    {stStatus === 'completed' ? (
                      <Check size={11} strokeWidth={2.5} />
                    ) : stStatus === 'failed' ? (
                      <X size={11} strokeWidth={2.5} />
                    ) : stStatus === 'active' || stStatus === 'active-funded' ? (
                      <span className="prop-step-dot" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span className="prop-step-label">
                    {st.Icon && stStatus !== 'failed' ? (
                      <span className="inline-flex-icon">
                        <st.Icon size={12} aria-hidden="true" />
                        <span>{st.label}</span>
                      </span>
                    ) : (
                      stStatus === 'failed' ? `${st.label} FAILED` : st.label
                    )}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <span
                    className={`prop-step-arrow ${
                      stStatus === 'completed' ? 'completed' : ''
                    }`}
                    aria-hidden="true"
                  >
                    ›
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {resetCycle > 1 && (
          <span className="badge badge-muted prop-cycle-badge" title="Challenge attempt cycle">
            Attempt #{resetCycle}
          </span>
        )}
      </div>

      {/* Breach Alert + Reset Challenge CTA when FAILED */}
      {isFailed && (
        <div className="prop-breach-banner" role="alert">
          <div className="prop-breach-content">
            <strong>
              <span className="inline-flex-icon">
                <ShieldAlert size={14} aria-hidden="true" />
                <span>Rule Breach — Account Failed</span>
              </span>
            </strong>
            <span>{failureReason || 'Drawdown rule breached on this evaluation cycle.'}</span>
          </div>
          {onResetChallenge && accountId && (
            <button
              type="button"
              className="btn btn-sm prop-reset-btn"
              disabled={resetting}
              onClick={() => onResetChallenge(accountId)}
            >
              {resetting ? (
                'Resetting...'
              ) : (
                <span className="inline-flex-icon">
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Reset Challenge</span>
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* Completed Phases History Badges */}
      {currentCycleBadges.length > 0 && (
        <div className="prop-history-badges">
          {currentCycleBadges.map((entry, idx) => {
            const phaseLabel =
              entry.phase === 'PHASE_1'
                ? 'Phase 1'
                : entry.phase === 'PHASE_2'
                  ? 'Phase 2'
                  : entry.phase;
            const cyclePrefix =
              entry.resetCycle && entry.resetCycle !== resetCycle
                ? `Attempt #${entry.resetCycle} · `
                : '';
            return (
              <span
                key={`${entry.phase}-${entry.resetCycle ?? 1}-${idx}`}
                className="badge badge-success prop-passed-badge"
              >
                <span className="inline-flex-icon">
                  <Check size={11} strokeWidth={2.5} aria-hidden="true" />
                  <span>
                    {cyclePrefix}
                    {phaseLabel} Passed ({formatSignedAmount(entry.netProfitLoss, currency)})
                  </span>
                </span>
              </span>
            );
          })}
        </div>
      )}

      {/* Live Progress Bars for Active Phase */}
      <div className={`prop-metrics-grid ${compact ? 'compact' : ''}`}>
        {/* 1. Profit Target / Funded Mode */}
        <div className="prop-metric-box">
          {isFunded ? (
            <div className="prop-funded-banner">
              <span className="inline-flex-icon">
                <Trophy size={14} aria-hidden="true" />
                <span>Funded — Payout Mode</span>
              </span>
              {rules.profitSplitPercent && (
                <span className="badge badge-gold">{Number(rules.profitSplitPercent)}% Split</span>
              )}
            </div>
          ) : activeTargetAmount > 0 ? (
            <>
              <div className="prop-metric-head">
                <span className="muted">
                  {currentPhase === 'PHASE_2' ? 'Phase 2 Target' : 'Profit Target'}
                </span>
                <strong className="mono-num">
                  {formatCurrencyAmount(activeNetPL, currency)} /{' '}
                  {formatCurrencyAmount(activeTargetAmount, currency)}
                </strong>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${clampPercent(profitTargetPct)}%`,
                    background: isFailed ? 'var(--danger)' : 'var(--success)',
                  }}
                />
              </div>
            </>
          ) : (
            <div className="prop-metric-head">
              <span className="muted">Profit Target</span>
              <span className="muted">Not set</span>
            </div>
          )}
        </div>

        {/* 2. Daily Drawdown Used Today */}
        <div className="prop-metric-box">
          <div className="prop-metric-head">
            <span className="muted">Daily DD Used Today</span>
            <strong className="mono-num">
              {formatCurrencyAmount(todayDdUsed, currency)} /{' '}
              {dailyDdLimit > 0 ? formatCurrencyAmount(dailyDdLimit, currency) : 'No limit'}
            </strong>
          </div>
          {dailyDdLimit > 0 && (
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${clampPercent(dailyDdPct)}%`,
                  background:
                    dailyDdPct >= 100
                      ? 'var(--danger)'
                      : dailyDdPct >= 80
                        ? 'var(--warning)'
                        : 'var(--accent)',
                }}
              />
            </div>
          )}
        </div>

        {/* 3. Max Overall Drawdown Used */}
        <div className="prop-metric-box">
          <div className="prop-metric-head">
            <span className="muted">Max Overall DD ({drawdownTypeLabel})</span>
            <strong className="mono-num">
              {formatCurrencyAmount(maxDdUsed, currency)} /{' '}
              {maxDdLimit > 0 ? formatCurrencyAmount(maxDdLimit, currency) : 'No limit'}
            </strong>
          </div>
          {maxDdLimit > 0 && (
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${clampPercent(maxDdPct)}%`,
                  background:
                    maxDdPct >= 100
                      ? 'var(--danger)'
                      : maxDdPct >= 80
                        ? 'var(--warning)'
                        : 'var(--accent)',
                }}
              />
            </div>
          )}
          {!compact && progress?.breachFloorBalance && maxDdLimit > 0 && (
            <div className="prop-headroom-sub">
              <span>Floor: {formatCurrencyAmount(progress.breachFloorBalance, currency)}</span>
              <span>
                Buffer: <strong>{formatCurrencyAmount(progress.overallDrawdownHeadroom, currency)}</strong>
              </span>
            </div>
          )}
        </div>

        {/* 4. Min Trading Days & Consistency Rule */}
        <div className="prop-metric-box prop-rules-meta">
          <div className="prop-metric-head">
            <span className="muted">Trading Days</span>
            <strong className={`mono-num ${minDaysMet ? 'text-positive' : ''}`}>
              {minTradingDays !== null && minTradingDays !== undefined ? (
                <span className="inline-flex-icon">
                  <span>
                    {tradingDaysCompleted} / {minTradingDays} days
                  </span>
                  {minDaysMet && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
                </span>
              ) : (
                `${tradingDaysCompleted} day(s)`
              )}
            </strong>
          </div>
          {consistencyRulePct > 0 && (
            <div className="prop-metric-head" style={{ marginTop: '0.35rem' }}>
              <span className="muted">Consistency (≤{consistencyRulePct}%)</span>
              <strong
                className={`mono-num ${consistencyCompliant ? 'text-positive' : 'text-warning'}`}
              >
                {bestDayRatioPct !== null && bestDayRatioPct !== undefined ? (
                  <span className="inline-flex-icon">
                    <span>{bestDayRatioPct}% best day</span>
                    {consistencyCompliant ? (
                      <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                    ) : (
                      <AlertTriangle size={12} aria-hidden="true" />
                    )}
                  </span>
                ) : (
                  'Pending trades'
                )}
              </strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
