import { useEffect, useMemo, useState } from 'react';
import { FileText, Pencil, Target, Trophy, Zap } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import {
  CFD_FOREX_FIRMS,
  FUTURES_FIRMS,
  LIVE_BROKERS,
  computeRuleAmount,
  formatDrawdownTag,
} from '../config/propFirmRulebooks.js';
import { formatShortBalance } from '../utils/propFirmPresets.js';

const ACCOUNT_TYPES = [
  { value: 'LIVE', label: 'Live Account' },
  { value: 'DEMO', label: 'Demo Account' },
  { value: 'PROP_CHALLENGE', label: 'Prop Firm Challenge' },
  { value: 'PROP_FUNDED', label: 'Prop Firm Funded' },
];

const ACCOUNT_STATUSES = ['ACTIVE', 'PASSED', 'FAILED', 'SUSPENDED', 'ARCHIVED'];
const EVALUATION_STAGES = ['EVALUATION', 'PHASE_1', 'PHASE_2', 'VERIFICATION', 'FUNDED', 'PASSED', 'FAILED'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'];

function toNullIfBlank(val) {
  if (val === '' || val === null || val === undefined) return null;
  return val;
}

function EditAccountModal({ account, initialTab = 'general', onClose, onSave }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [accountName, setAccountName] = useState(account.accountName || '');
  const [accountType, setAccountType] = useState(account.accountType || 'LIVE');
  const [brokerOrFirmName, setBrokerOrFirmName] = useState(account.brokerOrFirmName || '');
  const [connectionMethod, setConnectionMethod] = useState(account.connectionMethod || 'MANUAL');
  const [mt5Login, setMt5Login] = useState(account.mt5Login || '');
  const [mt5Server, setMt5Server] = useState(account.mt5Server || '');
  const [startingBalance, setStartingBalance] = useState(account.startingBalance ?? '10000');
  const [currency, setCurrency] = useState(account.currency || 'USD');
  const [status, setStatus] = useState(account.status || 'ACTIVE');
  const [notes, setNotes] = useState(account.notes || '');
  const [includeInAggregates, setIncludeInAggregates] = useState(
    Boolean(account.includeInAggregates)
  );

  const rs = account.riskSettings || {};
  const [riskForm, setRiskForm] = useState({
    maxRiskPerTradePercent: rs.maxRiskPerTradePercent ?? '',
    maxRiskPerTradeAmount: rs.maxRiskPerTradeAmount ?? '',
    maxDailyLossAmount: rs.maxDailyLossAmount ?? '',
    maxDailyLossPercent: rs.maxDailyLossPercent ?? '',
    maxWeeklyLossAmount: rs.maxWeeklyLossAmount ?? '',
    maxOverallDrawdownAmount: rs.maxOverallDrawdownAmount ?? '',
    maxOverallDrawdownPercent: rs.maxOverallDrawdownPercent ?? '',
    maxTradesPerDay: rs.maxTradesPerDay ?? '',
    maxConsecutiveLosses: rs.maxConsecutiveLosses ?? '',
    minRiskRewardTarget: rs.minRiskRewardTarget ?? '',
  });

  const pf = account.propFirmRules || {};
  const [propForm, setPropForm] = useState({
    propFirmName: pf.propFirmName || account.brokerOrFirmName || '',
    planName: pf.planName || '',
    challengeType: pf.challengeType || '',
    evaluationStage:
      pf.evaluationStage || (account.accountType === 'PROP_FUNDED' ? 'FUNDED' : 'EVALUATION'),
    drawdownType: pf.drawdownType || 'STATIC',
    consistencyRulePercent: pf.consistencyRulePercent ?? '0',
    phase1TargetAmount: pf.phase1TargetAmount ?? pf.profitTargetAmount ?? '',
    phase2TargetAmount: pf.phase2TargetAmount ?? '',
    accountFeeAmount: pf.accountFeeAmount ?? '',
    profitSplitPercent: pf.profitSplitPercent ?? '',
    dailyDrawdownLimitAmount: pf.dailyDrawdownLimitAmount ?? '',
    maxOverallDrawdownAmount: pf.maxOverallDrawdownAmount ?? '',
    drawdownBasis: pf.drawdownBasis || 'BALANCE',
    minTradingDays: pf.minTradingDays ?? '',
    maxTradingDays: pf.maxTradingDays ?? '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const isPropAccount = accountType === 'PROP_CHALLENGE' || accountType === 'PROP_FUNDED';

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!accountName.trim()) {
      setActiveTab('general');
      setError('Account Name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        accountName: accountName.trim(),
        accountType,
        brokerOrFirmName: brokerOrFirmName.trim() || null,
        connectionMethod,
        mt5Login: mt5Login.trim() || null,
        mt5Server: mt5Server.trim() || null,
        startingBalance,
        currency: currency.trim().toUpperCase() || 'USD',
        status,
        notes: notes.trim() || null,
        includeInAggregates,
        riskSettings: {
          maxRiskPerTradePercent: toNullIfBlank(riskForm.maxRiskPerTradePercent),
          maxRiskPerTradeAmount: toNullIfBlank(riskForm.maxRiskPerTradeAmount),
          maxDailyLossAmount: toNullIfBlank(riskForm.maxDailyLossAmount),
          maxDailyLossPercent: toNullIfBlank(riskForm.maxDailyLossPercent),
          maxWeeklyLossAmount: toNullIfBlank(riskForm.maxWeeklyLossAmount),
          maxOverallDrawdownAmount: toNullIfBlank(riskForm.maxOverallDrawdownAmount),
          maxOverallDrawdownPercent: toNullIfBlank(riskForm.maxOverallDrawdownPercent),
          maxTradesPerDay:
            riskForm.maxTradesPerDay === '' ? null : Number(riskForm.maxTradesPerDay),
          maxConsecutiveLosses:
            riskForm.maxConsecutiveLosses === '' ? null : Number(riskForm.maxConsecutiveLosses),
          minRiskRewardTarget: toNullIfBlank(riskForm.minRiskRewardTarget),
        },
      };

      if (isPropAccount) {
        const p1 = toNullIfBlank(propForm.phase1TargetAmount);
        payload.propFirmRules = {
          propFirmName:
            propForm.propFirmName.trim() || brokerOrFirmName.trim() || accountName.trim(),
          planName: toNullIfBlank(propForm.planName?.trim()),
          challengeType: toNullIfBlank(propForm.challengeType?.trim()),
          evaluationStage: propForm.evaluationStage,
          drawdownType: propForm.drawdownType,
          consistencyRulePercent: toNullIfBlank(propForm.consistencyRulePercent) ?? '0',
          profitTargetAmount: p1 && Number(p1) > 0 ? p1 : null,
          phase1TargetAmount: p1,
          phase2TargetAmount: toNullIfBlank(propForm.phase2TargetAmount),
          accountFeeAmount: toNullIfBlank(propForm.accountFeeAmount),
          profitSplitPercent: toNullIfBlank(propForm.profitSplitPercent),
          dailyDrawdownLimitAmount: toNullIfBlank(propForm.dailyDrawdownLimitAmount),
          maxOverallDrawdownAmount: toNullIfBlank(propForm.maxOverallDrawdownAmount),
          drawdownBasis: propForm.drawdownBasis,
          minTradingDays: propForm.minTradingDays === '' ? null : Number(propForm.minTradingDays),
          maxTradingDays: propForm.maxTradingDays === '' ? null : Number(propForm.maxTradingDays),
        };
      }

      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${account.accountName}`}
      onClick={onClose}
    >
      <div className="modal-panel wizard-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">Edit {account.accountName}</h2>
            <p className="wizard-subtitle">
              Update account details, connection method, risk limits, or prop firm rules.
            </p>
          </div>
          <button type="button" className="wizard-close-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="tabs-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={`tab-btn ${activeTab === 'general' ? 'active' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            General Details
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'risk'}
            className={`tab-btn ${activeTab === 'risk' ? 'active' : ''}`}
            onClick={() => setActiveTab('risk')}
          >
            Risk Limits
          </button>
          {isPropAccount && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'prop'}
              className={`tab-btn ${activeTab === 'prop' ? 'active' : ''}`}
              onClick={() => setActiveTab('prop')}
            >
              Prop Firm Rules
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {error && <div className="alert alert-error">{error}</div>}

          {activeTab === 'general' && (
            <div className="form-stack">
              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-name">
                    Account Name *
                  </label>
                  <input
                    id="edit-acc-name"
                    className="input wizard-input"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-type">
                    Account Type
                  </label>
                  <select
                    id="edit-acc-type"
                    className="select wizard-input"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-broker">
                    Broker / Prop Firm
                  </label>
                  <input
                    id="edit-acc-broker"
                    className="input wizard-input"
                    value={brokerOrFirmName}
                    onChange={(e) => setBrokerOrFirmName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-balance">
                    Starting Balance
                  </label>
                  <input
                    id="edit-acc-balance"
                    type="number"
                    step="0.01"
                    min="0"
                    className="input wizard-input"
                    value={startingBalance}
                    onChange={(e) => setStartingBalance(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-currency">
                    Currency
                  </label>
                  <select
                    id="edit-acc-currency"
                    className="select wizard-input"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-status">
                    Status
                  </label>
                  <select
                    id="edit-acc-status"
                    className="select wizard-input"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {ACCOUNT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="edit-acc-conn">
                    Connection Method
                  </label>
                  <select
                    id="edit-acc-conn"
                    className="select wizard-input"
                    value={connectionMethod}
                    onChange={(e) => setConnectionMethod(e.target.value)}
                  >
                    <option value="MANUAL">Manual</option>
                    <option value="MT5_AUTO">MT5 Auto-Sync</option>
                  </select>
                </div>
              </div>

              {connectionMethod === 'MT5_AUTO' && (
                <div className="form-grid-2">
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="edit-mt5-login">
                      MT5 Login ID
                    </label>
                    <input
                      id="edit-mt5-login"
                      className="input wizard-input"
                      value={mt5Login}
                      onChange={(e) => setMt5Login(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="edit-mt5-server">
                      MT5 Server
                    </label>
                    <input
                      id="edit-mt5-server"
                      className="input wizard-input"
                      value={mt5Server}
                      onChange={(e) => setMt5Server(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={includeInAggregates}
                  onChange={(e) => setIncludeInAggregates(e.target.checked)}
                />
                <span>Include this account in aggregated dashboard &amp; portfolio metrics</span>
              </label>

              <div className="field">
                <label className="wizard-section-label" htmlFor="edit-acc-notes">
                  Notes
                </label>
                <textarea
                  id="edit-acc-notes"
                  className="textarea wizard-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="form-grid-2">
              <div className="field">
                <label className="wizard-section-label">Max Risk / Trade (%)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input wizard-input"
                  value={riskForm.maxRiskPerTradePercent}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, maxRiskPerTradePercent: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="wizard-section-label">Max Risk / Trade ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input wizard-input"
                  value={riskForm.maxRiskPerTradeAmount}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, maxRiskPerTradeAmount: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="wizard-section-label">Max Daily Loss ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input wizard-input"
                  value={riskForm.maxDailyLossAmount}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, maxDailyLossAmount: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="wizard-section-label">Max Overall Drawdown ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input wizard-input"
                  value={riskForm.maxOverallDrawdownAmount}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, maxOverallDrawdownAmount: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="wizard-section-label">Max Trades / Day</label>
                <input
                  type="number"
                  step="1"
                  className="input wizard-input"
                  value={riskForm.maxTradesPerDay}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, maxTradesPerDay: e.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="wizard-section-label">Min R:R Target</label>
                <input
                  type="number"
                  step="0.1"
                  className="input wizard-input"
                  value={riskForm.minRiskRewardTarget}
                  onChange={(e) =>
                    setRiskForm((p) => ({ ...p, minRiskRewardTarget: e.target.value }))
                  }
                />
              </div>
            </div>
          )}

          {activeTab === 'prop' && isPropAccount && (
            <div className="form-stack">
              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label">Prop Firm Name</label>
                  <input
                    className="input wizard-input"
                    value={propForm.propFirmName}
                    onChange={(e) => setPropForm((p) => ({ ...p, propFirmName: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Plan Name</label>
                  <input
                    className="input wizard-input"
                    value={propForm.planName}
                    onChange={(e) => setPropForm((p) => ({ ...p, planName: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Plan Type</label>
                  <select
                    className="select wizard-input"
                    value={propForm.challengeType}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, challengeType: e.target.value }))
                    }
                  >
                    <option value="">Auto / Unspecified</option>
                    <option value="2-STEP">2-STEP</option>
                    <option value="1-STEP">1-STEP</option>
                    <option value="3-STEP">3-STEP</option>
                    <option value="FUNDED">FUNDED</option>
                    <option value="INSTANT">INSTANT</option>
                    <option value="CUSTOM">CUSTOM</option>
                  </select>
                </div>
              </div>
              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label">Stage</label>
                  <select
                    className="select wizard-input"
                    value={propForm.evaluationStage}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, evaluationStage: e.target.value }))
                    }
                  >
                    {EVALUATION_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="wizard-section-label">Drawdown Type</label>
                  <select
                    className="select wizard-input"
                    value={propForm.drawdownType}
                    onChange={(e) => setPropForm((p) => ({ ...p, drawdownType: e.target.value }))}
                  >
                    <option value="STATIC">STATIC</option>
                    <option value="EOD_TRAILING">EOD_TRAILING</option>
                    <option value="INTRADAY_TRAILING">INTRADAY_TRAILING</option>
                  </select>
                </div>
                <div className="field">
                  <label className="wizard-section-label">Consistency (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="input wizard-input"
                    value={propForm.consistencyRulePercent}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, consistencyRulePercent: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label">Max DD ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input wizard-input"
                    value={propForm.maxOverallDrawdownAmount}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, maxOverallDrawdownAmount: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Daily DD ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input wizard-input"
                    value={propForm.dailyDrawdownLimitAmount}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, dailyDrawdownLimitAmount: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Min Trading Days</label>
                  <input
                    type="number"
                    step="1"
                    className="input wizard-input"
                    value={propForm.minTradingDays}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, minTradingDays: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label">Phase 1 Target ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input wizard-input"
                    value={propForm.phase1TargetAmount}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, phase1TargetAmount: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Phase 2 Target ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input wizard-input"
                    value={propForm.phase2TargetAmount}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, phase2TargetAmount: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label">Profit Split (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="input wizard-input"
                    value={propForm.profitSplitPercent}
                    onChange={(e) =>
                      setPropForm((p) => ({ ...p, profitSplitPercent: e.target.value }))
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <div className="wizard-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AccountFormModal({
  account = null,
  initialTab = 'general',
  initialAccountType = null,
  onClose,
  onSave,
}) {
  if (account) {
    return (
      <EditAccountModal
        account={account}
        initialTab={initialTab}
        onClose={onClose}
        onSave={onSave}
      />
    );
  }

  return (
    <CreateAccountWizardModal
      initialAccountType={initialAccountType}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

function CreateAccountWizardModal({ initialAccountType = null, onClose, onSave }) {
  const defaultBranch =
    initialAccountType === 'LIVE' || initialAccountType === 'DEMO'
      ? 'LIVE'
      : 'PROP';

  const [step, setStep] = useState(1);

  // Step 1: Connection Method
  const [connectionMethod, setConnectionMethod] = useState('MANUAL'); // 'MT5_AUTO' | 'MANUAL'

  // Step 2: Whose money
  const [moneySource, setMoneySource] = useState(defaultBranch); // 'PROP' | 'LIVE'

  // Branch A (Prop) Step 3: Market Category
  const [propMarket, setPropMarket] = useState('CFD_FOREX'); // 'FUTURES' | 'CFD_FOREX'

  // Branch A Step 4: Selected Firm
  const firmsList = propMarket === 'FUTURES' ? FUTURES_FIRMS : CFD_FOREX_FIRMS;
  const [selectedFirmId, setSelectedFirmId] = useState(
    propMarket === 'FUTURES' ? FUTURES_FIRMS[0].id : CFD_FOREX_FIRMS[0].id
  );
  const [customFirmName, setCustomFirmName] = useState('');

  // Branch A Step 5: Prop Stage
  const [propStageChoice, setPropStageChoice] = useState(
    initialAccountType === 'PROP_FUNDED' ? 'FUNDED' : 'EVALUATION'
  ); // 'EVALUATION' | 'FUNDED'

  // Branch A Step 6: Plan & Account Size
  const selectedFirm = useMemo(
    () => firmsList.find((f) => f.id === selectedFirmId) || firmsList[0],
    [firmsList, selectedFirmId]
  );

  const availablePlans = useMemo(
    () =>
      propStageChoice === 'FUNDED'
        ? selectedFirm.fundedPlans
        : selectedFirm.evaluationPlans,
    [selectedFirm, propStageChoice]
  );

  const [selectedPlanId, setSelectedPlanId] = useState(availablePlans[0]?.id || '');
  const [selectedSizeBalance, setSelectedSizeBalance] = useState(
    selectedFirm.sizes[0]?.balance || 10000
  );

  // Branch A Step 7: Final Editable Rules & Name
  const [accountName, setAccountName] = useState('');
  const [mt5Login, setMt5Login] = useState('');
  const [mt5Server, setMt5Server] = useState('');
  const [mt5InvestorPassword, setMt5InvestorPassword] = useState('');

  const [maxDdAmount, setMaxDdAmount] = useState('');
  const [dailyDdAmount, setDailyDdAmount] = useState('');
  const [consistencyPercent, setConsistencyPercent] = useState('0');
  const [phase1TargetAmount, setPhase1TargetAmount] = useState('');
  const [phase2TargetAmount, setPhase2TargetAmount] = useState('');
  const [profitSplitPercent, setProfitSplitPercent] = useState('80');
  const [minPayoutDays, setMinPayoutDays] = useState('4');
  const [accountFeeAmount, setAccountFeeAmount] = useState('');

  // Branch B (Live / Real) Step 3 & Step 4
  const [selectedBrokerId, setSelectedBrokerId] = useState(LIVE_BROKERS[0].id);
  const [customBrokerName, setCustomBrokerName] = useState('');
  const [liveBrokerInput, setLiveBrokerInput] = useState('');
  const [liveAccountName, setLiveAccountName] = useState('');
  const [liveBalance, setLiveBalance] = useState('10000');
  const [liveCurrency, setLiveCurrency] = useState('USD');
  const [liveAccountMode, setLiveAccountMode] = useState(
    initialAccountType === 'DEMO' ? 'DEMO' : 'LIVE'
  ); // 'LIVE' | 'DEMO'
  const [liveDailyLossLimit, setLiveDailyLossLimit] = useState('');
  const [liveMaxDrawdown, setLiveMaxDrawdown] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedPlan = useMemo(
    () => availablePlans.find((p) => p.id === selectedPlanId) || availablePlans[0],
    [availablePlans, selectedPlanId]
  );

  const selectedBroker = useMemo(
    () => LIVE_BROKERS.find((b) => b.id === selectedBrokerId) || LIVE_BROKERS[0],
    [selectedBrokerId]
  );

  // Keep firm defaults in sync when switching market category
  function handleSelectPropMarket(nextMarket) {
    setPropMarket(nextMarket);
    const list = nextMarket === 'FUTURES' ? FUTURES_FIRMS : CFD_FOREX_FIRMS;
    const firstFirm = list[0];
    setSelectedFirmId(firstFirm.id);
    setSelectedSizeBalance(firstFirm.sizes[0]?.balance || 50000);
    const plans =
      propStageChoice === 'FUNDED' ? firstFirm.fundedPlans : firstFirm.evaluationPlans;
    setSelectedPlanId(plans[0]?.id || '');
  }

  function handleSelectFirm(firm) {
    setSelectedFirmId(firm.id);
    setSelectedSizeBalance(firm.sizes[0]?.balance || 50000);
    const plans = propStageChoice === 'FUNDED' ? firm.fundedPlans : firm.evaluationPlans;
    setSelectedPlanId(plans[0]?.id || '');
  }

  function handleSelectPropStage(stage) {
    setPropStageChoice(stage);
    const plans = stage === 'FUNDED' ? selectedFirm.fundedPlans : selectedFirm.evaluationPlans;
    setSelectedPlanId(plans[0]?.id || '');
  }

  function populatePropReviewFields(firm, plan, sizeBal) {
    const sizeObj = firm.sizes.find((s) => s.balance === sizeBal) || firm.sizes[0];
    const bal = sizeObj?.balance || sizeBal || 50000;
    const displayFirmName = firm.isCustom && customFirmName.trim() ? customFirmName.trim() : firm.name;
    const shortBal = formatShortBalance(bal).replace('$', '');
    const stageTag =
      plan?.tag === 'INSTANT' ? 'Instant' : propStageChoice === 'FUNDED' ? 'Funded' : '';
    setAccountName(
      stageTag
        ? `${displayFirmName} ${shortBal} ${stageTag} #1`
        : `${displayFirmName} ${shortBal} #1`
    );

    setMaxDdAmount(computeRuleAmount(bal, plan?.maxDdPercent ?? 10));
    setDailyDdAmount(computeRuleAmount(bal, plan?.dailyDdPercent ?? 0));
    setConsistencyPercent(String(plan?.consistencyRulePercent ?? 0));

    if (propStageChoice === 'FUNDED') {
      setProfitSplitPercent(String(plan?.profitSplitPercent ?? 80));
      setMinPayoutDays(String(plan?.minPayoutDays ?? 5));
      setPhase1TargetAmount('');
      setPhase2TargetAmount('');
    } else {
      setPhase1TargetAmount(computeRuleAmount(bal, plan?.phase1TargetPercent ?? 10));
      setPhase2TargetAmount(
        plan?.phase2TargetPercent > 0
          ? computeRuleAmount(bal, plan.phase2TargetPercent)
          : '0'
      );
      setMinPayoutDays(String(plan?.minTradingDays ?? 4));
    }
    setAccountFeeAmount(
      String(plan?.tag === 'INSTANT' ? (sizeObj?.instantFee ?? sizeObj?.fee ?? 0) : (sizeObj?.fee ?? 0))
    );
  }

  function populateLiveReviewFields(broker, mode) {
    const fullBrokerName = broker.isCustom
      ? customBrokerName.trim()
      : broker.name;
    const shortBrokerName = broker.isCustom
      ? customBrokerName.trim() || 'Personal'
      : broker.name.split(' (')[0];
    setLiveBrokerInput(fullBrokerName);
    setLiveAccountName(`${shortBrokerName} ${mode === 'DEMO' ? 'Demo' : 'Live'} #1`);
  }

  const totalSteps = moneySource === 'PROP' ? 7 : 4;

  function handleNext(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);

    if (moneySource === 'PROP') {
      if (step === 5) {
        const plans =
          propStageChoice === 'FUNDED'
            ? selectedFirm.fundedPlans
            : selectedFirm.evaluationPlans;
        if (!plans.some((p) => p.id === selectedPlanId)) {
          setSelectedPlanId(plans[0]?.id || '');
        }
      }
      if (step === 6) {
        populatePropReviewFields(selectedFirm, selectedPlan, selectedSizeBalance);
      }
      setStep((prev) => Math.min(7, prev + 1));
      return;
    }

    // LIVE branch
    if (step === 3) {
      populateLiveReviewFields(selectedBroker, liveAccountMode);
    }
    setStep((prev) => Math.min(4, prev + 1));
  }

  function handlePrev(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);
    setStep((prev) => Math.max(1, prev - 1));
  }

  async function handleFinalCreate(e) {
    if (e) e.preventDefault();
    if (!isFinalStep) return;
    setError(null);

    if (moneySource === 'PROP') {
      if (!accountName.trim()) {
        setError('Account name is required.');
        return;
      }
      if (connectionMethod === 'MT5_AUTO' && (!mt5Login.trim() || !mt5Server.trim())) {
        setError('Enter MT5 Login ID and MT5 Server (or switch to Add manually).');
        return;
      }

      const resolvedFirmName =
        selectedFirm.isCustom && customFirmName.trim()
          ? customFirmName.trim()
          : selectedFirm.isCustom
            ? accountName.trim()
            : selectedFirm.name;

      const isFunded = propStageChoice === 'FUNDED';
      const p1Num = Number(phase1TargetAmount);
      const p2Num = Number(phase2TargetAmount);
      const dailyNum = Number(dailyDdAmount);
      const maxDdNum = Number(maxDdAmount);

      const payload = {
        accountName: accountName.trim(),
        accountType: isFunded ? 'PROP_FUNDED' : 'PROP_CHALLENGE',
        brokerOrFirmName: resolvedFirmName,
        connectionMethod,
        marketCategory: propMarket,
        ...(connectionMethod === 'MT5_AUTO'
          ? {
              mt5Login: mt5Login.trim(),
              mt5Server: mt5Server.trim(),
            }
          : {}),
        startingBalance: String(selectedSizeBalance),
        currency: 'USD',
        status: 'ACTIVE',
        includeInAggregates: true,
        riskSettings: {
          maxDailyLossAmount: dailyNum > 0 ? String(dailyNum) : null,
          maxOverallDrawdownAmount: maxDdNum > 0 ? String(maxDdNum) : null,
        },
        propFirmRules: {
          propFirmName: resolvedFirmName,
          planName: selectedPlan?.name || null,
          challengeType: selectedPlan?.tag || null,
          evaluationStage: isFunded ? 'FUNDED' : 'EVALUATION',
          drawdownType: selectedPlan?.drawdownType || 'STATIC',
          drawdownBasis: selectedPlan?.drawdownBasis || 'BALANCE',
          consistencyRulePercent: consistencyPercent !== '' ? String(consistencyPercent) : '0',
          profitTargetAmount: !isFunded && p1Num > 0 ? String(p1Num) : null,
          phase1TargetAmount: !isFunded && phase1TargetAmount !== '' ? String(phase1TargetAmount) : null,
          phase2TargetAmount: !isFunded && p2Num > 0 ? String(p2Num) : null,
          accountFeeAmount: accountFeeAmount !== '' ? String(accountFeeAmount) : null,
          profitSplitPercent: isFunded && profitSplitPercent !== '' ? String(profitSplitPercent) : null,
          dailyDrawdownLimitAmount: dailyNum > 0 ? String(dailyNum) : null,
          maxOverallDrawdownAmount: maxDdNum > 0 ? String(maxDdNum) : null,
          minTradingDays: minPayoutDays !== '' ? Number(minPayoutDays) : null,
        },
      };

      setSubmitting(true);
      try {
        await onSave(payload);
        onClose();
      } catch (err) {
        setError(err.message || 'Failed to create prop account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // LIVE branch final create
    if (!liveAccountName.trim()) {
      setError('Account name is required.');
      return;
    }
    if (liveBalance === '' || Number(liveBalance) < 0) {
      setError('Starting balance must be 0 or greater.');
      return;
    }
    if (connectionMethod === 'MT5_AUTO' && (!mt5Login.trim() || !mt5Server.trim())) {
      setError('Enter MT5 Login ID and MT5 Server (or switch to Add manually).');
      return;
    }

    const brokerName = liveBrokerInput.trim() || null;

    const payload = {
      accountName: liveAccountName.trim(),
      accountType: liveAccountMode,
      brokerOrFirmName: brokerName,
      connectionMethod,
      marketCategory: 'LIVE_BROKER',
      ...(connectionMethod === 'MT5_AUTO'
        ? {
            mt5Login: mt5Login.trim(),
            mt5Server: mt5Server.trim(),
          }
        : {}),
      startingBalance: String(liveBalance),
      currency: liveCurrency,
      status: 'ACTIVE',
      includeInAggregates: true,
      riskSettings: {
        maxDailyLossAmount:
          liveDailyLossLimit !== '' && Number(liveDailyLossLimit) > 0
            ? String(liveDailyLossLimit)
            : null,
        maxOverallDrawdownAmount:
          liveMaxDrawdown !== '' && Number(liveMaxDrawdown) > 0
            ? String(liveMaxDrawdown)
            : null,
      },
    };

    setSubmitting(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  const isFinalStep =
    (moneySource === 'PROP' && step === 7) || (moneySource === 'LIVE' && step === 4);

  const selectedFirmDisplayName =
    selectedFirm.isCustom && customFirmName.trim() ? customFirmName.trim() : selectedFirm.name;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="New Trading Account"
      onClick={onClose}
    >
      <div className="modal-panel wizard-modal acc-wizard-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header with progress dots/pills at top-right */}
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">New account</h2>
            <p className="wizard-subtitle">
              Step {step} of {totalSteps}
            </p>
          </div>

          <div className="acc-wizard-top-right">
            <div className="acc-progress-dots" aria-label={`Step ${step} of ${totalSteps}`}>
              {Array.from({ length: totalSteps }, (_, idx) => {
                const sNum = idx + 1;
                return (
                  <button
                    key={sNum}
                    type="button"
                    className={`acc-progress-dot ${
                      sNum === step ? 'active' : sNum < step ? 'done' : ''
                    }`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (sNum <= step) {
                        setError(null);
                        setStep(sNum);
                      }
                    }}
                    aria-label={`Go to step ${sNum}`}
                  />
                );
              })}
            </div>
            <button type="button" className="wizard-close-btn" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '0.9rem' }}>
            {error}
          </div>
        )}

        <div className="wizard-body">
          {/* ================= STEP 1: CONNECTION METHOD ================= */}
          {step === 1 && (
            <div className="form-stack">
              <h3 className="acc-step-question">How should this account get its trades?</h3>
              <div className="acc-choice-stack">
                <button
                  type="button"
                  className={`acc-choice-card acc-step1-card ${
                    connectionMethod === 'MT5_AUTO' ? 'active' : ''
                  }`}
                  onClick={() => setConnectionMethod('MT5_AUTO')}
                >
                  <BrandLogo name="MT5" size={42} />
                  <div className="acc-choice-main">
                    <div className="acc-choice-title">Connect MetaTrader 5</div>
                    <div className="acc-choice-sub">
                      Prop or real · investor password · read-only auto-sync
                    </div>
                    <div className="acc-logo-stack" aria-hidden="true">
                      {[
                        'FTMO',
                        'FundingPips',
                        'FundedNext',
                        'Goat Funded Trader',
                        'Exness',
                        'HFM',
                        'FBS',
                      ].map((brand) => (
                        <span key={brand} className="acc-logo-stack-item">
                          <BrandLogo name={brand} size={22} />
                        </span>
                      ))}
                      <span className="acc-logo-more">+ more</span>
                    </div>
                  </div>
                  <span className="acc-choice-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>

                <button
                  type="button"
                  className={`acc-choice-card acc-step1-card ${
                    connectionMethod === 'MANUAL' ? 'active' : ''
                  }`}
                  onClick={() => setConnectionMethod('MANUAL')}
                >
                  <BrandLogo name="MANUAL" size={42} />
                  <div className="acc-choice-main">
                    <div className="acc-choice-title">Add manually</div>
                    <div className="acc-choice-sub">
                      Prop firm or live · guided, rules auto-loaded
                    </div>
                    <div className="acc-logo-stack" aria-hidden="true">
                      {[
                        'FTMO',
                        'FundingPips',
                        'FundedNext',
                        'Goat Funded Trader',
                        'Exness',
                        'HFM',
                        'FBS',
                      ].map((brand) => (
                        <span key={brand} className="acc-logo-stack-item">
                          <BrandLogo name={brand} size={22} />
                        </span>
                      ))}
                      <span className="acc-logo-more">+ more</span>
                    </div>
                  </div>
                  <span className="acc-choice-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 2: WHOSE MONEY ================= */}
          {step === 2 && (
            <div className="form-stack">
              <h3 className="acc-step-question">Whose money is on the line?</h3>
              <div className="acc-choice-grid-2">
                <button
                  type="button"
                  className={`acc-choice-card vertical ${moneySource === 'PROP' ? 'active' : ''}`}
                  onClick={() => setMoneySource('PROP')}
                >
                  <BrandLogo name="PROP_ACCOUNT" size={38} />
                  <div className="acc-choice-title">Prop firm account</div>
                  <div className="acc-choice-sub">
                    Evaluation or funded · platform referees the rules
                  </div>
                </button>

                <button
                  type="button"
                  className={`acc-choice-card vertical ${moneySource === 'LIVE' ? 'active' : ''}`}
                  onClick={() => setMoneySource('LIVE')}
                >
                  <BrandLogo name="LIVE_ACCOUNT" size={38} />
                  <div className="acc-choice-title">Live / Real account</div>
                  <div className="acc-choice-sub">Your own capital · no rules, no referee</div>
                </button>
              </div>
            </div>
          )}

          {/* ================= BRANCH A (PROP FIRM) ================= */}
          {moneySource === 'PROP' && step === 3 && (
            <div className="form-stack">
              <h3 className="acc-step-question">What does this firm trade?</h3>
              <div className="acc-choice-grid-2">
                <button
                  type="button"
                  className={`acc-choice-card vertical ${propMarket === 'FUTURES' ? 'active' : ''}`}
                  onClick={() => handleSelectPropMarket('FUTURES')}
                >
                  <BrandLogo name="FUTURES" size={38} />
                  <div className="acc-choice-title">Futures</div>
                  <div className="acc-choice-sub">Apex, Topstep, TPT...</div>
                </button>

                <button
                  type="button"
                  className={`acc-choice-card vertical ${propMarket === 'CFD_FOREX' ? 'active' : ''}`}
                  onClick={() => handleSelectPropMarket('CFD_FOREX')}
                >
                  <BrandLogo name="CFD_FOREX" size={38} />
                  <div className="acc-choice-title">CFD / Forex</div>
                  <div className="acc-choice-sub">FTMO, FundingPips...</div>
                </button>
              </div>
            </div>
          )}

          {moneySource === 'PROP' && step === 4 && (
            <div className="form-stack">
              <h3 className="acc-step-question">Which firm? We&apos;ll load their rulebook.</h3>
              <div className="acc-firm-grid-3">
                {firmsList.map((firm) => {
                  const active = selectedFirmId === firm.id;
                  return (
                    <button
                      key={firm.id}
                      type="button"
                      className={`acc-firm-card ${active ? 'active' : ''}`}
                      onClick={() => handleSelectFirm(firm)}
                    >
                      <BrandLogo name={firm.name} size={36} />
                      <span className="acc-firm-name">{firm.name}</span>
                      <span className="acc-firm-tag">{firm.tagline}</span>
                    </button>
                  );
                })}
              </div>

              {selectedFirm.isCustom && (
                <div className="field" style={{ marginTop: '0.35rem' }}>
                  <label className="wizard-section-label" htmlFor="custom-firm-input">
                    Custom Prop Firm Name
                  </label>
                  <input
                    id="custom-firm-input"
                    className="input wizard-input"
                    value={customFirmName}
                    onChange={(e) => setCustomFirmName(e.target.value)}
                    placeholder="Enter firm name (e.g., My Prop Firm)"
                  />
                </div>
              )}
            </div>
          )}

          {moneySource === 'PROP' && step === 5 && (
            <div className="form-stack">
              <div className="acc-step-firm-context">
                <BrandLogo name={selectedFirmDisplayName} size={32} />
                <h3 className="acc-step-question" style={{ marginBottom: 0 }}>
                  Where are you with {selectedFirmDisplayName}? The rules change once you pass.
                </h3>
              </div>
              <div className="acc-choice-grid-2">
                <button
                  type="button"
                  className={`acc-choice-card vertical ${
                    propStageChoice === 'EVALUATION' ? 'active' : ''
                  }`}
                  onClick={() => handleSelectPropStage('EVALUATION')}
                >
                  <div className="acc-choice-icon" aria-hidden="true">
                    <Target size={20} />
                  </div>
                  <div className="acc-choice-title">Still in evaluation</div>
                  <div className="acc-choice-sub">
                    Chasing the profit target · targets, min days and consistency all apply
                  </div>
                </button>

                <button
                  type="button"
                  className={`acc-choice-card vertical ${
                    propStageChoice === 'FUNDED' ? 'active' : ''
                  }`}
                  onClick={() => handleSelectPropStage('FUNDED')}
                >
                  <div className="acc-choice-icon" aria-hidden="true">
                    <Trophy size={20} />
                  </div>
                  <div className="acc-choice-title">Funded / passed / instant</div>
                  <div className="acc-choice-sub">
                    Passed the eval or bought instant funding · no target, but drawdown stays and
                    payout gates begin
                  </div>
                </button>
              </div>
            </div>
          )}

          {moneySource === 'PROP' && step === 6 && (
            <div className="form-stack">
              <div className="acc-step-firm-context">
                <BrandLogo name={selectedFirmDisplayName} size={32} />
                <h3 className="acc-step-question" style={{ marginBottom: 0 }}>
                  Which {selectedFirmDisplayName} account is yours?
                </h3>
              </div>

              <div className="acc-plan-list">
                {availablePlans.map((plan) => {
                  const active = selectedPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      className={`acc-plan-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedPlanId(plan.id)}
                    >
                      <div className="acc-plan-head">
                        <span className="acc-plan-title">{plan.name}</span>
                        <div className="actions-row" style={{ gap: '0.35rem' }}>
                          <span
                            className={`acc-plan-tag${plan.tag === 'INSTANT' ? ' instant' : ''}`}
                          >
                            {plan.tag === 'INSTANT' ? (
                              <span className="inline-flex-icon">
                                <Zap size={12} aria-hidden="true" />
                                <span>INSTANT</span>
                              </span>
                            ) : (
                              plan.tag
                            )}
                          </span>
                          {plan.drawdownType !== 'STATIC' && (
                            <span className="acc-plan-tag warn">
                              {formatDrawdownTag(plan.drawdownType)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="acc-plan-sub">{plan.summary}</div>
                    </button>
                  );
                })}
              </div>

              <div className="field" style={{ marginTop: '0.35rem' }}>
                <label className="wizard-section-label">
                  {selectedPlan?.tag === 'INSTANT'
                    ? 'Account size — instant fee fills in automatically'
                    : propStageChoice === 'FUNDED'
                      ? 'Account size'
                      : 'Account size — fee fills in automatically'}
                </label>
                <div className="wizard-pill-group">
                  {selectedFirm.sizes.map((sz) => {
                    const active = selectedSizeBalance === sz.balance;
                    const displayFee =
                      selectedPlan?.tag === 'INSTANT'
                        ? (sz.instantFee ?? sz.fee ?? 0)
                        : (sz.fee ?? 0);
                    return (
                      <button
                        key={sz.balance}
                        type="button"
                        className={`acc-size-pill ${active ? 'active' : ''}`}
                        onClick={() => setSelectedSizeBalance(sz.balance)}
                      >
                        <strong>{sz.label}</strong>
                        {(propStageChoice !== 'FUNDED' || selectedPlan?.tag === 'INSTANT') &&
                          displayFee > 0 && <span className="acc-size-fee">${displayFee}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {moneySource === 'PROP' && step === 7 && (
            <div className="form-stack">
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <span className="muted" style={{ fontSize: '0.84rem' }}>
                  Review &amp; customize your auto-loaded rules before creating.
                </span>
                <div className="actions-row" style={{ gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setError(null);
                      setStep(4);
                    }}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Change firm</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setError(null);
                      setStep(6);
                    }}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Change plan / size</span>
                    </span>
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="wiz-acc-name">
                  Account name
                </label>
                <input
                  id="wiz-acc-name"
                  className="input wizard-input"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Account name (e.g. FTMO 10K #1)"
                />
              </div>

              {connectionMethod === 'MT5_AUTO' && (
                <div className="form-grid-3">
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="wiz-mt5-login">
                      MT5 Login ID *
                    </label>
                    <input
                      id="wiz-mt5-login"
                      className="input wizard-input"
                      required
                      value={mt5Login}
                      onChange={(e) => setMt5Login(e.target.value)}
                      placeholder="51908821"
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="wiz-mt5-server">
                      MT5 Server *
                    </label>
                    <input
                      id="wiz-mt5-server"
                      className="input wizard-input"
                      required
                      value={mt5Server}
                      onChange={(e) => setMt5Server(e.target.value)}
                      placeholder="FTMO-Demo"
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="wiz-mt5-pass">
                      Read-Only Investor Password
                    </label>
                    <input
                      id="wiz-mt5-pass"
                      type="password"
                      className="input wizard-input"
                      value={mt5InvestorPassword}
                      onChange={(e) => setMt5InvestorPassword(e.target.value)}
                      placeholder="Investor password"
                    />
                  </div>
                </div>
              )}

              {/* Green-bordered Rulebook Card */}
              <div className="acc-rulebook-card">
                <div className="acc-rulebook-head">
                  <div className="actions-row" style={{ gap: '0.55rem' }}>
                    <BrandLogo name={selectedFirmDisplayName} size={30} />
                    <strong>
                      {selectedFirmDisplayName} · {selectedPlan?.name} ·{' '}
                      {formatShortBalance(selectedSizeBalance)}
                    </strong>
                  </div>
                  <span className="acc-rulebook-tag">
                    {formatDrawdownTag(selectedPlan?.drawdownType)}
                  </span>
                </div>

                {propStageChoice === 'EVALUATION' ? (
                  <div className="acc-rulebook-grid">
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-maxdd">
                        Max DD ($)
                      </label>
                      <input
                        id="rb-maxdd"
                        type="number"
                        step="0.01"
                        className="input wizard-input"
                        value={maxDdAmount}
                        onChange={(e) => setMaxDdAmount(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-dailydd">
                        Daily DD ($) — 0 = none
                      </label>
                      <input
                        id="rb-dailydd"
                        type="number"
                        step="0.01"
                        className="input wizard-input"
                        value={dailyDdAmount}
                        onChange={(e) => setDailyDdAmount(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-cons">
                        Consistency (%) — 0 = none
                      </label>
                      <input
                        id="rb-cons"
                        type="number"
                        step="0.1"
                        className="input wizard-input"
                        value={consistencyPercent}
                        onChange={(e) => setConsistencyPercent(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-p1">
                        Phase 1 ($)
                      </label>
                      <input
                        id="rb-p1"
                        type="number"
                        step="0.01"
                        className="input wizard-input"
                        value={phase1TargetAmount}
                        onChange={(e) => setPhase1TargetAmount(e.target.value)}
                      />
                    </div>
                    {(selectedPlan?.tag === '2-STEP' ||
                      selectedPlan?.tag === '3-STEP' ||
                      Number(phase2TargetAmount) > 0) && (
                      <div className="field">
                        <label className="wizard-section-label" htmlFor="rb-p2">
                          Phase 2 ($)
                        </label>
                        <input
                          id="rb-p2"
                          type="number"
                          step="0.01"
                          className="input wizard-input"
                          value={phase2TargetAmount}
                          onChange={(e) => setPhase2TargetAmount(e.target.value)}
                        />
                      </div>
                    )}
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-min-days">
                        Min Trading Days
                      </label>
                      <input
                        id="rb-min-days"
                        type="number"
                        step="1"
                        min="0"
                        className="input wizard-input"
                        value={minPayoutDays}
                        onChange={(e) => setMinPayoutDays(e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="acc-rulebook-grid">
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-maxdd">
                        Max DD ($)
                      </label>
                      <input
                        id="rb-maxdd"
                        type="number"
                        step="0.01"
                        className="input wizard-input"
                        value={maxDdAmount}
                        onChange={(e) => setMaxDdAmount(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-dailydd">
                        Daily DD ($) — 0 = none
                      </label>
                      <input
                        id="rb-dailydd"
                        type="number"
                        step="0.01"
                        className="input wizard-input"
                        value={dailyDdAmount}
                        onChange={(e) => setDailyDdAmount(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-cons">
                        Consistency (%) — 0 = none
                      </label>
                      <input
                        id="rb-cons"
                        type="number"
                        step="0.1"
                        className="input wizard-input"
                        value={consistencyPercent}
                        onChange={(e) => setConsistencyPercent(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-split">
                        Profit Split (%)
                      </label>
                      <input
                        id="rb-split"
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        className="input wizard-input"
                        value={profitSplitPercent}
                        onChange={(e) => setProfitSplitPercent(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="wizard-section-label" htmlFor="rb-payout-days">
                        Min Payout Days
                      </label>
                      <input
                        id="rb-payout-days"
                        type="number"
                        step="1"
                        min="0"
                        className="input wizard-input"
                        value={minPayoutDays}
                        onChange={(e) => setMinPayoutDays(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="acc-amber-callout">
                  <span className="inline-flex-icon">
                    <FileText size={14} aria-hidden="true" />
                    <span>Floating losses can breach the daily limit even if the trade closes green.</span>
                  </span>
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="wiz-fee">
                  Fee / cost per account ($) — auto-filled · edit if you paid less
                </label>
                <input
                  id="wiz-fee"
                  type="number"
                  step="0.01"
                  min="0"
                  className="input wizard-input"
                  value={accountFeeAmount}
                  onChange={(e) => setAccountFeeAmount(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>
          )}

          {/* ================= BRANCH B (LIVE / REAL) ================= */}
          {moneySource === 'LIVE' && step === 3 && (
            <div className="form-stack">
              <h3 className="acc-step-question">Which broker is this account at?</h3>
              <div className="acc-firm-grid-3">
                {LIVE_BROKERS.map((broker) => {
                  const active = selectedBrokerId === broker.id;
                  return (
                    <button
                      key={broker.id}
                      type="button"
                      className={`acc-firm-card ${active ? 'active' : ''}`}
                      onClick={() => setSelectedBrokerId(broker.id)}
                    >
                      <BrandLogo name={broker.name} size={36} />
                      <span className="acc-firm-name">{broker.name}</span>
                    </button>
                  );
                })}
              </div>

              {selectedBroker.isCustom && (
                <div className="field" style={{ marginTop: '0.35rem' }}>
                  <label className="wizard-section-label" htmlFor="custom-broker-input">
                    Broker Name (optional)
                  </label>
                  <input
                    id="custom-broker-input"
                    className="input wizard-input"
                    value={customBrokerName}
                    onChange={(e) => setCustomBrokerName(e.target.value)}
                    placeholder="Enter broker name or leave blank"
                  />
                </div>
              )}
            </div>
          )}

          {moneySource === 'LIVE' && step === 4 && (
            <div className="form-stack">
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <span className="muted" style={{ fontSize: '0.84rem' }}>
                  Review &amp; customize your account details before creating.
                </span>
                <button
                  type="button"
                  className="wizard-edit-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setError(null);
                    setStep(3);
                  }}
                >
                  <span className="inline-flex-icon">
                    <Pencil size={12} aria-hidden="true" />
                    <span>Change broker</span>
                  </span>
                </button>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="live-acc-name">
                    Account name
                  </label>
                  <input
                    id="live-acc-name"
                    className="input wizard-input"
                    required
                    value={liveAccountName}
                    onChange={(e) => setLiveAccountName(e.target.value)}
                    placeholder="e.g. Exness Live #1"
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="live-broker-name">
                    Broker
                  </label>
                  <input
                    id="live-broker-name"
                    className="input wizard-input"
                    value={liveBrokerInput}
                    onChange={(e) => setLiveBrokerInput(e.target.value)}
                    placeholder="Broker name (optional)"
                  />
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="live-bal">
                    Starting balance ($)
                  </label>
                  <input
                    id="live-bal"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    className="input wizard-input"
                    value={liveBalance}
                    onChange={(e) => setLiveBalance(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="live-curr">
                    Currency
                  </label>
                  <select
                    id="live-curr"
                    className="select wizard-input"
                    value={liveCurrency}
                    onChange={(e) => setLiveCurrency(e.target.value)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="wizard-section-label" htmlFor="live-mode">
                    Account Mode
                  </label>
                  <select
                    id="live-mode"
                    className="select wizard-input"
                    value={liveAccountMode}
                    onChange={(e) => setLiveAccountMode(e.target.value)}
                  >
                    <option value="LIVE">Live / Real Capital</option>
                    <option value="DEMO">Demo / Practice</option>
                  </select>
                </div>
              </div>

              {connectionMethod === 'MT5_AUTO' && (
                <div className="form-grid-3">
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="live-mt5-login">
                      MT5 Login ID *
                    </label>
                    <input
                      id="live-mt5-login"
                      className="input wizard-input"
                      required
                      value={mt5Login}
                      onChange={(e) => setMt5Login(e.target.value)}
                      placeholder="12345678"
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="live-mt5-server">
                      MT5 Server *
                    </label>
                    <input
                      id="live-mt5-server"
                      className="input wizard-input"
                      required
                      value={mt5Server}
                      onChange={(e) => setMt5Server(e.target.value)}
                      placeholder="Exness-MT5Real"
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="live-mt5-pass">
                      Investor Password
                    </label>
                    <input
                      id="live-mt5-pass"
                      type="password"
                      className="input wizard-input"
                      value={mt5InvestorPassword}
                      onChange={(e) => setMt5InvestorPassword(e.target.value)}
                      placeholder="Read-only password"
                    />
                  </div>
                </div>
              )}

              <div className="acc-rulebook-card neutral">
                <div className="acc-rulebook-head">
                  <strong>Optional Risk Guardrails</strong>
                  <span className="muted" style={{ fontSize: '0.78rem' }}>
                    Leave blank = none
                  </span>
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="live-daily-guard">
                      Max Daily Loss ($)
                    </label>
                    <input
                      id="live-daily-guard"
                      type="number"
                      step="0.01"
                      min="0"
                      className="input wizard-input"
                      value={liveDailyLossLimit}
                      onChange={(e) => setLiveDailyLossLimit(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="live-dd-guard">
                      Max Overall Drawdown ($)
                    </label>
                    <input
                      id="live-dd-guard"
                      type="number"
                      step="0.01"
                      min="0"
                      className="input wizard-input"
                      value={liveMaxDrawdown}
                      onChange={(e) => setLiveMaxDrawdown(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Wizard Navigation Footer */}
        <div className="wizard-footer">
          <div>
            {step > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePrev}
                disabled={submitting}
              >
                ← Prev
              </button>
            )}
          </div>

          <div className="actions-row">
            {!isFinalStep ? (
              <button
                key="acc-wizard-next"
                type="button"
                className="btn btn-primary"
                onClick={handleNext}
              >
                Next →
              </button>
            ) : (
              <button
                key="acc-wizard-create"
                type="button"
                className="btn btn-primary"
                onClick={handleFinalCreate}
                disabled={submitting}
              >
                {submitting ? 'Creating...' : '+ Create account'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
