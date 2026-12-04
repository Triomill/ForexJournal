import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BAR_CURSOR_STYLE,
  CHART_ANIMATION,
  CROSSHAIR_CURSOR_STYLE,
  renderSmoothActivePieSector,
  SMOOTH_TOOLTIP_PROPS,
} from '../src/config/chartMotion.js';
import {
  buildMonotonePath,
  buildSmoothPath,
  computeEdgeRadarAxes,
  computeNiceNumericScale,
  computeRecoveryFactor,
  findPointOnSvgPathAtX,
  formatCompactAxisMoney,
  formatEquityTradeSubtitle,
  formatMoney,
  formatProfitFactor,
  formatR,
  resolveEquityMilestoneIndex,
} from '../src/components/analytics/chartUtils.js';

describe('Analytics Chart Utilities', () => {
  it('formats R-multiples, signed money, compact axis ticks, and profit factors', () => {
    assert.equal(formatR(2.5), '+2.5R');
    assert.equal(formatR(-1.25), '-1.25R');
    assert.equal(formatR(0), '0.0R');

    assert.equal(formatMoney(null, 'USD'), '—');
    assert.match(formatMoney(1250, 'USD', { signed: true }), /^\+.*1,250\.00/);
    assert.match(formatMoney(-450, 'USD', { signed: true }), /-.*450\.00/);

    assert.equal(formatCompactAxisMoney(12500, 'USD'), '$12.5k');
    assert.equal(formatCompactAxisMoney(-2500000, 'USD'), '-$2.5M');
    assert.equal(formatCompactAxisMoney(103050, 'USD', 200), '$103,050');
    assert.equal(formatCompactAxisMoney(103500, 'USD', 40000), '$103.5k');

    assert.equal(formatProfitFactor(null, 'NO_LOSSES', 5), '∞');
    assert.equal(formatProfitFactor(2.345, 'OK', 10), '2.35');
    assert.equal(formatProfitFactor(null, 'INSUFFICIENT_DATA', 0), '—');
  });

  it('builds smooth SVG paths cleanly for 0, 1, 2, and many coordinates', () => {
    assert.equal(buildSmoothPath([]), '');
    assert.equal(buildSmoothPath([{ x: 10, y: 20 }]), 'M10.00,20.00');
    assert.equal(
      buildSmoothPath([
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ]),
      'M0.00,0.00 L100.00,50.00'
    );
    const smooth = buildSmoothPath([
      { x: 0, y: 10 },
      { x: 50, y: 30 },
      { x: 100, y: 15 },
    ]);
    assert.match(smooth, /^M0\.00,10\.00 C.*100\.00,15\.00$/);
  });

  it('computes 6-axis trader edge radar scores for healthy, empty, and currency-conflict datasets', () => {
    const emptyRadar = computeEdgeRadarAxes({ overview: { totalClosedTrades: 0 } });
    assert.equal(emptyRadar.compositeScore, 0);
    assert.equal(emptyRadar.axes.length, 6);
    assert.equal(emptyRadar.tierLabel, 'No Data');

    const healthy = computeEdgeRadarAxes({
      overview: {
        totalClosedTrades: 40,
        winRate: 62.5,
        profitFactor: 2.7,
        profitFactorStatus: 'OK',
        expectancyR: 0.75,
        netProfitLoss: 3200,
        maxDrawdownAmount: 800,
        maxDrawdownPercent: 3.2,
        avgWin: 600,
        avgLoss: 250,
        currencyConflict: false,
      },
      disciplineAndPsychology: {
        ruleAdherence: { ruleComplianceRate: 92 },
      },
    });

    assert.equal(healthy.axes.length, 6);
    assert.ok(healthy.compositeScore >= 80);
    assert.ok(healthy.axes.every((a) => a.score >= 0 && a.score <= 100));

    const conflictRadar = computeEdgeRadarAxes({
      overview: {
        totalClosedTrades: 12,
        winRate: 50,
        profitFactor: null,
        profitFactorStatus: 'OK',
        expectancyR: 0.4,
        maxDrawdownPercent: 0,
        currencyConflict: true,
      },
      disciplineAndPsychology: {
        ruleAdherence: { ruleComplianceRate: 80 },
      },
    });
    assert.equal(conflictRadar.axes.find((a) => a.key === 'drawdown')?.displayValue, 'R-Scoped');
    assert.equal(conflictRadar.axes.find((a) => a.key === 'avgWinLoss')?.displayValue, 'Multi-CCY');

    const rf = computeRecoveryFactor({ totalClosedTrades: 10, netProfitLoss: 900, maxDrawdownAmount: 300 });
    assert.equal(rf.label, '3.00');
  });

  it('builds monotone curve paths, nice numeric scales, milestone lookup, and trade subtitles', () => {
    const mono = buildMonotonePath([
      { x: 0, y: 200 },
      { x: 100, y: 120 },
      { x: 200, y: 120 },
      { x: 300, y: 60 },
    ]);
    assert.match(mono, /^M0\.00,200\.00 C.*300\.00,60\.00$/);

    const scale = computeNiceNumericScale([103000, 103042, 103078], { desiredTicks: 5 });
    assert.ok(scale.min <= 103000);
    assert.ok(scale.max >= 103078);
    assert.ok(scale.ticks.length >= 4);

    // Binary search helper using mock SVG getPointAtLength
    const coords = [
      { x: 80, y: 260, index: 0 },
      { x: 280, y: 180, index: 1 },
      { x: 480, y: 100, index: 2 },
    ];
    const mockPath = {
      getPointAtLength(len) {
        const t = len / 400;
        return { x: 80 + t * 400, y: 260 - t * 160 };
      },
    };
    const pt = findPointOnSvgPathAtX(mockPath, 280, 400, coords);
    assert.ok(Math.abs(pt.x - 280) < 0.5);
    assert.ok(Math.abs(pt.y - 180) < 0.5);

    // Milestone index stays at Start before Trade #1 and transitions cleanly at each trade X
    assert.equal(resolveEquityMilestoneIndex(coords, 140), 0);
    assert.equal(resolveEquityMilestoneIndex(coords, 280), 1);
    assert.equal(resolveEquityMilestoneIndex(coords, 410), 1);
    assert.equal(resolveEquityMilestoneIndex(coords, 480), 2);

    // Subtitle fix: only Start shows "Account baseline"; trades show real attribution
    assert.equal(formatEquityTradeSubtitle({ index: 0, symbol: null }), 'Account baseline');
    assert.equal(
      formatEquityTradeSubtitle({ index: 1, symbol: 'XAUUSD', position: 'BUY' }),
      'XAUUSD · LONG'
    );
    assert.equal(
      formatEquityTradeSubtitle({
        index: 2,
        symbol: 'BTCUSDT',
        position: 'SELL',
        strategyName: 'Breakout',
      }),
      'BTCUSDT · SHORT · Breakout'
    );
    assert.notEqual(formatEquityTradeSubtitle({ index: 3 }), 'Account baseline');

    // Global Chart Motion System presets & active pie sector renderer
    assert.equal(CHART_ANIMATION.isAnimationActive, true);
    assert.equal(CHART_ANIMATION.animationDuration, 650);
    assert.equal(SMOOTH_TOOLTIP_PROPS.animationDuration, 220);
    assert.equal(SMOOTH_TOOLTIP_PROPS.wrapperStyle.zIndex, 9999);
    assert.equal(BAR_CURSOR_STYLE.radius, 8);
    assert.ok(CROSSHAIR_CURSOR_STYLE.strokeDasharray);

    const sectorEl = renderSmoothActivePieSector({
      cx: 100,
      cy: 100,
      innerRadius: 50,
      outerRadius: 80,
      startAngle: 0,
      endAngle: 90,
      fill: '#10b981',
    });
    assert.equal(sectorEl.type, 'g');
    assert.equal(sectorEl.props.children.length, 2);
    assert.equal(sectorEl.props.children[1].props.outerRadius, 87);
  });
});
