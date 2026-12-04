import {
  Bell,
  Database,
  Globe,
  HelpCircle,
  Lock,
  Palette,
  Sliders,
  UserCircle2,
} from 'lucide-react';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'];

export const CURATED_TIMEZONES = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'New York (EST / EDT)' },
  { value: 'America/Chicago', label: 'Chicago (CST / CDT)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PST / PDT)' },
  { value: 'Europe/London', label: 'London (GMT / BST)' },
  { value: 'Europe/Berlin', label: 'Berlin / Frankfurt (CET / CEST)' },
  { value: 'Europe/Zurich', label: 'Zurich (CET / CEST)' },
  { value: 'Asia/Dubai', label: 'Dubai (GST)' },
  { value: 'Africa/Addis_Ababa', label: 'Addis Ababa (EAT)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'Australia/Sydney', label: 'Sydney (AEST / AEDT)' },
];

export const TEN_THEMES = [
  {
    id: 'midnight',
    name: 'Midnight',
    subtitle: 'Deep navy, blue & indigo',
    light: { canvas: '#f5f7fc', rail: '#eaeff9', surface: '#ffffff', accent: '#2952cc', ink: '#0f172e' },
    dark: { canvas: '#080d1a', rail: '#0c1326', surface: '#111a33', accent: '#638eff', ink: '#edf2ff' },
  },
  {
    id: 'arctic',
    name: 'Arctic',
    subtitle: 'Cool white, silver & blue',
    light: { canvas: '#f7fafd', rail: '#eef3f8', surface: '#ffffff', accent: '#0f62fe', ink: '#0f1b2d' },
    dark: { canvas: '#0b1119', rail: '#101823', surface: '#15202e', accent: '#5ea3ff', ink: '#f1f6fc' },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    subtitle: 'Forest green, emerald & teal',
    light: { canvas: '#f4f9f6', rail: '#e7f1eb', surface: '#ffffff', accent: '#0b7a57', ink: '#0c231b' },
    dark: { canvas: '#07130f', rail: '#0b1b16', surface: '#10241e', accent: '#22c58b', ink: '#eaf7f2' },
  },
  {
    id: 'amethyst',
    name: 'Amethyst',
    subtitle: 'Purple, violet & lavender',
    light: { canvas: '#f8f6fc', rail: '#efeaf8', surface: '#ffffff', accent: '#6d4aff', ink: '#1c1333' },
    dark: { canvas: '#0f0b1a', rail: '#151024', surface: '#1b1530', accent: '#a78bfa', ink: '#f4f0ff' },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    subtitle: 'Charcoal, amber & orange',
    light: { canvas: '#fbf7f2', rail: '#f4ece2', surface: '#ffffff', accent: '#c85a17', ink: '#24170f' },
    dark: { canvas: '#16110e', rail: '#1d1612', surface: '#241b16', accent: '#f58d42', ink: '#faf3ec' },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    subtitle: 'Deep blue, cyan & sky blue',
    light: { canvas: '#f2f9fb', rail: '#e5f2f6', surface: '#ffffff', accent: '#087ca6', ink: '#0b222c' },
    dark: { canvas: '#07131a', rail: '#0a1b24', surface: '#0f2430', accent: '#22c7e8', ink: '#eaf7fc' },
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    subtitle: 'Graphite, charcoal & gold',
    light: { canvas: '#f7f6f2', rail: '#eeece4', surface: '#ffffff', accent: '#a67c1e', ink: '#171614' },
    dark: { canvas: '#0f0f10', rail: '#151517', surface: '#1b1b1e', accent: '#e0b354', ink: '#f4f1ea' },
  },
  {
    id: 'rose',
    name: 'Rose',
    subtitle: 'Muted rose, pink & violet',
    light: { canvas: '#fbf6f8', rail: '#f4eaf0', surface: '#ffffff', accent: '#b83b6f', ink: '#26121e' },
    dark: { canvas: '#160c13', rail: '#1e111a', surface: '#261621', accent: '#ed6ca2', ink: '#fcf0f6' },
  },
  {
    id: 'sage',
    name: 'Sage',
    subtitle: 'Muted green & natural grey',
    light: { canvas: '#f6f7f4', rail: '#ebeee7', surface: '#ffffff', accent: '#4b7355', ink: '#1a211b' },
    dark: { canvas: '#101411', rail: '#161b17', surface: '#1c231e', accent: '#7fb38a', ink: '#eff3ef' },
  },
  {
    id: 'slate',
    name: 'Slate',
    subtitle: 'Blue-grey, silver & indigo',
    light: { canvas: '#faf8f3', rail: '#f2ede2', surface: '#ffffff', accent: '#2458d3', ink: '#121722' },
    dark: { canvas: '#0b101b', rail: '#0f1523', surface: '#141c2c', accent: '#5b8def', ink: '#f4f1ea' },
  },
];

