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

export function createAchievementsRepository(dbPool = pool) {
  return {
    isAvailable() {
      return Boolean(dbPool);
    },

    async findAllByUser(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = ['a.user_id = $1'];
      const values = [userId];
      if (accountId) {
        conditions.push('a.account_id = $2');
        values.push(accountId);
      }
      const result = await activePool.query(
        `SELECT a.id, a.user_id, a.account_id, a.badge_key, a.title, a.category,
                a.firm_name, a.amount, a.certificate_url, a.notes, a.achieved_at,
                ta.name AS account_name, ta.account_type, ta.currency AS account_currency,
                pf.current_phase AS prop_current_phase
         FROM achievements a
         LEFT JOIN trading_accounts ta ON ta.id = a.account_id AND ta.user_id = a.user_id
         LEFT JOIN prop_firm_rules pf ON pf.account_id = a.account_id AND pf.user_id = a.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY a.achieved_at DESC`,
        values
      );
      return result.rows;
    },

    async fetchCareerSnapshot(userId) {
      const activePool = ensurePool(dbPool);

      const [
        accountsRes,
        tradesRes,
        cashflowsRes,
        payoutsRes,
        expensesRes,
        journalsRes,
        strategiesRes,
        backtestsRes,
      ] = await Promise.all([
        activePool.query(
          `SELECT ta.id, ta.name, ta.account_type, ta.broker_or_firm,
                  ta.starting_balance, ta.target_balance, ta.currency, ta.status,
                  pf.current_phase, pf.phase_history, pf.phase2_target_amount
           FROM trading_accounts ta
           LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
           WHERE ta.user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT t.id, t.account_id, t.trade_date, t.closed_at, t.created_at,
                  t.status, t.outcome, t.net_result, tp.plan_compliance
           FROM trades t
           LEFT JOIN trade_psychology tp ON tp.trade_id = t.id AND tp.user_id = t.user_id
           WHERE t.user_id = $1
           ORDER BY t.trade_date ASC, t.closed_at ASC NULLS LAST, t.created_at ASC`,
          [userId]
        ),
        activePool.query(
          `SELECT cf.id, cf.account_id, cf.flow_type, cf.amount, cf.flow_date, cf.method, cf.notes
           FROM account_cashflows cf
           WHERE cf.user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT pp.id, pp.account_id, pp.gross_amount, pp.profit_split_percent,
                  pp.net_payout_amount, pp.fee_refund_amount, pp.payout_method,
                  pp.status, pp.payout_date, ta.broker_or_firm AS firm_name
           FROM prop_payouts pp
           JOIN trading_accounts ta ON ta.id = pp.account_id AND ta.user_id = pp.user_id
           WHERE pp.user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT pe.id, pe.amount
           FROM prop_expenses pe
           WHERE pe.user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT COUNT(DISTINCT journal_date)::int AS cnt
           FROM daily_journals
           WHERE user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT COUNT(*)::int AS cnt
           FROM strategies
           WHERE user_id = $1`,
          [userId]
        ),
        activePool.query(
          `SELECT COALESCE(MAX(trade_cnt), 0)::int AS max_trades
           FROM (
             SELECT bs.id, COUNT(bt.id)::int AS trade_cnt
             FROM backtest_sessions bs
             LEFT JOIN backtest_trades bt ON bt.session_id = bs.id AND bt.user_id = bs.user_id
             WHERE bs.user_id = $1
             GROUP BY bs.id
           ) sub`,
          [userId]
        ),
      ]);

      return {
        accounts: accountsRes.rows,
        trades: tradesRes.rows,
        cashflows: cashflowsRes.rows,
        payouts: payoutsRes.rows,
        expenses: expensesRes.rows,
        journalDatesCount: journalsRes.rows[0]?.cnt ?? 0,
        strategiesCount: strategiesRes.rows[0]?.cnt ?? 0,
        maxBacktestTrades: backtestsRes.rows[0]?.max_trades ?? 0,
      };
    },

    async upsertEarnedBadges(userId, badges = []) {
      const activePool = ensurePool(dbPool);
      if (!badges || badges.length === 0) return [];

      const inserted = [];
      for (const b of badges) {
        const res = await activePool.query(
          `INSERT INTO achievements (user_id, account_id, badge_key, title, category, firm_name, amount, notes, achieved_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))
           ON CONFLICT (user_id, badge_key) WHERE badge_key IS NOT NULL DO NOTHING
           RETURNING id, user_id, account_id, badge_key, title, category, firm_name, amount, notes, achieved_at`,
          [
            userId,
            b.accountId ?? null,
            b.badgeKey,
            b.title,
            b.category,
            b.firmName ?? null,
            b.amount ?? null,
            b.notes ?? null,
            b.achievedAt ?? null,
          ]
        );
        if (res.rows[0]) inserted.push(res.rows[0]);
      }
      return inserted;
    },

    async createAchievement(
      userId,
      {
        accountId = null,
        badgeKey = null,
        title,
        category,
        firmName = null,
        amount = null,
        certificateUrl = null,
        notes = null,
        achievedAt = null,
      }
    ) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `INSERT INTO achievements (user_id, account_id, badge_key, title, category, firm_name, amount, certificate_url, notes, achieved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()))
         RETURNING id, user_id, account_id, badge_key, title, category, firm_name, amount, certificate_url, notes, achieved_at`,
        [userId, accountId, badgeKey, title, category, firmName, amount, certificateUrl, notes, achievedAt]
      );
      return result.rows[0];
    },

    async findByIdAndUser(achievementId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT a.id, a.user_id, a.account_id, a.badge_key, a.title, a.category,
                a.firm_name, a.amount, a.certificate_url, a.notes, a.achieved_at,
                ta.name AS account_name, ta.account_type, ta.currency AS account_currency,
                pf.current_phase AS prop_current_phase
         FROM achievements a
         LEFT JOIN trading_accounts ta ON ta.id = a.account_id AND ta.user_id = a.user_id
         LEFT JOIN prop_firm_rules pf ON pf.account_id = a.account_id AND pf.user_id = a.user_id
         WHERE a.id = $1 AND a.user_id = $2`,
        [achievementId, userId]
      );
      return result.rows[0] || null;
    },

    async updateCertificateByIdAndUser(achievementId, userId, { certificateUrl = null, notes = undefined }) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `UPDATE achievements
         SET certificate_url = $3,
             notes = COALESCE($4, notes)
         WHERE id = $1 AND user_id = $2
         RETURNING id, user_id, account_id, badge_key, title, category,
                   firm_name, amount, certificate_url, notes, achieved_at`,
        [achievementId, userId, certificateUrl, notes === undefined ? null : notes]
      );
      return result.rows[0] || null;
    },

    async pruneLegacyAutoMilestones(userId) {
      const activePool = ensurePool(dbPool);
      await activePool.query(
        `DELETE FROM achievements
         WHERE user_id = $1
           AND certificate_url IS NULL
           AND (
             badge_key LIKE 'REAL_FIRST_WIN:%'
             OR badge_key LIKE 'REAL_PROFIT_1K:%'
             OR badge_key LIKE 'REAL_GOAL:%'
             OR badge_key LIKE 'REAL_HOUSE_MONEY:%'
           )`,
        [userId]
      );

      // Consolidate duplicate 1-step & graduation cards when both uncertified PHASE_1_PASSED / PHASE_2_PASSED and FUNDED_EARNED exist for the same account
      await activePool.query(
        `UPDATE achievements AS f
         SET title = REPLACE(p.title, 'Passed Phase 1 —', 'Passed Phase 1 & Funded —'),
             amount = COALESCE(p.amount, f.amount)
         FROM achievements AS p
         LEFT JOIN prop_firm_rules pf ON pf.account_id = p.account_id AND pf.user_id = p.user_id
         WHERE f.user_id = $1
           AND p.user_id = $1
           AND f.account_id IS NOT NULL
           AND f.account_id = p.account_id
           AND f.category = 'FUNDED_EARNED'
           AND f.title LIKE 'Graduated to Funded Account%'
           AND p.category = 'PHASE_1_PASSED'
           AND COALESCE(pf.phase2_target_amount, 0) <= 0`,
        [userId]
      );

      await activePool.query(
        `DELETE FROM achievements p
         WHERE p.user_id = $1
           AND p.certificate_url IS NULL
           AND p.category = 'PHASE_1_PASSED'
           AND EXISTS (
             SELECT 1
             FROM achievements f
             JOIN prop_firm_rules pf ON pf.account_id = f.account_id AND pf.user_id = f.user_id
             WHERE f.user_id = $1
               AND f.account_id = p.account_id
               AND f.category = 'FUNDED_EARNED'
               AND COALESCE(pf.phase2_target_amount, 0) <= 0
           )`,
        [userId]
      );

      await activePool.query(
        `DELETE FROM achievements p
         WHERE p.user_id = $1
           AND p.certificate_url IS NULL
           AND p.category = 'PHASE_2_PASSED'
           AND EXISTS (
             SELECT 1
             FROM achievements f
             WHERE f.user_id = $1
               AND f.account_id = p.account_id
               AND f.category = 'FUNDED_EARNED'
           )`,
        [userId]
      );
    },

    async deleteByIdAndUser(achievementId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM achievements
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [achievementId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
