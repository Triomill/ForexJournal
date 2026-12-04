import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import SymbolPicker from '../components/SymbolPicker.jsx';
import { MeridianEmblem } from '../components/illustrations/DeskIllustrations.jsx';

const REPORT_CATEGORY_OPTIONS = [
  { value: 'INDIVIDUAL_ACCOUNT', label: 'Individual Account Performance' },
  { value: 'AGGREGATED', label: 'Aggregated Portfolio Performance' },
  { value: 'TRADE_HISTORY', label: 'Trade History Ledger' },
  { value: 'STRATEGY_PERFORMANCE', label: 'Strategy Performance Comparison' },
  { value: 'RISK_ANALYSIS', label: 'Risk & Drawdown Analysis' },
  { value: 'PSYCHOLOGY_ANALYSIS', label: 'Psychology & Mindset Breakdown' },
  { value: 'TRADING_SESSIONS', label: 'Trading Sessions Breakdown' },
  { value: 'PROP_FIRM_EVALUATION', label: 'Prop Firm Evaluation Progress' },
];

const REPORT_CATEGORY_LABEL_MAP = Object.fromEntries(
  REPORT_CATEGORY_OPTIONS.map((o) => [o.value, o.label])
);

function formatLocalIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ReportsPage() {
  const { accounts, selectedAccountId } = useAccounts();

  const [reportType, setReportType] = useState(
    selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? 'INDIVIDUAL_ACCOUNT' : 'AGGREGATED'
  );
  const [accountScope, setAccountScope] = useState(selectedAccountId);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [pair, setPair] = useState('');
  const [tradingSession, setTradingSession] = useState('');
  const [outcome, setOutcome] = useState('');

  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setAccountScope(selectedAccountId);
    if (reportType === 'INDIVIDUAL_ACCOUNT' && selectedAccountId === AGGREGATED_ACCOUNT_MODE) {
      setReportType('AGGREGATED');
    } else if (reportType === 'AGGREGATED' && selectedAccountId !== AGGREGATED_ACCOUNT_MODE) {
      setReportType('INDIVIDUAL_ACCOUNT');
    }
  }, [selectedAccountId, reportType]);

  const buildFilterParams = useCallback(
    () => ({
      reportType,
      ...(accountScope && accountScope !== AGGREGATED_ACCOUNT_MODE
        ? { accountId: accountScope }
        : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(pair.trim() ? { pair: pair.trim().toUpperCase() } : {}),
      ...(tradingSession ? { tradingSession } : {}),
      ...(outcome ? { outcome } : {}),
    }),
    [reportType, accountScope, startDate, endDate, pair, tradingSession, outcome]
  );

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.reports.history();
      setHistory(res.data?.history || []);
    } catch {
      setHistory([]);
    }
  }, []);

  const loadPreview = useCallback(async () => {
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await api.reports.summary(buildFilterParams());
      setPreview(res.data?.report || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPreview(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    loadPreview();
    loadHistory();
  }, [loadPreview, loadHistory]);

  async function handleExport(format) {
    setError(null);
    setStatusMessage(null);
    setExportingFormat(format);
    try {
      const params = buildFilterParams();
      const result =
        format === 'CSV'
          ? await api.reports.downloadCsv(params)
          : await api.reports.downloadPdf(params);
      setStatusMessage(`Downloaded ${result.filename} (${format}).`);
      await loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="dash-cockpit">
      <header className="fx-module-banner is-analytics fx-grain no-print">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-analytics)' }}>
            Reports &amp; Exports
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Performance Statements &amp; Exports
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4 }}>
            Generate filtered CSV spreadsheets and formatted PDF performance statements across 8 report categories.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleExport('CSV')}
            disabled={Boolean(exportingFormat)}
          >
            <FileSpreadsheet size={14} />
            <span>{exportingFormat === 'CSV' ? 'Exporting CSV…' : 'Download CSV'}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleExport('PDF')}
            disabled={Boolean(exportingFormat)}
          >
            <FileText size={14} />
            <span>{exportingFormat === 'PDF' ? 'Generating PDF…' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={14} />
            <span>Print View</span>
          </button>
        </div>
      </header>

      {error && <div className="desk-alert error no-print">{error}</div>}
      {statusMessage && <div className="desk-alert no-print">{statusMessage}</div>}

      {/* Split Statement Studio: Left Sticky Builder + Right Paper Preview */}
      <div className="rep-studio-split">
        <aside className="panel panel-pad rep-builder no-print" aria-label="Report filter criteria">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ fontSize: '0.88rem' }}>Statement Criteria</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={loadPreview}>
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="form-stack">
            <div className="field">
              <label htmlFor="rep-category">Report Category</label>
              <select
                id="rep-category"
                className="select"
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
              >
                {REPORT_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="rep-account">Account Scope</label>
              <select
                id="rep-account"
                className="select"
                value={accountScope}
                onChange={(e) => setAccountScope(e.target.value)}
              >
                <option value={AGGREGATED_ACCOUNT_MODE}>All Aggregate-Eligible Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountName} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <span className="label-kicker" style={{ display: 'block', marginBottom: 4 }}>
                Quick Date Window
              </span>
              <div className="seg-control" role="group" aria-label="Quick date presets">
                {[
                  { id: '30D', label: '30D' },
                  { id: '90D', label: '90D' },
                  { id: 'YTD', label: 'YTD' },
                  { id: 'ALL', label: 'All' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`seg-btn ${
                      p.id === 'ALL' && !startDate && !endDate ? 'active' : ''
                    }`}
                    onClick={() => {
                      if (p.id === 'ALL') {
                        setStartDate('');
                        setEndDate('');
                        return;
                      }
                      const now = new Date();
                      const end = formatLocalIsoDate(now);
                      const start = new Date(now);
                      if (p.id === '30D') start.setDate(start.getDate() - 30);
                      else if (p.id === '90D') start.setDate(start.getDate() - 90);
                      else if (p.id === 'YTD') start.setMonth(0, 1);
                      setStartDate(formatLocalIsoDate(start));
                      setEndDate(end);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="rep-start">Date From</label>
                <input
                  id="rep-start"
                  type="date"
                  className="input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="rep-end">Date To</label>
                <input
                  id="rep-end"
                  type="date"
                  className="input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="rep-pair">Pair Filter</label>
              <SymbolPicker
                id="rep-pair"
                mode="single"
                value={pair}
                onChange={setPair}
                clearable
                placeholder="All Symbols / Pairs"
              />
            </div>

            <div className="field">
              <label htmlFor="rep-session">Trading Session</label>
              <select
                id="rep-session"
                className="select"
                value={tradingSession}
                onChange={(e) => setTradingSession(e.target.value)}
              >
                <option value="">All Sessions</option>
                <option value="ASIAN">Asian</option>
                <option value="LONDON">London</option>
                <option value="NEW_YORK">New York</option>
                <option value="OVERLAP">Overlap</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="rep-outcome">Outcome Filter</label>
              <select
                id="rep-outcome"
                className="select"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              >
                <option value="">All Outcomes</option>
                <option value="WIN">Win</option>
                <option value="LOSS">Loss</option>
                <option value="BREAK_EVEN">Break-Even</option>
                <option value="PENDING">Pending (Open)</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Live Document Preview Sheet */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          <section className="fx-zone-editorial report-printable" style={{ padding: 24 }} aria-label="Report preview">
            {loadingPreview ? (
              <div className="desk-empty">
                <div className="desk-empty-desc">Generating statement preview…</div>
              </div>
            ) : preview ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, paddingBottom: 16, borderBottom: '1px solid var(--border-hairline)' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <MeridianEmblem size={28} />
                    <div>
                      <span className="fx-eyebrow" style={{ color: 'var(--mod-analytics)' }}>
                        Forex Journal · Performance Statement
                      </span>
                      <h3 className="fx-editorial" style={{ fontSize: '1.45rem', marginTop: 4 }}>{preview.title}</h3>
                      {preview.subtitle && <p className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>{preview.subtitle}</p>}
                    </div>
                  </div>
                  <span className="tag tag-info">
                    {REPORT_CATEGORY_LABEL_MAP[preview.reportType] || preview.reportType}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>
                  {preview.criteriaLines?.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {preview.criteriaLines.map((line) => (
                        <span key={line} className="tag">{line}</span>
                      ))}
                    </div>
                  )}

                  {preview.summaryMetrics?.length > 0 && (
                    <div
                      className={`metric-strip ${
                        preview.summaryMetrics.length === 3 ? 'cols-3' : 'cols-4'
                      }`}
                    >
                      {preview.summaryMetrics.map((m) => (
                        <div key={m.label} className="metric-cell">
                          <span className="metric-label">{m.label}</span>
                          <strong className="metric-value" style={{ fontSize: '1.05rem' }}>
                            {m.value}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {preview.pdfHeaders?.length > 0 && (
                    <div className="ledger-wrap panel">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            {preview.pdfHeaders.map((head) => (
                              <th key={head}>{head}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {!preview.pdfRows || preview.pdfRows.length === 0 ? (
                            <tr>
                              <td colSpan={preview.pdfHeaders.length} className="muted">
                                No matching records for the selected criteria.
                              </td>
                            </tr>
                          ) : (
                            preview.pdfRows.map((row, idx) => (
                              <tr key={idx}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className={cIdx >= row.length - 2 ? 'mono-num' : ''}>
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="desk-empty">
                <div className="desk-empty-desc">Select criteria on the left to preview your statement.</div>
              </div>
            )}
          </section>

          {/* Export Audit Log */}
          <section className="panel no-print" aria-label="Recent export history">
            <div className="panel-head">
              <span className="panel-title">Recent Export History</span>
              <span className="tag">{history.length}</span>
            </div>
            {history.length === 0 ? (
              <div className="desk-empty">
                <div className="desk-empty-desc">No CSV or PDF reports exported yet.</div>
              </div>
            ) : (
              <div className="ledger-wrap">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Exported At</th>
                      <th>Category</th>
                      <th>Account Scope</th>
                      <th>Format</th>
                      <th>Filename</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td className="mono-num">{new Date(item.createdAt).toLocaleString()}</td>
                        <td>{REPORT_CATEGORY_LABEL_MAP[item.reportType] || item.reportType}</td>
                        <td>{item.accountName || 'All / Multi-Account'}</td>
                        <td>
                          <span className={`tag ${item.exportFormat === 'PDF' ? 'tag-info' : 'tag-profit'}`}>
                            {item.exportFormat}
                          </span>
                        </td>
                        <td className="mono-num">{item.filename || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