export const ACCENT_OPTIONS = [
  { id: 'theme', label: 'Theme Default', swatch: 'linear-gradient(135deg, #2458d3, #0d8a5f)' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#2458d3' },
  { id: 'emerald', label: 'Emerald', swatch: '#0b7a57' },
  { id: 'indigo', label: 'Indigo', swatch: '#5b45e6' },
  { id: 'amber', label: 'Amber', swatch: '#c85a17' },
  { id: 'rose', label: 'Rose', swatch: '#b83b6f' },
  { id: 'cyan', label: 'Ocean Cyan', swatch: '#087ca6' },
  { id: 'gold', label: 'Restrained Gold', swatch: '#a67c1e' },
];

export const FONT_FAMILY_OPTIONS = [
  { id: 'inter', label: 'Inter (Default Sans)' },
  { id: 'jakarta', label: 'Plus Jakarta Sans' },
  { id: 'manrope', label: 'Manrope Geometric' },
  { id: 'dm-sans', label: 'DM Sans Editorial' },
  { id: 'plex', label: 'IBM Plex Mono' },
];

export const LANDING_ROUTE_OPTIONS = [
  { value: '/dashboard', label: 'Dashboard Overview (/dashboard)' },
  { value: '/journal', label: 'Trade History & Journal (/journal)' },
  { value: '/daily-journal', label: 'Daily Journal Sheet (/daily-journal)' },
  { value: '/analytics', label: 'Edge Analytics (/analytics)' },
  { value: '/calendar', label: 'Trading Calendar (/calendar)' },
  { value: '/prop-tracker', label: 'Prop Firm Desk (/prop-tracker)' },
  { value: '/live-accounts', label: 'Personal Capital (/live-accounts)' },
];

export const NUMBER_FORMAT_OPTIONS = [
  { id: 'EN_US', label: '1,234.56 (Comma / Dot)', sample: '12,480.50' },
  { id: 'EU_DOT', label: '1.234,56 (Dot / Comma)', sample: '12.480,50' },
  { id: 'SPACE_DOT', label: '1 234.56 (Space / Dot)', sample: '12 480.50' },
];

export const DEFAULT_NOTIFICATIONS_PREFS = {
  drawdownWarnings: true,
  propMilestones: true,
  journalReminders: true,
  accountActivity: true,
  appUpdates: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  frequency: 'REALTIME', // 'REALTIME' | 'HOURLY' | 'DAILY'
};

export const DEFAULT_APP_PREFS = {
  defaultLandingRoute: '/dashboard',
  defaultDashboardView: 'OVERVIEW',
  defaultCalendarView: 'PNL',
  rememberLastRoute: false,
  autosaveDrafts: true,
  confirmBeforeDelete: true,
  defaultPaginationSize: '50',
  enableShortcuts: true,
  defaultMetricUnit: 'USD',
  defaultTradeView: 'TABLE',
  showMissedInCalendar: true,
};

export const SETTINGS_GROUPS = [
  {
    group: 'Account & Locale',
    items: [
      { id: 'profile', label: 'Personal Profile', Icon: UserCircle2, tone: 'var(--accent-primary)', desc: 'Avatar photo, full name, display identity, bio & location' },
      { id: 'security', label: 'Account & Security', Icon: Lock, tone: 'var(--signal-profit)', desc: 'Sign-in email, password rotation & global device session sign-out' },
      { id: 'regional', label: 'Regional Preferences', Icon: Globe, tone: 'var(--mod-lab)', desc: 'Timezone detection, DST clock, date/time, separators & display currency' },
    ],
  },
  {
    group: 'Workspace Design',
    items: [
      { id: 'appearance', label: 'Appearance & Themes', Icon: Palette, tone: 'var(--mod-strategy)', desc: '10 light/dark theme systems, typography, density, radius & accessibility' },
      { id: 'notifications', label: 'Notifications', Icon: Bell, tone: 'var(--mod-journal)', desc: 'In-app workspace alert categories, quiet hours & delivery cadence' },
      { id: 'preferences', label: 'Application Preferences', Icon: Sliders, tone: 'var(--mod-capital)', desc: 'Startup view, navigation memory, density, shortcuts & chart defaults' },
    ],
  },
  {
    group: 'Privacy & Platform',
    items: [
      { id: 'data', label: 'Data & Privacy', Icon: Database, tone: 'var(--mod-analytics)', desc: 'JSON/CSV/PDF exports, privacy masking, retention & preference reset' },
      { id: 'about', label: 'Help & About', Icon: HelpCircle, tone: 'var(--mod-prop)', desc: 'Documentation, FAQs, keyboard shortcuts, version & service status' },
    ],
  },
];

export const ALL_SETTINGS_ITEMS = SETTINGS_GROUPS.flatMap((g) => g.items);

export const LEGACY_TAB_MAP = {
  overview: 'profile',
  account: 'regional',
  trading: 'preferences',
  discipline: 'preferences',
  journal: 'preferences',
  tags: 'preferences',
};

export const SETTINGS_SEARCH_INDEX = [
  { tab: 'profile', key: 'prof-avatar', label: 'Profile Photo Upload, Crop & Removal', keywords: 'avatar picture photo upload crop remove' },
  { tab: 'profile', key: 'prof-identity', label: 'First Name, Last Name, Display Name & Bio', keywords: 'first last display name bio country location profile' },
  { tab: 'security', key: 'sec-email', label: 'Email Address & Credential Rotation', keywords: 'email change password recovery reset' },
  { tab: 'security', key: 'sec-sessions', label: 'Sign Out All Devices & Token Security', keywords: 'logout sessions devices revoke security token' },
  { tab: 'regional', key: 'reg-timezone', label: 'Timezone Auto-Detect, UTC Offset & DST Clock', keywords: 'timezone auto detect search utc offset dst time clock' },
  { tab: 'regional', key: 'reg-formats', label: 'Date, Time (12h/24h), Week Start, Currency & Separators', keywords: 'date time 12 24 week monday sunday currency number separators' },
  { tab: 'appearance', key: 'app-themes', label: '10 Light/Dark Themes & Accent Color Studio', keywords: 'theme midnight arctic emerald amethyst sunset ocean obsidian rose sage slate dark light accent preview' },
  { tab: 'appearance', key: 'app-a11y', label: 'Density, Fonts, Border Radius, Contrast & Color-Blind', keywords: 'density compact spacious font size family radius sidebar high contrast color blind motion' },
  { tab: 'notifications', key: 'notif-channels', label: 'In-App Alert Categories, Quiet Hours & Cadence', keywords: 'notifications alerts drawdown reminders quiet hours frequency' },
  { tab: 'preferences', key: 'pref-nav', label: 'Default Landing Page, Remember Route & Pagination', keywords: 'landing page dashboard calendar remember route table density pagination shortcuts delete confirm' },
  { tab: 'data', key: 'data-export', label: 'Export JSON, CSV, PDF & Privacy Mask', keywords: 'export backup json csv pdf privacy mask retention reset' },
  { tab: 'about', key: 'about-info', label: 'Documentation, FAQs, Service Status & Changelog', keywords: 'help documentation faq version changelog shortcuts' },
];

export function formatLiveClock(tz, use12Hour = false) {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: Boolean(use12Hour),
      weekday: 'short',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: Boolean(use12Hour),
      weekday: 'short',
    }).format(new Date());
  }
}

export function getTimezoneUtcOffset(tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatDateSample(fmt) {
  if (fmt === 'MM/DD/YYYY') return '12/02/2026';
  if (fmt === 'DD/MM/YYYY') return '02/12/2026';
  return '2026-12-02';
}

export function formatNumberSample(mode) {
  return NUMBER_FORMAT_OPTIONS.find((o) => o.id === mode)?.sample || '12,480.50';
}
