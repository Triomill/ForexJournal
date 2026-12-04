import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, NotebookPen } from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import MonthlyTradingCalendar from '../components/MonthlyTradingCalendar.jsx';
import { SessionClockDiagram } from '../components/illustrations/DeskIllustrations.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

export default function CalendarPage() {
  const { selectedAccountId, selectedAccount } = useAccounts();

  const [monthDate, setMonthDate] = useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  });
  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadCalendar = useCallback(() => {
    setLoading(true);
    setError(null);

    api.calendar
      .get({
        year: monthDate.year,
        month: monthDate.month,
        ...(selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {}),
      })
      .then((res) => setCalendarData(res.data || null))
      .catch((err) => {
        setCalendarData(null);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [monthDate.year, monthDate.month, selectedAccountId]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  useEffect(() => {
    function handleTradeSaved() {
      loadCalendar();
    }
    window.addEventListener('forex-journal:trade-saved', handleTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleTradeSaved);
  }, [loadCalendar]);

  const monthStats = useMemo(() => {
    const days = calendarData?.days || [];
    const activeDays = days.filter((d) => Number(d.tradeCount || 0) > 0);
    const greenDays = activeDays.filter((d) => Number(d.netProfitLoss || 0) > 0).length;
    const redDays = activeDays.filter((d) => Number(d.netProfitLoss || 0) < 0).length;
    const noTradeDays = days.filter((d) => d.isNoTradeDay).length;
    let bestDay = null;
    let worstDay = null;
    for (const d of activeDays) {
      const val = Number(d.netProfitLoss || 0);
      if (!bestDay || val > Number(bestDay.netProfitLoss || 0)) bestDay = d;
      if (!worstDay || val < Number(worstDay.netProfitLoss || 0)) worstDay = d;
    }
    return {
      activeCount: activeDays.length,
      greenDays,
      redDays,
      noTradeDays,
      bestDay,
      worstDay,
    };
  }, [calendarData]);

  const currency = calendarData?.currency || selectedAccount?.currency || 'USD';

  return (
    <div className="dash-cockpit">
      <header className="fx-module-banner is-journal fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
            Consistency &amp; Liquidity Schedule
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Monthly Performance Calendar
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4 }}>
            Click any date cell to inspect executions or open that day&apos;s reflective journal sheet.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag tag-profit mono-num">{monthStats.greenDays} Green</span>
          <span className="tag tag-loss mono-num">{monthStats.redDays} Red</span>
          <span className="tag tag-caution mono-num">{monthStats.noTradeDays} Sit-Outs</span>
          <Link to="/daily-journal" className="btn btn-secondary btn-sm">
            <NotebookPen size={13} />
            <span>Open Notebook</span>
          </Link>
        </div>
      </header>

      <MonthlyTradingCalendar
        year={monthDate.year}
        month={monthDate.month}
        onChangeMonth={(nextYear, nextMonth) =>
          setMonthDate({ year: nextYear, month: nextMonth })
        }
        calendarData={calendarData}
        loading={loading}
        error={error}
        fallbackCurrency={currency}
        selectedAccountId={selectedAccountId}
      />

      <div className="cal-bottom-split">
        <section className="fx-surface-elevated" style={{ padding: '16px 20px' }} aria-label="FX market session windows">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                Market Liquidity Windows
              </span>
              <h3 style={{ fontSize: '0.92rem', marginTop: 2 }}>Global Session Overlap Reference (UTC)</h3>
            </div>
            <span className="muted" style={{ fontSize: '0.75rem' }}>
              Peak liquidity: 13:00–17:00 UTC London / NY overlap
            </span>
          </div>
          <SessionClockDiagram />
        </section>

        <aside className="fx-zone-editorial" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={15} style={{ color: 'var(--mod-journal)' }} />
            <strong style={{ fontSize: '0.9rem' }}>Month Cadence Summary</strong>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.82rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="muted">Active Trading Days</span>
              <strong className="mono-num">{monthStats.activeCount}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="muted">Green-Day Ratio</span>
              <strong className="mono-num">
                {monthStats.activeCount > 0
                  ? `${Math.round((monthStats.greenDays / monthStats.activeCount) * 100)}%`
                  : '—'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="muted">Best Session</span>
              <strong className="mono-num tone-pos">
                {monthStats.bestDay
                  ? `${monthStats.bestDay.date.slice(5)} (${formatCurrencyAmount(monthStats.bestDay.netProfitLoss, currency)})`
                  : '—'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="muted">Worst Session</span>
              <strong className="mono-num tone-neg">
                {monthStats.worstDay
                  ? `${monthStats.worstDay.date.slice(5)} (${formatCurrencyAmount(monthStats.worstDay.netProfitLoss, currency)})`
                  : '—'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--border-hairline)' }}>
              <span className="muted">Disciplined Sit-Outs</span>
              <strong className="mono-num">{monthStats.noTradeDays} day(s)</strong>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
