import { createElement } from 'react';
import { Sector } from 'recharts';

/**
 * Centralized 60fps chart animation & hover physics presets shared across
 * AnalyticsPage, PropFirmPage, and any future Recharts visualizations.
 */
export const CHART_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const CHART_ANIMATION = {
  isAnimationActive: true,
  animationDuration: 650,
  animationEasing: 'ease-out',
};

export const SMOOTH_TOOLTIP_PROPS = {
  isAnimationActive: true,
  animationDuration: 220,
  animationEasing: 'ease-out',
  wrapperStyle: {
    zIndex: 9999,
    pointerEvents: 'none',
    outline: 'none',
  },
};

// Pure GPU CSS-interpolated tooltip preset (disables JS tweening so transform slides smoothly without snapping)
export const BUTTER_TOOLTIP_PROPS = {
  isAnimationActive: false,
  offset: 14,
  wrapperStyle: {
    zIndex: 9999,
    pointerEvents: 'none',
    outline: 'none',
  },
};

export const SERIES_PALETTE = [
  '#2458d3', // Meridian Cobalt
  '#6d4aff', // Royal Violet
  '#0e8a8d', // Deep Teal
  '#d97706', // Burnished Amber
  '#d1344b', // Crimson Rose
  '#0d8a5f', // Forest Jade
];

export const SESSION_COLOR_MAP = {
  ASIAN: '#d97706',
  ASIA: '#d97706',
  LONDON: '#2458d3',
  NEW_YORK: '#0d8a5f',
  NY_AM: '#0d8a5f',
  NY_PM: '#0e8a8d',
  OVERLAP: '#6d4aff',
  NO_SESSION: '#64748b',
};

export const BAR_CURSOR_STYLE = {
  fill: 'var(--border-subtle)',
  radius: 8,
};

export const CROSSHAIR_CURSOR_STYLE = {
  stroke: 'var(--accent-primary-border)',
  strokeWidth: 1.3,
  strokeDasharray: '4 4',
};

/**
 * Reusable Recharts <Pie activeShape={...} /> renderer.
 * Smoothly expands the hovered slice outward (+7px) with a soft matching outer glow ring.
 */
export function renderSmoothActivePieSector(props) {
  const {
    cx = 0,
    cy = 0,
    innerRadius = 0,
    outerRadius = 0,
    startAngle = 0,
    endAngle = 0,
    fill = '#38bdf8',
    cornerRadius = 0,
  } = props || {};

  return createElement(
    'g',
    {
      className: 'an-active-pie-sector',
      style: { filter: `drop-shadow(0 0 10px ${fill}66)` },
    },
    createElement(Sector, {
      cx,
      cy,
      innerRadius: outerRadius + 4,
      outerRadius: outerRadius + 11,
      startAngle,
      endAngle,
      fill,
      fillOpacity: 0.24,
      cornerRadius,
    }),
    createElement(Sector, {
      cx,
      cy,
      innerRadius: Math.max(0, innerRadius - 1),
      outerRadius: outerRadius + 7,
      startAngle,
      endAngle,
      fill,
      stroke: 'rgba(248, 250, 252, 0.4)',
      strokeWidth: 1.6,
      cornerRadius,
    })
  );
}
