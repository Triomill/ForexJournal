import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart2,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FlaskConical,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  Play,
  ShieldCheck,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { DEFAULT_PROP_FIRM_PRESETS, formatShortBalance } from '../utils/propFirmPresets.js';
import InteractiveEquityCurve from '../components/InteractiveEquityCurve.jsx';
import {
  DrawdownAreaRechart,
  TraderEdgeRadarRechart,
} from '../components/analytics/AnalyticsChartsSuite.jsx';
import {
  MeridianEmblem,
  SessionClockDiagram,
} from '../components/illustrations/DeskIllustrations.jsx';

const MEGA_MENUS = {
  product: [
    {
      label: 'Trading Dashboard',
      desc: 'Track account equity, win rate, profit factor, and daily limits in one view',
      href: '#hero-desk',
      Icon: LayoutDashboard,
    },
    {
      label: 'Trade History & Review',
      desc: 'Log trades quickly, copy across accounts, and inspect execution details',
      href: '#features',
      Icon: BookOpen,
    },
    {
      label: 'Daily Journal & Calendar',
      desc: 'Record pre-market notes, reflections, and disciplined no-trade days',
      href: '#journal-story',
      Icon: CalendarDays,
    },
    {
      label: 'Backtesting Workspace',
      desc: 'Test strategies separately without affecting your live account balances',
      href: '#overview',
      Icon: FlaskConical,
    },
    {
      label: 'CSV & PDF Reports',
      desc: 'Export filtered trade logs and structured performance reports anytime',
      href: '#overview',
      Icon: FileSpreadsheet,
    },
  ],
  features: [
    {
      label: 'Prop Firm Tracking',
      desc: 'Track evaluation targets, funded phases, drawdown limits, and payouts',
      href: '#prop-firms',
      Icon: Briefcase,
    },
    {
      label: 'Personal Capital Tracking',
      desc: 'Separate deposits and withdrawals from true trading performance',
      href: '#journal-story',
      Icon: Landmark,
    },
    {
      label: 'Multi-Account Management',
      desc: 'Keep live, demo, and prop accounts organized in their native currencies',
      href: '#features',
      Icon: Wallet,
    },
    {
      label: 'Strategy Playbooks',
      desc: 'Document entry and exit rules and track how each setup performs',
      href: '#analytics',
      Icon: Target,
    },
  ],
  analytics: [
    {
      label: 'Performance Analytics',
      desc: 'Inspect cumulative equity and drawdown in currency or R-multiples',
      href: '#analytics',
      Icon: BarChart2,
    },
    {
      label: 'Trader Edge Score',
      desc: 'Compare win rate, profit factor, expectancy, and plan adherence',
      href: '#analytics',
      Icon: Activity,
    },
    {
      label: 'Trading Psychology',
      desc: 'Measure how emotions, confidence, and rule breaks affect your results',
      href: '#analytics',
      Icon: NotebookPen,
    },
  ],
};

const HERO_SCOPES = {
  ALL: {
    label: 'All Active Books (2)',
    startingBalance: 110000,
    netPnl: '+$8,325.00',
    netTone: 'tone-pos',
    winRate: '64.3%',
    wl: '9W / 5L',
    pf: '2.41',
    expectancy: '+$594.64',
    expectancySub: '+1.12R / trade',
    tiltScore: '86 / 100',
    points: [
      { index: 0, label: 'Start', tradeDate: '2026-11-01', equity: 110000, cumulativePnl: 0, cumulativeR: 0 },
      { index: 1, label: 'Nov 04', tradeDate: '2026-11-04', symbol: 'EUR/USD', position: 'BUY', pnl: 1450, rMultiple: 1.45, equity: 111450, cumulativePnl: 1450, cumulativeR: 1.45 },
      { index: 2, label: 'Nov 08', tradeDate: '2026-11-08', symbol: 'XAU/USD', position: 'SELL', pnl: -625, rMultiple: -0.63, equity: 110825, cumulativePnl: 825, cumulativeR: 0.82 },
      { index: 3, label: 'Nov 12', tradeDate: '2026-11-12', symbol: 'GBP/JPY', position: 'BUY', pnl: 2150, rMultiple: 2.15, equity: 112975, cumulativePnl: 2975, cumulativeR: 2.97 },
      { index: 4, label: 'Nov 17', tradeDate: '2026-11-17', symbol: 'NAS100', position: 'BUY', pnl: 1850, rMultiple: 1.85, equity: 114825, cumulativePnl: 4825, cumulativeR: 4.82 },
      { index: 5, label: 'Nov 22', tradeDate: '2026-11-22', symbol: 'EUR/USD', position: 'SELL', pnl: -480, rMultiple: -0.48, equity: 114345, cumulativePnl: 4345, cumulativeR: 4.34 },
      { index: 6, label: 'Nov 28', tradeDate: '2026-11-28', symbol: 'XAU/USD', position: 'BUY', pnl: 3980, rMultiple: 3.98, equity: 118325, cumulativePnl: 8325, cumulativeR: 8.32 },
    ],
    guardrails: [
      { label: 'FTMO $100k Phase 1', pct: 68.5, value: '+$6,850 / $10k target', cls: '' },
      { label: 'Personal Live $10k', pct: 74, value: '+$1,475 (+14.8% TWR)', cls: 'accent' },
    ],
  },
  PROP: {
    label: 'FTMO $100k Challenge',
    startingBalance: 100000,
    netPnl: '+$6,850.00',
    netTone: 'tone-pos',
    winRate: '66.7%',
    wl: '6W / 3L',
    pf: '2.68',
    expectancy: '+$761.11',
    expectancySub: '+1.31R / trade',
    tiltScore: '91 / 100',
    points: [
      { index: 0, label: 'Start', tradeDate: '2026-11-01', equity: 100000, cumulativePnl: 0, cumulativeR: 0 },
      { index: 1, label: 'Nov 05', tradeDate: '2026-11-05', symbol: 'EUR/USD', position: 'BUY', pnl: 1800, rMultiple: 1.8, equity: 101800, cumulativePnl: 1800, cumulativeR: 1.8 },
      { index: 2, label: 'Nov 10', tradeDate: '2026-11-10', symbol: 'GBP/USD', position: 'SELL', pnl: -550, rMultiple: -0.55, equity: 101250, cumulativePnl: 1250, cumulativeR: 1.25 },
      { index: 3, label: 'Nov 16', tradeDate: '2026-11-16', symbol: 'XAU/USD', position: 'BUY', pnl: 2400, rMultiple: 2.4, equity: 103650, cumulativePnl: 3650, cumulativeR: 3.65 },
      { index: 4, label: 'Nov 23', tradeDate: '2026-11-23', symbol: 'NAS100', position: 'BUY', pnl: 1450, rMultiple: 1.45, equity: 105100, cumulativePnl: 5100, cumulativeR: 5.1 },
      { index: 5, label: 'Nov 28', tradeDate: '2026-11-28', symbol: 'EUR/USD', position: 'BUY', pnl: 1750, rMultiple: 1.75, equity: 106850, cumulativePnl: 6850, cumulativeR: 6.85 },
    ],
    guardrails: [
      { label: 'Phase 1 Target ($10,000)', pct: 68.5, value: '68.5% · $3,150 left', cls: '' },
      { label: 'Daily DD Room ($5,000)', pct: 100, value: '$5,000 safe today', cls: '' },
    ],
  },
  LIVE: {
    label: 'Personal Live ($10k)',
    startingBalance: 10000,
    netPnl: '+$1,475.00',
    netTone: 'tone-pos',
    winRate: '60.0%',
    wl: '3W / 2L',
    pf: '1.98',
    expectancy: '+$295.00',
    expectancySub: '+0.82R / trade',
    tiltScore: '81 / 100',
    points: [
      { index: 0, label: 'Start', tradeDate: '2026-11-01', equity: 10000, cumulativePnl: 0, cumulativeR: 0 },
      { index: 1, label: 'Nov 06', tradeDate: '2026-11-06', symbol: 'GBP/JPY', position: 'BUY', pnl: 420, rMultiple: 1.4, equity: 10420, cumulativePnl: 420, cumulativeR: 1.4 },
      { index: 2, label: 'Nov 13', tradeDate: '2026-11-13', symbol: 'USD/JPY', position: 'SELL', pnl: -195, rMultiple: -0.65, equity: 10225, cumulativePnl: 225, cumulativeR: 0.75 },
      { index: 3, label: 'Nov 20', tradeDate: '2026-11-20', symbol: 'XAU/USD', position: 'BUY', pnl: 610, rMultiple: 2.03, equity: 10835, cumulativePnl: 835, cumulativeR: 2.78 },
      { index: 4, label: 'Nov 27', tradeDate: '2026-11-27', symbol: 'EUR/USD', position: 'BUY', pnl: 640, rMultiple: 2.13, equity: 11475, cumulativePnl: 1475, cumulativeR: 4.91 },
    ],
    guardrails: [
      { label: 'Time-Weighted Return', pct: 74, value: '+14.75% pure P/L', cls: 'accent' },
      { label: 'Daily Risk Limit Room', pct: 92, value: 'Healthy · 0 warnings', cls: '' },
    ],
  },
};

