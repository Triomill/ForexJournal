# Forex Trading Journal — Project Status, Architecture & AI Handoff Guide

> **Last Verified Against Codebase:** `2026-12-01`
> **Workspace Root:** `D:\ForexJournal`
> **Purpose of This Document:** Complete technical handoff and status snapshot created after chat history loss so any AI assistant (or developer) can immediately resume work with full context on what has been built, what was most recently changed, what is partially wired, and what remains to be done.

---

## 1. Quick-Start & Runtime Snapshot

### 1.1 Tech Stack & Versions
- **Architecture:** Modular PERN Monorepo (`backend/` + `frontend/` + `docs/`). Designed to support both web and future React Native mobile clients via a shared REST API (`/api` and `/api/v1`).
- **Backend (`backend/package.json`):**
  - Node.js ESM (`"type": "module"`), Express `^5.3.0`
  - Database: PostgreSQL (`pg ^8.23.1`) **and** embedded local PostgreSQL (`@electric-sql/pglite ^0.6.1`) via a unified pool wrapper in `backend/src/config/db.js`
  - Auth & Security: `jsonwebtoken ^9.0.3`, `bcryptjs ^3.0.3`, `cookie-parser ^1.4.7`, `helmet ^8.3.0`, `cors ^2.8.6`, `express-rate-limit ^8.7.5`, `dotenv ^18.0.10`
  - File Uploads: `multer ^2.5.0` (memory storage + magic-byte MIME verification)
  - Zero-dependency custom CSV formatter (`csvFormatter.js`) and raw PDF 1.4 generator (`pdfGenerator.js`)
- **Frontend (`frontend/package.json`):**
  - React `^19.3.1`, React DOM `^19.3.1`, React Router DOM `^7.18.7`
  - Charts: `recharts ^3.11.3` (installed today `2026-12-01`) + custom 60fps `requestAnimationFrame` SVG equity curve (`InteractiveEquityCurve.jsx`)
  - Build Tool: Vite `^8.4.0` + `@vitejs/plugin-react ^6.3.0`
  - Styling: Custom CSS design system (`frontend/src/styles/index.css`, ~144 KB) with Dark/Light theme via `data-theme` attribute on `<html>` (no Tailwind or UI component library).

### 1.2 How to Run Locally
- **Root launcher (`package.json` / `start.mjs`):** `npm start` or `node start.mjs` spawns:
  - Backend on `http://localhost:5000` (`node src/server.js`)
  - Frontend on `http://localhost:5173` (`vite --host localhost --port 5173`)
  - Windows convenience script: `start-journal.bat` opens both servers in separate `cmd` windows and launches `http://localhost:5173`.
- **Vite Dev Proxy (`frontend/vite.config.js`):** All `/api` requests from `:5173` proxy to `http://localhost:5000`.
- **Database Mode (`backend/src/config/db.js`):**
  - If `DATABASE_URL` starts with `postgres://` or `postgresql://`, uses `pg.Pool` (auto-enables SSL for `neon.tech`, `supabase.co`, `sslmode=require`, or `DB_SSL=true`).
  - Otherwise (or with `pglite://./data/pgdata`), uses embedded **PGlite** stored in `backend/data/pgdata`.
  - On startup, `backend/src/server.js` automatically runs `initializeDatabase(pool)` which executes `schema.sql` + `SCHEMA_MIGRATIONS_SQL` inside a `BEGIN`/`COMMIT` transaction.

### 1.3 Verified Test & Build Status (Tested `2026-12-01`)
> **PowerShell note on this Windows machine:** Running `npm` directly in PowerShell fails because `npm.ps1` is blocked by execution policy. Use `npm.cmd` or `node` directly.

- **Backend Tests:**
  - Command: `cd D:\ForexJournal\backend; node --test --test-concurrency=1 tests/*.test.js`
  - Result: **33 / 33 tests passing across 16 suites** (17.0s).
  - **IMPORTANT GOTCHA:** Running `npm test` (`node --test tests/*.test.js` without `--test-concurrency=1`) runs test files in parallel. Because multiple integration tests call `createPglitePool()` with no path argument (defaulting to disk `backend/data/pgdata` due to `.env` / default dir), parallel execution causes lock contention and caused `backtests.test.js` to time out at 84s. Running with `--test-concurrency=1` passes cleanly every time.
- **Frontend Tests:**
  - Command: `cd D:\ForexJournal\frontend; node --test tests/*.test.js`
  - Result: **8 / 8 tests passing across 2 suites** (`client.test.js`, `analyticsCharts.test.js`).
- **Frontend Production Build:**
  - Command: `cd D:\ForexJournal\frontend; npm.cmd run build`
  - Result: **Succeeded cleanly** (`670` modules transformed; `dist/assets/index-*.css` `108.95 kB`, `dist/assets/index-*.js` `1,275.91 kB`). Note: Vite emits a >500 kB chunk-size warning because route-level code splitting has not yet been implemented.

---

## 2. Project Chronology (What Was Built & When)

From file timestamps and specifications in `D:\ForexJournal`, development progressed in clear stages:

1. **Nov 28, 2026 — Discovery, SRS, Core Backend & MVP Scaffold:**
   - Authored `docs/SRC.md` (Phase 1 Product Vision & Discovery) and `docs/ARCHITECTURE.md` (Phase 2 SRS: FR-001 to FR-014, Business Rules BR-001 to BR-020, Section 17 Calculation Definitions, Section 19 Data Model).
   - Built Express app (`app.js`, `server.js`), PGlite/Postgres `db.js`, `money.js` BigInt precision engine, `schema.sql`, `initDb.js`, local disk `storageService.js`, `auth` (with HttpOnly refresh rotation + reuse detection + demo mode seed), `accounts`, `strategies`, `trades` (with psychology & screenshots), `journals`, `reports` (CSV + PDF 1.4), `propFirmPresets.js`, and initial React scaffold.
