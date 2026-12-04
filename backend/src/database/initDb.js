import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

export const REQUIRED_TABLES = [
  'users',
  'refresh_tokens',
  'user_auth_providers',
  'email_verification_tokens',
  'password_reset_tokens',
  'trading_accounts',
  'risk_settings',
  'prop_firm_rules',
  'prop_payouts',
  'prop_expenses',
  'account_cashflows',
  'strategies',
  'broker_connections',
  'trades',
  'trade_psychology',
  'trade_screenshots',
  'daily_journals',
  'daily_journal_screenshots',
  'import_records',
  'reports',
  'notifications',
  'achievements',
  'backtest_sessions',
  'backtest_trades',
];

export const SCHEMA_MIGRATIONS_SQL = `
ALTER TABLE trades ADD COLUMN IF NOT EXISTS r_multiple NUMERIC(10, 4) DEFAULT NULL;
ALTER TABLE trades DROP CONSTRAINT IF EXISTS trades_outcome_check;
ALTER TABLE trades ADD CONSTRAINT trades_outcome_check
  CHECK (outcome IN ('WIN', 'LOSS', 'BREAK_EVEN', 'PENDING', 'MISSED'));
ALTER TABLE trades DROP CONSTRAINT IF EXISTS trades_trading_session_check;
ALTER TABLE trades ADD CONSTRAINT trades_trading_session_check
  CHECK (trading_session IS NULL OR trading_session IN ('ASIAN', 'LONDON', 'NEW_YORK', 'OVERLAP', 'NY_AM', 'NY_PM', 'ASIA', 'NO_SESSION'));
ALTER TABLE trades DROP CONSTRAINT IF EXISTS chk_trade_outcome_matches_result;
ALTER TABLE trades ADD CONSTRAINT chk_trade_outcome_matches_result CHECK (
  (status = 'OPEN' AND outcome = 'PENDING')
  OR
  (outcome = 'MISSED' AND (net_result IS NULL OR net_result = 0))
  OR
  (status = 'CLOSED' AND net_result IS NOT NULL AND (
    (net_result > 0 AND outcome = 'WIN')
    OR (net_result < 0 AND outcome = 'LOSS')
    OR (outcome = 'BREAK_EVEN')
  ))
);

ALTER TABLE trade_psychology DROP CONSTRAINT IF EXISTS trade_psychology_entry_confidence_check;
ALTER TABLE trade_psychology ADD CONSTRAINT trade_psychology_entry_confidence_check
  CHECK (entry_confidence IS NULL OR entry_confidence BETWEEN 0 AND 100);

ALTER TABLE daily_journals ADD COLUMN IF NOT EXISTS sit_out_assessment VARCHAR(120) DEFAULT NULL;
ALTER TABLE daily_journals ADD COLUMN IF NOT EXISTS no_trade_reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE trading_accounts ADD COLUMN IF NOT EXISTS connection_method VARCHAR(20) NOT NULL DEFAULT 'MANUAL';
ALTER TABLE trading_accounts ADD COLUMN IF NOT EXISTS market_category VARCHAR(20) DEFAULT NULL;
ALTER TABLE trading_accounts ADD COLUMN IF NOT EXISTS mt5_login VARCHAR(64) DEFAULT NULL;
ALTER TABLE trading_accounts ADD COLUMN IF NOT EXISTS mt5_server VARCHAR(120) DEFAULT NULL;
ALTER TABLE trading_accounts DROP CONSTRAINT IF EXISTS trading_accounts_connection_method_check;
ALTER TABLE trading_accounts ADD CONSTRAINT trading_accounts_connection_method_check
  CHECK (connection_method IN ('MANUAL', 'MT5_AUTO'));
ALTER TABLE trading_accounts DROP CONSTRAINT IF EXISTS trading_accounts_market_category_check;
ALTER TABLE trading_accounts ADD CONSTRAINT trading_accounts_market_category_check
  CHECK (market_category IS NULL OR market_category IN ('CFD_FOREX', 'FUTURES', 'LIVE_BROKER'));

ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS plan_name VARCHAR(120) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS drawdown_type VARCHAR(24) NOT NULL DEFAULT 'STATIC';
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS consistency_rule_percent NUMERIC(6, 2) NOT NULL DEFAULT 0;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS phase1_target_amount NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS phase2_target_amount NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS account_fee_amount NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS profit_split_percent NUMERIC(6, 2) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS activation_fee_amount NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS reset_fee_amount NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS min_payout_days INTEGER DEFAULT NULL;
ALTER TABLE prop_firm_rules DROP CONSTRAINT IF EXISTS prop_firm_rules_drawdown_type_check;
ALTER TABLE prop_firm_rules ADD CONSTRAINT prop_firm_rules_drawdown_type_check
  CHECK (drawdown_type IN ('STATIC', 'EOD_TRAILING', 'INTRADAY_TRAILING'));
ALTER TABLE prop_firm_rules DROP CONSTRAINT IF EXISTS prop_firm_rules_evaluation_stage_check;
ALTER TABLE prop_firm_rules ADD CONSTRAINT prop_firm_rules_evaluation_stage_check
  CHECK (evaluation_stage IN ('EVALUATION', 'VERIFICATION', 'PHASE_1', 'PHASE_2', 'FUNDED', 'PASSED', 'FAILED'));
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS current_phase VARCHAR(30) DEFAULT 'PHASE_1';
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS reset_cycle INTEGER DEFAULT 1;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS failure_reason TEXT DEFAULT NULL;
ALTER TABLE prop_firm_rules ADD COLUMN IF NOT EXISTS phase_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE prop_firm_rules DROP CONSTRAINT IF EXISTS prop_firm_rules_current_phase_check;
ALTER TABLE prop_firm_rules ADD CONSTRAINT prop_firm_rules_current_phase_check
  CHECK (current_phase IN ('PHASE_1', 'PHASE_2', 'FUNDED'));

ALTER TABLE trades ADD COLUMN IF NOT EXISTS account_phase VARCHAR(30) DEFAULT 'PHASE_1';
ALTER TABLE trades ADD COLUMN IF NOT EXISTS reset_cycle INTEGER DEFAULT 1;

-- Ensure pre-existing PROP_FUNDED accounts & their initial trades reflect FUNDED phase
UPDATE prop_firm_rules pf
SET current_phase = 'FUNDED'
FROM trading_accounts ta
WHERE pf.account_id = ta.id
  AND ta.account_type = 'PROP_FUNDED'
  AND pf.evaluation_stage = 'FUNDED'
  AND pf.current_phase = 'PHASE_1'
  AND COALESCE(pf.phase_history, '[]'::jsonb) = '[]'::jsonb;

UPDATE trades t
SET account_phase = 'FUNDED'
FROM trading_accounts ta
JOIN prop_firm_rules pf ON pf.account_id = ta.id
WHERE t.account_id = ta.id
  AND ta.account_type = 'PROP_FUNDED'
  AND pf.current_phase = 'FUNDED'
  AND COALESCE(pf.phase_history, '[]'::jsonb) = '[]'::jsonb
  AND t.account_phase = 'PHASE_1';

ALTER TABLE backtest_trades ADD COLUMN IF NOT EXISTS strategy_id UUID REFERENCES strategies(id) ON DELETE SET NULL;
ALTER TABLE backtest_trades ADD COLUMN IF NOT EXISTS entry_confidence INTEGER DEFAULT NULL;
ALTER TABLE backtest_trades ADD COLUMN IF NOT EXISTS emotions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE backtest_trades DROP CONSTRAINT IF EXISTS backtest_trades_entry_confidence_check;
ALTER TABLE backtest_trades ADD CONSTRAINT backtest_trades_entry_confidence_check
  CHECK (entry_confidence IS NULL OR entry_confidence BETWEEN 0 AND 100);

ALTER TABLE backtest_sessions ADD COLUMN IF NOT EXISTS strategy_scope VARCHAR(20) NOT NULL DEFAULT 'BACKTEST_ONLY';
ALTER TABLE backtest_sessions ADD COLUMN IF NOT EXISTS custom_strategy_name VARCHAR(160) DEFAULT NULL;
ALTER TABLE backtest_sessions DROP CONSTRAINT IF EXISTS backtest_sessions_strategy_scope_check;
ALTER TABLE backtest_sessions ADD CONSTRAINT backtest_sessions_strategy_scope_check
  CHECK (strategy_scope IN ('LIVE_PROP', 'BACKTEST_ONLY'));

UPDATE backtest_sessions
SET strategy_scope = 'LIVE_PROP'
WHERE strategy_id IS NOT NULL
  AND strategy_scope = 'BACKTEST_ONLY'
  AND custom_strategy_name IS NULL;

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

ALTER TABLE trading_accounts ADD COLUMN IF NOT EXISTS target_balance NUMERIC(14, 4) DEFAULT NULL;
ALTER TABLE trading_accounts DROP CONSTRAINT IF EXISTS trading_accounts_target_balance_check;
ALTER TABLE trading_accounts ADD CONSTRAINT trading_accounts_target_balance_check
  CHECK (target_balance IS NULL OR target_balance > 0);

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

ALTER TABLE achievements ADD COLUMN IF NOT EXISTS badge_key VARCHAR(80) DEFAULT NULL;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT NULL;
ALTER TABLE achievements DROP CONSTRAINT IF EXISTS achievements_category_check;
ALTER TABLE achievements ADD CONSTRAINT achievements_category_check
  CHECK (category IN (
    'PHASE_1_PASSED', 'PHASE_2_PASSED', 'FUNDED_EARNED',
    'PAYOUT_WITHDRAWAL', 'REAL_WITHDRAWAL', 'HOUSE_MONEY',
    'DISCIPLINE', 'CERTIFICATE', 'MILESTONE'
  ));
CREATE UNIQUE INDEX IF NOT EXISTS idx_achievements_user_badge
  ON achievements (user_id, badge_key) WHERE badge_key IS NOT NULL;

ALTER TABLE users ALTER COLUMN theme SET DEFAULT 'LIGHT';
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(60) DEFAULT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(60) DEFAULT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS remember_me BOOLEAN NOT NULL DEFAULT TRUE;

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
`;