const SAMPLE_RADAR_MODEL = {
  compositeScore: 84,
  tierLabel: 'Consistent Discipline',
  axes: [
    { axis: 'Win Rate', label: 'Win Rate', score: 78, benchmark: 60, displayValue: '64.3%', targetText: 'Target ≥ 55%' },
    { axis: 'Profit Factor', label: 'Profit Factor', score: 88, benchmark: 65, displayValue: '2.41', targetText: 'Target ≥ 1.80' },
    { axis: 'Expectancy', label: 'Expectancy', score: 82, benchmark: 62, displayValue: '+1.12R', targetText: 'Target ≥ +0.60R' },
    { axis: 'Discipline', label: 'Plan Compliance', score: 89, benchmark: 75, displayValue: '89%', targetText: 'Target ≥ 85%' },
    { axis: 'Risk Control', label: 'Drawdown Cushion', score: 91, benchmark: 70, displayValue: '-2.1% max DD', targetText: 'Max DD ≤ 5%' },
    { axis: 'Consistency', label: 'Session Focus', score: 76, benchmark: 65, displayValue: '76%', targetText: 'London + NY AM' },
  ],
};

const SAMPLE_DRAWDOWN_POINTS = [
  { index: 0, label: 'Start', tradeDate: '2026-11-01', drawdownAmount: 0, drawdownPercent: 0, drawdownR: 0 },
  { index: 1, label: 'Nov 04', tradeDate: '2026-11-04', drawdownAmount: 0, drawdownPercent: 0, drawdownR: 0 },
  { index: 2, label: 'Nov 08', tradeDate: '2026-11-08', drawdownAmount: -625, drawdownPercent: -0.56, drawdownR: -0.63 },
  { index: 3, label: 'Nov 12', tradeDate: '2026-11-12', drawdownAmount: 0, drawdownPercent: 0, drawdownR: 0 },
  { index: 4, label: 'Nov 17', tradeDate: '2026-11-17', drawdownAmount: 0, drawdownPercent: 0, drawdownR: 0 },
  { index: 5, label: 'Nov 22', tradeDate: '2026-11-22', drawdownAmount: -1480, drawdownPercent: -1.29, drawdownR: -1.48 },
  { index: 6, label: 'Nov 28', tradeDate: '2026-11-28', drawdownAmount: 0, drawdownPercent: 0, drawdownR: 0 },
];

const SYSTEM_FLOW = [
  {
    id: 'capture',
    step: '01',
    title: 'Log Trades',
    sub: 'Fast entry or multi-account copy',
    detail:
      'Record trades in seconds with Account, Date, Pair, Direction, and Net Result—or include entry/exit prices, stop loss, take profit, R-multiples, execution grades, and chart screenshots.',
    specs: ['Single or multi-account logging', 'Open, break-even & missed setups', 'No-trade day journaling'],
  },
  {
    id: 'referee',
    step: '02',
    title: 'Track Rules',
    sub: 'Prop & risk limit monitoring',
    detail:
      'Every logged trade updates daily drawdown, static or trailing max drawdown, consistency targets, minimum trading days, and evaluation phase progress automatically.',
    specs: ['Clean reset-cycle tracking', 'Daily & overall risk alerts', 'Accurate decimal calculations'],
  },
  {
    id: 'analyze',
    step: '03',
    title: 'Review Edge',
    sub: 'Performance & mindset insights',
    detail:
      'Inspect cumulative equity and drawdown in currency or R-multiples, review performance by weekday and session, and measure what impulsive trades cost your results.',
    specs: ['Currency-separated totals', 'Conviction score breakdowns', 'Plan adherence tracking'],
  },
  {
    id: 'research',
    step: '04',
    title: 'Backtest',
    sub: 'Separate strategy testing',
    detail:
      'Test setups in dedicated backtest sessions without affecting your live account balances, and promote proven strategies straight into your active playbook.',
    specs: ['Separate from live balances', 'Compare backtest vs. live', 'Attach chart screenshots'],
  },
  {
    id: 'export',
    step: '05',
    title: 'Export',
    sub: 'CSV & PDF performance reports',
    detail:
      'Download filtered trade spreadsheets or formatted PDF statements across account, strategy, risk, psychology, session, and prop evaluation summaries.',
    specs: ['8 report templates', 'Filtered CSV exports', 'Print-ready PDF statements'],
  },
];

