-- ============================================================================
-- Forex Trading Journal — Relational Database Schema (PostgreSQL 13+)
-- ============================================================================
-- Aligned with:
--   - docs/SRC.md (Phase 1 Discovery)
--   - docs/ARCHITECTURE.md (Phase 2 SRS, Section 19 & Business Rules BR-001..BR-020)
--
-- Rules enforced:
--   1. Built-in gen_random_uuid() (no external UUID extension required).
--   2. NUMERIC types for all monetary values, prices, lot sizes, and percentages.
--   3. Optional technical/risk fields default to NULL (never 0 per BR-006).
--   4. Composite foreign keys (id, user_id) enforce ownership at DB level (BR-020).
-- ============================================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. USERS & SESSION TOKENS (FR-013)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email              VARCHAR(255) NOT NULL,
  password_hash      TEXT DEFAULT NULL,
  first_name         VARCHAR(60) DEFAULT NULL,
  last_name          VARCHAR(60) DEFAULT NULL,
  display_name       VARCHAR(100) NOT NULL,
  avatar_url         TEXT DEFAULT NULL,
  email_verified     BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified_at  TIMESTAMPTZ DEFAULT NULL,
  role               VARCHAR(20) NOT NULL DEFAULT 'TRADER'
                       CHECK (role IN ('TRADER', 'ADMIN')),
  reporting_currency CHAR(3) NOT NULL DEFAULT 'USD'
                       CHECK (reporting_currency ~ '^[A-Z]{3}$'),
  theme              VARCHAR(20) NOT NULL DEFAULT 'LIGHT'
                       CHECK (theme IN ('LIGHT', 'DARK', 'SYSTEM')),
  timezone           VARCHAR(64) NOT NULL DEFAULT 'UTC',
  preferences        JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_family_id      UUID NOT NULL,
  token_hash           CHAR(64) NOT NULL UNIQUE,
  client_type          VARCHAR(16) NOT NULL DEFAULT 'WEB'
                         CHECK (client_type IN ('WEB', 'MOBILE')),
  remember_me          BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at           TIMESTAMPTZ NOT NULL,
  revoked_at           TIMESTAMPTZ,
  replaced_by_token_id UUID REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens (token_family_id);