export async function loadSchemaSql(schemaPath = SCHEMA_PATH) {
  return readFile(schemaPath, 'utf8');
}

/**
 * Performs offline structural and safety validation on schema.sql without needing a live database.
 */
export function validateSchemaSql(sql) {
  const issues = [];

  if (!sql || typeof sql !== 'string' || sql.trim().length === 0) {
    return { valid: false, issues: ['Schema SQL is empty.'] };
  }

  // Strip SQL comments before checking delimiters and disallowed types
  const withoutComments = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  // Check balanced parentheses outside single-quoted string literals
  let depth = 0;
  let inSingleQuote = false;
  for (let i = 0; i < withoutComments.length; i += 1) {
    const ch = withoutComments[i];
    const next = withoutComments[i + 1];

    if (inSingleQuote) {
      if (ch === "'" && next === "'") {
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth < 0) {
        issues.push('Unmatched closing parenthesis in schema.sql.');
        break;
      }
    }
  }

  if (inSingleQuote) {
    issues.push('Unterminated single-quoted string literal in schema.sql.');
  }
  if (depth !== 0) {
    issues.push(`Unbalanced parentheses in schema.sql (depth=${depth}).`);
  }

  // Verify $$ dollar-quote pairs (used by PL/pgSQL trigger functions)
  const dollarMatches = withoutComments.match(/\$\$/g) || [];
  if (dollarMatches.length % 2 !== 0) {
    issues.push('Unbalanced $$ dollar-quoted block in schema.sql.');
  }

  // Disallow imprecise floating-point SQL types
  if (/\b(FLOAT|FLOAT4|FLOAT8|REAL|DOUBLE\s+PRECISION)\b/i.test(withoutComments)) {
    issues.push('Disallowed floating-point column type found; use NUMERIC instead.');
  }

  // Verify all expected tables are defined
  for (const table of REQUIRED_TABLES) {
    const tablePattern = new RegExp(`CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${table}\\b`, 'i');
    if (!tablePattern.test(withoutComments)) {
      issues.push(`Missing CREATE TABLE definition for "${table}".`);
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    tableCount: REQUIRED_TABLES.length,
  };
}

/**
 * Applies schema.sql inside a transaction using the provided pg.Pool.
 * Only call this explicitly when a PostgreSQL database is connected.
 */
export async function initializeDatabase(dbPool = pool) {
  if (!dbPool) {
    throw new Error('Cannot initialize database: DATABASE_URL is not configured.');
  }

  const sql = await loadSchemaSql();
  const validation = validateSchemaSql(sql);
  if (!validation.valid) {
    throw new Error(`Schema validation failed:\n${validation.issues.join('\n')}`);
  }

  const client = await dbPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`${sql}\n\n${SCHEMA_MIGRATIONS_SQL}`);
    await client.query('COMMIT');
    return {
      initialized: true,
      tableCount: validation.tableCount,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  initializeDatabase()
    .then(async (result) => {
      console.log(`Database schema initialized (${result.tableCount} tables verified).`);
      if (pool) {
        await pool.end();
      }
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Database initialization failed:', err.message);
      if (pool) {
        await pool.end();
      }
      process.exit(1);
    });
}
