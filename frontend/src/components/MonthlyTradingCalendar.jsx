import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Camera } from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE } from '../context/AccountContext.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

const WEEKDAY_HEADERS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const BASE_YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030];
const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function buildMonthCalendarFromFallback({
  year,
  month,
  trades = [],
  journals = [],
  currency = 'USD',
}) {
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const tradesByDate = new Map();
  for (const t of trades) {
    if (t.status && t.status !== 'CLOSED') continue;
    const d = String(t.tradeDate || '').slice(0, 10);
    if (!d.startsWith(monthKey)) continue;
    if (!tradesByDate.has(d)) tradesByDate.set(d, []);
    tradesByDate.get(d).push(t);
  }

  const journalsByDate = new Map();
  for (const j of journals) {
    const d = String(j.journalDate || '').slice(0, 10);
    if (!d.startsWith(monthKey)) continue;
    if (!journalsByDate.has(d)) journalsByDate.set(d, []);
    journalsByDate.get(d).push(j);
  }

  const days = [];
  let monthlyNet = 0;
  let totalTrades = 0;

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const dateStr = `${monthKey}-${String(dayNum).padStart(2, '0')}`;
    const dateObj = new Date(`${dateStr}T00:00:00.000Z`);
    const dayTrades = tradesByDate.get(dateStr) || [];
    const dayJournals = journalsByDate.get(dateStr) || [];

    let dayNet = 0;
    let dayR = 0;
    let wins = 0;
    let losses = 0;
    let breakEvens = 0;

    for (const t of dayTrades) {
      const val = Number(t.netResult || 0);
      dayNet += Number.isFinite(val) ? val : 0;
      const rVal = Number(t.rMultiple || 0);
      dayR += Number.isFinite(rVal) ? rVal : 0;
      if (val > 0) wins += 1;
      else if (val < 0) losses += 1;
      else breakEvens += 1;
    }

    const hasJournal = dayJournals.length > 0;
    const isNoTradeDay = dayTrades.length === 0 && dayJournals.some((j) => j.isNoTradeDay);
    const dayStatus =
      dayTrades.length > 0
        ? dayNet > 0
          ? 'PROFIT'
          : dayNet < 0
            ? 'LOSS'
            : 'BREAK_EVEN'
        : isNoTradeDay || hasJournal
          ? 'NO_TRADE_JOURNALED'
          : 'NO_ACTIVITY';

    monthlyNet += dayNet;
    totalTrades += dayTrades.length;

    days.push({
      date: dateStr,
      dayOfWeek: DAY_SHORT_NAMES[dateObj.getUTCDay()],
      netProfitLoss: dayTrades.length > 0 ? dayNet.toFixed(2) : null,
      totalR: dayTrades.length > 0 ? dayR.toFixed(2) : null,
      tradeCount: dayTrades.length,
      wins,
      losses,
      breakEvens,
      hasJournal,
      hasJournalEntry: hasJournal,
      isNoTradeDay,
      dayStatus,
    });
  }

  return {
    month: monthKey,
    currency,
    days,
    monthlySummary: {
      netProfitLoss: monthlyNet.toFixed(2),
      totalTrades,
    },
  };
}

export function formatCalendarSignedCurrency(amount, currency = 'USD') {
  const num = Number(amount || 0);
  if (!Number.isFinite(num) || num === 0) {
    return formatCurrencyAmount(0, currency);
  }
  const absFormatted = formatCurrencyAmount(Math.abs(num), currency);
  return num < 0 ? `-${absFormatted}` : `+${absFormatted}`;
}

