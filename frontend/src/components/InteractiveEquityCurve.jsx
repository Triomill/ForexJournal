import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import AnalyticsTooltip from './AnalyticsTooltip.jsx';
import {
  buildMonotonePath,
  clamp,
  computeNiceNumericScale,
  findPointOnSvgPathAtX,
  formatCompactAxisMoney,
  formatEquityTradeSubtitle,
  formatMoney,
  formatR,
  resolveEquityMilestoneIndex,
} from './analytics/chartUtils.js';

const GRID_STROKE = 'var(--chart-grid)';
const AXIS_STROKE = 'var(--chart-axis-line)';

/**
 * High-precision 60fps interactive equity curve.
 * Uses binary search over SVGPathElement.getPointAtLength() inside requestAnimationFrame
 * so the glowing tracker dot, crosshair, and glassmorphism card glide pixel-by-pixel
 * directly along the monotone curve without jumping between discrete trade nodes.
 */
export default function InteractiveEquityCurve({
  points = [],
  unitMode = 'USD',
  currency = 'USD',
  startingBalance = 0,
  isPositive = true,
  height = 360,
}) {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const curvePathRef = useRef(null);
  const crosshairRef = useRef(null);
  const trackerGlowRef = useRef(null);
  const trackerDotRef = useRef(null);
  const tooltipWrapRef = useRef(null);

  const pathLenRef = useRef(0);
  const rafRef = useRef(null);
  const targetXRef = useRef(null);
  const currentXRef = useRef(null);
  const hoveredRef = useRef(false);
  const lastPointRef = useRef(null);
  const activeIndexRef = useRef(0);

  const [svgWidth, setSvgWidth] = useState(880);
  const [activeIndex, setActiveIndex] = useState(0);

  // Measure responsive container width cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      const next = Math.max(300, Math.round(el.clientWidth || 880));
      setSvgWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };

    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const strokeColor = isPositive ? 'var(--signal-profit)' : 'var(--signal-loss)';
  const dataKey = unitMode === 'R' ? 'cumulativeR' : 'equity';
  const baseline = unitMode === 'R' ? 0 : Number(startingBalance ?? 0);

  const geometry = useMemo(() => {
    if (!points || points.length <= 1) return null;

    const leftPad = svgWidth < 540 ? 64 : 84;
    const margin = { top: 18, right: 20, bottom: 32, left: leftPad };
    const plotW = Math.max(120, svgWidth - margin.left - margin.right);
    const plotH = Math.max(120, height - margin.top - margin.bottom);

    const rawValues = points.map((p) => Number(p[dataKey] ?? 0));
    const yScale = computeNiceNumericScale(rawValues, { desiredTicks: 6 });

    const coords = points.map((pt, idx) => {
      const val = Number(pt[dataKey] ?? 0);
      const x = margin.left + (idx / (points.length - 1)) * plotW;
      const yRatio = (val - yScale.min) / yScale.span;
      const y = margin.top + (1 - yRatio) * plotH;
      return {
        ...pt,
        index: pt.index ?? idx,
        x,
        y,
        plotValue: val,
      };
    });

    const linePath = buildMonotonePath(coords);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const plotBottom = margin.top + plotH;
    const areaPath = `${linePath} L${last.x.toFixed(2)},${plotBottom.toFixed(2)} L${first.x.toFixed(2)},${plotBottom.toFixed(2)} Z`;

    const yTicks = yScale.ticks.map((tickVal) => {
      const yRatio = (tickVal - yScale.min) / yScale.span;
      const yPos = margin.top + (1 - yRatio) * plotH;
      const labelText =
        unitMode === 'R'
          ? `${Number(tickVal).toFixed(1)}R`
          : formatCompactAxisMoney(tickVal, currency, yScale.span);
      return { value: tickVal, y: yPos, label: labelText };
    });

    const xTickStep = Math.max(1, Math.ceil((coords.length * 88) / plotW));
    const xTicks = [];
    for (let i = 0; i < coords.length; i += xTickStep) {
      xTicks.push({ index: i, x: coords[i].x, label: coords[i].label || `#${i}` });
    }
    const lastTick = xTicks[xTicks.length - 1];
    if (!lastTick || (lastTick.index !== coords.length - 1 && last.x - lastTick.x >= 56)) {
      xTicks.push({
        index: coords.length - 1,
        x: last.x,
        label: last.label || `#${coords.length - 1}`,
      });
    }

    const showBaseline = baseline >= yScale.min && baseline <= yScale.max;
    const baselineY = showBaseline
      ? margin.top + (1 - (baseline - yScale.min) / yScale.span) * plotH
      : null;

    return {
      margin,
      plotW,
      plotH,
      plotBottom,
      yScale,
      coords,
      linePath,
      areaPath,
      yTicks,
      xTicks,
      baselineY,
    };
  }, [points, svgWidth, height, dataKey, unitMode, currency, baseline]);

  // Cache curve SVG arc length whenever the rendered path updates
  useLayoutEffect(() => {
    if (curvePathRef.current && typeof curvePathRef.current.getTotalLength === 'function') {
      pathLenRef.current = curvePathRef.current.getTotalLength();
    } else {
      pathLenRef.current = 0;
    }
  }, [geometry?.linePath]);

  // Reset activeIndex bounds if points shrink
  useEffect(() => {
    if (!geometry) return;
    if (activeIndexRef.current >= geometry.coords.length) {
      activeIndexRef.current = 0;
      setActiveIndex(0);
    }
  }, [geometry]);

  const positionTooltipNearPoint = useCallback(
    (pt) => {
      const tipWrap = tooltipWrapRef.current;
      if (!tipWrap || !pt) return;

      const tipW = tipWrap.offsetWidth || 236;
      const tipH = tipWrap.offsetHeight || 152;
      const gap = 18;
      const flipLeft = pt.x + gap + tipW > svgWidth - 8;

      const tx = flipLeft
        ? Math.max(8, pt.x - tipW - gap)
        : Math.min(svgWidth - tipW - 8, pt.x + gap);
      const ty = clamp(pt.y - tipH * 0.45, 8, height - tipH - 8);

      tipWrap.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      tipWrap.style.opacity = '1';
    },
    [svgWidth, height]
  );

  // Re-clamp tooltip position smoothly if milestone text width changes while hovering
  useLayoutEffect(() => {
    if (hoveredRef.current && lastPointRef.current) {
      positionTooltipNearPoint(lastPointRef.current);
    }
  }, [activeIndex, positionTooltipNearPoint]);

  const applyCursorAtLocalX = useCallback(
    (localX) => {
      if (!geometry) return;
      const pt = findPointOnSvgPathAtX(
        curvePathRef.current,
        localX,
        pathLenRef.current,
        geometry.coords
      );

      hoveredRef.current = true;
      lastPointRef.current = pt;

      if (crosshairRef.current) {
        crosshairRef.current.setAttribute('x1', pt.x.toFixed(2));
        crosshairRef.current.setAttribute('x2', pt.x.toFixed(2));
        crosshairRef.current.style.opacity = '1';
      }
      if (trackerGlowRef.current) {
        trackerGlowRef.current.setAttribute('cx', pt.x.toFixed(2));
        trackerGlowRef.current.setAttribute('cy', pt.y.toFixed(2));
        trackerGlowRef.current.style.opacity = '1';
      }
      if (trackerDotRef.current) {
        trackerDotRef.current.setAttribute('cx', pt.x.toFixed(2));
        trackerDotRef.current.setAttribute('cy', pt.y.toFixed(2));
        trackerDotRef.current.style.opacity = '1';
      }

      positionTooltipNearPoint(pt);

      const nextIdx = resolveEquityMilestoneIndex(geometry.coords, pt.x);
      if (nextIdx !== activeIndexRef.current) {
        activeIndexRef.current = nextIdx;
        setActiveIndex(nextIdx);
      }
    },
    [geometry, positionTooltipNearPoint]
  );

  const stepLerpLoop = useCallback(() => {
    rafRef.current = null;
    if (!hoveredRef.current || targetXRef.current === null || !geometry) return;

    const targetX = targetXRef.current;
    const prevX = currentXRef.current === null ? targetX : currentXRef.current;
    const diff = targetX - prevX;
    const nextX = Math.abs(diff) < 0.35 ? targetX : prevX + diff * 0.36;
    currentXRef.current = nextX;

    applyCursorAtLocalX(nextX);

    if (Math.abs(targetX - nextX) >= 0.35 && hoveredRef.current) {
      rafRef.current = window.requestAnimationFrame(stepLerpLoop);
    }
  }, [geometry, applyCursorAtLocalX]);

  const scheduleCursorUpdate = useCallback(
    (clientX) => {
      if (!geometry || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;

      const scaleX = svgWidth / rect.width;
      const minX = geometry.coords[0].x;
      const maxX = geometry.coords[geometry.coords.length - 1].x;
      const localX = clamp((clientX - rect.left) * scaleX, minX, maxX);

      hoveredRef.current = true;
      targetXRef.current = localX;
      if (currentXRef.current === null) {
        currentXRef.current = localX;
      }

      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(stepLerpLoop);
      }
    },
    [geometry, svgWidth, stepLerpLoop]
  );

  const handleMouseMove = useCallback(
    (e) => {
      scheduleCursorUpdate(e.clientX);
    },
    [scheduleCursorUpdate]
  );

  const handleTouchMove = useCallback(
    (e) => {
      if (e.touches && e.touches[0]) {
        scheduleCursorUpdate(e.touches[0].clientX);
      }
    },
    [scheduleCursorUpdate]
  );

  const hideTracker = useCallback(() => {
    hoveredRef.current = false;
    targetXRef.current = null;
    currentXRef.current = null;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (crosshairRef.current) crosshairRef.current.style.opacity = '0';
    if (trackerGlowRef.current) trackerGlowRef.current.style.opacity = '0';
    if (trackerDotRef.current) trackerDotRef.current.style.opacity = '0';
    if (tooltipWrapRef.current) tooltipWrapRef.current.style.opacity = '0';
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  if (!geometry) {
    return (
      <div className="an-chart-empty" style={{ minHeight: height }}>
        <span className="an-empty-icon" aria-hidden="true">
          <TrendingUp size={22} />
        </span>
        <p className="muted">Log closed trades to plot your interactive equity curve.</p>
      </div>
    );
  }

  const gradId = `anEqAreaGrad_${uid}`;
  const glowId = `anEqLineGlow_${uid}`;
  const activeDatum = geometry.coords[activeIndex] || geometry.coords[0];
  const milestoneR = geometry.coords.length <= 45 ? 2.8 : 2.1;

  return (
    <div
      ref={containerRef}
      className="an-eq-svg-wrap"
      style={{ height }}
      onMouseMove={handleMouseMove}
      onMouseLeave={hideTracker}
      onTouchMove={handleTouchMove}
      onTouchEnd={hideTracker}
    >
      <svg
        ref={svgRef}
        className="an-eq-svg"
        width={svgWidth}
        height={height}
        viewBox={`0 0 ${svgWidth} ${height}`}
        role="img"
        aria-label="Interactive cumulative equity curve"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.40" />
            <stop offset="65%" stopColor={strokeColor} stopOpacity="0.11" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
          <filter id={glowId} x="-10%" y="-20%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Horizontal Gridlines & Y-Axis Labels */}
        {geometry.yTicks.map((tick) => (
          <g key={`y-${tick.value}`}>
            <line
              x1={geometry.margin.left}
              x2={svgWidth - geometry.margin.right}
              y1={tick.y}
              y2={tick.y}
              stroke={GRID_STROKE}
              strokeWidth="1"
            />
            <text
              x={geometry.margin.left - 10}
              y={tick.y + 4}
              textAnchor="end"
              fill="var(--chart-axis)"
              fontSize="11"
              className="mono-num"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* X-Axis Line & Date Ticks */}
        <line
          x1={geometry.margin.left}
          x2={svgWidth - geometry.margin.right}
          y1={geometry.plotBottom}
          y2={geometry.plotBottom}
          stroke={AXIS_STROKE}
          strokeWidth="1"
        />
        {geometry.xTicks.map((tick) => (
          <g key={`x-${tick.index}`}>
            <line
              x1={tick.x}
              x2={tick.x}
              y1={geometry.plotBottom}
              y2={geometry.plotBottom + 5}
              stroke={AXIS_STROKE}
              strokeWidth="1"
            />
            <text
              x={tick.x}
              y={geometry.plotBottom + 20}
              textAnchor={
                tick.index === 0
                  ? 'start'
                  : tick.index === geometry.coords.length - 1
                    ? 'end'
                    : 'middle'
              }
              fill="var(--chart-axis)"
              fontSize="11"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Baseline / Break-Even Reference Line */}
        {geometry.baselineY !== null && (
          <line
            x1={geometry.margin.left}
            x2={svgWidth - geometry.margin.right}
            y1={geometry.baselineY}
            y2={geometry.baselineY}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        )}

        {/* Gradient Fill Area */}
        <path d={geometry.areaPath} fill={`url(#${gradId})`} />

        {/* Glowing Monotone Curve Line (queried directly via getPointAtLength) */}
        <path
          ref={curvePathRef}
          d={geometry.linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${glowId})`}
        />

        {/* Subtle Milestone Markers at Each Trade Position */}
        {geometry.coords.length <= 220 &&
          geometry.coords.map((pt) => {
            const isActiveMilestone = pt.index === activeDatum?.index;
            return (
              <circle
                key={`ms-${pt.index}`}
                cx={pt.x}
                cy={pt.y}
                r={isActiveMilestone ? milestoneR + 1.2 : milestoneR}
                fill={isActiveMilestone ? strokeColor : 'var(--chart-dot-bg)'}
                stroke={strokeColor}
                strokeWidth={isActiveMilestone ? 2 : 1.5}
                opacity={isActiveMilestone ? 0.95 : 0.72}
              />
            );
          })}

        {/* Crisp Dashed Vertical Crosshair at Cursor X */}
        <line
          ref={crosshairRef}
          className="an-eq-crosshair"
          x1={geometry.margin.left}
          x2={geometry.margin.left}
          y1={geometry.margin.top}
          y2={geometry.plotBottom}
          stroke="rgba(148, 163, 184, 0.55)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />

        {/* Glowing Tracker Dot Directly ON the Curve Line */}
        <circle
          ref={trackerGlowRef}
          className="an-eq-tracker-glow"
          cx={geometry.coords[0].x}
          cy={geometry.coords[0].y}
          r="11"
          fill={strokeColor}
          fillOpacity="0.22"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />
        <circle
          ref={trackerDotRef}
          className="an-eq-tracker-dot"
          cx={geometry.coords[0].x}
          cy={geometry.coords[0].y}
          r="5.5"
          fill="var(--chart-dot-bg)"
          stroke={strokeColor}
          strokeWidth="2.8"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />
      </svg>

      {/* Floating Dark Glassmorphism Card Anchored to (x, y) Along the Curve */}
      <div
        ref={tooltipWrapRef}
        className="an-eq-floating-tooltip"
        style={{ opacity: 0, pointerEvents: 'none' }}
      >
        <AnalyticsTooltip
          active
          payload={[{ payload: { ...activeDatum, accentColor: strokeColor }, color: strokeColor }]}
          titleFormatter={(d) =>
            d.index === 0 ? 'Starting Baseline' : `Trade #${d.index} · ${d.tradeDate || d.label}`
          }
          subtitleFormatter={formatEquityTradeSubtitle}
          badgeFormatter={(d) => {
            if (d.index === 0) return null;
            if (unitMode === 'R' || d.pnl === null || d.pnl === undefined) {
              const r = Number(d.rMultiple ?? 0);
              return { text: formatR(r), tone: r >= 0 ? 'win' : 'loss' };
            }
            const pnl = Number(d.pnl ?? 0);
            return {
              text: formatMoney(pnl, currency, { signed: pnl !== 0 }),
              tone: pnl >= 0 ? 'win' : 'loss',
            };
          }}
          rowsFormatter={(d) => {
            const hasUsd = d.equity !== null && d.equity !== undefined;
            if (d.index === 0) {
              return [
                ...(hasUsd
                  ? [{ label: 'Account Equity', value: formatMoney(d.equity, currency) }]
                  : []),
                {
                  label: unitMode === 'R' || !hasUsd ? 'Cumulative R' : 'Cumulative P&L',
                  value: unitMode === 'R' || !hasUsd ? formatR(0) : formatMoney(0, currency),
                },
              ];
            }

            if (unitMode === 'R' || !hasUsd) {
              return [
                {
                  label: 'Cumulative R',
                  value: formatR(d.cumulativeR),
                  tone: (d.cumulativeR ?? 0) >= 0 ? 'text-profit' : 'text-loss',
                },
                ...(hasUsd
                  ? [
                      {
                        label: 'Account Equity',
                        value: formatMoney(d.equity, currency),
                        tone: d.equity >= baseline ? 'text-profit' : 'text-loss',
                      },
                    ]
                  : []),
                ...(d.cumulativePnl !== null && d.cumulativePnl !== undefined
                  ? [
                      {
                        label: 'Cumulative P&L',
                        value: formatMoney(d.cumulativePnl, currency, { signed: true }),
                        tone: d.cumulativePnl >= 0 ? 'text-profit' : 'text-loss',
                      },
                    ]
                  : []),
                {
                  label: 'Trade P&L',
                  value:
                    d.pnl !== null && d.pnl !== undefined
                      ? `${formatMoney(d.pnl, currency, { signed: true })} (${formatR(d.rMultiple)})`
                      : formatR(d.rMultiple),
                  tone: (d.pnl ?? d.rMultiple ?? 0) >= 0 ? 'text-profit' : 'text-loss',
                },
              ];
            }

            return [
              {
                label: 'Account Equity',
                value: formatMoney(d.equity, currency),
                tone: (d.equity ?? 0) >= baseline ? 'text-profit' : 'text-loss',
              },
              {
                label: 'Cumulative P&L',
                value: formatMoney(d.cumulativePnl, currency, { signed: true }),
                tone: (d.cumulativePnl ?? 0) >= 0 ? 'text-profit' : 'text-loss',
              },
              {
                label: 'Trade P&L',
                value:
                  d.pnl !== null && d.pnl !== undefined
                    ? `${formatMoney(d.pnl, currency, { signed: true })} (${formatR(d.rMultiple)})`
                    : formatR(d.rMultiple),
                tone: (d.pnl ?? d.rMultiple ?? 0) >= 0 ? 'text-profit' : 'text-loss',
              },
            ];
          }}
        />
      </div>
    </div>
  );
}
