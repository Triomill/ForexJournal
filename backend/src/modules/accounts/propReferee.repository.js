import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

function ensurePool(dbPool) {
  if (!dbPool) {
    throw new AppError('Database is not configured.', {
      statusCode: 503,
      code: 'DB_UNAVAILABLE',
    });
  }
  return dbPool;
}

export function createPropRefereeRepository(dbPool = pool) {
  return {
    isAvailable() {
      return Boolean(dbPool);
    },

    async withTransaction(callback) {
      const activePool = ensurePool(dbPool);
      const client = await activePool.connect();
      try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async findPropAccountState(accountId, userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT
           ta.id AS account_id, ta.user_id, ta.name, ta.account_type, ta.broker_or_firm,
           ta.starting_balance, ta.currency, ta.status AS account_status,
           pf.id AS rules_id, pf.prop_firm_name, pf.challenge_type, pf.plan_name,
           pf.evaluation_stage, pf.current_phase, pf.reset_cycle, pf.failure_reason, pf.phase_history,
           pf.drawdown_type, pf.consistency_rule_percent,
           pf.profit_target_amount, pf.phase1_target_amount, pf.phase2_target_amount,
           pf.profit_target_percent,
           pf.daily_drawdown_limit_amount, pf.daily_drawdown_limit_percent,
           pf.max_overall_drawdown_amount, pf.max_overall_drawdown_percent,
           pf.drawdown_basis, pf.min_trading_days, pf.max_trading_days,
           pf.started_at, pf.ended_at
         FROM trading_accounts ta
         LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
         WHERE ta.id = $1 AND ta.user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async findPhaseTrades(accountId, userId, currentPhase, resetCycle, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT
           id, user_id, account_id, trade_date, opened_at, closed_at,
           status, net_result, outcome, account_phase, reset_cycle, created_at
         FROM trades
         WHERE account_id = $1
           AND user_id = $2
           AND COALESCE(account_phase, 'PHASE_1') = $3
           AND COALESCE(reset_cycle, 1) = $4
         ORDER BY trade_date ASC, COALESCE(closed_at, created_at) ASC, created_at ASC, id ASC`,
        [accountId, userId, currentPhase, resetCycle]
      );
      return result.rows;
    },

    async updateAccountAndRules(
      accountId,
      userId,
      {
        accountType,
        accountStatus,
        currentPhase,
        evaluationStage,
        profitTargetAmount,
        profitTargetPercent,
        failureReason,
        phaseHistory,
        resetCycle,
        endedAt,
      },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);

      const accountClauses = [];
      const accountValues = [];
      let aIdx = 1;

      if (accountType !== undefined) {
        accountClauses.push(`account_type = $${aIdx}`);
        accountValues.push(accountType);
        aIdx += 1;
      }
      if (accountStatus !== undefined) {
        accountClauses.push(`status = $${aIdx}`);
        accountValues.push(accountStatus);
        aIdx += 1;
      }

      if (accountClauses.length > 0) {
        accountValues.push(accountId, userId);
        await runner.query(
          `UPDATE trading_accounts
           SET ${accountClauses.join(', ')}
           WHERE id = $${aIdx} AND user_id = $${aIdx + 1}`,
          accountValues
        );
      }

      const ruleClauses = [];
      const ruleValues = [];
      let rIdx = 1;

      if (currentPhase !== undefined) {
        ruleClauses.push(`current_phase = $${rIdx}`);
        ruleValues.push(currentPhase);
        rIdx += 1;
      }
      if (evaluationStage !== undefined) {
        ruleClauses.push(`evaluation_stage = $${rIdx}`);
        ruleValues.push(evaluationStage);
        rIdx += 1;
      }
      if (profitTargetAmount !== undefined) {
        ruleClauses.push(`profit_target_amount = $${rIdx}`);
        ruleValues.push(profitTargetAmount);
        rIdx += 1;
      }
      if (profitTargetPercent !== undefined) {
        ruleClauses.push(`profit_target_percent = $${rIdx}`);
        ruleValues.push(profitTargetPercent);
        rIdx += 1;
      }
      if (failureReason !== undefined) {
        ruleClauses.push(`failure_reason = $${rIdx}`);
        ruleValues.push(failureReason);
        rIdx += 1;
      }
      if (phaseHistory !== undefined) {
        ruleClauses.push(`phase_history = $${rIdx}::jsonb`);
        ruleValues.push(JSON.stringify(phaseHistory));
        rIdx += 1;
      }
      if (resetCycle !== undefined) {
        ruleClauses.push(`reset_cycle = $${rIdx}`);
        ruleValues.push(resetCycle);
        rIdx += 1;
      }
      if (endedAt !== undefined) {
        ruleClauses.push(`ended_at = $${rIdx}`);
        ruleValues.push(endedAt);
        rIdx += 1;
      }

      if (ruleClauses.length > 0) {
        ruleValues.push(accountId, userId);
        await runner.query(
          `UPDATE prop_firm_rules
           SET ${ruleClauses.join(', ')}
           WHERE account_id = $${rIdx} AND user_id = $${rIdx + 1}`,
          ruleValues
        );
      }
    },

    async insertAchievement(
      userId,
      { accountId = null, title, category, firmName = null, amount = null, certificateUrl = null },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO achievements (user_id, account_id, title, category, firm_name, amount, certificate_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id, account_id, title, category, firm_name, amount, certificate_url, achieved_at`,
        [userId, accountId, title, category, firmName, amount, certificateUrl]
      );
      return result.rows[0];
    },
  };
}