export function formatCalendarDayR(totalR) {
  if (totalR === null || totalR === undefined || totalR === '') {
    return '+0.0R';
  }
  const num = Number(totalR);
  if (!Number.isFinite(num)) return '+0.0R';
  if (num < 0) return `-${Math.abs(num).toFixed(1)}R`;
  return `+${num.toFixed(1)}R`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function downloadCalendarSnapshot({
  monthKey,
  monthTitle,
  currency,
  monthPnl,
  monthTrades,
  weeks,
  show,
  todayIso,
}) {
  const cols = 7;
  const colWidth = 148;
  const weekColWidth = 132;
  const gap = 10;
  const padX = 28;
  const padY = 28;
  const headerHeight = 84;
  const weekdayRowHeight = 28;
  const cellHeight = 104;

  const gridWidth = cols * colWidth + weekColWidth + cols * gap;
  const canvasWidth = gridWidth + padX * 2;
  const canvasHeight =
    padY * 2 + headerHeight + weekdayRowHeight + weeks.length * cellHeight + (weeks.length - 1) * gap;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth * scale;
  canvas.height = canvasHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  const isDarkTheme =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark';

  const pal = isDarkTheme
    ? {
        bgTop: '#0d1526',
        bgBot: '#090f1f',
        ink: '#f8fafc',
        muted: '#94a3b8',
        subdued: '#64748b',
        weekHead: '#a78bfa',
        winBg: 'rgba(16, 185, 129, 0.2)',
        winBorder: 'rgba(16, 185, 129, 0.65)',
        winText: '#34d399',
        lossBg: 'rgba(239, 68, 68, 0.2)',
        lossBorder: 'rgba(239, 68, 68, 0.65)',
        lossText: '#f87171',
        noTradeBg: 'rgba(56, 189, 248, 0.08)',
        noTradeBorder: 'rgba(56, 189, 248, 0.3)',
        noTradeText: '#7dd3fc',
        emptyBg: 'rgba(15, 20, 32, 0.6)',
        emptyBorder: 'rgba(148, 163, 184, 0.08)',
        todayBorder: '#8b5cf6',
        todayText: '#c4b5fd',
        weekBg: 'rgba(15, 23, 42, 0.78)',
        weekBorder: 'rgba(139, 92, 246, 0.28)',
      }
    : {
        bgTop: '#FAF8F3',
        bgBot: '#F2EDE2',
        ink: '#121722',
        muted: '#464E5F',
        subdued: '#6C7487',
        weekHead: '#6D4AFF',
        winBg: 'rgba(13, 138, 95, 0.11)',
        winBorder: 'rgba(13, 138, 95, 0.42)',
        winText: '#0A6B4A',
        lossBg: 'rgba(209, 52, 75, 0.10)',
        lossBorder: 'rgba(209, 52, 75, 0.42)',
        lossText: '#B42338',
        noTradeBg: 'rgba(14, 116, 144, 0.09)',
        noTradeBorder: 'rgba(14, 116, 144, 0.32)',
        noTradeText: '#0E7490',
        emptyBg: '#FFFFFF',
        emptyBorder: 'rgba(18, 23, 34, 0.10)',
        todayBorder: '#2458D3',
        todayText: '#2458D3',
        weekBg: '#FFFFFF',
        weekBorder: 'rgba(109, 74, 255, 0.28)',
      };

  // Theme-adaptive card background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
  bgGrad.addColorStop(0, pal.bgTop);
  bgGrad.addColorStop(1, pal.bgBot);
  ctx.fillStyle = bgGrad;
  drawRoundedRect(ctx, 0, 0, canvasWidth, canvasHeight, 16);
  ctx.fill();

  // Header left: Month Year
  ctx.fillStyle = pal.ink;
  ctx.font = '700 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(monthTitle, padX, padY + 26);

  ctx.fillStyle = pal.muted;
  ctx.font = '500 12px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('Forex Journal · Trading Calendar', padX, padY + 50);

  // Header right: MONTH P&L and TRADES
  const rightEdge = canvasWidth - padX;
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.muted;
  ctx.font = '700 10px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('TRADES', rightEdge, padY + 14);
  ctx.fillStyle = pal.ink;
  ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(String(monthTrades), rightEdge, padY + 38);

  const pnlX = rightEdge - 95;
  ctx.fillStyle = pal.muted;
  ctx.font = '700 10px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText('MONTH P&L', pnlX, padY + 14);
  const mNetNum = Number(monthPnl || 0);
  ctx.fillStyle = mNetNum > 0 ? pal.winText : mNetNum < 0 ? pal.lossText : pal.muted;
  ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText(formatCalendarSignedCurrency(mNetNum, currency), pnlX, padY + 38);
  ctx.textAlign = 'left';

  // Weekday headers + WEEK
  const headerY = padY + headerHeight;
  WEEKDAY_HEADERS.forEach((label, idx) => {
    const x = padX + idx * (colWidth + gap) + colWidth / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.subdued;
    ctx.font = '700 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(label, x, headerY + 14);
  });
  const weekHdrX = padX + cols * (colWidth + gap) + weekColWidth / 2;
  ctx.fillStyle = pal.weekHead;
  ctx.fillText('WEEK', weekHdrX, headerY + 14);
  ctx.textAlign = 'left';

  // Rows
  weeks.forEach((week, rowIdx) => {
    const rowY = headerY + weekdayRowHeight + rowIdx * (cellHeight + gap);

    week.days.forEach((day, colIdx) => {
      const cellX = padX + colIdx * (colWidth + gap);
      if (!day) {
        return;
      }

      const dayNet = Number(day.netProfitLoss || 0);
      const isWin = day.tradeCount > 0 && dayNet > 0;
      const isLoss = day.tradeCount > 0 && dayNet < 0;
      const isNoTrade = day.tradeCount === 0 && day.isNoTradeDay && show.noTrade;
      const isToday = day.date === todayIso;

      if (isWin) {
        ctx.fillStyle = pal.winBg;
        ctx.strokeStyle = pal.winBorder;
      } else if (isLoss) {
        ctx.fillStyle = pal.lossBg;
        ctx.strokeStyle = pal.lossBorder;
      } else if (isNoTrade) {
        ctx.fillStyle = pal.noTradeBg;
        ctx.strokeStyle = pal.noTradeBorder;
      } else {
        ctx.fillStyle = pal.emptyBg;
        ctx.strokeStyle = pal.emptyBorder;
      }

      ctx.lineWidth = isToday ? 1.5 : 1;
      if (isToday) {
        ctx.strokeStyle = pal.todayBorder;
      }
      drawRoundedRect(ctx, cellX, rowY, colWidth, cellHeight, 10);
      ctx.fill();
      ctx.stroke();

      // Day number
      ctx.fillStyle = isToday ? pal.todayText : pal.muted;
      ctx.font = '600 11px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillText(String(Number(day.date.slice(8, 10))), cellX + 10, rowY + 20);

      if (day.tradeCount > 0) {
        if (show.pnl) {
          ctx.fillStyle = isWin ? pal.winText : isLoss ? pal.lossText : pal.ink;
          ctx.font = '700 13px Inter, system-ui, -apple-system, sans-serif';
          ctx.fillText(formatCalendarSignedCurrency(dayNet, currency), cellX + 10, rowY + 64);
        }
        if (show.wl || show.rr) {
          let subX = cellX + 10;
          const subY = rowY + 82;
          ctx.font = '600 10px Inter, system-ui, -apple-system, sans-serif';
          if (show.wl) {
            const wStr = `${day.wins}W`;
            const slashStr = '/';
            const lStr = `${day.losses}L`;
            ctx.fillStyle = pal.winText;
            ctx.fillText(wStr, subX, subY);
            subX += ctx.measureText(wStr).width;
            ctx.fillStyle = pal.subdued;
            ctx.fillText(slashStr, subX, subY);
            subX += ctx.measureText(slashStr).width;
            ctx.fillStyle = pal.lossText;
            ctx.fillText(lStr, subX, subY);
            subX += ctx.measureText(lStr).width + 6;
          }
          if (show.rr) {
            const rNum = Number(day.totalR || 0);
            ctx.fillStyle = rNum > 0 ? pal.winText : rNum < 0 ? pal.lossText : pal.muted;
            ctx.fillText(formatCalendarDayR(day.totalR), subX, subY);
          }
        }
      } else if (isNoTrade) {
        ctx.fillStyle = pal.noTradeText;
        ctx.font = '600 10px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillText('No-trade', cellX + 10, rowY + 80);
      }
    });

    // 8th column: WEEK summary card
    const weekX = padX + cols * (colWidth + gap);
    ctx.fillStyle = pal.weekBg;
    ctx.strokeStyle = pal.weekBorder;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, weekX, rowY, weekColWidth, cellHeight, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    const wCenter = weekX + weekColWidth / 2;
    ctx.fillStyle = week.net > 0 ? pal.winText : week.net < 0 ? pal.lossText : pal.muted;
    ctx.font = '700 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(formatCalendarSignedCurrency(week.net, currency), wCenter, rowY + 50);

    ctx.fillStyle = pal.muted;
    ctx.font = '500 11px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(`${week.tradeCount} trades`, wCenter, rowY + 70);
    ctx.textAlign = 'left';
  });

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trading-calendar-${monthKey}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

export default function MonthlyTradingCalendar({
  year,
  month,
  onChangeMonth,
  calendarData,
  loading = false,
  error = null,
  fallbackCurrency = 'USD',
  selectedAccountId = AGGREGATED_ACCOUNT_MODE,
  scopedAccountIds = null,
  fallbackTrades = [],
}) {
  const [show, setShow] = useState({
    pnl: true,
    wl: true,
    rr: true,
    noTrade: true,
  });

  const [fallbackFeed, setFallbackFeed] = useState({ trades: [], journals: [] });
  const [selectedDay, setSelectedDay] = useState(null);
  const [dayTrades, setDayTrades] = useState([]);
  const [dayJournals, setDayJournals] = useState([]);
  const [dayModalLoading, setDayModalLoading] = useState(false);

  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const lastDayNum = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-${String(lastDayNum).padStart(2, '0')}`;

  useEffect(() => {
    setSelectedDay(null);
    setDayTrades([]);
    setDayJournals([]);
  }, [year, month, selectedAccountId, scopedAccountIds]);

  // If /api/calendar fails or returns null, seamlessly load closed trades & journals as fallback
  useEffect(() => {
    if (calendarData || loading) return undefined;
    let active = true;

    const scopeFilter =
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {};

    Promise.all([
      api.trades
        .list({
          ...scopeFilter,
          status: 'CLOSED',
          startDate: monthStart,
          endDate: monthEnd,
          limit: 100,
        })
        .catch(() => null),
      api.journals
        .list({
          ...scopeFilter,
          startDate: monthStart,
          endDate: monthEnd,
          limit: 100,
        })
        .catch(() => null),
    ]).then(([tRes, jRes]) => {
      if (!active) return;
      const rawTrades = tRes?.data?.trades || [];
      const rawJournals = jRes?.data?.journals || [];
      const scopedSet = scopedAccountIds ? new Set(scopedAccountIds) : null;
      setFallbackFeed({
        trades: scopedSet ? rawTrades.filter((t) => scopedSet.has(t.accountId)) : rawTrades,
        journals: scopedSet ? rawJournals.filter((j) => scopedSet.has(j.accountId)) : rawJournals,
      });
    });

    return () => {
      active = false;
    };
  }, [calendarData, loading, monthStart, monthEnd, selectedAccountId, scopedAccountIds]);

  const effectiveCalendarData = useMemo(() => {
    if (calendarData?.month === monthKey && calendarData?.days && calendarData.days.length > 0) {
      return calendarData;
    }
    const mergedTrades =
      fallbackFeed.trades.length > 0 ? fallbackFeed.trades : fallbackTrades || [];
    return buildMonthCalendarFromFallback({
      year,
      month,
      trades: mergedTrades,
      journals: fallbackFeed.journals,
      currency: fallbackCurrency,
    });
  }, [calendarData, monthKey, fallbackFeed, fallbackTrades, year, month, fallbackCurrency]);

  const currency = effectiveCalendarData?.currency || fallbackCurrency;
  const monthTitle = `${MONTH_NAMES[month - 1] || ''} ${year}`;
  const todayIso = new Date().toISOString().slice(0, 10);

  const yearOptions = useMemo(() => {
    if (BASE_YEARS.includes(year)) return BASE_YEARS;
    return [...BASE_YEARS, year].sort((a, b) => a - b);
  }, [year]);

  // Build Sunday-to-Saturday week rows directly from calendar days so every WEEK column matches its row
  const weeks = useMemo(() => {
    const days = effectiveCalendarData?.days || [];
    if (days.length === 0) return [];

    const firstDayUtc = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
    const leadingEmpty = firstDayUtc;
    const totalCells = leadingEmpty + days.length;
    const trailingEmpty = (7 - (totalCells % 7)) % 7;

    const padded = [
      ...Array(leadingEmpty).fill(null),
      ...days,
      ...Array(trailingEmpty).fill(null),
    ];

    const grouped = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      const net = slice.reduce(
        (sum, d) => sum + (d && d.tradeCount > 0 ? Number(d.netProfitLoss || 0) : 0),
        0
      );
      const tradeCount = slice.reduce(
        (sum, d) => sum + (d ? Number(d.tradeCount || 0) : 0),
        0
      );
      grouped.push({
        weekIndex: grouped.length + 1,
        days: slice,
        net,
        tradeCount,
      });
    }
    return grouped;
  }, [effectiveCalendarData, year, month]);

  const monthlyNet = Number(effectiveCalendarData?.monthlySummary?.netProfitLoss || 0);
  const monthlyTrades = Number(effectiveCalendarData?.monthlySummary?.totalTrades || 0);

  function shiftMonth(delta) {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    onChangeMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
  }

  function toggleMetric(key) {
    setShow((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleSelectDay(day) {
    if (!day) return;
    setSelectedDay(day);
    setDayModalLoading(true);

    const scopeFilter =
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {};

    Promise.all([
      api.trades
        .list({
          ...scopeFilter,
          startDate: day.date,
          endDate: day.date,
          limit: 100,
        })
        .catch(() => null),
      api.journals
        .list({
          ...scopeFilter,
          startDate: day.date,
          endDate: day.date,
          limit: 20,
        })
        .catch(() => null),
    ])
      .then(([tradesRes, journalsRes]) => {
        const rawTrades = tradesRes?.data?.trades || [];
        const rawJournals = journalsRes?.data?.journals || [];
        const scopedSet = scopedAccountIds ? new Set(scopedAccountIds) : null;
        setDayTrades(scopedSet ? rawTrades.filter((t) => scopedSet.has(t.accountId)) : rawTrades);
        setDayJournals(
          scopedSet ? rawJournals.filter((j) => scopedSet.has(j.accountId)) : rawJournals
        );
      })
      .finally(() => setDayModalLoading(false));
  }

  return (
    <section className="mcal-card" aria-label="Monthly Trading Calendar">
      {/* 1. Calendar Card Header */}
      <div className="mcal-header">
        <div className="mcal-header-left">
          <div className="mcal-title-row">
            <button
              type="button"
              className="mcal-chevron-btn"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              title="Previous month"
            >
              ‹
            </button>
            <h2 className="mcal-heading">{monthTitle}</h2>
            <button
              type="button"
              className="mcal-chevron-btn"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              title="Next month"
            >
              ›
            </button>
          </div>

          <div className="mcal-selectors">
            <select
              className="mcal-select"
              aria-label="Select month"
              value={month}
              onChange={(e) => onChangeMonth(year, Number(e.target.value))}
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>

            <select
              className="mcal-select"
              aria-label="Select year"
              value={year}
              onChange={(e) => onChangeMonth(Number(e.target.value), month)}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mcal-header-right">
          <div className="mcal-kpi">
            <span className="mcal-kpi-label">MONTH P&amp;L</span>
            <strong
              className={`mcal-kpi-value mono-num ${
                monthlyNet > 0 ? 'pos' : monthlyNet < 0 ? 'neg' : ''
              }`}
            >
              {formatCalendarSignedCurrency(monthlyNet, currency)}
            </strong>
          </div>

          <div className="mcal-kpi">
            <span className="mcal-kpi-label">TRADES</span>
            <strong className="mcal-kpi-value mono-num">{monthlyTrades}</strong>
          </div>

          <button
            type="button"
            className="mcal-save-btn"
            disabled={weeks.length === 0}
            onClick={() =>
              downloadCalendarSnapshot({
                monthKey,
                monthTitle,
                currency,
                monthPnl: monthlyNet,
                monthTrades: monthlyTrades,
                weeks,
                show,
                todayIso,
              })
            }
          >
            <span className="inline-flex-icon">
              <Camera size={14} aria-hidden="true" />
              <span>Save image</span>
            </span>
          </button>
        </div>
      </div>

      {/* 2. "SHOW:" Metric Visibility Toggle Pills (Strictly 4 Pills Only) */}
      <div className="mcal-show-bar" role="group" aria-label="Show calendar metrics">
        <span className="mcal-show-label">SHOW:</span>
        <button
          type="button"
          className={`mcal-show-pill ${show.pnl ? 'active' : ''}`}
          aria-pressed={show.pnl}
          onClick={() => toggleMetric('pnl')}
        >
          P&amp;L
        </button>
        <button
          type="button"
          className={`mcal-show-pill ${show.wl ? 'active' : ''}`}
          aria-pressed={show.wl}
          onClick={() => toggleMetric('wl')}
        >
          W/L
        </button>
        <button
          type="button"
          className={`mcal-show-pill ${show.rr ? 'active' : ''}`}
          aria-pressed={show.rr}
          onClick={() => toggleMetric('rr')}
        >
          RR
        </button>
        <button
          type="button"
          className={`mcal-show-pill ${show.noTrade ? 'active' : ''}`}
          aria-pressed={show.noTrade}
          onClick={() => toggleMetric('noTrade')}
        >
          No-trade
        </button>
      </div>

      {/* 3. Compact 8-Column Month Grid (SUN..SAT + WEEK) */}
      {error && (
        <div className="mcal-warn-strip" role="status">
          Calendar API notice: {error} — showing fallback month view.
        </div>
      )}

      <div className="mcal-scroll-wrap">
        <div className="mcal-grid-8">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd} className="mcal-col-hdr">
              {wd}
            </div>
          ))}
          <div className="mcal-col-hdr week">WEEK</div>

          {weeks.map((week) => (
            <div key={`week-${week.weekIndex}`} className="mcal-row-contents">
              {week.days.map((day, idx) => {
                if (!day) {
                  return (
                    <div
                      key={`empty-${week.weekIndex}-${idx}`}
                      className="mcal-day-cell out-of-month"
                      aria-hidden="true"
                    />
                  );
                }

                const netNum = Number(day.netProfitLoss || 0);
                const isWin = day.tradeCount > 0 && netNum > 0;
                const isLoss = day.tradeCount > 0 && netNum < 0;
                const isBE = day.tradeCount > 0 && netNum === 0;
                const isToday = day.date === todayIso;
                const showNoTradeBadge = day.isNoTradeDay && show.noTrade;

                const toneClass = isWin
                  ? 'win'
                  : isLoss
                    ? 'loss'
                    : isBE
                      ? 'be'
                      : showNoTradeBadge
                        ? 'no-trade'
                        : '';

                return (
                  <button
                    type="button"
                    key={day.date}
                    className={`mcal-day-cell ${toneClass} ${isToday ? 'today' : ''}`}
                    onClick={() => handleSelectDay(day)}
                  >
                    <div className="mcal-day-top">
                      <span className="mcal-day-num">{Number(day.date.slice(8, 10))}</span>
                    </div>

                    {day.tradeCount > 0 ? (
                      <div className="mcal-day-metrics">
                        {show.pnl && (
                          <div
                            className={`mcal-day-pnl mono-num ${
                              isWin ? 'pos' : isLoss ? 'neg' : ''
                            }`}
                          >
                            {formatCalendarSignedCurrency(netNum, currency)}
                          </div>
                        )}

                        {(show.wl || show.rr) && (
                          <div className="mcal-day-subrow mono-num">
                            {show.wl && (
                              <span className="mcal-day-wl">
                                <span className="w">{day.wins}W</span>
                                <span className="sep">/</span>
                                <span className="l">{day.losses}L</span>
                              </span>
                            )}
                            {show.rr && (
                              <span
                                className={`mcal-day-rr ${
                                  Number(day.totalR || 0) > 0
                                    ? 'pos'
                                    : Number(day.totalR || 0) < 0
                                      ? 'neg'
                                      : ''
                                }`}
                              >
                                {formatCalendarDayR(day.totalR)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : showNoTradeBadge ? (
                      <div className="mcal-notrade-pill">
                        <span className="inline-flex-icon">
                          <Ban size={11} aria-hidden="true" />
                          <span>No-trade</span>
                        </span>
                      </div>
                    ) : null}
                  </button>
                );
              })}

              <div className="mcal-week-cell">
                <div
                  className={`mcal-week-pnl mono-num ${
                    week.net > 0 ? 'pos' : week.net < 0 ? 'neg' : ''
                  }`}
                >
                  {formatCalendarSignedCurrency(week.net, currency)}
                </div>
                <div className="mcal-week-trades">{week.tradeCount} trades</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Day Detail Slide-Over Drawer */}
      {selectedDay && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Day Summary ${selectedDay.date}`}
          onClick={() => setSelectedDay(null)}
        >
          <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <header className="drawer-head">
              <div>
                <h2 style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                  {selectedDay.date} ({selectedDay.dayOfWeek})
                </h2>
                <p className="muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                  {selectedDay.isNoTradeDay
                    ? 'Disciplined No-Trade Day logged'
                    : `${selectedDay.tradeCount} closed trade${selectedDay.tradeCount === 1 ? '' : 's'}`}
                </p>
              </div>
              <button
                type="button"
                className="desk-icon-btn"
                onClick={() => setSelectedDay(null)}
                aria-label="Close day details"
              >
                ×
              </button>
            </header>

            <div className="drawer-body">
              <div className="metric-strip cols-3">
                <div className="metric-cell">
                  <span className="metric-label">Net P&amp;L</span>
                  <strong
                    className={`metric-value ${
                      Number(selectedDay.netProfitLoss || 0) > 0
                        ? 'tone-pos'
                        : Number(selectedDay.netProfitLoss || 0) < 0
                          ? 'tone-neg'
                          : ''
                    }`}
                    style={{ fontSize: '1.05rem' }}
                  >
                    {selectedDay.netProfitLoss !== null
                      ? formatCalendarSignedCurrency(selectedDay.netProfitLoss, currency)
                      : '—'}
                  </strong>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Total R</span>
                  <strong className="metric-value" style={{ fontSize: '1.05rem' }}>
                    {selectedDay.tradeCount > 0 ? formatCalendarDayR(selectedDay.totalR) : '—'}
                  </strong>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">W / L</span>
                  <strong className="metric-value" style={{ fontSize: '1.05rem' }}>
                    {selectedDay.wins}W / {selectedDay.losses}L
                  </strong>
                </div>
              </div>

              {dayModalLoading ? (
                <p className="muted" style={{ fontSize: '0.8rem' }}>
                  Loading day activity...
                </p>
              ) : (
                <>
                  {dayTrades.length > 0 ? (
                    <div className="panel">
                      <div className="panel-head">
                        <span className="panel-title">Day Executions</span>
                        <span className="tag">{dayTrades.length}</span>
                      </div>
                      <div className="ledger-wrap">
                        <table className="ledger-table">
                          <thead>
                            <tr>
                              <th>Pair</th>
                              <th>Side</th>
                              <th className="num">RR</th>
                              <th>Outcome</th>
                              <th className="num">Net P&amp;L</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dayTrades.map((t) => (
                              <tr key={t.id}>
                                <td>
                                  <strong>{t.pair}</strong>
                                </td>
                                <td>{t.position}</td>
                                <td className="num mono-num">
                                  {t.rMultiple !== null && t.rMultiple !== undefined
                                    ? formatCalendarDayR(t.rMultiple)
                                    : '—'}
                                </td>
                                <td>
                                  <span
                                    className={`tag ${
                                      t.outcome === 'WIN'
                                        ? 'tag-profit'
                                        : t.outcome === 'LOSS'
                                          ? 'tag-loss'
                                          : ''
                                    }`}
                                  >
                                    {t.outcome}
                                  </span>
                                </td>
                                <td
                                  className={`num mono-num ${
                                    Number(t.netResult || 0) > 0
                                      ? 'tone-pos'
                                      : Number(t.netResult || 0) < 0
                                        ? 'tone-neg'
                                        : ''
                                  }`}
                                >
                                  {t.netResult !== null && t.netResult !== undefined
                                    ? formatCalendarSignedCurrency(t.netResult, t.currency || currency)
                                    : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="desk-alert">
                      No trades logged on this date.
                    </div>
                  )}

                  {dayJournals.length > 0 && (
                    <div className="panel panel-pad">
                      <div className="label-kicker" style={{ marginBottom: 8 }}>
                        Daily Journal Notes
                      </div>
                      {dayJournals.map((j) => (
                        <div key={j.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                          {j.isNoTradeDay && (
                            <span className="tag tag-caution" style={{ alignSelf: 'flex-start' }}>
                              <Ban size={11} aria-hidden="true" />
                              <span>No-trade day</span>
                            </span>
                          )}
                          {j.marketOverview && <p>{j.marketOverview}</p>}
                          {j.dailyPlan && <p className="muted">Plan: {j.dailyPlan}</p>}
                          {j.notes && <p className="muted">{j.notes}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <footer className="drawer-foot">
              <Link
                to={`/daily-journal?date=${selectedDay.date}`}
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedDay(null)}
              >
                {selectedDay.hasJournalEntry ? 'Open Daily Journal →' : 'Log Day in Journal →'}
              </Link>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setSelectedDay(null)}
              >
                Done
              </button>
            </footer>
          </aside>
        </div>
      )}
    </section>
  );
}