const SAMPLE_LEDGER_TRADES = [
  {
    id: 't1',
    date: '2026-11-28',
    time: '09:34',
    account: 'FTMO $100k',
    pair: 'EURUSD',
    side: 'LONG',
    model: 'London Sweep',
    grade: 'S',
    r: '+2.4R',
    pnl: '+$1,200.00',
    tone: 'tone-pos',
    session: 'NY AM',
    entry: '1.05420',
    exit: '1.05900',
    sl: '1.05220',
    tp: '1.05900',
    size: '2.50',
    confidence: 88,
    discipline: 'Followed Plan',
    emotions: ['Calm', 'Focused'],
    mistakes: [],
    note: 'Clean Asian low sweep into 15m FVG displacement. Held full size to opposing liquidity.',
  },
  {
    id: 't2',
    date: '2026-11-27',
    time: '10:12',
    account: 'Personal Live',
    pair: 'XAUUSD',
    side: 'SHORT',
    model: 'NY AM FVG',
    grade: 'A',
    r: '+1.8R',
    pnl: '+$940.00',
    tone: 'tone-pos',
    session: 'NY AM',
    entry: '2648.50',
    exit: '2635.00',
    sl: '2656.00',
    tp: '2635.00',
    size: '0.70',
    confidence: 80,
    discipline: 'Followed Plan',
    emotions: ['Patient', 'Disciplined'],
    mistakes: [],
    note: 'Waited for 5m structure shift after CPI spike before shorting premium imbalance.',
  },
  {
    id: 't3',
    date: '2026-11-25',
    time: '14:05',
    account: 'FTMO $100k',
    pair: 'NAS100',
    side: 'LONG',
    model: 'ORB Retest',
    grade: 'C',
    r: '-1.0R',
    pnl: '-$500.00',
    tone: 'tone-neg',
    session: 'NY PM',
    entry: '20810.0',
    exit: '20760.0',
    sl: '20760.0',
    tp: '20910.0',
    size: '1.00',
    confidence: 42,
    discipline: 'Broke a Rule',
    emotions: ['Impatient'],
    mistakes: ['Chased Candle'],
    note: 'Entered mid-candle before 15m retest confirmation during low-volume PM drift.',
  },
  {
    id: 't4',
    date: '2026-11-24',
    time: '08:15',
    account: 'FTMO $100k',
    pair: 'GBPUSD',
    side: 'LONG',
    model: 'London Sweep',
    grade: 'B',
    r: '0.0R',
    pnl: 'MISSED',
    tone: 'muted',
    session: 'London',
    entry: '1.26100',
    exit: '—',
    sl: '1.25900',
    tp: '1.26700',
    size: '—',
    confidence: 65,
    discipline: 'Followed Plan',
    emotions: ['Hesitant'],
    mistakes: [],
    note: 'Valid setup hit target (+3R) but missed entry by 1.2 pips. Logged as Missed so it stays excluded from win rate.',
  },
];

const PROP_COCKPIT_VIEWS = {
  PHASE_1: {
    label: 'Phase 1 Eval',
    badge: 'SAFE · PHASE 1',
    badgeCls: 'tag-profit',
    firm: 'FTMO · 2-Step $100k',
    balance: '$106,850.00',
    pnl: '+$6,850.00',
    targetLabel: 'Phase 1 Profit Target ($10,000)',
    targetPct: 68.5,
    targetText: '$6,850 / $10,000 (68.5%)',
    dailyLeft: '$5,000.00',
    maxLeft: '$10,000.00',
    days: '6 / 4 min days',
    consistency: '28.4% best day share',
    note: 'Auto-promotes to Phase 2 when $3,150.00 target remaining is reached.',
  },
  PHASE_2: {
    label: 'Phase 2 Verif',
    badge: 'ON TRACK · PHASE 2',
    badgeCls: 'tag-info',
    firm: 'FundedNext · Stellar $100k',
    balance: '$103,750.00',
    pnl: '+$3,750.00',
    targetLabel: 'Phase 2 Target ($5,000)',
    targetPct: 75,
    targetText: '$3,750 / $5,000 (75.0%)',
    dailyLeft: '$4,850.00',
    maxLeft: '$9,600.00',
    days: '5 / 5 min days',
    consistency: '31.0% best day share',
    note: 'Minimum trading days satisfied. $1,250.00 remaining to earn Funded status.',
  },
  FUNDED: {
    label: 'Funded Payouts',
    badge: 'FUNDED · 80% SPLIT',
    badgeCls: 'tag-caution',
    firm: 'FTMO · Funded $100k',
    balance: '$104,200.00',
    pnl: '+$4,200.00',
    targetLabel: 'Max Trailing/Static Buffer Remaining',
    targetPct: 94,
    targetText: '94.0% DD buffer healthy',
    dailyLeft: '$5,000.00',
    maxLeft: '$10,000.00',
    days: '11 trading days',
    consistency: '$3,360.00 net trader split',
    note: 'Approved payouts auto-create achievements and update Prop Business Net Cash ROI.',
  },
};

