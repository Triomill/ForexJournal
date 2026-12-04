import { fromScaledBigInt, toScaledBigInt } from '../../utils/money.js';

function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

function phaseDisplayLabel(acc) {
  if (!acc) return '';
  if (acc.account_type === 'LIVE') return 'Real (Live)';
  if (acc.account_type === 'DEMO') return 'Demo';
  if (acc.account_type === 'PROP_FUNDED' || acc.current_phase === 'FUNDED') return 'Funded Stage';
  if (acc.current_phase === 'PHASE_2') return 'Phase 2';
  return 'Phase 1';
}

/**
 * Evaluates verified trading achievements across EVERY Prop Account
 * (passed Phase 1 / Phase 2 stages, Funded graduations, and Payouts) and
 * EVERY Real / Personal Account (profit withdrawals), plus analytical rollups.
 */
export function evaluateCareerAchievements(snapshot = {}, existingDbAchievements = []) {
  const {
    accounts = [],
    cashflows = [],
    payouts = [],
  } = snapshot;

  const persistedByKey = new Map();
  const existingKeysByAccountCat = new Set();
  for (const row of existingDbAchievements) {
    if (row.badge_key) persistedByKey.set(row.badge_key, row);
    if (row.account_id && row.category) {
      existingKeysByAccountCat.add(`${row.account_id}:${row.category}`);
    }
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const propAccounts = accounts.filter(
    (a) => a.account_type === 'PROP_CHALLENGE' || a.account_type === 'PROP_FUNDED'
  );
  const liveAccounts = accounts.filter((a) => a.account_type === 'LIVE');

  const perAccountDiscoveries = [];

  // --- 1. Per-Account Prop Phase Passes & Funded Graduations ---
  let phase1PassedCount = 0;
  let phase2PassedCount = 0;
  let propPassedStagesCount = 0;

  for (const acc of propAccounts) {
    const hist = Array.isArray(acc.phase_history) ? acc.phase_history : [];
    const isFunded = acc.account_type === 'PROP_FUNDED' || acc.current_phase === 'FUNDED';

    const p1Entries = hist.filter((h) => h.phase === 'PHASE_1' && h.status === 'PASSED');
    const p2Entries = hist.filter((h) => h.phase === 'PHASE_2' && h.status === 'PASSED');
    const isTwoStep = Number(acc.phase2_target_amount ?? 0) > 0 || p2Entries.length > 0;

    phase1PassedCount += p1Entries.length;
    phase2PassedCount += p2Entries.length;

    const explicitStagesCount = p1Entries.length + p2Entries.length;
    propPassedStagesCount += explicitStagesCount > 0 ? explicitStagesCount : isFunded ? 1 : 0;

    // 2-Step Phase 1 passes get an intermediate Phase 1 Passed card.
    // 1-Step Phase 1 passes & 2-Step Phase 2 passes graduate directly to Funded -> 1 single card.
    if (isTwoStep) {
      for (const h of p1Entries) {
        const cycle = h.resetCycle ?? 1;
        const bKey = `PROP_PASS:${acc.id}:C${cycle}:PHASE_1`;
        if (
          !persistedByKey.has(bKey) &&
          !existingKeysByAccountCat.has(`${acc.id}:PHASE_1_PASSED`)
        ) {
          const passProfit = h.netProfitLoss ?? h.netProfit;
          perAccountDiscoveries.push({
            badgeKey: bKey,
            accountId: acc.id,
            title: `Passed Phase 1 — ${acc.name}`,
            category: 'PHASE_1_PASSED',
            firmName: acc.broker_or_firm || 'Prop Firm',
            amount:
              passProfit !== undefined && passProfit !== null
                ? fromScaledBigInt(toScaledBigInt(passProfit), 2)
                : null,
            notes: `Attempt #${cycle} · ${acc.broker_or_firm || 'Prop Firm'}`,
            achievedAt: h.completedAt || h.passedAt || null,
          });
        }
      }
    }

    if (isFunded) {
      const fKey = `PROP_FUNDED:${acc.id}`;
      const alreadyHasFundedCard =
        persistedByKey.has(fKey) ||
        existingKeysByAccountCat.has(`${acc.id}:FUNDED_EARNED`) ||
        existingKeysByAccountCat.has(`${acc.id}:PHASE_2_PASSED`) ||
        (!isTwoStep && existingKeysByAccountCat.has(`${acc.id}:PHASE_1_PASSED`));

      if (!alreadyHasFundedCard) {
        const finalPass = isTwoStep ? p2Entries[p2Entries.length - 1] : p1Entries[p1Entries.length - 1];
        const passProfit = finalPass?.netProfitLoss ?? finalPass?.netProfit;
        const isInstant = acc.challenge_type === 'INSTANT' && p1Entries.length === 0 && p2Entries.length === 0;
        const title =
          p2Entries.length > 0
            ? `Passed Phase 2 & Funded — ${acc.name}`
            : p1Entries.length > 0
              ? `Passed Phase 1 & Funded — ${acc.name}`
              : isInstant
                ? `Instant Funded — ${acc.name}`
                : `Funded Account — ${acc.name}`;

        perAccountDiscoveries.push({
          badgeKey: fKey,
          accountId: acc.id,
          title,
          category: 'FUNDED_EARNED',
          firmName: acc.broker_or_firm || 'Prop Firm',
          amount:
            passProfit !== undefined && passProfit !== null
              ? fromScaledBigInt(toScaledBigInt(passProfit), 2)
              : null,
          notes: `${acc.broker_or_firm || 'Prop Firm'} · ${isInstant ? 'Instant Funding' : 'Funded Stage'}`,
          achievedAt: finalPass?.completedAt || finalPass?.passedAt || null,
        });
      }
    }
  }

  // --- 2. Per-Account Verified Prop Payouts ---
  const receivedPayouts = payouts.filter((p) => p.status === 'RECEIVED');
  let totalPropReceivedScaled = 0n;
  for (const p of receivedPayouts) {
    const netTotalScaled =
      toScaledBigInt(p.net_payout_amount ?? '0') + toScaledBigInt(p.fee_refund_amount ?? '0');
    totalPropReceivedScaled += netTotalScaled;

    const acc = accountById.get(p.account_id);
    const pKey = `PROP_PAYOUT:${p.id}`;
    const alreadyHasMatchingPayout = existingDbAchievements.some(
      (r) =>
        r.badge_key === pKey ||
        (r.account_id === p.account_id &&
          r.category === 'PAYOUT_WITHDRAWAL' &&
          r.amount !== null &&
          toScaledBigInt(r.amount) === netTotalScaled)
    );
    if (!alreadyHasMatchingPayout && acc) {
      perAccountDiscoveries.push({
        badgeKey: pKey,
        accountId: acc.id,
        title: `Prop Payout — ${acc.name}`,
        category: 'PAYOUT_WITHDRAWAL',
        firmName: p.firm_name || acc.broker_or_firm || 'Prop Firm',
        amount: fromScaledBigInt(netTotalScaled, 2),
        notes: `${p.payout_method || 'Bank / Payout'} · Funded Stage Withdrawal`,
        achievedAt: p.payout_date ? `${toIsoDate(p.payout_date)}T12:00:00.000Z` : null,
      });
    }
  }

  // --- 3. Per-Account Real / Personal Withdrawals ---
  const personalWithdrawals = cashflows.filter((c) => c.flow_type === 'WITHDRAWAL');
  let totalPersonalWithdrawnScaled = 0n;
  for (const w of personalWithdrawals) {
    const wScaled = toScaledBigInt(w.amount ?? '0');
    totalPersonalWithdrawnScaled += wScaled;

    const acc = accountById.get(w.account_id);
    const wKey = `REAL_WDR:${w.id}`;
    if (acc && !persistedByKey.has(wKey)) {
      perAccountDiscoveries.push({
        badgeKey: wKey,
        accountId: acc.id,
        title: `Live Withdrawal — ${acc.name}`,
        category: 'REAL_WITHDRAWAL',
        firmName: acc.broker_or_firm || acc.name,
        amount: fromScaledBigInt(wScaled, 2),
        notes: `${w.method || 'Withdrawal'} from ${phaseDisplayLabel(acc)} account`,
        achievedAt: w.flow_date ? `${toIsoDate(w.flow_date)}T12:00:00.000Z` : null,
      });
    }
  }

  // --- 4. Payouts & Withdrawals Timeline (tied to exact account) ---
  const rawCashouts = [];
  let largestCashoutScaled = 0n;
  let propCashoutCount = receivedPayouts.length;
  let realCashoutCount = personalWithdrawals.length;

  for (const po of receivedPayouts) {
    const acc = accountById.get(po.account_id);
    const feeRefundScaled = toScaledBigInt(po.fee_refund_amount ?? '0');
    const totalScaled = toScaledBigInt(po.net_payout_amount ?? '0') + feeRefundScaled;
    const grossScaled = toScaledBigInt(po.gross_amount ?? po.net_payout_amount ?? '0');
    if (totalScaled > largestCashoutScaled) largestCashoutScaled = totalScaled;
    const firmName = po.firm_name || acc?.broker_or_firm || 'Prop Firm';
    rawCashouts.push({
      id: po.id,
      accountId: po.account_id,
      accountName: acc?.name || firmName,
      firmName,
      method: po.payout_method || null,
      notes: po.notes || null,
      sourceChannel: 'Prop Tracker',
      grossAmount: Number(fromScaledBigInt(grossScaled, 2)),
      profitSplitPercent:
        po.profit_split_percent !== null && po.profit_split_percent !== undefined
          ? Number(po.profit_split_percent)
          : null,
      feeRefundAmount: Number(fromScaledBigInt(feeRefundScaled, 2)),
      date: toIsoDate(po.payout_date) || new Date().toISOString().slice(0, 10),
      type: 'PROP_PAYOUT',
      typeLabel: 'Prop Payout',
      firmOrAccount: acc ? `${acc.name} (${firmName})` : firmName,
      amountScaled: totalScaled,
      currency: acc?.currency || 'USD',
    });
  }
  for (const w of personalWithdrawals) {
    const acc = accountById.get(w.account_id);
    const amtScaled = toScaledBigInt(w.amount ?? '0');
    if (amtScaled > largestCashoutScaled) largestCashoutScaled = amtScaled;
    const firmName = acc?.broker_or_firm || 'Live Broker';
    rawCashouts.push({
      id: w.id,
      accountId: w.account_id,
      accountName: acc?.name || 'Personal Account',
      firmName,
      method: w.method || null,
      notes: w.notes || null,
      sourceChannel: 'Live Tracker',
      grossAmount: Number(fromScaledBigInt(amtScaled, 2)),
      profitSplitPercent: null,
      feeRefundAmount: 0,
      date: toIsoDate(w.flow_date) || new Date().toISOString().slice(0, 10),
      type: 'REAL_WITHDRAWAL',
      typeLabel: 'Real Withdrawal',
      firmOrAccount: acc ? `${acc.name}${acc.broker_or_firm ? ` (${acc.broker_or_firm})` : ''}` : 'Personal Account',
      amountScaled: amtScaled,
      currency: acc?.currency || 'USD',
    });
  }

  // Fold in manually archived withdrawal/payout certificates that don't duplicate ledger rows
  for (const row of existingDbAchievements) {
    const bKey = String(row.badge_key || '');
    if (bKey.startsWith('PROP_PAYOUT:') || bKey.startsWith('REAL_WDR:')) continue;
    if (row.amount === null || row.amount === undefined) continue;
    const amtScaled = toScaledBigInt(row.amount);
    if (amtScaled <= 0n) continue;

    if (row.category === 'PAYOUT_WITHDRAWAL') {
      const matchedLedger = receivedPayouts.some((po) => {
        const poScaled =
          toScaledBigInt(po.net_payout_amount ?? '0') + toScaledBigInt(po.fee_refund_amount ?? '0');
        return po.account_id === row.account_id && poScaled === amtScaled;
      });
      if (matchedLedger) continue;

      const acc = row.account_id ? accountById.get(row.account_id) : null;
      const firmName = row.firm_name || acc?.broker_or_firm || 'Prop Firm';
      totalPropReceivedScaled += amtScaled;
      propCashoutCount += 1;
      if (amtScaled > largestCashoutScaled) largestCashoutScaled = amtScaled;
      rawCashouts.push({
        id: row.id,
        accountId: row.account_id || null,
        accountName: acc?.name || row.title || firmName,
        firmName,
        method: 'Archived Certificate',
        notes: row.notes || null,
        sourceChannel: 'Certificate Archive',
        grossAmount: Number(fromScaledBigInt(amtScaled, 2)),
        profitSplitPercent: null,
        feeRefundAmount: 0,
        date: toIsoDate(row.achieved_at) || new Date().toISOString().slice(0, 10),
        type: 'PROP_PAYOUT',
        typeLabel: 'Prop Payout',
        firmOrAccount: acc ? `${acc.name} (${firmName})` : firmName,
        amountScaled: amtScaled,
        currency: acc?.currency || 'USD',
      });
    } else if (row.category === 'REAL_WITHDRAWAL') {
      const matchedLedger = personalWithdrawals.some(
        (w) => w.account_id === row.account_id && toScaledBigInt(w.amount ?? '0') === amtScaled
      );
      if (matchedLedger) continue;

      const acc = row.account_id ? accountById.get(row.account_id) : null;
      const firmName = row.firm_name || acc?.broker_or_firm || 'Live Broker';
      totalPersonalWithdrawnScaled += amtScaled;
      realCashoutCount += 1;
      if (amtScaled > largestCashoutScaled) largestCashoutScaled = amtScaled;
      rawCashouts.push({
        id: row.id,
        accountId: row.account_id || null,
        accountName: acc?.name || row.title || 'Live Account',
        firmName,
        method: 'Archived Certificate',
        notes: row.notes || null,
        sourceChannel: 'Certificate Archive',
        grossAmount: Number(fromScaledBigInt(amtScaled, 2)),
        profitSplitPercent: null,
        feeRefundAmount: 0,
        date: toIsoDate(row.achieved_at) || new Date().toISOString().slice(0, 10),
        type: 'REAL_WITHDRAWAL',
        typeLabel: 'Real Withdrawal',
        firmOrAccount: acc ? `${acc.name}${firmName ? ` (${firmName})` : ''}` : firmName,
        amountScaled: amtScaled,
        currency: acc?.currency || 'USD',
      });
    }
  }

  rawCashouts.sort((a, b) => a.date.localeCompare(b.date));

  let runningCashScaled = 0n;
  const earningsTimeline = rawCashouts.map((c, idx) => {
    runningCashScaled += c.amountScaled;
    return {
      idx,
      id: c.id,
      accountId: c.accountId,
      accountName: c.accountName,
      firmName: c.firmName,
      method: c.method,
      notes: c.notes,
      sourceChannel: c.sourceChannel,
      grossAmount: c.grossAmount,
      profitSplitPercent: c.profitSplitPercent,
      feeRefundAmount: c.feeRefundAmount,
      date: c.date,
      label: c.date.slice(5),
      type: c.type,
      typeLabel: c.typeLabel,
      firmOrAccount: c.firmOrAccount,
      amount: Number(fromScaledBigInt(c.amountScaled, 2)),
      cumulativeTotal: Number(fromScaledBigInt(runningCashScaled, 2)),
      currency: c.currency,
    };
  });

  // --- 5. Per-Account & Per-Source Analytics ---
  const byAccountMap = new Map();
  for (const acc of accounts) {
    const hist = Array.isArray(acc.phase_history) ? acc.phase_history : [];
    const passedPhases = [];
    for (const h of hist) {
      if (h.status === 'PASSED') {
        passedPhases.push(h.phase === 'PHASE_2' ? 'Phase 2' : 'Phase 1');
      }
    }
    if (
      passedPhases.length === 0 &&
      (acc.account_type === 'PROP_FUNDED' || acc.current_phase === 'FUNDED')
    ) {
      passedPhases.push(acc.challenge_type === 'INSTANT' ? 'Instant Funded' : 'Evaluated');
    }

    byAccountMap.set(acc.id, {
      accountId: acc.id,
      accountName: acc.name,
      accountType: acc.account_type,
      firmOrBroker: acc.broker_or_firm || 'Personal Broker',
      currentPhase: acc.current_phase || null,
      phaseDisplay: phaseDisplayLabel(acc),
      passedPhases,
      currency: acc.currency || 'USD',
      achievementsCount: 0,
      certificatesCount: 0,
      payoutsCount: 0,
      cashoutScaled: 0n,
      largestCashoutScaled: 0n,
    });
  }

  const sourceMap = new Map();
  const ensureSource = (name, sourceType = 'GENERAL') => {
    const key = String(name || 'Verified Record').trim() || 'Verified Record';
    if (!sourceMap.has(key)) {
      sourceMap.set(key, {
        sourceName: key,
        sourceType,
        achievementsCount: 0,
        certificatesCount: 0,
        cashoutScaled: 0n,
        largestCashoutScaled: 0n,
      });
    }
    return sourceMap.get(key);
  };

  for (const row of existingDbAchievements) {
    const acc = row.account_id ? accountById.get(row.account_id) : null;
    if (row.account_id && byAccountMap.has(row.account_id)) {
      const aStats = byAccountMap.get(row.account_id);
      aStats.achievementsCount += 1;
      if (row.certificate_url) aStats.certificatesCount += 1;
    }

    const isProp =
      row.category?.startsWith('PHASE_') ||
      row.category === 'FUNDED_EARNED' ||
      row.category === 'PAYOUT_WITHDRAWAL' ||
      acc?.account_type === 'PROP_CHALLENGE' ||
      acc?.account_type === 'PROP_FUNDED';
    const isReal =
      row.category === 'REAL_WITHDRAWAL' ||
      acc?.account_type === 'LIVE' ||
      acc?.account_type === 'DEMO';
    const srcName = row.firm_name || acc?.broker_or_firm || acc?.name || 'Trading Record';
    const item = ensureSource(srcName, isProp ? 'PROP' : isReal ? 'REAL' : 'GENERAL');
    item.achievementsCount += 1;
    if (row.certificate_url) item.certificatesCount += 1;
  }

  for (const c of rawCashouts) {
    if (c.accountId && byAccountMap.has(c.accountId)) {
      const aStats = byAccountMap.get(c.accountId);
      aStats.payoutsCount += 1;
      aStats.cashoutScaled += c.amountScaled;
      if (c.amountScaled > aStats.largestCashoutScaled) {
        aStats.largestCashoutScaled = c.amountScaled;
      }
    }

    const acc = c.accountId ? accountById.get(c.accountId) : null;
    const srcName = acc?.broker_or_firm || c.firmName || c.firmOrAccount;
    const item = ensureSource(srcName, c.type === 'PROP_PAYOUT' ? 'PROP' : 'REAL');
    item.cashoutScaled += c.amountScaled;
    if (c.amountScaled > item.largestCashoutScaled) {
      item.largestCashoutScaled = c.amountScaled;
    }
  }

  const byAccount = [...byAccountMap.values()]
    .map((a) => ({
      accountId: a.accountId,
      accountName: a.accountName,
      accountType: a.accountType,
      firmOrBroker: a.firmOrBroker,
      currentPhase: a.currentPhase,
      phaseDisplay: a.phaseDisplay,
      passedPhases: a.passedPhases,
      currency: a.currency,
      achievementsCount: a.achievementsCount,
      certificatesCount: a.certificatesCount,
      payoutsCount: a.payoutsCount,
      cashoutTotal: Number(fromScaledBigInt(a.cashoutScaled, 2)),
      largestCashout: Number(fromScaledBigInt(a.largestCashoutScaled, 2)),
    }))
    .sort((a, b) => b.cashoutTotal - a.cashoutTotal || b.achievementsCount - a.achievementsCount);

  const bySource = [...sourceMap.values()]
    .map((s) => ({
      sourceName: s.sourceName,
      sourceType: s.sourceType,
      achievementsCount: s.achievementsCount,
      certificatesCount: s.certificatesCount,
      cashoutTotal: Number(fromScaledBigInt(s.cashoutScaled, 2)),
      largestCashout: Number(fromScaledBigInt(s.largestCashoutScaled, 2)),
    }))
    .sort((a, b) => b.cashoutTotal - a.cashoutTotal || b.achievementsCount - a.achievementsCount);

  const withCertificateCount = existingDbAchievements.filter((a) => Boolean(a.certificate_url)).length;
  const totalRecorded = existingDbAchievements.length;
  const pendingCertificateCount = Math.max(0, totalRecorded - withCertificateCount);
  const certificateCoveragePercent =
    totalRecorded > 0 ? Math.round((withCertificateCount / totalRecorded) * 100) : 0;

  const combinedCashScaled = totalPropReceivedScaled + totalPersonalWithdrawnScaled;

  return {
    newlyUnlockedToPersist: perAccountDiscoveries,
    analytics: {
      summary: {
        totalRecordedAchievements: totalRecorded,
        withCertificateCount,
        pendingCertificateCount,
        certificateCoveragePercent,
        phase1PassedCount,
        phase2PassedCount,
        propPassedCount: propPassedStagesCount,
        fundedAccountsCount: propAccounts.filter(
          (a) => a.account_type === 'PROP_FUNDED' || a.current_phase === 'FUNDED'
        ).length,
        propPayoutsCount: propCashoutCount,
        propPayoutsTotal: Number(fromScaledBigInt(totalPropReceivedScaled, 2)),
        liveAccountsCount: liveAccounts.length,
        realWithdrawalsCount: realCashoutCount,
        realWithdrawalsTotal: Number(fromScaledBigInt(totalPersonalWithdrawnScaled, 2)),
        combinedCashoutTotal: Number(fromScaledBigInt(combinedCashScaled, 2)),
        largestSingleCashout: Number(fromScaledBigInt(largestCashoutScaled, 2)),
      },
      earningsTimeline,
      byAccount,
      bySource,
    },
  };
}