2. **Nov 29, 2026 — Core UI Pages & Prop Firm Rulebooks:**
   - Built `LandingPage.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `Layout.jsx`, `BrandLogo.jsx`, `DailyJournalPage.jsx`, `CalendarPage.jsx`, `MonthlyTradingCalendar.jsx`, `LiveAccountsPage.jsx`, and the comprehensive `frontend/src/config/propFirmRulebooks.js` catalog (Futures, CFD/Forex, Live Brokers).
   - Switched `/journal` (`JournalPage.jsx`) to render `TradesPage.jsx`.
3. **Nov 30, 2026 — Prop Referee Engine, Achievements, Symbols, Strategies & Backtest Lab:**
   - Built `propReferee.service.js` / `propReferee.repository.js` (automatic Phase 1 → Phase 2 → Funded promotion, EOD/Intraday/Static drawdown breach detection, challenge reset cycles, and auto-achievements).
   - Built `achievements` backend route + `AchievementsPage.jsx`.
   - Enhanced `demoSeed.service.js`, `AccountFormModal.jsx` (multi-step wizard), `TradeFormModal.jsx` (BE drift, MISSED trades, Win/Loss auto-sign, multi-account copy logging, confidence slider, no-trade day logging), `symbolsCatalog.js` / `SymbolIcon.jsx` / `SymbolPicker.jsx`, `StrategiesPage.jsx` + modals.
   - Built the entire isolated **Backtest Lab** module (`backend/src/modules/backtests/*`, `BacktestPage.jsx`, `BacktestSessionModal.jsx`, `BacktestTradeModal.jsx`, `BacktestTradeDetailModal.jsx`, `backtests.test.js`).
   - Built `analytics` routes/controller/validator/tests (`analytics.test.js`).
4. **Dec 1, 2026 (Today, 5:49 AM – 9:22 AM) — Analytics Hub, Prop Command Center & Recharts Motion Overhaul:**
   - Added `recharts ^3.11.3` to `frontend/package.json`.
   - Added `prop_payouts` and `prop_expenses` tables + phase/reset/consistency/drawdown-type migrations in `schema.sql` & `initDb.js`.
   - Built `propLedger.repository.js` and expanded `propFirms.service.js` / `propFirms.controller.js` / `propFirms.routes.js` into a full **Prop Firm Command Center** (business ROI, pass-rate funnel, firm comparison, payout/expense ledger, consistency rule dilution math, manual breach/promote).
   - Built `PropFirmPage.jsx`, `PropAccountCockpitModal.jsx`, `PropLifecyclePanel.jsx`, and `PropCommandCharts.jsx`.
   - Built `backend/src/modules/analytics/analytics.hub.js` (**Truth & Edge Analytics Hub**) and updated `analytics.service.js`, `analytics.calculator.js`, `analytics.repository.js`, and `accounts.repository.js` so all Prop accounts filter strictly by active `current_phase` + `reset_cycle`.
   - Added `consistency.e2e.test.js` proving 100% P&L and trade synchronization across Journal, Accounts, Dashboard, Analytics, Calendar, and Prop Command Center.
   - Overhauled charts & 60fps animations: `chartMotion.js`, `AnalyticsChartsSuite.jsx`, `AnalyticsTooltip.jsx`, `chartUtils.js`, `InteractiveEquityCurve.jsx`, `AnalyticsPage.jsx`, `DashboardPage.jsx`, `BacktestPage.jsx`, `frontend/tests/analyticsCharts.test.js`, and `frontend/src/styles/index.css`.

---

## 3. Core Engineering Rules & Architectural Invariants

Any future AI working on this codebase **MUST preserve these invariants**:

1. **Exact Decimal / Monetary Precision (`backend/src/utils/money.js`):**
   - **Never** use `FLOAT`, `REAL`, `DOUBLE PRECISION` in SQL (`initDb.js`'s `validateSchemaSql` actively rejects them) and **never** use raw JS floats for P/L, balance, drawdown, or ratio aggregations.
   - PostgreSQL stores money as `NUMERIC(14, 4)` and prices as `NUMERIC(12, 6)`.
   - Backend math uses `toScaledBigInt()` (10,000 scale = 4 decimals) and `fromScaledBigInt()` with half-up integer rounding (`addMoney`, `subtractMoney`, `compareMoney`, `divideMoneyByCount`, `calculateMoneyRatio`, `calculatePercentage`).
2. **SRS Business Rules (`BR-001` through `BR-020`, `docs/ARCHITECTURE.md`):**
   - `BR-005` / `BR-006`: Manual trade entry requires only `accountId`, `tradeDate`, `pair`, `position`, and `netResult` (when `CLOSED`). Optional fields (`entryPrice`, `exitPrice`, `lotSize`, `stopLoss`, `takeProfit`, `commission`, `swap`, `rMultiple`) default to **`NULL`**, never `0`.
   - `BR-007..009`: Outcome classification (`WIN` > 0, `LOSS` < 0, `BREAK_EVEN` or `OPEN`/`PENDING`, `MISSED` setups with null/0 P&L). Supports BE drift (`BREAK_EVEN` with small positive/negative fee/slippage).
   - `BR-010`: Only `CLOSED` trades (excluding `OPEN` and `MISSED`) contribute to closed-trade performance metrics.
   - `BR-012`: **Never silently add different currencies** in aggregated analytics/dashboards/calendars/command center. Return `currencyConflict: true` and split `byCurrency` (or switch UI charts to `R` multiples).
   - `BR-014`: Deleting/archiving a strategy sets `trades.strategy_id = NULL` or soft-deletes (`deleted_at`); historical trade records remain intact.
   - `BR-016`: Editing a trade or daily journal must **never** delete existing screenshots.
   - `BR-018`: Unique partial index `(account_id, external_transaction_id) WHERE external_transaction_id IS NOT NULL` prevents duplicate imports.
   - `BR-019`: Risk and prop monitoring always include `RISK_MONITORING_DISCLAIMER` distinguishing journal calculations from actual broker/prop firm equity & restrictions.
   - `BR-020`: Every user-owned query scopes by `user_id`, reinforced at the DB level with composite foreign keys `FOREIGN KEY (..., user_id) REFERENCES ... (id, user_id)`.
3. **Prop Phase & Reset Cycle Isolation:**
   - Prop accounts (`PROP_CHALLENGE`, `PROP_FUNDED`) track `current_phase` (`PHASE_1` | `PHASE_2` | `FUNDED`) and `reset_cycle` (integer >= 1).
   - Trades stamp `account_phase` and `reset_cycle` on creation (`propReferee.service.getTradePhaseContext`).
   - `accounts.repository.js`, `analytics.service.js`, `propFirms.service.js`, and `propReferee.service.js` all filter Prop account balances/metrics/trades to the **active `(current_phase, reset_cycle)`** so resetting or promoting a challenge cleanly resets the phase balance while preserving prior-phase history in `phase_history` JSONB and historical trades in the DB.
4. **Authentication & Dual-Client Support (`auth` + `frontend/src/api/client.js`):**
   - Web stores short-lived JWT access token (`15m`) **strictly in JS memory** (`inMemoryAccessToken`)—never `localStorage`.
   - Web refresh token (`7d`) lives in an `HttpOnly`, `SameSite=Strict` cookie (`path=/api/auth` or `/api/v1/auth`), rotated with `token_family_id` reuse detection (reused revoked token revokes the entire family).
   - Mobile clients (`X-Client-Type: MOBILE`) receive `refreshToken` in JSON and send it via body or `X-Refresh-Token` header.
   - `frontend/src/api/client.js` uses single-flight `refreshAccessToken()` so concurrent `401` responses share one `POST /api/auth/refresh`.
5. **Dual Route Mounting (`backend/src/app.js`):**
   - Every module router is mounted at **both** `/api/<module>` and `/api/v1/<module>`.
6. **Cross-Module Live UI Refresh:**
   - Saving/deleting trades dispatches `window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'))` (listened to by `DashboardPage`, `TradesPage`, `PropFirmPage`, `AccountsPage`, `CalendarPage`, `StrategiesPage`, `AchievementsPage`), alongside `AccountContext.refreshAccounts()`.
   - Saving/deleting daily journals dispatches `forex-journal:journal-saved`.

---

## 4. Database Schema & Migrations (`backend/src/database/`)

Defined in `backend/src/database/schema.sql` (624 lines) and applied/validated by `backend/src/database/initDb.js` (309 lines).

### 4.1 All 22 Tables Currently Defined
| # | Table | Purpose & Key Columns |
|---|---|---|
| 1 | `users` | `id`, `email` (case-insensitive unique index), `password_hash`, `display_name`, `role` (`TRADER`\|`ADMIN`), `reporting_currency`, `theme` (`LIGHT`\|`DARK`\|`SYSTEM`), `timezone`, `preferences` JSONB, `is_active` |
| 2 | `refresh_tokens` | `user_id`, `token_family_id`, `token_hash`, `client_type` (`WEB`\|`MOBILE`), `expires_at`, `revoked_at`, `replaced_by_token_id` |
| 3 | `password_reset_tokens` | `user_id`, `token_hash`, `expires_at`, `used_at` |
| 4 | `trading_accounts` | `id`, `user_id`, `name`, `account_type` (`LIVE`\|`DEMO`\|`PROP_CHALLENGE`\|`PROP_FUNDED`), `broker_or_firm`, `connection_method` (`MANUAL`\|`MT5_AUTO`), `market_category` (`CFD_FOREX`\|`FUTURES`\|`LIVE_BROKER`), `mt5_login`, `mt5_server`, `starting_balance`, `target_balance` (`NUMERIC(14,4) NULL`, optional personal growth goal), `currency`, `status` (`ACTIVE`\|`PASSED`\|`FAILED`\|`SUSPENDED`\|`ARCHIVED`), `include_in_aggregates` |
| 5 | `risk_settings` | Per-account risk thresholds (`max_risk_per_trade_percent/amount`, `max_daily_loss_amount/percent`, `max_weekly_loss_amount`, `max_overall_drawdown_amount/percent`, `max_trades_per_day`, `max_consecutive_losses`, `min_risk_reward_target`) |
| 6 | `prop_firm_rules` | `prop_firm_name`, `challenge_type`, `plan_name`, `evaluation_stage`, `current_phase` (`PHASE_1`\|`PHASE_2`\|`FUNDED`), `reset_cycle`, `failure_reason`, `phase_history` JSONB, `drawdown_type` (`STATIC`\|`EOD_TRAILING`\|`INTRADAY_TRAILING`), `consistency_rule_percent`, `profit_target_amount`, `phase1_target_amount`, `phase2_target_amount`, `account_fee_amount`, `profit_split_percent`, `daily_drawdown_limit_*`, `max_overall_drawdown_*`, `drawdown_basis` (`BALANCE`\|`EQUITY`), `min/max_trading_days`, `activation_fee_amount`, `reset_fee_amount`, `min_payout_days` |
| 7 | `prop_payouts` | Funded withdrawal ledger: `account_id`, `gross_amount`, `profit_split_percent`, `net_payout_amount`, `fee_refund_amount`, `payout_date`, `payout_method`, `status` (`REQUESTED`\|`APPROVED`\|`RECEIVED`), `notes` |
| 8 | `prop_expenses` | Challenge/reset/activation fee ledger: `account_id` (`ON DELETE SET NULL`), `firm_name`, `expense_type` (`CHALLENGE_FEE`\|`RESET_FEE`\|`ACTIVATION_FEE`\|`SUBSCRIPTION`), `amount`, `expense_date`, `notes` |
| 9 | `account_cashflows` | Personal Live/Demo ledger: `account_id`, `user_id`, `flow_type` (`DEPOSIT`\|`WITHDRAWAL`\|`ADJUSTMENT`), `amount` (`> 0` for deposit/withdrawal, non-zero for adjustment), `flow_date`, `method`, `notes`, composite FK `(account_id, user_id)` |
| 10 | `strategies` | Profile-owned (`user_id`): `name`, `description`, `trading_rules`, `entry_conditions`, `exit_conditions`, `risk_management_rules`, `applicable_pairs` (`TEXT[]`), `applicable_sessions` (`TEXT[]`), `status` (`ACTIVE`\|`ARCHIVED`), `deleted_at` |
| 11 | `broker_connections` | **Schema-only (unused yet):** `account_id`, `broker_name`, `platform_type`, `external_account_ref`, `encrypted_credentials`, `sync_status`, `last_synced_at`, `last_error` |
| 12 | `trades` | `account_id`, `strategy_id`, `broker_connection_id`, `source` (`MANUAL`\|`IMPORT`), `external_transaction_id`, `trade_date`, `opened_at`, `closed_at`, `pair`, `position` (`BUY`\|`SELL`), `status` (`OPEN`\|`CLOSED`), `net_result`, `outcome` (`WIN`\|`LOSS`\|`BREAK_EVEN`\|`PENDING`\|`MISSED`), `r_multiple`, `entry_price`, `exit_price`, `lot_size`, `stop_loss`, `take_profit`, `commission`, `swap`, `trading_session`, `trade_grade`, `account_phase`, `reset_cycle`, `notes` |
| 13 | `trade_psychology` | 1:1 with `trades`: `emotions_before/during/after` (`TEXT[]`), `entry_confidence` (`0..100`), `mistakes` (`TEXT[]`), `plan_compliance` (`BOOLEAN`), `lessons_learned`, `notes` |
| 14 | `trade_screenshots` | `trade_id`, `category` (`BEFORE_ENTRY`\|`ENTRY`\|`DURING_TRADE`\|`EXIT`\|`POST_TRADE_ANALYSIS`), `storage_provider` (`LOCAL`\|`S3`\|`R2`), `storage_key`, `mime_type` (`png`/`jpeg`/`webp`), `file_size_bytes` (<= 5MB), `caption` |
| 15 | `daily_journals` | Unique `(account_id, journal_date)`: `is_no_trade_day`, `sit_out_assessment`, `no_trade_reasons` (`TEXT[]`), `goals`, `market_observations`, `emotions` (`TEXT[]`), `performance_reflection`, `mistakes` (`TEXT[]`), `lessons`, `notes` |
| 16 | `daily_journal_screenshots` | Attachments for daily journals (`storage_key`, `mime_type`, `file_size_bytes`, `caption`) |
| 17 | `import_records` | **Schema-only (unused yet):** `broker_connection_id`, `external_transaction_id`, `import_status` (`IMPORTED`\|`SKIPPED_DUPLICATE`\|`FAILED`), `raw_payload` JSONB, `error_message` |
| 18 | `reports` | Audit log of exported reports (`report_type`, `export_format` `PDF`\|`CSV`, `filters` JSONB, `storage_key`) |
| 19 | `notifications` | **Schema-only (unused yet):** `account_id`, `category` (`RISK_WARNING`\|`PROP_FIRM`\|`SYNC_STATUS`\|`SYSTEM`), `title`, `message`, `is_read` |
| 20 | `achievements` | `account_id`, `title`, `category` (`PHASE_1_PASSED`\|`PHASE_2_PASSED`\|`FUNDED_EARNED`\|`PAYOUT_WITHDRAWAL`\|`MILESTONE`), `firm_name`, `amount`, `certificate_url`, `achieved_at` |
| 21 | `backtest_sessions` | 100% isolated from live accounts: `strategy_scope` (`LIVE_PROP`\|`BACKTEST_ONLY`), `strategy_id`, `custom_strategy_name`, `name`, `symbol`, `timeframe`, `date_from/to`, `starting_balance`, `risk_per_trade_percent`, `target_trades`, `status` (`IN_PROGRESS`\|`COMPLETED`\|`ARCHIVED`), `notes` |
| 22 | `backtest_trades` | `session_id`, `strategy_id`, `trade_date`, `symbol`, `position`, `outcome` (`WIN`\|`LOSS`\|`BREAK_EVEN`\|`MISSED`), `r_multiple`, `simulated_pnl`, `trading_session`, `trade_grade` (`F`..`S`), `entry_confidence` (`0..100`), `emotions` (`TEXT[]`), `followed_rules`, `notes`, `screenshots` JSONB |

---

## 5. Complete Backend Modules & API Inventory

All routes are mounted under both `/api/...` and `/api/v1/...` (except `/api/health`).

### 5.1 Implemented Modules
1. **Health (`backend/src/routes/health.routes.js`):**
   - `GET /api/health` — Checks DB connectivity (`engine: 'pglite' | 'postgresql'`), returns `200` or `503`.
2. **Auth & Demo Seed (`backend/src/modules/auth/`):**
   - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/logout-all`
   - `POST /api/auth/demo` (1-click demo workspace login), `POST /api/auth/demo/reset` (demo-user-only portfolio reset)
   - `GET /api/auth/me`, `PATCH /api/auth/profile` (`displayName`, `reportingCurrency`, `theme`, `timezone`, `preferences`)
   - `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `PATCH /api/auth/password` (backend implemented; `onPasswordResetToken` hook exists in `createApp`, not yet wired to an email sender)
   - `demoSeed.service.js`: Seeds demo user (`demo@forexjournal.local`) with 2 accounts (Personal Live `$10k` + FTMO `$100k` Challenge), 3 strategies, 14 current-month trades with psychology, and daily journals including a No-Trade Day.
3. **Accounts & Prop Referee (`backend/src/modules/accounts/`):**
   - `GET/POST /api/accounts`, `GET/PATCH/PUT/DELETE /api/accounts/:id`, `POST/PATCH /api/accounts/:id/archive`
   - `GET/PUT /api/accounts/:id/risk-settings`, `GET/PUT /api/accounts/:id/prop-firm-rules`
   - `POST /api/accounts/:id/reset-challenge` (increments `reset_cycle`, logs optional `RESET_FEE` in `prop_expenses`, resets challenge to Phase 1 or Funded if instant-funded, reactivates account)
   - `propReferee.service.js`: Triggered automatically on trade `CREATE`/`UPDATE`/`DELETE` via `trades.service.js`. Evaluates daily DD breach, `STATIC` / `EOD_TRAILING` / `INTRADAY_TRAILING` max DD breach, consistency rule, min trading days, and profit target to auto-fail (`FAILED`), auto-promote (`PHASE_1` → `PHASE_2` or `FUNDED`), or auto-insert `achievements`.
4. **Prop Firms Command Center & Ledger (`backend/src/modules/propFirms/`):**
   - `GET /api/prop-firms/presets` (public read-only preset catalog)
   - `GET /api/prop-firms/command-center` (business ROI summary, pass-rate funnel, firm comparison, payouts/expenses lists, evaluated prop accounts)
   - `GET /api/prop-firms/evaluations`, `GET /api/prop-firms/evaluations/:accountId`
   - `POST /api/prop-firms/:accountId/payouts`, `DELETE /api/prop-firms/payouts/:payoutId` (automatically creates `PAYOUT_WITHDRAWAL` achievement when `status === 'RECEIVED'`; deducts gross payouts from effective funded balance)
   - `POST /api/prop-firms/:accountId/expenses` (`CHALLENGE_FEE`, `RESET_FEE`, `ACTIVATION_FEE`, `SUBSCRIPTION`)
   - `POST /api/prop-firms/:accountId/mark-breached`, `POST /api/prop-firms/:accountId/promote-phase`
   - Computes live consistency analysis (`bestDayProfit`, `bestDaySharePercent`, `isPassing`, `additionalProfitNeededToDilute`), exact DD floor balance, and `riskSignal` (`SAFE` / `CAUTION` / `DANGER` / `FUNDED` / `FAILED`).
5. **Strategies (`backend/src/modules/strategies/`):**
   - `GET/POST /api/strategies`, `GET/PATCH/PUT/DELETE /api/strategies/:id`, `POST /api/strategies/:id/archive`
   - Computes per-strategy analytics (`totalClosedTrades`, `winRate`, `netProfitLoss`, `profitFactor`, `averageWin`, `averageLoss`).
6. **Trades, Psychology & Screenshots (`backend/src/modules/trades/`):**
   - `GET/POST /api/trades`, `GET/PATCH/PUT/DELETE /api/trades/:id`, `POST /api/trades/:id/duplicate`, `PUT /api/trades/:id/psychology`
   - Supports **multi-account copy logging** (array of `accountIds` creates synchronized trades across accounts), `BE` drift, `MISSED` trades, `rMultiple`, and `0-100` `entryConfidence`.
   - `GET /api/trades/export/csv` (filtered CSV export with formula-injection protection)
   - Screenshots (`LOCAL` storage via `backend/src/services/storageService.js` + `uploadMiddleware.js` magic-byte check for PNG/JPEG/WebP up to 5MB): `POST/GET /api/trades/:id/screenshots`, `GET/DELETE /api/trades/:id/screenshots/:screenshotId(/file)`, and `/api/screenshots/:screenshotId/file`.
7. **Daily Journals (`backend/src/modules/journals/`):**
   - `GET/POST /api/journals`, `GET/PATCH/PUT/DELETE /api/journals/:id`
   - Supports No-Trade Day fields (`isNoTradeDay`, `sitOutAssessment`, `noTradeReasons`), screenshot upload/streaming/deletion.
8. **Analytics & Calendar (`backend/src/modules/analytics/`):**
   - `GET /api/analytics` & `/api/analytics/hub` (`analytics.hub.js`): **Truth & Edge Analytics Hub** returning `overview`, `equity` (`equityCurve`, `drawdownCurve`, `dailyPerformance`), `disciplineAndPsychology` (`ruleAdherence`, `costliestHabit`, `costliestHabits`, `convictionBuckets` [0-39, 40-69, 70-100], `emotionMatrix`, `gradeBreakdown`), `edgeBreakdowns` (`byWeekday`, `bySession`, `byDirection`, `bySymbol`, `byStrategy`), and `noTradeDayIntelligence` (`totalNoTradeDays`, `assessmentBreakdown`, `reasonsBreakdown`, `dayAfterSittingOutAvgPnl`). Supports `category` filter (`ALL` | `REAL` | `FUNDED` | `EVAL`), `accountId`, `dateFrom`/`dateTo`.
   - `GET /api/analytics/dashboard`, `/performance`, `/time`, `/strategies`, `/psychology`, `/accounts/compare`, `/accounts-comparison`, `/risk`, `/prop-firm`, `/calendar`, and `GET /api/calendar`.
9. **Backtest Lab (`backend/src/modules/backtests/`):**
   - Completely isolated from live/prop tables & balances (`backtest_sessions`, `backtest_trades`).
   - `GET/POST /api/backtests`, `GET/PATCH/PUT/DELETE /api/backtests/:id`
   - `POST /api/backtests/:id/promote-strategy` (promotes a `BACKTEST_ONLY` custom strategy into a real `strategies` row and links the session as `LIVE_PROP`)
   - `POST/PATCH/PUT/DELETE /api/backtests/:id/trades(/:tradeId)` (auto-computes `rMultiple` <-> `simulatedPnl` from `startingBalance * riskPerTradePercent`; `MISSED` zeroes financials)
   - `POST/GET/DELETE /api/backtests/:id/trades/:tradeId/screenshots...`
   - `backtests.analytics.js`: Computes KPIs, equity/drawdown curve in `$` and `R`, multi-metric matrices (`byDirection`, `bySession`, `byDayOfWeek`, `byGrade`, `byEmotion`, `outcomeDistribution`), and `liveComparison` when linked to a `LIVE_PROP` strategy.
10. **Reports & Exports (`backend/src/modules/reports/`):**
    - `GET /api/reports/history`, `GET /api/reports/summary`, `GET /api/reports/export/trades.csv`, `GET /api/reports/export/csv`, `GET /api/reports/export/pdf`
    - Supports all 8 SRS report categories (`INDIVIDUAL_ACCOUNT`, `AGGREGATED`, `TRADE_HISTORY`, `STRATEGY_PERFORMANCE`, `RISK_ANALYSIS`, `PSYCHOLOGY_ANALYSIS`, `TRADING_SESSIONS`, `PROP_FIRM_EVALUATION`), logs exports to `reports` table, generates valid PDF 1.4 (`pdfGenerator.js`).
11. **Achievements (`backend/src/modules/achievements/`):**
    - `GET /api/achievements`, `POST /api/achievements`, `DELETE /api/achievements/:id`
12. **Personal Capital Command Center (`backend/src/modules/liveAccounts/`):**
    - `GET /api/live-accounts/command-center` (accepts `scope=ALL_PERSONAL|LIVE|DEMO`, `includeArchived=true|false`): returns BR-012 currency-safe summary (`combinedCurrentBalance`, `combinedNetTradingPnl`, `totalDeposited`, `totalWithdrawn`, `netCapitalInvested`, `principalRecoveryPercent`, `isHouseMoney`, `absoluteReturnPercent`, `timeWeightedReturnPercent`, `brokerFees`), `equityVsDepositsSeries`, `monthlyHeatmap`, `brokerComparison`, `demoVsLiveComparison`, and enriched `accounts` (with `cashflowsSummary`, `returns`, `fees`, `drawdownAndHealth`, `goalProgress`, `sparkline`).
    - `GET /api/live-accounts/:accountId/cockpit`: returns full account cockpit, `cashflows` ledger, `equityVsDepositsSeries`, `monthlyHeatmap`, and `simulatorDefaults`.
    - `POST /api/live-accounts/:accountId/cashflows`, `DELETE /api/live-accounts/cashflows/:cashflowId`: manages `DEPOSIT` / `WITHDRAWAL` / `ADJUSTMENT` cashflows isolated from pure trading P/L (synchronized with `accounts.repository.js` `currentBalance`).
    - `PATCH /api/live-accounts/:accountId/goal`: sets or clears `trading_accounts.target_balance` and computes 25/50/75/100% milestones + estimated trades to goal.

---

## 6. Complete Frontend Pages, Components & Latest Work

### 6.1 Routing (`frontend/src/App.jsx`) & Navigation (`frontend/src/components/Layout.jsx`)
- **Public Routes:** `/` (`LandingPage`), `/welcome` (redirects `/`), `/login` (`LoginPage`), `/register` (`RegisterPage`).
- **Protected Routes (inside `Layout.jsx`):**
  - **In Sidebar (`NAV_ITEMS`):**
    1. `/dashboard` → `DashboardPage.jsx`
    2. `/accounts` → `AccountsPage.jsx`
    3. `/journal` → `JournalPage.jsx` (renders `TradesPage.jsx`)
    4. `/strategies` → `StrategiesPage.jsx`
    5. `/backtest` → `BacktestPage.jsx`
    6. `/analytics` → `AnalyticsPage.jsx`
    7. `/prop-tracker` → `PropFirmPage.jsx` (`/prop-firms` redirects here)
    8. `/live-accounts` → `LiveAccountsPage.jsx`
    9. `/achievements` → `AchievementsPage.jsx`
    10. `/settings` → `SettingsPage.jsx` (`/profile` redirects here)
  - **Routed in `App.jsx` (not in sidebar `NAV_ITEMS`):**
    - `/trades` → `TradesPage.jsx`
    - `/calendar` → `CalendarPage.jsx` (calendar widget is also embedded directly on `DashboardPage.jsx`)
    - `/reports` → `ReportsPage.jsx`
  - **Global Layout features:** Collapsible sidebar + mobile drawer, global `+ Log trade` modal button (`TradeFormModal`), Demo Workspace banner with 1-click Reset Demo Data & Create Free Account, theme toggle, notifications bell popover.

### 6.2 Key Components & Configurations
- **Charts & 60fps Motion (`2026-12-01` latest overhaul):**
  - `frontend/src/config/chartMotion.js`: Shared animation constants (`CHART_ANIMATION`, `SMOOTH_TOOLTIP_PROPS`, `BAR_CURSOR_STYLE`, `CROSSHAIR_CURSOR_STYLE`, `renderSmoothActivePieSector` glowing pie slice hover).
  - `frontend/src/components/InteractiveEquityCurve.jsx`: 60fps SVG equity curve using binary search over `SVGPathElement.getPointAtLength()` inside `requestAnimationFrame` with linear interpolation (`lerp`), responsive `ResizeObserver`, and floating glassmorphism tooltip (`AnalyticsTooltip.jsx`). Supports `USD` and `R` modes.
  - `frontend/src/components/analytics/AnalyticsChartsSuite.jsx`: Recharts v3 visualizations (`EquityCurveRechart`, `DrawdownAreaRechart`, `DailyPerformanceRechart`, `DivergingHorizontalBarRechart`, `DivergingVerticalBarRechart`, `ConvictionComboRechart`, `DonutDistributionRechart`, `TraderEdgeRadarRechart`, `MiniWinRateArc`, `ChartEmptyPlaceholder`).
  - `frontend/src/components/analytics/chartUtils.js`: Monotone SVG path builder, nice numeric scales, compact money formatting, 6-axis Trader Edge Radar scoring, recovery factor.
  - `frontend/src/components/prop/PropCommandCharts.jsx`: `FirmCashflowRoiChart` (grouped Fees vs Payouts bar chart), `LifecycleConversionFunnel`, `PropCapitalAllocationDonut`.
  - `frontend/src/components/liveAccounts/LiveCommandCharts.jsx`: `EquityVsDepositsChart` (Equity vs. Net Capital Invested with privacy mode support), `MonthlyReturnHeatmap` (Myfxbook-style year × month grid with `$`/`%` toggle), and `AccountMiniSparkline`.
  - *(Legacy/earlier simple charts still present: `EquityCurveChart.jsx`, `DailyPerformanceChart.jsx`.)*
- **Modals & Domain Widgets:**
  - `frontend/src/api/liveAccounts.js` + `LiveAccountsPage.jsx` + `LiveAccountCockpitModal.jsx` + `CashflowQuickModal.jsx`: Full **Personal Capital Command Center** (`/live-accounts`) featuring Privacy Mode (`forex_journal_privacy_mode`), 4-card KPI strip (Combined Equity, Pure Trading P/L with TWR/Abs %, Capital Flow & House Money, Broker Fee & Swap Drain), `EquityVsDepositsChart` + `MonthlyReturnHeatmap`, upgraded account cards with sparklines & live risk guardrails, Broker Cost Comparison table, Demo ↔ Live Psychology Gap card, and a 4-tab Cockpit Modal (Overview & Risk Guardrails + Personal Growth Target Widget, Deposits & Withdrawals Ledger, Monthly Returns, and Compounding & Salary Simulator).
  - `AccountFormModal.jsx` (1,869 lines): Multi-step wizard & edit modal with market category (`CFD_FOREX`, `FUTURES`, `LIVE_BROKER`), connection method (`MANUAL`, `MT5_AUTO`), customizable Prop Firm rulebook presets, and risk limits.
  - `AccountDetailModal.jsx`: Detailed account stats & settings drawer.
  - `PropAccountCockpitModal.jsx` & `PropLifecyclePanel.jsx`: Detailed prop account cockpit with lifecycle pipeline (`P1 → P2 → Funded`), phase history, consistency dilution guidance, `LogPayoutModal`, manual `Mark Breached` / `Promote Phase`, and challenge reset.
  - `TradeFormModal.jsx` (1,508 lines) & `TradeDetailModal.jsx`: Fast 5-field manual logging + optional technicals, multi-account copy logging, `WIN`/`BE`/`LOSS`/`MISSED` toggles, `S`–`F` execution grade, `0–100` confidence slider, pre/during/post emotions, mistakes, multi-stage screenshot uploads (`AuthenticatedImage.jsx`), and No-Trade Day journal mode (`sitOutAssessment`, `noTradeReasons`).
  - `StrategyFormModal.jsx` & `StrategyDetailModal.jsx`: Playbook rules builder + equity/win-rate stats.
  - `BacktestSessionModal.jsx`, `BacktestTradeModal.jsx`, `BacktestTradeDetailModal.jsx`: Isolated backtest session & trade workflows with `LIVE_PROP` vs `BACKTEST_ONLY` scope and screenshot attachments.
  - `MonthlyTradingCalendar.jsx`: Monthly grid with daily P&L/R, trade counts, weekly summaries, no-trade day badges, and drill-down.
  - `SymbolPicker.jsx`, `SymbolIcon.jsx`, `frontend/src/config/symbolsCatalog.js`: Categorized Forex/Metals/Indices/Crypto/Stocks picker with custom SVG badges.
  - `BrandLogo.jsx`, `frontend/src/config/propFirmRulebooks.js` (856 lines), `frontend/src/utils/propFirmPresets.js`: Brand badges and editable rulebooks for Apex, Topstep, FTMO, FundedNext, FundingPips, The5ers, etc.

---

## 7. What Is Currently Incomplete, Unwired, or Planned Next

Everything below is **directly verified** in the repository as gaps between the current codebase and either the UI shells/schema or the Phase 1/2 SRS (`docs/SRC.md`, `docs/ARCHITECTURE.md`):

### 7.1 Partially Built / Unwired Features (Schema or UI Exists, Backend/Wiring Incomplete)
1. **MT5 Auto-Sync & Broker Integration (`FR-010`):**
   - **What exists:** `schema.sql` has `broker_connections` and `import_records` tables plus `trades.broker_connection_id`, `trades.source` (`MANUAL`\|`IMPORT`), `trades.external_transaction_id` (unique index `idx_trades_account_external_tx`), and `trading_accounts.connection_method` (`MANUAL`\|`MT5_AUTO`), `mt5_login`, `mt5_server`. `AccountFormModal.jsx` already renders UI inputs for `MT5 Login ID`, `MT5 Server`, and `Read-Only Investor Password`.
   - **What is missing:** No `brokerConnections` / `imports` backend module, routes, or sync worker exist in `backend/src/modules/`. Submitting `MT5_AUTO` only saves `connectionMethod`, `mt5Login`, and `mt5Server` on `trading_accounts`—the investor password is not encrypted/persisted to `broker_connections`, and no automated or manual broker trade sync runs yet.
2. **Notifications System (`notifications` table + Topbar Bell):**
   - **What exists:** `notifications` table exists in `schema.sql` (`RISK_WARNING`, `PROP_FIRM`, `SYNC_STATUS`, `SYSTEM`, `is_read`), and `Layout.jsx` has a topbar bell button + dropdown popover.
   - **What is missing:** No `notifications` backend module/routes exist. `Layout.jsx` currently displays static text (*"Demo workspace active..."* or *"All caught up — no active risk or rule alerts"*), rather than reading/marking read DB notifications or surfacing live `riskStatus` / prop-breach alerts.
3. **`DailyJournalPage.jsx` Unrouted in `App.jsx`:**
   - **What exists:** `frontend/src/pages/DailyJournalPage.jsx` (578 lines) implements a full standalone Daily Journal CRUD + screenshot gallery page (including `?date=YYYY-MM-DD` query-param deep linking).
   - **What happened:** On Nov 29, `/journal` (`JournalPage.jsx`) was switched to render `TradesPage.jsx`, leaving `DailyJournalPage.jsx` **unimported and unrouted** in `frontend/src/App.jsx`. Meanwhile, No-Trade Day logging was integrated into `TradeFormModal.jsx`. Decide whether to add a dedicated route/tab (e.g., `/daily-journal` or a tab inside `JournalPage`/`CalendarPage`) or consolidate into `MonthlyTradingCalendar` / `TradesPage`.
4. **Reports & Calendar Navigation Discoverability:**
   - `/calendar` (`CalendarPage.jsx`) and `/reports` (`ReportsPage.jsx`) are routed in `App.jsx` and fully functional, **but neither is listed in `Layout.jsx`'s `NAV_ITEMS` sidebar**. Users can still reach Calendar inside `DashboardPage`, while `ReportsPage` (`/reports`) has no primary sidebar link.
5. **Password Recovery & Change Password UI (`FR-013`):**
   - **What exists:** Backend `auth.routes.js` / `auth.service.js` implement `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `PATCH /api/auth/password`, backed by `password_reset_tokens`.
   - **What is missing:** `LoginPage.jsx` has no "Forgot password?" flow, `SettingsPage.jsx` has no "Change password" form, and `server.js` does not pass an `onPasswordResetToken` email/delivery handler to `createApp()`.
6. **Achievements Certificate Storage (`AchievementsPage.jsx`):**
   - DB `achievements` table has `certificate_url`, and backend `POST /api/achievements` accepts it, while `AchievementsPage.jsx` currently mixes DB achievements with `localStorage` (`forex_journal_achievements_${userId}`) for client-side uploaded certificate image data URLs rather than uploading files through `storageService`.
7. **Cloud File Storage (`S3` / `R2`):**
   - Schema `CHECK` constraints allow `'LOCAL'`, `'S3'`, `'R2'`, but `backend/src/services/storageService.js` only implements `createLocalStorageProvider()` writing to `backend/uploads/`.

### 7.2 Unstarted Longer-Term SRS Scope (`docs/SRC.md` & `docs/ARCHITECTURE.md`)
- **Level 3 — Intelligent Trading Assistant (`FR-014`):** Automated pattern detection, unusual behavior/tilt alerts, personalized coaching insights, and context-aware recommendations (Truth & Edge Hub provides the deterministic Level 2 data foundation).
- **Administrator Functionality (SRS Section 2.2):** `users.role` supports `'ADMIN'` and `authMiddleware` supports role checks, but no admin endpoints or admin UI exist yet.
- **Mobile Application (React Native):** Backend CORS (`!origin` allowed) and `X-Client-Type: MOBILE` / `X-Refresh-Token` auth flows are already built and tested (`auth.test.js`), but no `mobile/` workspace exists yet.

### 7.3 Technical Hygiene / Nice-to-Haves
- **Parallel Backend Test Locking:** Update `backend/tests/*.test.js` (or `db.js` test helper) to pass `'memory'` / isolated temp dirs to `createPglitePool()` instead of sharing `backend/data/pgdata`, so `npm test` (`node --test tests/*.test.js`) passes without requiring `--test-concurrency=1`.
- **Frontend Bundle Code Splitting:** `vite build` produces a single `1,275.91 kB` JS chunk; add `React.lazy` + `Suspense` per page route in `App.jsx` or `manualChunks` in `vite.config.js`.
- **Legacy Chart Cleanup:** Check whether `EquityCurveChart.jsx` and `DailyPerformanceChart.jsx` are still used anywhere or superseded by `InteractiveEquityCurve.jsx` and `AnalyticsChartsSuite.jsx`.

---

## 8. Suggested Prompt for Your Next AI Session

If you start a fresh AI chat, you can paste this:

> *"Read `D:\ForexJournal\PROJECT_STATUS_AND_HANDOFF.md` (and `docs/ARCHITECTURE.md` if needed) to get full context on where we are in the ForexJournal project. Respect all monetary BigInt precision rules (`backend/src/utils/money.js`), SRS business rules (`BR-001`..`BR-020`), and prop phase/reset isolation. Run backend tests with `node --test --test-concurrency=1 tests/*.test.js` and frontend tests/build with `node --test tests/*.test.js` & `npm.cmd run build`. Today we want to work on: [DESCRIBE YOUR NEXT TASK HERE]."*
