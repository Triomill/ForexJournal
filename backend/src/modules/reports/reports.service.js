import { AppError } from '../../utils/AppError.js';
import { validateAnalyticsFilters } from '../analytics/analytics.validator.js';
import { buildCsvDocument } from './csvFormatter.js';
import { generateReportPdfBuffer } from './pdfGenerator.js';

export const REPORT_TYPES = [
  'INDIVIDUAL_ACCOUNT',
  'AGGREGATED',
  'TRADE_HISTORY',
  'STRATEGY_PERFORMANCE',
  'RISK_ANALYSIS',
  'PSYCHOLOGY_ANALYSIS',
  'TRADING_SESSIONS',
  'PROP_FIRM_EVALUATION',
];

function formatDateValue(value) {
  if (!value) return '';
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function validateReportType(rawType, hasSingleAccount) {
  if (!rawType) {
    return hasSingleAccount ? 'INDIVIDUAL_ACCOUNT' : 'AGGREGATED';
  }
  const normalized = String(rawType).trim().toUpperCase();
  if (!REPORT_TYPES.includes(normalized)) {
    throw new AppError(`reportType must be one of: ${REPORT_TYPES.join(', ')}`, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  return normalized;
}

function buildCriteriaLines(filters, reportType) {
  const lines = [`Report Category: ${reportType}`];
  if (filters.accountIds?.length) lines.push(`Account Scope: ${filters.accountIds.join(', ')}`);
  else lines.push('Account Scope: All aggregate-eligible accounts');

  if (filters.startDate || filters.endDate) {
    lines.push(`Date Range: ${filters.startDate || 'Beginning'} to ${filters.endDate || 'Present'}`);
  }
  if (filters.pair) lines.push(`Pair: ${filters.pair}`);
  if (filters.position) lines.push(`Direction: ${filters.position}`);
  if (filters.outcome) lines.push(`Outcome: ${filters.outcome}`);
  if (filters.tradingSession) lines.push(`Session: ${filters.tradingSession}`);
  if (filters.strategyId) lines.push(`Strategy ID: ${filters.strategyId}`);
  if (filters.emotion) lines.push(`Emotion Tag: ${filters.emotion}`);
  if (filters.planCompliance !== undefined) {
    lines.push(`Plan Compliance: ${filters.planCompliance ? 'Followed Plan' : 'Deviated'}`);
  }
  return lines;
}

function resolveAccountIdForRecord(filters) {
  return filters.accountIds?.length === 1 ? filters.accountIds[0] : null;
}

export function createReportsService({
  analyticsService,
  analyticsRepository,
  reportsRepository = null,
}) {
  async function assembleReportPayload(userId, rawQuery = {}) {
    const filters = validateAnalyticsFilters(rawQuery);
    const hasSingleAccount = filters.accountIds?.length === 1;
    const reportType = validateReportType(rawQuery.reportType, hasSingleAccount);
    const criteriaLines = buildCriteriaLines(filters, reportType);

    if (reportType === 'TRADE_HISTORY') {
      const accounts = await analyticsRepository.findAccountsByUser(
        userId,
        filters.accountIds || null
      );
      if (filters.accountIds?.length && accounts.length !== filters.accountIds.length) {
        throw new AppError('One or more requested trading accounts were not found.', {
          statusCode: 404,
          code: 'ACCOUNT_NOT_FOUND',
        });
      }
      const effectiveIds =
        filters.accountIds?.length > 0
          ? filters.accountIds
          : accounts.filter((a) => a.include_in_aggregates !== false).map((a) => a.id);

      const rawTrades =
        effectiveIds.length > 0
          ? await analyticsRepository.findTradesForAnalytics(userId, {
              ...filters,
              accountIds: effectiveIds,
            })
          : [];

      const tradeStatusFilter = rawQuery.tradeStatus || rawQuery.status;
      const searchFilter = rawQuery.search ? String(rawQuery.search).trim().toLowerCase() : '';
      const trades = rawTrades.filter((t) => {
        if (tradeStatusFilter && t.status !== String(tradeStatusFilter).trim().toUpperCase()) {
          return false;
        }
        if (searchFilter) {
          const haystack = `${t.pair || ''} ${t.account_name || ''} ${t.strategy_name || ''} ${t.notes || ''}`.toLowerCase();
          if (!haystack.includes(searchFilter)) return false;
        }
        return true;
      });

      const closedCount = trades.filter((t) => t.status === 'CLOSED').length;
      const openCount = trades.filter((t) => t.status === 'OPEN').length;

      return {
        reportType,
        title: 'Trade History Export',
        subtitle: `Includes ${trades.length} trade(s) (${closedCount} closed, ${openCount} open)`,
        filters,
        criteriaLines,
        summaryMetrics: [
          { label: 'Total Exported Trades', value: String(trades.length) },
          { label: 'Closed Trades', value: String(closedCount) },
          { label: 'Open Trades', value: String(openCount) },
        ],
        columns: [
          { key: 'tradeDate', label: 'Trade Date', getValue: (r) => formatDateValue(r.trade_date) },
          { key: 'accountName', label: 'Account', getValue: (r) => r.account_name || '' },
          { key: 'currency', label: 'Currency', getValue: (r) => r.account_currency || '' },
          { key: 'pair', label: 'Pair', getValue: (r) => r.pair || '' },
          { key: 'position', label: 'Position', getValue: (r) => r.position || '' },
          { key: 'status', label: 'Status', getValue: (r) => r.status || '' },
          { key: 'outcome', label: 'Outcome', getValue: (r) => r.outcome || '' },
          {
            key: 'netResult',
            label: 'Net P/L',
            numeric: true,
            getValue: (r) => (r.net_result !== null && r.net_result !== undefined ? String(Number(r.net_result).toFixed(2)) : ''),
          },
          { key: 'entryPrice', label: 'Entry Price', numeric: true, getValue: (r) => r.entry_price ?? '' },
          { key: 'exitPrice', label: 'Exit Price', numeric: true, getValue: (r) => r.exit_price ?? '' },
          { key: 'lotSize', label: 'Lot Size', numeric: true, getValue: (r) => r.lot_size ?? '' },
          { key: 'stopLoss', label: 'Stop Loss', numeric: true, getValue: (r) => r.stop_loss ?? '' },
          { key: 'takeProfit', label: 'Take Profit', numeric: true, getValue: (r) => r.take_profit ?? '' },
          { key: 'commission', label: 'Commission', numeric: true, getValue: (r) => r.commission ?? '' },
          { key: 'swap', label: 'Swap', numeric: true, getValue: (r) => r.swap ?? '' },
          { key: 'session', label: 'Session', getValue: (r) => r.trading_session || '' },
          { key: 'grade', label: 'Grade', getValue: (r) => r.trade_grade || '' },
          { key: 'strategy', label: 'Strategy', getValue: (r) => r.strategy_name || '' },
          {
            key: 'planCompliance',
            label: 'Followed Plan',
            getValue: (r) =>
              r.plan_compliance === true ? 'YES' : r.plan_compliance === false ? 'NO' : '',
          },
          { key: 'confidence', label: 'Confidence (1-10)', numeric: true, getValue: (r) => r.entry_confidence ?? '' },
          { key: 'notes', label: 'Notes', getValue: (r) => r.notes || '' },
        ],
        rows: trades,
        pdfHeaders: ['Date', 'Account', 'Pair', 'Dir', 'Status', 'Outcome', 'Net P/L', 'Session'],
        pdfRows: trades.map((r) => [
          formatDateValue(r.trade_date),
          r.account_name || '',
          r.pair || '',
          r.position || '',
          r.status || '',
          r.outcome || '',
          r.net_result !== null && r.net_result !== undefined
            ? `${Number(r.net_result).toFixed(2)} ${r.account_currency || ''}`.trim()
            : 'OPEN',
          r.trading_session || '-',
        ]),
      };
    }

    if (reportType === 'STRATEGY_PERFORMANCE') {
      const data = await analyticsService.getStrategyComparison(userId, filters);
      return {
        reportType,
        title: 'Strategy Performance Comparison Report',
        subtitle: data.currencyConflict
          ? 'Multiple currencies detected — monetary sums omitted per BR-012.'
          : `Reporting currency: ${data.currencies[0] || 'N/A'}`,
        filters,
        criteriaLines,
        summaryMetrics: [
          { label: 'Strategies Analyzed', value: String(data.strategies.length) },
          { label: 'Currency Conflict (BR-012)', value: data.currencyConflict ? 'YES' : 'NO' },
        ],
        columns: [
          { key: 'strategyName', label: 'Strategy' },
          { key: 'currency', label: 'Currency', getValue: (r) => r.currency || (data.currencyConflict ? 'MIXED' : '') },
          { key: 'totalClosedTrades', label: 'Closed Trades', numeric: true },
          { key: 'winningTrades', label: 'Wins', numeric: true },
          { key: 'losingTrades', label: 'Losses', numeric: true },
          { key: 'winRate', label: 'Win Rate (%)', numeric: true },
          { key: 'profitFactor', label: 'Profit Factor', numeric: true },
          { key: 'netProfitLoss', label: 'Net P/L', numeric: true },
          { key: 'averageWin', label: 'Avg Win', numeric: true },
          { key: 'averageLoss', label: 'Avg Loss', numeric: true },
        ],
        rows: data.strategies,
        pdfHeaders: ['Strategy', 'Trades', 'Wins', 'Win%', 'PF', 'Net P/L'],
        pdfRows: data.strategies.map((s) => [
          s.strategyName,
          String(s.totalClosedTrades),
          String(s.winningTrades),
          s.winRate !== null ? `${s.winRate}%` : '-',
          s.profitFactor ?? '-',
          s.netProfitLoss ?? 'MIXED',
        ]),
      };
    }

    if (reportType === 'PSYCHOLOGY_ANALYSIS') {
      const data = await analyticsService.getPsychologyAnalytics(userId, filters);
      const rows = [
        ...data.byEmotion.map((e) => ({ category: 'Emotion', ...e })),
        ...data.byMistake.map((m) => ({ category: 'Mistake', ...m })),
        ...data.planCompliance.map((p) => ({ category: 'Plan Compliance', ...p })),
      ];
      return {
        reportType,
        title: 'Trading Psychology & Behavior Report',
        subtitle: `Closed trades analyzed: ${data.totalClosedTradesAnalyzed}`,
        filters,
        criteriaLines,
        summaryMetrics: [
          { label: 'Closed Trades Analyzed', value: String(data.totalClosedTradesAnalyzed) },
          { label: 'Avg Entry Confidence', value: data.averageEntryConfidence ?? 'N/A' },
          { label: 'Emotion Tags Tracked', value: String(data.byEmotion.length) },
        ],
        columns: [
          { key: 'category', label: 'Category' },
          { key: 'label', label: 'Tag / Classification' },
          { key: 'totalClosedTrades', label: 'Trades', numeric: true },
          { key: 'winningTrades', label: 'Wins', numeric: true },
          { key: 'winRate', label: 'Win Rate (%)', numeric: true },
          { key: 'netProfitLoss', label: 'Net P/L', numeric: true },
        ],
        rows,
        pdfHeaders: ['Category', 'Tag', 'Trades', 'Win%', 'Net P/L'],
        pdfRows: rows.map((r) => [
          r.category,
          r.label,
          String(r.totalClosedTrades),
          r.winRate !== null ? `${r.winRate}%` : '-',
          r.netProfitLoss ?? '0.00',
        ]),
      };
    }

    if (reportType === 'RISK_ANALYSIS') {
      const targetAccountId = filters.accountIds?.[0];
      if (!targetAccountId || filters.accountIds.length !== 1) {
        const cmp = await analyticsService.compareAccounts(userId, filters);
        return {
          reportType,
          title: 'Account Risk & Drawdown Overview',
          subtitle: 'Per-account drawdown & profit summary',
          filters,
          criteriaLines,
          summaryMetrics: [{ label: 'Accounts Included', value: String(cmp.accounts.length) }],
          columns: [
            { key: 'accountName', label: 'Account' },
            { key: 'accountType', label: 'Type' },
            { key: 'currency', label: 'Currency' },
            { key: 'startingBalance', label: 'Starting Balance', numeric: true },
            { key: 'currentBalance', label: 'Current Balance', numeric: true },
            { key: 'netProfitLoss', label: 'Net P/L', numeric: true },
            { key: 'maxDrawdownAmount', label: 'Max Drawdown', numeric: true },
            { key: 'maxDrawdownPercent', label: 'Max DD (%)', numeric: true },
          ],
          rows: cmp.accounts,
          pdfHeaders: ['Account', 'Curr', 'Start Bal', 'Curr Bal', 'Max DD', 'DD %'],
          pdfRows: cmp.accounts.map((a) => [
            a.accountName,
            a.currency,
            a.startingBalance,
            a.currentBalance,
            a.maxDrawdownAmount,
            `${a.maxDrawdownPercent ?? '0'}%`,
          ]),
        };
      }

      const risk = await analyticsService.getRiskAnalytics(userId, filters);
      const rows = [
        { metric: 'Max Drawdown Amount', value: `${risk.maxDrawdownAmount} ${risk.currency}` },
        { metric: 'Max Drawdown Percent', value: `${risk.maxDrawdownPercent ?? '0.00'}%` },
        { metric: 'Current Drawdown', value: `${risk.currentDrawdown} ${risk.currency}` },
        { metric: 'Max Consecutive Losses', value: String(risk.maxConsecutiveLosses) },
        { metric: 'Today Net P/L', value: `${risk.monitoring?.todayNetProfitLoss ?? '0.00'} ${risk.currency}` },
        { metric: 'Today Trades Count', value: String(risk.monitoring?.todayTradesCount ?? 0) },
        {
          metric: 'Avg Planned R:R',
          value: risk.riskReward?.averagePlannedRiskReward ?? 'N/A',
        },
        {
          metric: 'Risk Status / Warnings',
          value: (risk.monitoring?.warnings || []).map((w) => w.message).join(' | ') || 'Within Limits',
        },
      ];
      return {
        reportType,
        title: `Risk & Drawdown Report — ${risk.accountName}`,
        subtitle: risk.monitoring?.disclaimer || '',
        filters,
        criteriaLines,
        summaryMetrics: rows.slice(0, 5).map((r) => ({ label: r.metric, value: r.value })),
        columns: [
          { key: 'metric', label: 'Risk Metric' },
          { key: 'value', label: 'Value' },
        ],
        rows,
        pdfHeaders: ['Risk Metric', 'Value'],
        pdfRows: rows.map((r) => [r.metric, r.value]),
      };
    }

    if (reportType === 'TRADING_SESSIONS') {
      const perf = await analyticsService.getPerformanceAnalytics(userId, filters);
      const sessions = perf.timeAnalysis?.bySession || [];
      return {
        reportType,
        title: 'Trading Sessions Performance Report',
        subtitle: perf.currencyConflict
          ? 'Multiple currencies — counts & win rates shown.'
          : `Currency: ${perf.currency || 'N/A'}`,
        filters,
        criteriaLines,
        summaryMetrics: [
          { label: 'Sessions Covered', value: String(sessions.length) },
          { label: 'Total Closed Trades', value: String(perf.metrics.totalClosedTrades) },
        ],
        columns: [
          { key: 'label', label: 'Trading Session' },
          { key: 'totalClosedTrades', label: 'Trades', numeric: true },
          { key: 'winningTrades', label: 'Wins', numeric: true },
          { key: 'losingTrades', label: 'Losses', numeric: true },
          { key: 'winRate', label: 'Win Rate (%)', numeric: true },
          { key: 'profitFactor', label: 'Profit Factor', numeric: true },
          {
            key: 'netProfitLoss',
            label: 'Net P/L',
            numeric: true,
            getValue: (r) => (perf.currencyConflict ? 'MIXED' : r.netProfitLoss),
          },
        ],
        rows: sessions,
        pdfHeaders: ['Session', 'Trades', 'Wins', 'Win%', 'PF', 'Net P/L'],
        pdfRows: sessions.map((s) => [
          s.label,
          String(s.totalClosedTrades),
          String(s.winningTrades),
          s.winRate !== null ? `${s.winRate}%` : '-',
          s.profitFactor ?? '-',
          perf.currencyConflict ? 'MIXED' : s.netProfitLoss,
        ]),
      };
    }

    if (reportType === 'PROP_FIRM_EVALUATION') {
      const prop = await analyticsService.getPropFirmAnalytics(userId, filters);
      const rows = prop.evaluations.map((ev) => ({
        accountName: ev.accountName,
        propFirmName: ev.rules?.propFirmName || '',
        stage: ev.evaluationStage || '',
        currency: ev.currency,
        currentBalance: ev.currentBalance,
        netProfitLoss: ev.netProfitLoss,
        profitTargetProgressPercent: ev.progress?.profitTargetProgressPercent ?? '',
        remainingToProfitTarget: ev.progress?.remainingToProfitTarget ?? '',
        dailyDrawdownRemaining: ev.progress?.dailyDrawdownRemaining ?? '',
        overallDrawdownRemaining: ev.progress?.overallDrawdownRemaining ?? '',
        tradingDaysCompleted: ev.progress?.tradingDaysCompleted ?? 0,
        status: ev.progress?.ruleComplianceStatus || '',
      }));
      return {
        reportType,
        title: 'Prop Firm Evaluation Progress Report',
        subtitle: `Tracking ${rows.length} Challenge / Funded account(s)`,
        filters,
        criteriaLines,
        summaryMetrics: [
          { label: 'Evaluations Tracked', value: String(rows.length) },
        ],
        columns: [
          { key: 'accountName', label: 'Account' },
          { key: 'propFirmName', label: 'Prop Firm' },
          { key: 'stage', label: 'Stage' },
          { key: 'currency', label: 'Currency' },
          { key: 'currentBalance', label: 'Balance', numeric: true },
          { key: 'netProfitLoss', label: 'Net P/L', numeric: true },
          { key: 'profitTargetProgressPercent', label: 'Target %', numeric: true },
          { key: 'dailyDrawdownRemaining', label: 'Daily DD Left', numeric: true },
          { key: 'overallDrawdownRemaining', label: 'Max DD Left', numeric: true },
          { key: 'tradingDaysCompleted', label: 'Trading Days', numeric: true },
          { key: 'status', label: 'Compliance Status' },
        ],
        rows,
        pdfHeaders: ['Account', 'Firm', 'Stage', 'Net P/L', 'Target%', 'Days', 'Status'],
        pdfRows: rows.map((r) => [
          r.accountName,
          r.propFirmName,
          r.stage,
          `${r.netProfitLoss} ${r.currency}`,
          r.profitTargetProgressPercent ? `${r.profitTargetProgressPercent}%` : '-',
          String(r.tradingDaysCompleted),
          r.status,
        ]),
      };
    }

    // INDIVIDUAL_ACCOUNT or AGGREGATED
    const dash = await analyticsService.getDashboard(userId, filters);
    const summaryMetrics = [
      { label: 'Scope', value: dash.scope },
      { label: 'Accounts Included', value: String(dash.accountCount) },
      { label: 'Closed Trades', value: String(dash.totalClosedTrades) },
      { label: 'Win Rate', value: dash.winRate !== null ? `${dash.winRate}%` : 'N/A' },
      { label: 'Profit Factor', value: dash.profitFactor ?? dash.profitFactorStatus ?? 'N/A' },
      {
        label: 'Net P/L',
        value: dash.currencyConflict
          ? 'Multi-Currency (Separated)'
          : `${dash.netProfitLoss ?? '0.00'} ${dash.currency || ''}`.trim(),
      },
      {
        label: 'Current Balance',
        value: dash.currencyConflict
          ? 'Multi-Currency'
          : `${dash.currentBalance ?? '0.00'} ${dash.currency || ''}`.trim(),
      },
    ];

    return {
      reportType,
      title:
        reportType === 'INDIVIDUAL_ACCOUNT'
          ? 'Individual Account Performance Report'
          : 'Aggregated Portfolio Performance Report',
      subtitle: dash.currencyConflict
        ? 'Multi-currency accounts summarized without adding incompatible currencies (BR-012).'
        : `Currency: ${dash.currency || 'USD'}`,
      filters,
      criteriaLines,
      summaryMetrics,
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'tradeCount', label: 'Closed Trades', numeric: true },
        { key: 'wins', label: 'Wins', numeric: true },
        { key: 'losses', label: 'Losses', numeric: true },
        {
          key: 'netProfitLoss',
          label: 'Daily Net P/L',
          numeric: true,
          getValue: (r) => (dash.currencyConflict ? 'MIXED' : r.netProfitLoss),
        },
      ],
      rows: dash.dailyPerformance || [],
      pdfHeaders: ['Date', 'Trades', 'Wins', 'Losses', 'Daily Net P/L'],
      pdfRows: (dash.dailyPerformance || []).map((d) => [
        d.date,
        String(d.tradeCount),
        String(d.wins),
        String(d.losses),
        dash.currencyConflict ? 'MIXED' : d.netProfitLoss,
      ]),
    };
  }

  return {
    async getStructuredReport(userId, rawQuery) {
      return assembleReportPayload(userId, rawQuery);
    },

    async exportCsv(userId, rawQuery) {
      const report = await assembleReportPayload(userId, rawQuery);
      const csv = buildCsvDocument(report.columns, report.rows);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const slug = report.reportType.toLowerCase().replaceAll('_', '-');
      const filename = `forex-journal-${slug}-${dateStamp}.csv`;

      let reportRecord = null;
      if (reportsRepository) {
        reportRecord = await reportsRepository.recordGeneratedReport(userId, {
          accountId: resolveAccountIdForRecord(report.filters),
          reportType: report.reportType,
          exportFormat: 'CSV',
          filters: report.filters,
          storageKey: filename,
        });
      }

      return {
        filename,
        contentType: 'text/csv; charset=utf-8',
        content: csv,
        reportRecord,
      };
    },

    async exportPdf(userId, rawQuery) {
      const report = await assembleReportPayload(userId, rawQuery);
      const pdfBuffer = generateReportPdfBuffer({
        title: report.title,
        subtitle: report.subtitle,
        criteriaLines: report.criteriaLines,
        summaryMetrics: report.summaryMetrics,
        tableHeaders: report.pdfHeaders,
        tableRows: report.pdfRows,
      });

      const dateStamp = new Date().toISOString().slice(0, 10);
      const slug = report.reportType.toLowerCase().replaceAll('_', '-');
      const filename = `forex-journal-${slug}-${dateStamp}.pdf`;

      let reportRecord = null;
      if (reportsRepository) {
        reportRecord = await reportsRepository.recordGeneratedReport(userId, {
          accountId: resolveAccountIdForRecord(report.filters),
          reportType: report.reportType,
          exportFormat: 'PDF',
          filters: report.filters,
          storageKey: filename,
        });
      }

      return {
        filename,
        contentType: 'application/pdf',
        content: pdfBuffer,
        reportRecord,
      };
    },

    async listHistory(userId) {
      if (!reportsRepository) return [];
      const rows = await reportsRepository.listReportHistory(userId);
      return rows.map((row) => ({
        id: row.id,
        accountId: row.account_id,
        accountName: row.account_name ?? null,
        reportType: row.report_type,
        exportFormat: row.export_format,
        filters: row.filters || {},
        filename: row.storage_key || null,
        createdAt: row.created_at,
      }));
    },
  };
}
