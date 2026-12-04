import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { AppError } from '../../utils/AppError.js';

export const DEMO_USER_EMAIL = 'demo@forexjournal.local';

function currentMonthDate(offsetDaysBack) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const todayDay = now.getUTCDate();
  const clampedDay = Math.max(1, todayDay - offsetDaysBack);
  return new Date(Date.UTC(year, month, clampedDay)).toISOString().slice(0, 10);
}

function currentMonthIsoAtHour(offsetDaysBack, hourUtc = 14) {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const todayDay = now.getUTCDate();
  const clampedDay = Math.max(1, todayDay - offsetDaysBack);
  return new Date(Date.UTC(year, month, clampedDay, hourUtc, 15, 0, 0)).toISOString();
}

export function createDemoSeedService({ authRepository, bcryptRounds = 10 }) {
  async function insertDemoPortfolio(client, userId) {
    // 1. Two Trading Accounts: Personal Live Account ($10k) + FTMO $100k Challenge
    const liveAccRes = await client.query(
      `INSERT INTO trading_accounts (user_id, name, account_type, broker_or_firm, starting_balance, currency, status, notes, include_in_aggregates)
       VALUES ($1, $2, 'LIVE', 'IC Markets Raw', 10000.00, 'USD', 'ACTIVE', 'Personal live account focused on London & NY liquidity setups.', TRUE)
       RETURNING id`,
      [userId, 'Personal Live Account']
    );
    const liveAccountId = liveAccRes.rows[0].id;

    await client.query(
      `INSERT INTO risk_settings (
         user_id, account_id, max_risk_per_trade_percent, max_daily_loss_amount, max_daily_loss_percent,
         max_overall_drawdown_percent, max_trades_per_day, max_consecutive_losses, min_risk_reward_target
       ) VALUES ($1, $2, 1.00, 300.00, 3.00, 10.00, 4, 3, 1.50)`,
      [userId, liveAccountId]
    );

    const ftmoAccRes = await client.query(
      `INSERT INTO trading_accounts (user_id, name, account_type, broker_or_firm, starting_balance, currency, status, notes, include_in_aggregates)
       VALUES ($1, $2, 'PROP_CHALLENGE', 'FTMO', 100000.00, 'USD', 'ACTIVE', 'FTMO 2-Step Evaluation — strict 0.5% to 1.0% risk per trade.', TRUE)
       RETURNING id`,
      [userId, 'FTMO $100k Challenge']
    );
    const ftmoAccountId = ftmoAccRes.rows[0].id;

    await client.query(
      `INSERT INTO risk_settings (
         user_id, account_id, max_risk_per_trade_percent, max_daily_loss_amount, max_daily_loss_percent,
         max_overall_drawdown_amount, max_overall_drawdown_percent, max_trades_per_day, max_consecutive_losses, min_risk_reward_target
       ) VALUES ($1, $2, 1.00, 5000.00, 5.00, 10000.00, 10.00, 3, 2, 1.80)`,
      [userId, ftmoAccountId]
    );

    await client.query(
      `INSERT INTO prop_firm_rules (
         user_id, account_id, prop_firm_name, challenge_type, evaluation_stage, current_phase,
         profit_target_amount, phase1_target_amount, phase2_target_amount, profit_target_percent,
         daily_drawdown_limit_amount, daily_drawdown_limit_percent,
         max_overall_drawdown_amount, max_overall_drawdown_percent,
         drawdown_basis, min_trading_days, started_at
       ) VALUES ($1, $2, 'FTMO', 'FTMO 2-Step Challenge', 'EVALUATION', 'PHASE_1',
         10000.00, 10000.00, 5000.00, 10.00, 5000.00, 5.00, 10000.00, 10.00, 'BALANCE', 4, $3)`,
      [userId, ftmoAccountId, currentMonthDate(20)]
    );

    // 2. Three Reusable Profile Strategies
    const londonStrat = (
      await client.query(
        `INSERT INTO strategies (user_id, name, description, trading_rules, entry_conditions, exit_conditions, risk_management_rules, applicable_pairs, applicable_sessions, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')
         RETURNING id`,
        [
          userId,
          'London Session Breakout',
          'Captures expansion away from the tight Asian consolidation range after London open.',
          'Wait for Asian high/low sweep plus 15m structure break.',
          '15m close outside Asian range + retest of broken level.',
          'Take 50% off at 2R, trail remainder behind 15m swing.',
          'Max 1% risk per setup; skip major GBP/EUR central bank speeches.',
          ['EUR/USD', 'GBP/JPY', 'XAU/USD'],
          ['LONDON'],
        ]
      )
    ).rows[0].id;

    const silverBulletStrat = (
      await client.query(
        `INSERT INTO strategies (user_id, name, description, trading_rules, entry_conditions, exit_conditions, risk_management_rules, applicable_pairs, applicable_sessions, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')
         RETURNING id`,
        [
          userId,
          'ICT NY Silver Bullet',
          'High-probability 10:00-11:00 EST liquidity sweep followed by Fair Value Gap displacement.',
          'Only trade aligned with Daily & H4 draw on liquidity.',
          'M5 displacement leaving FVG after opposing liquidity sweep.',
          'Exit at clean opposing session high/low or 2.5R.',
          'Stop loss strictly at swing point; never widen stop.',
          ['NAS100', 'EUR/USD', 'XAU/USD'],
          ['NEW_YORK'],
        ]
      )
    ).rows[0].id;

    const htfPullbackStrat = (
      await client.query(
        `INSERT INTO strategies (user_id, name, description, trading_rules, entry_conditions, exit_conditions, risk_management_rules, applicable_pairs, applicable_sessions, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')
         RETURNING id`,
        [
          userId,
          'HTF Trend Pullback',
          'Swing and intraday continuation entries during pullbacks to H4 order blocks / EMA confluence.',
          'Trade exclusively in the direction of H4/Daily market structure.',
          'Pullback into H4 demand/supply + M15 engulfing confirmation.',
          'Trail stops below higher lows until H4 target reached.',
          'Risk 0.5% to 1% depending on volatility.',
          ['XAU/USD', 'BTC/USDT', 'GBP/JPY'],
          ['ASIAN', 'LONDON', 'NEW_YORK'],
        ]
      )
    ).rows[0].id;

    // 3. 14 Realistic Closed + Open Trades across current month
    const demoTrades = [
      // FTMO $100k Challenge (+6,850 net across 6 closed days + 1 OPEN trade)
      {
        accountId: ftmoAccountId,
        strategyId: londonStrat,
        daysAgo: 18,
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '1950.00',
        outcome: 'WIN',
        entry: '1.078500',
        exit: '1.084200',
        lots: '3.40',
        sl: '1.076200',
        tp: '1.084200',
        session: 'LONDON',
        grade: 'A',
        notes: 'Clean London breakout after sweeping Asian lows.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Calm'],
          after: ['Focused'],
          confidence: 9,
          mistakes: [],
          compliance: true,
          lessons: 'Waiting for 15m candle close prevented an early fakeout.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: silverBulletStrat,
        daysAgo: 15,
        pair: 'NAS100',
        position: 'SELL',
        status: 'CLOSED',
        netResult: '-950.00',
        outcome: 'LOSS',
        entry: '20540.000000',
        exit: '20585.000000',
        lots: '2.10',
        sl: '20585.000000',
        tp: '20410.000000',
        session: 'NEW_YORK',
        grade: 'C',
        notes: 'FOMO shorted into strong NY opening bid without waiting for sweep.',
        psych: {
          before: ['FOMO', 'Anxious'],
          during: ['Anxious'],
          after: ['Revenge'],
          confidence: 4,
          mistakes: ['Overleveraged', 'Early exit'],
          compliance: false,
          lessons: 'Stepped away after the loss instead of revenge trading the next bar.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: silverBulletStrat,
        daysAgo: 12,
        pair: 'XAU/USD',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '2450.00',
        outcome: 'WIN',
        entry: '2618.400000',
        exit: '2642.900000',
        lots: '1.00',
        sl: '2609.000000',
        tp: '2642.900000',
        session: 'NEW_YORK',
        grade: 'A',
        notes: 'Textbook NY Silver Bullet FVG entry on Gold.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Focused'],
          after: ['Calm'],
          confidence: 9,
          mistakes: [],
          compliance: true,
          lessons: 'High-conviction setup executed without hesitation.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: htfPullbackStrat,
        daysAgo: 9,
        pair: 'GBP/JPY',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '-620.00',
        outcome: 'LOSS',
        entry: '193.450000',
        exit: '192.980000',
        lots: '1.80',
        sl: '193.100000',
        tp: '194.600000',
        session: 'LONDON',
        grade: 'B',
        notes: 'Widened stop slightly during spike; still closed near invalidation.',
        psych: {
          before: ['Focused'],
          during: ['Anxious'],
          after: ['Calm'],
          confidence: 6,
          mistakes: ['Moved stop loss'],
          compliance: false,
          lessons: 'Respect the original stop loss level — never move it further back.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: silverBulletStrat,
        daysAgo: 6,
        pair: 'NAS100',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '2320.00',
        outcome: 'WIN',
        entry: '20410.000000',
        exit: '20555.000000',
        lots: '1.60',
        sl: '20355.000000',
        tp: '20555.000000',
        session: 'NEW_YORK',
        grade: 'A',
        notes: 'Swept pre-market low at 10:05 EST and displaced higher cleanly.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Calm'],
          after: ['Focused'],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: 'Patience around the 10:00 EST window delivered full 2.6R.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: londonStrat,
        daysAgo: 2,
        pair: 'XAU/USD',
        position: 'SELL',
        status: 'CLOSED',
        netResult: '1700.00',
        outcome: 'WIN',
        entry: '2664.000000',
        exit: '2647.000000',
        lots: '1.00',
        sl: '2671.500000',
        tp: '2647.000000',
        session: 'LONDON',
        grade: 'A',
        notes: 'London session high sweep rejected cleanly back into daily range.',
        psych: {
          before: ['Calm'],
          during: ['Focused'],
          after: ['Calm'],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: 'Took full target at prior NY session low.',
        },
      },
      {
        accountId: ftmoAccountId,
        strategyId: htfPullbackStrat,
        daysAgo: 0,
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'OPEN',
        netResult: null,
        outcome: 'PENDING',
        entry: '1.081500',
        exit: null,
        lots: '2.00',
        sl: '1.078900',
        tp: '1.088500',
        session: 'LONDON',
        grade: 'A',
        notes: 'Active H4 pullback position targeting weekly liquidity high.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Calm'],
          after: [],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: null,
        },
      },

      // Personal Live Account ($10,000 start -> +1,475.00 net across 6 closed trades + 1 OPEN crypto swing)
      {
        accountId: liveAccountId,
        strategyId: londonStrat,
        daysAgo: 17,
        pair: 'GBP/JPY',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '410.00',
        outcome: 'WIN',
        entry: '192.200000',
        exit: '193.020000',
        lots: '0.50',
        sl: '191.900000',
        tp: '193.020000',
        session: 'LONDON',
        grade: 'A',
        notes: 'Clean London continuation above Asian range high.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Calm'],
          after: ['Calm'],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: 'Solid execution within 1% risk budget.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: htfPullbackStrat,
        daysAgo: 14,
        pair: 'BTC/USDT',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '560.00',
        outcome: 'WIN',
        entry: '91200.000000',
        exit: '94000.000000',
        lots: '0.20',
        sl: '90200.000000',
        tp: '94000.000000',
        session: 'ASIAN',
        grade: 'A',
        notes: 'Asian session H4 trend continuation breakout on Bitcoin.',
        psych: {
          before: ['Focused'],
          during: ['Calm'],
          after: ['Focused'],
          confidence: 9,
          mistakes: [],
          compliance: true,
          lessons: 'Zero-emotion holding through normal intraday noise.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: silverBulletStrat,
        daysAgo: 11,
        pair: 'NAS100',
        position: 'SELL',
        status: 'CLOSED',
        netResult: '-210.00',
        outcome: 'LOSS',
        entry: '20510.000000',
        exit: '20545.000000',
        lots: '0.60',
        sl: '20545.000000',
        tp: '20410.000000',
        session: 'NEW_YORK',
        grade: 'C',
        notes: 'Double-sized after morning miss; revenge clicked too early.',
        psych: {
          before: ['Revenge', 'FOMO'],
          during: ['Anxious'],
          after: ['Anxious'],
          confidence: 3,
          mistakes: ['Overleveraged', 'Moved stop loss'],
          compliance: false,
          lessons: 'Hard rule: close terminal for 2 hours if frustration creeps in.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: londonStrat,
        daysAgo: 8,
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '0.00',
        outcome: 'BREAK_EVEN',
        entry: '1.082500',
        exit: '1.082500',
        lots: '0.80',
        sl: '1.080200',
        tp: '1.087500',
        session: 'LONDON',
        grade: 'B',
        notes: 'Trailed to entry at +1R ahead of ECB comments; stopped flat.',
        psych: {
          before: ['Calm'],
          during: ['Calm'],
          after: ['Calm'],
          confidence: 7,
          mistakes: [],
          compliance: true,
          lessons: 'Break-even management protected capital during event risk.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: htfPullbackStrat,
        daysAgo: 5,
        pair: 'XAU/USD',
        position: 'BUY',
        status: 'CLOSED',
        netResult: '485.00',
        outcome: 'WIN',
        entry: '2615.000000',
        exit: '2634.400000',
        lots: '0.25',
        sl: '2607.000000',
        tp: '2634.400000',
        session: 'NEW_YORK',
        grade: 'B',
        notes: 'Exited slightly early ahead of resistance; left 0.4R on table.',
        psych: {
          before: ['Focused'],
          during: ['Anxious'],
          after: ['Calm'],
          confidence: 7,
          mistakes: ['Early exit'],
          compliance: true,
          lessons: 'Trust pre-defined TP alerts instead of micro-watching M1.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: londonStrat,
        daysAgo: 1,
        pair: 'GBP/JPY',
        position: 'SELL',
        status: 'CLOSED',
        netResult: '230.00',
        outcome: 'WIN',
        entry: '194.800000',
        exit: '194.150000',
        lots: '0.35',
        sl: '195.150000',
        tp: '194.150000',
        session: 'ASIAN',
        grade: 'A',
        notes: 'Clean BoJ resistance rejection in early session.',
        psych: {
          before: ['Calm', 'Focused'],
          during: ['Calm'],
          after: ['Focused'],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: 'Followed plan end-to-end.',
        },
      },
      {
        accountId: liveAccountId,
        strategyId: htfPullbackStrat,
        daysAgo: 0,
        pair: 'BTC/USDT',
        position: 'BUY',
        status: 'OPEN',
        netResult: null,
        outcome: 'PENDING',
        entry: '95400.000000',
        exit: null,
        lots: '0.15',
        sl: '93900.000000',
        tp: '98800.000000',
        session: 'NEW_YORK',
        grade: 'A',
        notes: 'Active HTF swing entry following daily consolidation breakout.',
        psych: {
          before: ['Calm'],
          during: ['Focused'],
          after: [],
          confidence: 8,
          mistakes: [],
          compliance: true,
          lessons: null,
        },
      },
    ];

    for (const tr of demoTrades) {
      const tradeDate = currentMonthDate(tr.daysAgo);
      const openedAt = currentMonthIsoAtHour(
        tr.daysAgo,
        tr.session === 'ASIAN' ? 3 : tr.session === 'LONDON' ? 8 : 14
      );
      const closedAt =
        tr.status === 'CLOSED'
          ? currentMonthIsoAtHour(
              tr.daysAgo,
              tr.session === 'ASIAN' ? 6 : tr.session === 'LONDON' ? 11 : 17
            )
          : null;

      const tRes = await client.query(
        `INSERT INTO trades (
           user_id, account_id, strategy_id, source, trade_date, opened_at, closed_at,
           pair, position, status, net_result, outcome,
           entry_price, exit_price, lot_size, stop_loss, take_profit,
           trading_session, trade_grade, notes
         ) VALUES ($1, $2, $3, 'MANUAL', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
         RETURNING id`,
        [
          userId,
          tr.accountId,
          tr.strategyId,
          tradeDate,
          openedAt,
          closedAt,
          tr.pair,
          tr.position,
          tr.status,
          tr.netResult,
          tr.outcome,
          tr.entry,
          tr.exit,
          tr.lots,
          tr.sl,
          tr.tp,
          tr.session,
          tr.grade,
          tr.notes,
        ]
      );

      const tradeId = tRes.rows[0].id;
      await client.query(
        `INSERT INTO trade_psychology (
           user_id, trade_id, emotions_before, emotions_during, emotions_after,
           entry_confidence, mistakes, plan_compliance, lessons_learned
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          userId,
          tradeId,
          tr.psych.before,
          tr.psych.during,
          tr.psych.after,
          tr.psych.confidence,
          tr.psych.mistakes,
          tr.psych.compliance,
          tr.psych.lessons,
        ]
      );
    }

    // 4. Three Daily Journals (including a No-Trade Day entry per BR-015)
    const journals = [
      {
        accountId: ftmoAccountId,
        daysAgo: 3,
        isNoTradeDay: true,
        goals: 'Protect challenge equity ahead of high-impact NFP / CPI prints.',
        observations: 'Choppy spread widening inside yesterday high/low; zero A+ setups.',
        emotions: ['Calm', 'Focused'],
        reflection: 'Stood aside completely when price action failed confirmation rules.',
        mistakes: [],
        lessons: 'No-trade discipline is what separates funded accounts from blown challenges.',
        notes: 'Intentional No-Trade Day logged under BR-015.',
      },
      {
        accountId: ftmoAccountId,
        daysAgo: 6,
        isNoTradeDay: false,
        goals: 'Execute strictly inside 10:00-11:00 EST Silver Bullet window on NAS100.',
        observations: 'Pre-market liquidity swept cleanly before displacement.',
        emotions: ['Focused', 'Calm'],
        reflection: 'Captured +2.6R with zero emotional interference.',
        mistakes: [],
        lessons: 'Waiting for my best hour eliminates 80% of chop.',
        notes: 'Challenge progress passed 50% milestone safely.',
      },
      {
        accountId: liveAccountId,
        daysAgo: 1,
        isNoTradeDay: false,
        goals: 'Stick to 0.5% risk and avoid early exits.',
        observations: 'GBP/JPY rejected prior week high in Asian session.',
        emotions: ['Calm', 'Focused'],
        reflection: 'Clean win followed plan checklist without moving stops.',
        mistakes: [],
        lessons: 'Consistent base hits build durable equity.',
        notes: 'Ready for weekly CSV ledger export review.',
      },
    ];

    for (const j of journals) {
      await client.query(
        `INSERT INTO daily_journals (
           user_id, account_id, journal_date, is_no_trade_day, goals,
           market_observations, emotions, performance_reflection, mistakes, lessons, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          userId,
          j.accountId,
          currentMonthDate(j.daysAgo),
          j.isNoTradeDay,
          j.goals,
          j.observations,
          j.emotions,
          j.reflection,
          j.mistakes,
          j.lessons,
          j.notes,
        ]
      );
    }
  }

  return {
    async ensureDemoUserAndPortfolio({ reset = false } = {}) {
      return authRepository.withTransaction(async (client) => {
        if (!client || typeof client.query !== 'function') {
          throw new AppError('Live Demo Mode requires an active PostgreSQL database connection.', {
            statusCode: 503,
            code: 'DB_UNAVAILABLE',
          });
        }

        const existingRes = await client.query(
          `SELECT id, email, first_name, last_name, display_name, avatar_url, email_verified, email_verified_at,
                  role, reporting_currency, theme, timezone, preferences, is_active, created_at, updated_at,
                  (password_hash IS NOT NULL) AS has_password
           FROM users
           WHERE LOWER(email) = LOWER($1)`,
          [DEMO_USER_EMAIL]
        );

        let demoUser = existingRes.rows[0] || null;

        if (!demoUser) {
          const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), bcryptRounds);
          const createdRes = await client.query(
            `INSERT INTO users (email, password_hash, first_name, last_name, display_name, email_verified, email_verified_at, role, reporting_currency, theme, timezone, preferences)
             VALUES ($1, $2, 'Demo', 'Trader', 'Demo Trader', TRUE, NOW(), 'TRADER', 'USD', 'LIGHT', 'UTC', '{"isDemo": true}'::jsonb)
             RETURNING id, email, first_name, last_name, display_name, avatar_url, email_verified, email_verified_at, role, reporting_currency, theme, timezone, preferences, is_active, created_at, updated_at, (password_hash IS NOT NULL) AS has_password`,
            [DEMO_USER_EMAIL, passwordHash]
          );
          demoUser = createdRes.rows[0];
          await insertDemoPortfolio(client, demoUser.id);
          return demoUser;
        }

        if (reset) {
          await client.query(`DELETE FROM trading_accounts WHERE user_id = $1`, [demoUser.id]);
          await client.query(`DELETE FROM strategies WHERE user_id = $1`, [demoUser.id]);
          await client.query(`DELETE FROM reports WHERE user_id = $1`, [demoUser.id]);
          const updatedRes = await client.query(
            `UPDATE users
             SET display_name = 'Demo Trader',
                 email_verified = TRUE,
                 email_verified_at = COALESCE(email_verified_at, NOW()),
                 reporting_currency = 'USD',
                 theme = 'LIGHT',
                 preferences = COALESCE(preferences, '{}'::jsonb) || '{"isDemo": true}'::jsonb
             WHERE id = $1
             RETURNING id, email, first_name, last_name, display_name, avatar_url, email_verified, email_verified_at, role, reporting_currency, theme, timezone, preferences, is_active, created_at, updated_at, (password_hash IS NOT NULL) AS has_password`,
            [demoUser.id]
          );
          demoUser = updatedRes.rows[0];
          await insertDemoPortfolio(client, demoUser.id);
          return demoUser;
        }

        const countRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM trading_accounts WHERE user_id = $1`,
          [demoUser.id]
        );
        if ((countRes.rows[0]?.cnt ?? 0) === 0) {
          await insertDemoPortfolio(client, demoUser.id);
        }

        return demoUser;
      });
    },
  };
}