CREATE TABLE IF NOT EXISTS user_auth_providers (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider                VARCHAR(32) NOT NULL CHECK (provider IN ('GOOGLE')),
  provider_user_id        VARCHAR(255) NOT NULL,
  provider_email          VARCHAR(255) DEFAULT NULL,
  provider_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  profile_data            JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_auth_providers_identity UNIQUE (provider, provider_user_id),
  CONSTRAINT uq_user_auth_providers_user_provider UNIQUE (user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_auth_providers_user ON user_auth_providers (user_id);

DROP TRIGGER IF EXISTS trg_user_auth_providers_updated_at ON user_auth_providers;
CREATE TRIGGER trg_user_auth_providers_updated_at
  BEFORE UPDATE ON user_auth_providers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose      VARCHAR(32) NOT NULL DEFAULT 'VERIFY_EMAIL'
                 CHECK (purpose IN ('VERIFY_EMAIL', 'CHANGE_EMAIL')),
  target_email VARCHAR(255) NOT NULL,
  token_hash   CHAR(64) NOT NULL UNIQUE,
  code_hash    CHAR(64) DEFAULT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user ON email_verification_tokens (user_id, purpose);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens (user_id);

-- ============================================================================
-- 2. TRADING ACCOUNTS, RISK SETTINGS & PROP FIRM RULES (FR-001, FR-007, FR-011)
-- ============================================================================

CREATE TABLE IF NOT EXISTS trading_accounts (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                  VARCHAR(100) NOT NULL,
  account_type          VARCHAR(20) NOT NULL
                          CHECK (account_type IN ('LIVE', 'DEMO', 'PROP_CHALLENGE', 'PROP_FUNDED')),
  broker_or_firm        VARCHAR(120),
  connection_method     VARCHAR(20) NOT NULL DEFAULT 'MANUAL'
                          CHECK (connection_method IN ('MANUAL', 'MT5_AUTO')),
  market_category       VARCHAR(20) DEFAULT NULL
                          CHECK (market_category IS NULL OR market_category IN ('CFD_FOREX', 'FUTURES', 'LIVE_BROKER')),
  mt5_login             VARCHAR(64) DEFAULT NULL,
  mt5_server            VARCHAR(120) DEFAULT NULL,
  starting_balance      NUMERIC(14, 4) NOT NULL CHECK (starting_balance >= 0),
  target_balance        NUMERIC(14, 4) DEFAULT NULL
                          CHECK (target_balance IS NULL OR target_balance > 0),
  currency              CHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  status                VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                          CHECK (status IN ('ACTIVE', 'PASSED', 'FAILED', 'SUSPENDED', 'ARCHIVED')),
  notes                 TEXT DEFAULT NULL,
  include_in_aggregates BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_trading_accounts_id_user UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_trading_accounts_user ON trading_accounts (user_id, status);

DROP TRIGGER IF EXISTS trg_trading_accounts_updated_at ON trading_accounts;
CREATE TRIGGER trg_trading_accounts_updated_at
  BEFORE UPDATE ON trading_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS risk_settings (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     UUID NOT NULL,
  account_id                  UUID NOT NULL UNIQUE,
  max_risk_per_trade_percent  NUMERIC(6, 3) DEFAULT NULL
                                CHECK (max_risk_per_trade_percent IS NULL OR max_risk_per_trade_percent > 0),
  max_risk_per_trade_amount   NUMERIC(14, 4) DEFAULT NULL
                                CHECK (max_risk_per_trade_amount IS NULL OR max_risk_per_trade_amount > 0),
  max_daily_loss_amount       NUMERIC(14, 4) DEFAULT NULL
                                CHECK (max_daily_loss_amount IS NULL OR max_daily_loss_amount > 0),
  max_daily_loss_percent      NUMERIC(6, 3) DEFAULT NULL
                                CHECK (max_daily_loss_percent IS NULL OR max_daily_loss_percent > 0),
  max_weekly_loss_amount      NUMERIC(14, 4) DEFAULT NULL
                                CHECK (max_weekly_loss_amount IS NULL OR max_weekly_loss_amount > 0),
  max_overall_drawdown_amount NUMERIC(14, 4) DEFAULT NULL
                                CHECK (max_overall_drawdown_amount IS NULL OR max_overall_drawdown_amount > 0),
  max_overall_drawdown_percent NUMERIC(6, 3) DEFAULT NULL
                                CHECK (max_overall_drawdown_percent IS NULL OR max_overall_drawdown_percent > 0),
  max_trades_per_day          INTEGER DEFAULT NULL
                                CHECK (max_trades_per_day IS NULL OR max_trades_per_day > 0),
  max_consecutive_losses      INTEGER DEFAULT NULL
                                CHECK (max_consecutive_losses IS NULL OR max_consecutive_losses > 0),
  min_risk_reward_target      NUMERIC(6, 2) DEFAULT NULL
                                CHECK (min_risk_reward_target IS NULL OR min_risk_reward_target > 0),
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_risk_settings_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_risk_settings_updated_at ON risk_settings;
CREATE TRIGGER trg_risk_settings_updated_at
  BEFORE UPDATE ON risk_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS prop_firm_rules (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                      UUID NOT NULL,
  account_id                   UUID NOT NULL UNIQUE,
  prop_firm_name               VARCHAR(120) NOT NULL,
  challenge_type               VARCHAR(100) DEFAULT NULL,
  plan_name                    VARCHAR(120) DEFAULT NULL,
  evaluation_stage             VARCHAR(20) NOT NULL DEFAULT 'EVALUATION'
                                 CHECK (evaluation_stage IN ('EVALUATION', 'VERIFICATION', 'PHASE_1', 'PHASE_2', 'FUNDED', 'PASSED', 'FAILED')),
  current_phase                VARCHAR(30) NOT NULL DEFAULT 'PHASE_1'
                                 CHECK (current_phase IN ('PHASE_1', 'PHASE_2', 'FUNDED')),
  reset_cycle                  INTEGER NOT NULL DEFAULT 1
                                 CHECK (reset_cycle >= 1),
  failure_reason               TEXT DEFAULT NULL,
  phase_history                JSONB NOT NULL DEFAULT '[]'::jsonb,
  drawdown_type                VARCHAR(24) NOT NULL DEFAULT 'STATIC'
                                 CHECK (drawdown_type IN ('STATIC', 'EOD_TRAILING', 'INTRADAY_TRAILING')),
  consistency_rule_percent     NUMERIC(6, 2) NOT NULL DEFAULT 0
                                 CHECK (consistency_rule_percent >= 0),
  profit_target_amount         NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (profit_target_amount IS NULL OR profit_target_amount > 0),
  phase1_target_amount         NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (phase1_target_amount IS NULL OR phase1_target_amount >= 0),
  phase2_target_amount         NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (phase2_target_amount IS NULL OR phase2_target_amount >= 0),
  account_fee_amount           NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (account_fee_amount IS NULL OR account_fee_amount >= 0),
  profit_split_percent         NUMERIC(6, 2) DEFAULT NULL
                                 CHECK (profit_split_percent IS NULL OR (profit_split_percent >= 0 AND profit_split_percent <= 100)),
  profit_target_percent        NUMERIC(6, 3) DEFAULT NULL
                                 CHECK (profit_target_percent IS NULL OR profit_target_percent > 0),
  daily_drawdown_limit_amount  NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (daily_drawdown_limit_amount IS NULL OR daily_drawdown_limit_amount > 0),
  daily_drawdown_limit_percent NUMERIC(6, 3) DEFAULT NULL
                                 CHECK (daily_drawdown_limit_percent IS NULL OR daily_drawdown_limit_percent > 0),
  max_overall_drawdown_amount  NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (max_overall_drawdown_amount IS NULL OR max_overall_drawdown_amount > 0),
  max_overall_drawdown_percent NUMERIC(6, 3) DEFAULT NULL
                                 CHECK (max_overall_drawdown_percent IS NULL OR max_overall_drawdown_percent > 0),
  drawdown_basis               VARCHAR(16) NOT NULL DEFAULT 'BALANCE'
                                 CHECK (drawdown_basis IN ('BALANCE', 'EQUITY')),
  min_trading_days             INTEGER DEFAULT NULL
                                 CHECK (min_trading_days IS NULL OR min_trading_days >= 0),
  max_trading_days             INTEGER DEFAULT NULL
                                 CHECK (max_trading_days IS NULL OR max_trading_days > 0),
  activation_fee_amount        NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (activation_fee_amount IS NULL OR activation_fee_amount >= 0),
  reset_fee_amount             NUMERIC(14, 4) DEFAULT NULL
                                 CHECK (reset_fee_amount IS NULL OR reset_fee_amount >= 0),
  min_payout_days              INTEGER DEFAULT NULL
                                 CHECK (min_payout_days IS NULL OR min_payout_days >= 0),
  started_at                   DATE DEFAULT NULL,
  ended_at                     DATE DEFAULT NULL,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_prop_firm_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_prop_firm_rules_updated_at ON prop_firm_rules;
CREATE TRIGGER trg_prop_firm_rules_updated_at
  BEFORE UPDATE ON prop_firm_rules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS prop_payouts (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id           UUID NOT NULL REFERENCES trading_accounts(id) ON DELETE CASCADE,
  gross_amount         NUMERIC(14, 4) NOT NULL CHECK (gross_amount >= 0),
  profit_split_percent NUMERIC(6, 2) NOT NULL DEFAULT 80.00
                         CHECK (profit_split_percent >= 0 AND profit_split_percent <= 100),
  net_payout_amount    NUMERIC(14, 4) NOT NULL CHECK (net_payout_amount >= 0),
  fee_refund_amount    NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (fee_refund_amount >= 0),
  payout_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  payout_method        VARCHAR(60) DEFAULT 'Rise / Bank',
  status               VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
                         CHECK (status IN ('REQUESTED', 'APPROVED', 'RECEIVED')),
  notes                TEXT DEFAULT '',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prop_payouts_user_acc
  ON prop_payouts (user_id, account_id, payout_date DESC);

CREATE TABLE IF NOT EXISTS prop_expenses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id   UUID REFERENCES trading_accounts(id) ON DELETE SET NULL,
  firm_name    VARCHAR(120) NOT NULL,
  expense_type VARCHAR(30) NOT NULL
                 CHECK (expense_type IN ('CHALLENGE_FEE', 'RESET_FEE', 'ACTIVATION_FEE', 'SUBSCRIPTION')),
  amount       NUMERIC(14, 4) NOT NULL CHECK (amount >= 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes        TEXT DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prop_expenses_user_acc
  ON prop_expenses (user_id, account_id, expense_date DESC);

CREATE TABLE IF NOT EXISTS account_cashflows (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL,
  user_id    UUID NOT NULL,
  flow_type  VARCHAR(20) NOT NULL CHECK (flow_type IN ('DEPOSIT', 'WITHDRAWAL', 'ADJUSTMENT')),
  amount     NUMERIC(14, 4) NOT NULL,
  flow_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  method     VARCHAR(60) DEFAULT NULL,
  notes      TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_account_cashflows_amount CHECK (
    (flow_type IN ('DEPOSIT', 'WITHDRAWAL') AND amount > 0)
    OR (flow_type = 'ADJUSTMENT' AND amount <> 0)
  ),
  CONSTRAINT fk_account_cashflows_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_account_cashflows_user_account_date
  ON account_cashflows (user_id, account_id, flow_date DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_account_cashflows_updated_at ON account_cashflows;
CREATE TRIGGER trg_account_cashflows_updated_at
  BEFORE UPDATE ON account_cashflows
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 3. STRATEGIES (FR-005, BR-004, BR-014)
-- ============================================================================

CREATE TABLE IF NOT EXISTS strategies (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                  VARCHAR(120) NOT NULL,
  description           TEXT,
  trading_rules         TEXT,
  entry_conditions      TEXT,
  exit_conditions       TEXT,
  risk_management_rules TEXT,
  applicable_pairs      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  applicable_sessions   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status                VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                          CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  deleted_at            TIMESTAMPTZ DEFAULT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_strategies_user ON strategies (user_id, status) WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_strategies_updated_at ON strategies;
CREATE TRIGGER trg_strategies_updated_at
  BEFORE UPDATE ON strategies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 4. BROKER CONNECTIONS (FR-010, Level 3 Foundation)
-- ============================================================================

CREATE TABLE IF NOT EXISTS broker_connections (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL,
  account_id            UUID NOT NULL,
  broker_name           VARCHAR(100) NOT NULL,
  platform_type         VARCHAR(50) NOT NULL,
  external_account_ref  VARCHAR(120),
  encrypted_credentials TEXT,
  sync_status           VARCHAR(20) NOT NULL DEFAULT 'DISCONNECTED'
                          CHECK (sync_status IN ('CONNECTED', 'SYNCING', 'ERROR', 'DISCONNECTED')),
  last_synced_at        TIMESTAMPTZ DEFAULT NULL,
  last_error            TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_broker_conn_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_broker_connections_account ON broker_connections (account_id, user_id);

DROP TRIGGER IF EXISTS trg_broker_connections_updated_at ON broker_connections;
CREATE TRIGGER trg_broker_connections_updated_at
  BEFORE UPDATE ON broker_connections
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================================
-- 5. TRADES, TRADE PSYCHOLOGY & TRADE SCREENSHOTS (FR-003, FR-006)
-- ============================================================================

CREATE TABLE IF NOT EXISTS trades (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL,
  account_id              UUID NOT NULL,
  strategy_id             UUID REFERENCES strategies(id) ON DELETE SET NULL, -- BR-014
  broker_connection_id    UUID REFERENCES broker_connections(id) ON DELETE SET NULL,
  source                  VARCHAR(16) NOT NULL DEFAULT 'MANUAL'
                            CHECK (source IN ('MANUAL', 'IMPORT')),
  external_transaction_id VARCHAR(120) DEFAULT NULL,
  trade_date              DATE NOT NULL,
  opened_at               TIMESTAMPTZ DEFAULT NULL,
  closed_at               TIMESTAMPTZ DEFAULT NULL,
  pair                    VARCHAR(20) NOT NULL,
  position                VARCHAR(10) NOT NULL CHECK (position IN ('BUY', 'SELL')),
  status                  VARCHAR(10) NOT NULL DEFAULT 'CLOSED' CHECK (status IN ('OPEN', 'CLOSED')),
  net_result              NUMERIC(14, 4) DEFAULT NULL,
  outcome                 VARCHAR(16) NOT NULL
                            CHECK (outcome IN ('WIN', 'LOSS', 'BREAK_EVEN', 'PENDING', 'MISSED')),
  r_multiple              NUMERIC(10, 4) DEFAULT NULL,
  entry_price             NUMERIC(12, 6) DEFAULT NULL
                            CHECK (entry_price IS NULL OR entry_price > 0),
  exit_price              NUMERIC(12, 6) DEFAULT NULL
                            CHECK (exit_price IS NULL OR exit_price > 0),
  lot_size                NUMERIC(10, 4) DEFAULT NULL
                            CHECK (lot_size IS NULL OR lot_size > 0),
  stop_loss               NUMERIC(12, 6) DEFAULT NULL
                            CHECK (stop_loss IS NULL OR stop_loss > 0),
  take_profit             NUMERIC(12, 6) DEFAULT NULL
                            CHECK (take_profit IS NULL OR take_profit > 0),
  commission              NUMERIC(14, 4) DEFAULT NULL,
  swap                    NUMERIC(14, 4) DEFAULT NULL,
  trading_session         VARCHAR(20) DEFAULT NULL
                            CHECK (trading_session IS NULL OR trading_session IN ('ASIAN', 'LONDON', 'NEW_YORK', 'OVERLAP', 'NY_AM', 'NY_PM', 'ASIA', 'NO_SESSION')),
  trade_grade             VARCHAR(10) DEFAULT NULL,
  account_phase           VARCHAR(30) DEFAULT 'PHASE_1',
  reset_cycle             INTEGER DEFAULT 1,
  notes                   TEXT DEFAULT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_trades_id_user UNIQUE (id, user_id),
  CONSTRAINT fk_trades_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE,
  CONSTRAINT chk_trade_outcome_matches_result CHECK (
    (status = 'OPEN' AND outcome = 'PENDING')
    OR
    (outcome = 'MISSED' AND (net_result IS NULL OR net_result = 0))
    OR
    (status = 'CLOSED' AND net_result IS NOT NULL AND (
      (net_result > 0 AND outcome = 'WIN')
      OR (net_result < 0 AND outcome = 'LOSS')
      OR (outcome = 'BREAK_EVEN')
    ))
  )
);

-- Prevent duplicate imported trades per account (BR-018)
CREATE UNIQUE INDEX IF NOT EXISTS idx_trades_account_external_tx
  ON trades (account_id, external_transaction_id)
  WHERE external_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trades_user_account_date ON trades (user_id, account_id, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_user_outcome_date ON trades (user_id, outcome, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_strategy ON trades (strategy_id) WHERE strategy_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_trades_pair_outcome ON trades (user_id, pair, outcome);

DROP TRIGGER IF EXISTS trg_trades_updated_at ON trades;
CREATE TRIGGER trg_trades_updated_at
  BEFORE UPDATE ON trades
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS trade_psychology (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL,
  trade_id         UUID NOT NULL UNIQUE,
  emotions_before  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  emotions_during  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  emotions_after   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  entry_confidence SMALLINT DEFAULT NULL
                     CHECK (entry_confidence IS NULL OR entry_confidence BETWEEN 0 AND 100),
  mistakes         TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  plan_compliance  BOOLEAN DEFAULT NULL,
  lessons_learned  TEXT DEFAULT NULL,
  notes            TEXT DEFAULT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_trade_psychology_owner
    FOREIGN KEY (trade_id, user_id) REFERENCES trades(id, user_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_trade_psychology_updated_at ON trade_psychology;
CREATE TRIGGER trg_trade_psychology_updated_at
  BEFORE UPDATE ON trade_psychology
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS trade_screenshots (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL,
  trade_id         UUID NOT NULL,
  category         VARCHAR(30) NOT NULL DEFAULT 'ENTRY'
                     CHECK (category IN ('BEFORE_ENTRY', 'ENTRY', 'DURING_TRADE', 'EXIT', 'POST_TRADE_ANALYSIS')),
  storage_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL'
                     CHECK (storage_provider IN ('LOCAL', 'S3', 'R2')),
  storage_key      TEXT NOT NULL UNIQUE,
  url              TEXT,
  mime_type        VARCHAR(50) NOT NULL
                     CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  file_size_bytes  INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  caption          TEXT DEFAULT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_trade_screenshots_owner
    FOREIGN KEY (trade_id, user_id) REFERENCES trades(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trade_screenshots_trade ON trade_screenshots (trade_id, user_id);

-- ============================================================================
-- 6. DAILY JOURNALS & ATTACHMENTS (FR-006, BR-015)
-- ============================================================================

CREATE TABLE IF NOT EXISTS daily_journals (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL,
  account_id             UUID NOT NULL,
  journal_date           DATE NOT NULL,
  is_no_trade_day        BOOLEAN NOT NULL DEFAULT FALSE,
  sit_out_assessment     VARCHAR(120) DEFAULT NULL,
  no_trade_reasons       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  goals                  TEXT DEFAULT NULL,
  market_observations    TEXT DEFAULT NULL,
  emotions               TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  performance_reflection TEXT DEFAULT NULL,
  mistakes               TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  lessons                TEXT DEFAULT NULL,
  notes                  TEXT DEFAULT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_daily_journals_id_user UNIQUE (id, user_id),
  CONSTRAINT uq_daily_journals_account_date UNIQUE (account_id, journal_date),
  CONSTRAINT fk_daily_journals_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_journals_user_account_date
  ON daily_journals (user_id, account_id, journal_date DESC);

DROP TRIGGER IF EXISTS trg_daily_journals_updated_at ON daily_journals;
CREATE TRIGGER trg_daily_journals_updated_at
  BEFORE UPDATE ON daily_journals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS daily_journal_screenshots (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL,
  daily_journal_id UUID NOT NULL,
  storage_provider VARCHAR(20) NOT NULL DEFAULT 'LOCAL'
                     CHECK (storage_provider IN ('LOCAL', 'S3', 'R2')),
  storage_key      TEXT NOT NULL UNIQUE,
  url              TEXT,
  mime_type        VARCHAR(50) NOT NULL
                     CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  file_size_bytes  INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  caption          TEXT DEFAULT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_daily_journal_screenshots_owner
    FOREIGN KEY (daily_journal_id, user_id) REFERENCES daily_journals(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_journal_screenshots_journal
  ON daily_journal_screenshots (daily_journal_id, user_id);

-- ============================================================================
-- 7. IMPORT RECORDS, REPORTS & NOTIFICATIONS (Section 19 Overview)
-- ============================================================================

CREATE TABLE IF NOT EXISTS import_records (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL,
  account_id              UUID NOT NULL,
  broker_connection_id    UUID REFERENCES broker_connections(id) ON DELETE SET NULL,
  external_transaction_id VARCHAR(120) NOT NULL,
  import_status           VARCHAR(24) NOT NULL DEFAULT 'IMPORTED'
                            CHECK (import_status IN ('IMPORTED', 'SKIPPED_DUPLICATE', 'FAILED')),
  raw_payload             JSONB,
  error_message           TEXT,
  imported_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_import_records_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_import_records_account ON import_records (account_id, imported_at DESC);

CREATE TABLE IF NOT EXISTS reports (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id    UUID REFERENCES trading_accounts(id) ON DELETE SET NULL,
  report_type   VARCHAR(40) NOT NULL
                  CHECK (report_type IN (
                    'INDIVIDUAL_ACCOUNT', 'AGGREGATED', 'TRADE_HISTORY',
                    'STRATEGY_PERFORMANCE', 'RISK_ANALYSIS', 'PSYCHOLOGY_ANALYSIS',
                    'TRADING_SESSIONS', 'PROP_FIRM_EVALUATION'
                  )),
  export_format VARCHAR(10) NOT NULL CHECK (export_format IN ('PDF', 'CSV')),
  filters       JSONB NOT NULL DEFAULT '{}'::jsonb,
  storage_key   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_user ON reports (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id UUID,
  category   VARCHAR(30) NOT NULL
               CHECK (category IN ('RISK_WARNING', 'PROP_FIRM', 'SYNC_STATUS', 'SYSTEM')),
  title      VARCHAR(150) NOT NULL,
  message    TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_notifications_account_owner
    FOREIGN KEY (account_id, user_id) REFERENCES trading_accounts(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications (user_id, is_read, created_at DESC);

-- ============================================================================
-- 8. ACHIEVEMENTS & PROP FIRM MILESTONES
-- ============================================================================

CREATE TABLE IF NOT EXISTS achievements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id      UUID REFERENCES trading_accounts(id) ON DELETE SET NULL,
  badge_key       VARCHAR(80) DEFAULT NULL,
  title           VARCHAR(200) NOT NULL,
  category        VARCHAR(50) NOT NULL
                    CHECK (category IN (
                      'PHASE_1_PASSED', 'PHASE_2_PASSED', 'FUNDED_EARNED',
                      'PAYOUT_WITHDRAWAL', 'REAL_WITHDRAWAL', 'HOUSE_MONEY',
                      'DISCIPLINE', 'CERTIFICATE', 'MILESTONE'
                    )),
  firm_name       VARCHAR(120) DEFAULT NULL,
  amount          NUMERIC(14, 4) DEFAULT NULL,
  certificate_url TEXT DEFAULT NULL,
  notes           TEXT DEFAULT NULL,
  achieved_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_achievements_user ON achievements (user_id, achieved_at DESC);

-- ============================================================================
-- 9. BACKTEST LAB (100% Isolated Simulated Sessions & Trades)
-- ============================================================================

CREATE TABLE IF NOT EXISTS backtest_sessions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  strategy_scope         VARCHAR(20) NOT NULL DEFAULT 'BACKTEST_ONLY'
                           CHECK (strategy_scope IN ('LIVE_PROP', 'BACKTEST_ONLY')),
  strategy_id            UUID REFERENCES strategies(id) ON DELETE SET NULL,
  custom_strategy_name   VARCHAR(160) DEFAULT NULL,
  name                   VARCHAR(160) NOT NULL,
  symbol                 VARCHAR(40) NOT NULL,
  timeframe              VARCHAR(20) NOT NULL DEFAULT '15m',
  date_from              DATE DEFAULT NULL,
  date_to                DATE DEFAULT NULL,
  starting_balance       NUMERIC(14, 4) NOT NULL DEFAULT 10000 CHECK (starting_balance > 0),
  risk_per_trade_percent NUMERIC(6, 2) NOT NULL DEFAULT 1.00
                           CHECK (risk_per_trade_percent > 0 AND risk_per_trade_percent <= 100),
  target_trades          INTEGER DEFAULT 50 CHECK (target_trades IS NULL OR target_trades >= 1),
  status                 VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS'
                           CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'ARCHIVED')),
  notes                  TEXT DEFAULT '',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backtest_sessions_user ON backtest_sessions (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_backtest_sessions_updated_at ON backtest_sessions;
CREATE TRIGGER trg_backtest_sessions_updated_at
  BEFORE UPDATE ON backtest_sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS backtest_trades (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id       UUID NOT NULL REFERENCES backtest_sessions(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  strategy_id      UUID REFERENCES strategies(id) ON DELETE SET NULL,
  trade_date       DATE NOT NULL,
  symbol           VARCHAR(40) NOT NULL,
  position         VARCHAR(10) NOT NULL CHECK (position IN ('BUY', 'SELL')),
  outcome          VARCHAR(20) NOT NULL CHECK (outcome IN ('WIN', 'LOSS', 'BREAK_EVEN', 'MISSED')),
  r_multiple       NUMERIC(10, 4) NOT NULL DEFAULT 0,
  simulated_pnl    NUMERIC(14, 4) NOT NULL DEFAULT 0,
  trading_session  VARCHAR(30) DEFAULT NULL
                     CHECK (trading_session IS NULL OR trading_session IN (
                       'NY_AM', 'NY_PM', 'LONDON', 'ASIA', 'NO_SESSION',
                       'ASIAN', 'NEW_YORK', 'OVERLAP'
                     )),
  trade_grade      VARCHAR(5) DEFAULT NULL
                     CHECK (trade_grade IS NULL OR trade_grade IN ('F', 'D', 'C', 'B', 'A', 'S')),
  entry_confidence INTEGER DEFAULT NULL
                     CHECK (entry_confidence IS NULL OR entry_confidence BETWEEN 0 AND 100),
  emotions         TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  followed_rules   BOOLEAN NOT NULL DEFAULT TRUE,
  notes            TEXT DEFAULT '',
  screenshots      JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backtest_trades_session
  ON backtest_trades (session_id, trade_date ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_backtest_trades_user ON backtest_trades (user_id, session_id);

DROP TRIGGER IF EXISTS trg_backtest_trades_updated_at ON backtest_trades;
CREATE TRIGGER trg_backtest_trades_updated_at
  BEFORE UPDATE ON backtest_trades
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