export default function LandingPage() {
  const { isAuthenticated, startDemo } = useAuth();
  const navigate = useNavigate();

  const [themeMode, setThemeMode] = useState(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'dark' ? 'dark' : 'light';
  });
  const [openMega, setOpenMega] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [heroScope, setHeroScope] = useState('ALL');
  const [heroRailView, setHeroRailView] = useState('DESK'); // 'DESK' | 'LEDGER' | 'PROP'
  const [analyticsPreviewTab, setAnalyticsPreviewTab] = useState('RADAR'); // 'RADAR' | 'DRAWDOWN'
  const [activeFlowId, setActiveFlowId] = useState('capture');
  const [selectedTradeId, setSelectedTradeId] = useState('t1');
  const [propView, setPropView] = useState('PHASE_1');
  const [presets, setPresets] = useState(DEFAULT_PROP_FIRM_PRESETS);

  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoError, setDemoError] = useState(null);

  const navRef = useRef(null);

  useEffect(() => {
    function onOutside(e) {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setOpenMega(null);
      }
    }
    function onEsc(e) {
      if (e.key === 'Escape') {
        setOpenMega(null);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.propFirms
      .presets()
      .then((res) => {
        if (active && Array.isArray(res.data?.presets) && res.data.presets.length > 0) {
          setPresets(res.data.presets);
        }
      })
      .catch(() => {
        // Fallback to local presets
      });
    return () => {
      active = false;
    };
  }, []);

  function handleToggleTheme() {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    document.documentElement.setAttribute('data-theme', next);
  }

  async function handleLaunchDemo() {
    setDemoError(null);
    setLaunchingDemo(true);
    try {
      await startDemo(false);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setDemoError(err.message || 'Unable to launch demo workspace.');
    } finally {
      setLaunchingDemo(false);
    }
  }

  function handleNavigateToAuth(e, target) {
    if (isAuthenticated) {
      e.preventDefault();
      navigate('/dashboard');
    } else {
      navigate(target);
    }
  }

  const activeHero = HERO_SCOPES[heroScope] || HERO_SCOPES.ALL;
  const activeFlow = SYSTEM_FLOW.find((f) => f.id === activeFlowId) || SYSTEM_FLOW[0];
  const activeSampleTrade =
    SAMPLE_LEDGER_TRADES.find((t) => t.id === selectedTradeId) || SAMPLE_LEDGER_TRADES[0];
  const activeProp = PROP_COCKPIT_VIEWS[propView] || PROP_COCKPIT_VIEWS.PHASE_1;

  return (
    <div className="lp3-root">
      {/* ==================== STICKY EDITORIAL HEADER ==================== */}
      <header className="lp3-nav" ref={navRef}>
        <div className="lp3-container lp3-nav-inner">
          <Link to="/" className="desk-brand" onClick={() => setOpenMega(null)}>
            <MeridianEmblem size={28} />
            <span className="desk-brand-wordmark">
              <span className="desk-brand-label">Forex Journal</span>
              <span className="desk-brand-sub">Trading Performance &amp; Risk</span>
            </span>
          </Link>

          <nav className="lp3-nav-links" aria-label="Primary navigation">
            {[
              { id: 'product', label: 'Product' },
              { id: 'features', label: 'Capabilities' },
              { id: 'analytics', label: 'Analytics' },
            ].map((menu) => (
              <div key={menu.id} className="lp3-mega-anchor">
                <button
                  type="button"
                  className="lp3-nav-trigger"
                  aria-expanded={openMega === menu.id}
                  onClick={() => setOpenMega((p) => (p === menu.id ? null : menu.id))}
                >
                  <span>{menu.label}</span>
                  <ChevronDown size={13} />
                </button>

                {openMega === menu.id && (
                  <div className="lp3-mega-menu" role="menu">
                    {MEGA_MENUS[menu.id].map((item) => (
                      <a
                        key={item.label}
                        href={item.href}
                        className="lp3-mega-item"
                        onClick={() => setOpenMega(null)}
                      >
                        <span className="lp3-mega-icon">
                          <item.Icon size={14} />
                        </span>
                        <div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{item.label}</div>
                          <div className="muted" style={{ fontSize: '0.73rem', lineHeight: 1.35 }}>
                            {item.desc}
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <a href="#about" className="lp3-nav-trigger">
              About
            </a>
          </nav>

          <div className="lp3-nav-actions">
            <button
              type="button"
              className="desk-icon-btn"
              onClick={handleToggleTheme}
              aria-label="Toggle dark and light theme"
              title={`Switch to ${themeMode === 'dark' ? 'Light Paper' : 'Dark Obsidian'} mode`}
            >
              {themeMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <Link
              to="/login"
              className="btn btn-ghost btn-sm lp3-hide-mobile"
              onClick={(e) => handleNavigateToAuth(e, '/login')}
            >
              Sign In
            </Link>

            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              className="btn btn-primary btn-sm lp3-hide-mobile"
            >
              {isAuthenticated ? 'Open Desk' : 'Start Free'}
            </Link>

            <button
              type="button"
              className="desk-icon-btn lp3-mobile-toggle"
              onClick={() => setMobileMenuOpen((p) => !p)}
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lp3-mobile-drawer">
            <a href="#overview" className="lp3-nav-trigger" onClick={() => setMobileMenuOpen(false)}>
              Product Overview
            </a>
            <a href="#features" className="lp3-nav-trigger" onClick={() => setMobileMenuOpen(false)}>
              Trade Ledger &amp; Inspector
            </a>
            <a href="#prop-firms" className="lp3-nav-trigger" onClick={() => setMobileMenuOpen(false)}>
              Prop Firm Referee
            </a>
            <a href="#analytics" className="lp3-nav-trigger" onClick={() => setMobileMenuOpen(false)}>
              Analytics &amp; Psychology
            </a>
            <a href="#about" className="lp3-nav-trigger" onClick={() => setMobileMenuOpen(false)}>
              About &amp; Architecture
            </a>
            <div style={{ display: 'flex', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-hairline)' }}>
              <Link
                to="/login"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  handleNavigateToAuth(e, '/login');
                }}
              >
                Sign In
              </Link>
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="btn btn-primary btn-sm"
                style={{ flex: 1 }}
                onClick={() => setMobileMenuOpen(false)}
              >
                Start Free
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* ==================== CHAPTER 1: DAYLIGHT ALABASTER HERO ==================== */}
        <section className="lp3-hero lp3-band-daylight fx-horizon fx-grain fx-grid-bg">
          <div className="lp3-container">
            <div className="lp3-hero-grid">
              <div>
                <div className="lp3-kicker">
                  <Activity size={13} />
                  <span>Trading Journal · Prop Firm Tracking · Performance Analytics</span>
                </div>
                <h1 className="lp3-hero-h1">
                  Structured journaling for <em>consistent</em> trading.
                </h1>
                <p className="lp3-lead" style={{ marginBottom: 26 }}>
                  Built for Forex, Metals, Indices, and Futures traders managing personal capital
                  and funded prop evaluations. Log trades in seconds, monitor drawdown limits
                  automatically, and see how discipline impacts your bottom line.
                </p>

                {demoError && (
                  <div className="desk-alert error" style={{ marginBottom: 16 }}>
                    {demoError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/register'}
                    className="btn btn-primary"
                  >
                    <span>{isAuthenticated ? 'Open Dashboard' : 'Create Free Account'}</span>
                    <ArrowRight size={14} />
                  </Link>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleLaunchDemo}
                    disabled={launchingDemo}
                  >
                    <Play size={13} />
                    <span>{launchingDemo ? 'Launching Demo…' : 'Launch Live Demo'}</span>
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 18,
                    flexWrap: 'wrap',
                    marginTop: 22,
                    fontSize: '0.76rem',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>✓ Free account setup</span>
                  <span>✓ Multi-account &amp; prop firm tracking</span>
                  <span>✓ Full JSON / CSV / PDF exports</span>
                </div>
              </div>

              <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="fx-eyebrow" style={{ color: 'var(--accent-primary)' }}>
                      Account Performance Snapshot
                    </span>
                    <strong style={{ fontSize: '0.96rem', display: 'block', marginTop: 2 }}>
                      Sample Portfolio Overview
                    </strong>
                  </div>
                  <span className="tag tag-profit mono-num">+$8,325.00</span>
                </div>

                <InteractiveEquityCurve
                  points={HERO_SCOPES.ALL.points}
                  unitMode="USD"
                  currency="USD"
                  startingBalance={HERO_SCOPES.ALL.startingBalance}
                  isPositive
                  height={210}
                  compact
                />

                <div className="metric-strip cols-3">
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Win Rate</span>
                    <strong className="mono-num" style={{ fontSize: '0.92rem' }}>64.3%</strong>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Profit Factor</span>
                    <strong className="mono-num" style={{ fontSize: '0.92rem' }}>2.41</strong>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Expectancy</span>
                    <strong className="mono-num tone-pos" style={{ fontSize: '0.92rem' }}>+1.12R</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Desk Preview */}
            <div id="hero-desk" className="lp3-desk-frame">
              <div className="lp3-desk-chrome">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <MeridianEmblem size={22} />
                  <strong style={{ fontSize: '0.82rem' }}>Live Desk Preview</strong>
                  <span className="tag tag-info">Interactive</span>
                </div>

                <div className="seg-control" role="tablist" aria-label="Switch hero workspace scope">
                  {[
                    { id: 'ALL', label: 'All Books' },
                    { id: 'PROP', label: 'FTMO $100k' },
                    { id: 'LIVE', label: 'Personal Live $10k' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={heroScope === s.id}
                      className={`seg-btn ${heroScope === s.id ? 'active' : ''}`}
                      onClick={() => setHeroScope(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lp3-desk-body">
                <aside className="lp3-desk-rail" aria-label="Preview navigation">
                  {[
                    { id: 'DESK', label: 'Execution Cockpit', Icon: LayoutDashboard },
                    { id: 'LEDGER', label: 'Trade Ledger', Icon: BookOpen },
                    { id: 'PROP', label: 'Prop Referee', Icon: Briefcase },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`lp3-desk-rail-btn ${heroRailView === item.id ? 'active' : ''}`}
                      onClick={() => setHeroRailView(item.id)}
                    >
                      <item.Icon size={14} />
                      <span>{item.label}</span>
                    </button>
                  ))}

                  <div style={{ marginTop: 'auto', padding: '10px 8px 4px', borderTop: '1px solid var(--border-subtle)' }}>
                    <div className="muted" style={{ fontSize: '0.68rem', marginBottom: 6 }}>
                      Explore live seeded data
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ width: '100%' }}
                      onClick={handleLaunchDemo}
                      disabled={launchingDemo}
                    >
                      <Play size={12} />
                      <span>{launchingDemo ? 'Opening…' : 'Open Demo'}</span>
                    </button>
                  </div>
                </aside>

                <div className="lp3-desk-canvas">
                  {heroRailView === 'DESK' && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span className="tag tag-info mono-num">{activeHero.label}</span>
                        <span className="muted mono-num" style={{ fontSize: '0.73rem' }}>
                          Discipline Score: <strong className="tone-pos">{activeHero.tiltScore}</strong>
                        </span>
                      </div>

                      <div className="metric-strip">
                        <div className="metric-cell">
                          <span className="metric-label">Net P/L</span>
                          <strong className={`metric-value ${activeHero.netTone}`}>{activeHero.netPnl}</strong>
                        </div>
                        <div className="metric-cell">
                          <span className="metric-label">Win Rate</span>
                          <strong className="metric-value">{activeHero.winRate}</strong>
                          <span className="metric-sub mono-num">{activeHero.wl}</span>
                        </div>
                        <div className="metric-cell">
                          <span className="metric-label">Profit Factor</span>
                          <strong className="metric-value">{activeHero.pf}</strong>
                        </div>
                        <div className="metric-cell">
                          <span className="metric-label">Expectancy</span>
                          <strong className="metric-value tone-pos">{activeHero.expectancy}</strong>
                          <span className="metric-sub mono-num">{activeHero.expectancySub}</span>
                        </div>
                        <div className="metric-cell">
                          <span className="metric-label">Edge Score</span>
                          <strong className="metric-value" style={{ fontSize: '1.05rem' }}>
                            {activeHero.tiltScore}
                          </strong>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(240px, 1fr)', gap: 14 }}>
                        <div className="panel panel-pad" style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <strong style={{ fontSize: '0.8rem' }}>Cumulative Equity Curve (Hover for Crosshair)</strong>
                            <span className={`mono-num ${activeHero.netTone}`} style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                              {activeHero.netPnl}
                            </span>
                          </div>
                          <InteractiveEquityCurve
                            points={activeHero.points}
                            unitMode="USD"
                            currency="USD"
                            startingBalance={activeHero.startingBalance}
                            isPositive
                            height={186}
                          />
                        </div>

                        <div className="fx-zone-alt" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                          <strong style={{ fontSize: '0.8rem' }}>Active Guardrails</strong>
                          {activeHero.guardrails.map((g) => (
                            <div key={g.label} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                                <span>{g.label}</span>
                                <span className="mono-num muted">{g.value}</span>
                              </div>
                              <div className="meter-track">
                                <div className={`meter-fill ${g.cls}`} style={{ width: `${g.pct}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {heroRailView === 'LEDGER' && (
                    <div className="ledger-wrap">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Pair</th>
                            <th>Side</th>
                            <th>Playbook</th>
                            <th>Grade</th>
                            <th className="num">R-Mult</th>
                            <th className="num">Net P/L</th>
                          </tr>
                        </thead>
                        <tbody>
                          {SAMPLE_LEDGER_TRADES.map((t) => (
                            <tr key={t.id} className="ledger-row">
                              <td className="mono-num">{t.date}</td>
                              <td className="mono-num" style={{ fontWeight: 600 }}>{t.pair}</td>
                              <td>
                                <span className={`tag ${t.side === 'LONG' ? 'tag-profit' : 'tag-loss'}`}>
                                  {t.side}
                                </span>
                              </td>
                              <td>{t.model}</td>
                              <td><span className="tag">{t.grade}</span></td>
                              <td className={`num mono-num ${t.tone}`}>{t.r}</td>
                              <td className={`num mono-num ${t.tone}`} style={{ fontWeight: 600 }}>{t.pnl}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {heroRailView === 'PROP' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{activeProp.firm}</strong>
                        <span className={`tag ${activeProp.badgeCls}`}>{activeProp.badge}</span>
                      </div>
                      <div className="metric-strip cols-3">
                        <div className="metric-cell" style={{ padding: '10px 12px' }}>
                          <span className="metric-label">Current Balance</span>
                          <strong className="mono-num" style={{ fontSize: '0.92rem' }}>{activeProp.balance}</strong>
                        </div>
                        <div className="metric-cell" style={{ padding: '10px 12px' }}>
                          <span className="metric-label">Daily DD Left</span>
                          <strong className="mono-num" style={{ fontSize: '0.92rem' }}>{activeProp.dailyLeft}</strong>
                        </div>
                        <div className="metric-cell" style={{ padding: '10px 12px' }}>
                          <span className="metric-label">Max DD Room</span>
                          <strong className="mono-num" style={{ fontSize: '0.92rem' }}>{activeProp.maxLeft}</strong>
                        </div>
                      </div>
                      <p className="muted" style={{ fontSize: '0.8rem' }}>{activeProp.note}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== CHAPTER 2: MERIDIAN NAVY SYSTEM OVERVIEW ==================== */}
        <section id="overview" className="lp3-band lp3-band-navy fx-grain">
          <div className="lp3-container">
            <div style={{ maxWidth: 680 }}>
              <span className="fx-eyebrow" style={{ color: '#fbbf24' }}>
                Connected Architecture
              </span>
              <h2 className="lp3-h2" style={{ marginTop: 8 }}>
                Every execution updates five synchronized layers.
              </h2>
              <p className="lp3-lead">
                No stale spreadsheets or disconnected calculators. Logging a single trade updates
                account balances, prop referee rules, behavioral cost metrics, and statement exports
                atomically.
              </p>
            </div>

            <div className="lp3-flow-steps" role="tablist" aria-label="System workflow stages">
              {SYSTEM_FLOW.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  role="tab"
                  aria-selected={activeFlowId === node.id}
                  className={`lp3-flow-step ${activeFlowId === node.id ? 'active' : ''}`}
                  onClick={() => setActiveFlowId(node.id)}
                >
                  <span className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                    {node.step}
                  </span>
                  <strong style={{ fontSize: '0.96rem' }}>{node.title}</strong>
                  <span className="muted" style={{ fontSize: '0.76rem', lineHeight: 1.4 }}>
                    {node.sub}
                  </span>
                </button>
              ))}
            </div>

            <div className="panel panel-pad" style={{ marginTop: 14 }}>
              <div className="label-kicker" style={{ marginBottom: 6 }}>
                Step {activeFlow.step} · {activeFlow.title}
              </div>
              <p style={{ fontSize: '0.92rem', lineHeight: 1.65 }}>{activeFlow.detail}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                {activeFlow.specs.map((sp) => (
                  <span key={sp} className="tag">
                    <Check size={11} className="tone-pos" />
                    <span>{sp}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== CHAPTER 3: SAGE-STONE LEDGER & PROP REFEREE ==================== */}
        <section id="features" className="lp3-band lp3-band-sage">
          <div className="lp3-container">
            <div className="lp3-split">
              <div>
                <span className="fx-eyebrow" style={{ color: 'var(--accent-primary)' }}>
                  Trade Ledger &amp; Inspector
                </span>
                <h2 className="lp3-h2" style={{ marginTop: 8 }}>
                  Fast 5-field capture. Deep contextual inspection.
                </h2>
                <p className="lp3-lead" style={{ marginBottom: 20 }}>
                  Click any trade row on the right to inspect its price levels, conviction score,
                  plan compliance, and execution notes—just like inside the live workspace.
                </p>

                <div className="panel">
                  <div className="panel-head">
                    <strong style={{ fontSize: '0.84rem' }}>Interactive Sample Ledger</strong>
                    <span className="muted" style={{ fontSize: '0.74rem' }}>Click a row</span>
                  </div>
                  <div className="ledger-wrap">
                    <table className="ledger-table">
                      <thead>
                        <tr>
                          <th>Pair</th>
                          <th>Side</th>
                          <th>Grade</th>
                          <th className="num">R</th>
                          <th className="num">Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SAMPLE_LEDGER_TRADES.map((t) => (
                          <tr
                            key={t.id}
                            className={`ledger-row ${selectedTradeId === t.id ? 'active' : ''}`}
                            onClick={() => setSelectedTradeId(t.id)}
                          >
                            <td className="mono-num" style={{ fontWeight: 600 }}>{t.pair}</td>
                            <td>
                              <span className={`tag ${t.side === 'LONG' ? 'tag-profit' : 'tag-loss'}`}>
                                {t.side}
                              </span>
                            </td>
                            <td><span className="tag">{t.grade}</span></td>
                            <td className={`num mono-num ${t.tone}`}>{t.r}</td>
                            <td className={`num mono-num ${t.tone}`} style={{ fontWeight: 600 }}>{t.pnl}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong className="mono-num" style={{ fontSize: '1.05rem' }}>
                      {activeSampleTrade.pair}
                    </strong>
                    <span className={`tag ${activeSampleTrade.side === 'LONG' ? 'tag-profit' : 'tag-loss'}`}>
                      {activeSampleTrade.side}
                    </span>
                    <span className="tag">Grade {activeSampleTrade.grade}</span>
                  </div>
                  <strong className={`mono-num ${activeSampleTrade.tone}`} style={{ fontSize: '1.15rem' }}>
                    {activeSampleTrade.pnl} ({activeSampleTrade.r})
                  </strong>
                </div>

                <div className="metric-strip cols-4">
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Entry</span>
                    <span className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>{activeSampleTrade.entry}</span>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Exit</span>
                    <span className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>{activeSampleTrade.exit}</span>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Stop Loss</span>
                    <span className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>{activeSampleTrade.sl}</span>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Confidence</span>
                    <span className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>{activeSampleTrade.confidence}/100</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="tag">{activeSampleTrade.account}</span>
                  <span className="tag">{activeSampleTrade.session}</span>
                  <span className={`tag ${activeSampleTrade.discipline === 'Followed Plan' ? 'tag-profit' : 'tag-loss'}`}>
                    {activeSampleTrade.discipline}
                  </span>
                  {activeSampleTrade.emotions.map((em) => (
                    <span key={em} className="tag">{em}</span>
                  ))}
                  {activeSampleTrade.mistakes.map((mk) => (
                    <span key={mk} className="tag tag-loss">{mk}</span>
                  ))}
                </div>

                <div className="fx-zone-alt" style={{ padding: 14 }}>
                  <div className="label-kicker" style={{ marginBottom: 4 }}>Post-Trade Audit Note</div>
                  <p style={{ fontSize: '0.84rem', lineHeight: 1.6 }}>{activeSampleTrade.note}</p>
                </div>
              </div>
            </div>

            {/* Prop Firm Referee Showcase */}
            <div id="prop-firms" className="lp3-split reverse" style={{ marginTop: 72 }}>
              <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div className="seg-control" role="tablist" aria-label="Prop evaluation stage">
                    {Object.entries(PROP_COCKPIT_VIEWS).map(([key, item]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={propView === key}
                        className={`seg-btn ${propView === key ? 'active' : ''}`}
                        onClick={() => setPropView(key)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <span className={`tag ${activeProp.badgeCls}`}>{activeProp.badge}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <div>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>{activeProp.firm}</div>
                    <strong className="mono-num" style={{ fontSize: '1.35rem' }}>{activeProp.balance}</strong>
                  </div>
                  <strong className="mono-num tone-pos" style={{ fontSize: '1.05rem' }}>{activeProp.pnl}</strong>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 5 }}>
                    <span>{activeProp.targetLabel}</span>
                    <span className="mono-num">{activeProp.targetText}</span>
                  </div>
                  <div className="meter-track">
                    <div className="meter-fill" style={{ width: `${activeProp.targetPct}%` }} />
                  </div>
                </div>

                <div className="metric-strip cols-3">
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Daily DD Left</span>
                    <strong className="mono-num" style={{ fontSize: '0.88rem' }}>{activeProp.dailyLeft}</strong>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Max DD Room</span>
                    <strong className="mono-num" style={{ fontSize: '0.88rem' }}>{activeProp.maxLeft}</strong>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Consistency</span>
                    <strong className="mono-num" style={{ fontSize: '0.84rem' }}>{activeProp.consistency}</strong>
                  </div>
                </div>

                <p className="muted" style={{ fontSize: '0.78rem' }}>{activeProp.note}</p>
              </div>

              <div>
                <span className="fx-eyebrow" style={{ color: 'var(--mod-prop)' }}>
                  Prop Firm Command Center
                </span>
                <h2 className="lp3-h2" style={{ marginTop: 8 }}>
                  Automated phase promotion, drawdown floors &amp; payout ROI.
                </h2>
                <p className="lp3-lead" style={{ marginBottom: 18 }}>
                  Preloaded with editable rulebooks for leading CFD/Forex and Futures firms—tracking
                  Static, EOD Trailing, and Intraday Trailing drawdowns alongside net cash ROI across
                  challenge fees, resets, and funded payouts.
                </p>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {presets.slice(0, 6).map((preset) => (
                    <span key={preset.id || preset.firmName} className="tag">
                      <span>{preset.firmName}</span>
                      {preset.accountSizes?.[0] && (
                        <span className="mono-num muted">
                          {formatShortBalance(preset.accountSizes[0])}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== CHAPTER 4: ANALYTICS & PSYCHOLOGY SHOWCASE ==================== */}
        <section id="analytics" className="lp3-band lp3-band-slate fx-grain">
          <div className="lp3-container">
            <div className="lp3-split">
              <div>
                <span className="fx-eyebrow" style={{ color: 'var(--mod-analytics)' }}>
                  Truth &amp; Edge Diagnostics
                </span>
                <h2 className="lp3-h2" style={{ marginTop: 8 }}>
                  See what discipline builds—and what tilt costs.
                </h2>
                <p className="lp3-lead" style={{ marginBottom: 22 }}>
                  Go beyond win rate. Compare Followed-Plan vs. Rule-Break expectancy, isolate your
                  costliest mistake tags in exact dollars, and track how conviction scores (0–100)
                  translate to real R-multiples.
                </p>

                <div className="metric-strip cols-2" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className="metric-cell">
                    <span className="metric-label">Plan-Compliant Expectancy</span>
                    <strong className="metric-value tone-pos">+$684 / trade</strong>
                    <span className="metric-sub">89% rule adherence</span>
                  </div>
                  <div className="metric-cell" style={{ borderRight: 'none' }}>
                    <span className="metric-label">Costliest Leak (FOMO)</span>
                    <strong className="metric-value tone-neg">-$1,420.00</strong>
                    <span className="metric-sub">4 impulsive trades</span>
                  </div>
                </div>
              </div>

              <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <strong style={{ fontSize: '0.9rem' }}>
                      {analyticsPreviewTab === 'RADAR'
                        ? '6-Axis Trader Edge Radar'
                        : 'Underwater Drawdown Depth'}
                    </strong>
                    <div className="muted" style={{ fontSize: '0.75rem' }}>
                      Interactive chart preview · Native currency separation
                    </div>
                  </div>
                  <div className="seg-control">
                    <button
                      type="button"
                      className={`seg-btn ${analyticsPreviewTab === 'RADAR' ? 'active' : ''}`}
                      onClick={() => setAnalyticsPreviewTab('RADAR')}
                    >
                      Edge Radar
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${analyticsPreviewTab === 'DRAWDOWN' ? 'active' : ''}`}
                      onClick={() => setAnalyticsPreviewTab('DRAWDOWN')}
                    >
                      Drawdown
                    </button>
                  </div>
                </div>

                {analyticsPreviewTab === 'RADAR' ? (
                  <TraderEdgeRadarRechart radarModel={SAMPLE_RADAR_MODEL} height={265} />
                ) : (
                  <DrawdownAreaRechart points={SAMPLE_DRAWDOWN_POINTS} unitMode="USD" currency="USD" height={265} />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== CHAPTER 5: DAILY JOURNAL, CAPITAL & ABOUT ==================== */}
        <section id="journal-story" className="lp3-band lp3-band-vellum fx-grain">
          <div className="lp3-container">
            <div className="lp3-split reverse">
              <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                  Daily Journal &amp; Market Sessions
                </span>
                <strong style={{ fontSize: '1.02rem' }}>Daily Review &amp; No-Trade Day Tracking</strong>
                <p className="muted" style={{ fontSize: '0.84rem', lineHeight: 1.6 }}>
                  Record your pre-market outlook, end-of-day lessons, and deliberate no-trade days
                  so you can see whether sitting out choppy sessions improves subsequent results.
                </p>
                <div className="metric-strip cols-2" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className="metric-cell" style={{ padding: '10px 12px' }}>
                    <span className="metric-label">Sit-Out Days</span>
                    <strong className="mono-num">Logged</strong>
                  </div>
                  <div className="metric-cell" style={{ padding: '10px 12px', borderRight: 'none' }}>
                    <span className="metric-label">Session Overlap</span>
                    <strong className="mono-num">13:00–17:00 UTC</strong>
                  </div>
                </div>
              </div>

              <div>
                <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                  Reflective Notebook &amp; Session Rhythm
                </span>
                <h2 className="lp3-h2" style={{ marginTop: 8 }}>
                  Pre-market thesis, session windows, and personal capital.
                </h2>
                <p className="lp3-lead" style={{ marginBottom: 18 }}>
                  Pair your Daily Journal and Monthly Consistency Calendar with Personal Capital
                  tracking that separates deposits and withdrawals from true trading return.
                </p>
                <SessionClockDiagram />
              </div>
            </div>

            <div id="about" className="lp3-bento">
              <div className="lp3-bento-card wide">
                <span className="fx-eyebrow" style={{ color: 'var(--accent-primary)' }}>
                  About Forex Journal
                </span>
                <h3 className="fx-editorial" style={{ fontSize: '1.45rem' }}>
                  Built for independent traders—clear numbers, full data ownership.
                </h3>
                <p className="muted" style={{ fontSize: '0.86rem', lineHeight: 1.65 }}>
                  Every account keeps its native currency separate for accurate reporting, with full
                  portability via JSON backups, CSV spreadsheets, and PDF performance statements.
                </p>
              </div>

              <div className="lp3-bento-card">
                <ShieldCheck size={20} className="tone-pos" />
                <strong style={{ fontSize: '0.95rem' }}>Complete Access</strong>
                <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.55 }}>
                  Manage your trading accounts, strategies, backtest sessions, chart screenshots, and
                  exports in one workspace.
                </p>
              </div>

              <div className="lp3-bento-card">
                <FlaskConical size={20} style={{ color: 'var(--mod-lab)' }} />
                <strong style={{ fontSize: '0.95rem' }}>Separate Backtesting</strong>
                <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.55 }}>
                  Test historical setups in dedicated sessions without affecting your live balances or
                  prop evaluations.
                </p>
              </div>

              <div className="lp3-bento-card">
                <Landmark size={20} style={{ color: 'var(--mod-capital)' }} />
                <strong style={{ fontSize: '0.95rem' }}>Personal Capital Tracking</strong>
                <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.55 }}>
                  Separates deposits and withdrawals from pure trading profit and time-weighted
                  return.
                </p>
              </div>

              <div className="lp3-bento-card">
                <FileSpreadsheet size={20} style={{ color: 'var(--accent-terracotta)' }} />
                <strong style={{ fontSize: '0.95rem' }}>Flexible Reports</strong>
                <p className="muted" style={{ fontSize: '0.8rem', lineHeight: 1.55 }}>
                  One-click CSV spreadsheets, print-ready summaries, and formatted PDF statements.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== CHAPTER 6: FINAL CTA & FOOTER ==================== */}
        <section className="lp3-band lp3-band-navy" style={{ textAlign: 'center', padding: '72px 0' }}>
          <div className="lp3-container" style={{ maxWidth: 680 }}>
            <h2 className="fx-editorial" style={{ fontSize: 'clamp(1.85rem, 3.4vw, 2.75rem)', marginBottom: 14 }}>
              Step into a trading desk designed for clarity.
            </h2>
            <p className="muted" style={{ fontSize: '0.95rem', marginBottom: 26 }}>
              Explore the seeded demo workspace in one click or create your private trading ledger
              in seconds.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="btn btn-primary"
              >
                <span>{isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}</span>
                <ArrowRight size={14} />
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleLaunchDemo}
                disabled={launchingDemo}
              >
                <Play size={13} />
                <span>{launchingDemo ? 'Launching Demo…' : 'Try Live Demo'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp3-footer">
        <div className="lp3-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, fontSize: '0.78rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <MeridianEmblem size={22} />
            <span>Forex Journal · Trading Performance &amp; Risk Workspace</span>
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            <a href="#overview">Overview</a>
            <a href="#features">Capabilities</a>
            <a href="#analytics">Analytics</a>
            <Link to="/login">Sign In</Link>
            <Link to="/register">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
