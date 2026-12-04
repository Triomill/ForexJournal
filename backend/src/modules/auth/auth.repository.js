import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const PUBLIC_USER_COLUMNS = `
  id, email, first_name, last_name, display_name, avatar_url, email_verified, email_verified_at,
  role, reporting_currency, theme, timezone, preferences, is_active, created_at, updated_at,
  (password_hash IS NOT NULL) AS has_password
`;

function ensurePool(dbPool) {
  if (!dbPool) {
    throw new AppError('Database is not configured.', {
      statusCode: 503,
      code: 'DB_UNAVAILABLE',
    });
  }
  return dbPool;
}

export function createAuthRepository(dbPool = pool) {
  return {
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

    async findUserByEmail(email) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT ${PUBLIC_USER_COLUMNS}, password_hash
         FROM users
         WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      return result.rows[0] || null;
    },

    async findUserById(userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT ${PUBLIC_USER_COLUMNS}
         FROM users
         WHERE id = $1`,
        [userId]
      );
      return result.rows[0] || null;
    },

    async findUserAuthById(userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT ${PUBLIC_USER_COLUMNS}, password_hash
         FROM users
         WHERE id = $1`,
        [userId]
      );
      return result.rows[0] || null;
    },

    async createUser(
      {
        email,
        passwordHash = null,
        firstName = null,
        lastName = null,
        displayName,
        avatarUrl = null,
        emailVerified = false,
        reportingCurrency = 'USD',
        timezone = 'UTC',
        preferences = {},
      },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      try {
        const result = await runner.query(
          `INSERT INTO users (
             email, password_hash, first_name, last_name, display_name, avatar_url,
             email_verified, email_verified_at, role, reporting_currency, timezone, preferences
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'TRADER', $9, $10, $11::jsonb)
           RETURNING ${PUBLIC_USER_COLUMNS}`,
          [
            email,
            passwordHash,
            firstName || null,
            lastName || null,
            displayName,
            avatarUrl || null,
            Boolean(emailVerified),
            emailVerified ? new Date() : null,
            reportingCurrency,
            timezone,
            JSON.stringify(preferences || {}),
          ]
        );
        return result.rows[0];
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('An account with this email already exists.', {
            statusCode: 409,
            code: 'EMAIL_EXISTS',
          });
        }
        throw err;
      }
    },

    async updateUserProfile(userId, updates) {
      const activePool = ensurePool(dbPool);
      const columnMap = {
        firstName: 'first_name',
        lastName: 'last_name',
        displayName: 'display_name',
        avatarUrl: 'avatar_url',
        email: 'email',
        reportingCurrency: 'reporting_currency',
        theme: 'theme',
        timezone: 'timezone',
        preferences: 'preferences',
      };

      const setClauses = [];
      const values = [];
      let index = 1;

      for (const [key, value] of Object.entries(updates)) {
        const column = columnMap[key];
        if (!column) continue;
        setClauses.push(`${column} = $${index}`);
        values.push(key === 'preferences' ? JSON.stringify(value) : value);
        index += 1;
      }

      if (setClauses.length === 0) {
        return this.findUserById(userId);
      }

      values.push(userId);

      try {
        const result = await activePool.query(
          `UPDATE users
           SET ${setClauses.join(', ')}
           WHERE id = $${index}
           RETURNING ${PUBLIC_USER_COLUMNS}`,
          values
        );
        return result.rows[0] || null;
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('An account with this email already exists.', {
            statusCode: 409,
            code: 'EMAIL_EXISTS',
          });
        }
        throw err;
      }
    },

    async updateUserPassword(userId, passwordHash, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `UPDATE users
         SET password_hash = $1
         WHERE id = $2
         RETURNING id`,
        [passwordHash, userId]
      );
      return result.rows[0] || null;
    },

    async markEmailVerified(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `UPDATE users
         SET email_verified = TRUE,
             email_verified_at = COALESCE(email_verified_at, NOW())
         WHERE id = $1
         RETURNING ${PUBLIC_USER_COLUMNS}`,
        [userId]
      );
      return result.rows[0] || null;
    },

    async updateUserEmailAndVerify(userId, newEmail, client = null) {
      const runner = client || ensurePool(dbPool);
      try {
        const result = await runner.query(
          `UPDATE users
           SET email = $1,
               email_verified = TRUE,
               email_verified_at = NOW()
           WHERE id = $2
           RETURNING ${PUBLIC_USER_COLUMNS}`,
          [newEmail, userId]
        );
        return result.rows[0] || null;
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('An account with this email already exists.', {
            statusCode: 409,
            code: 'EMAIL_EXISTS',
          });
        }
        throw err;
      }
    },

    async deleteUserById(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(`DELETE FROM users WHERE id = $1 RETURNING id`, [userId]);
      return result.rows[0] || null;
    },

    async findAuthProvidersByUserId(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, user_id, provider, provider_user_id, provider_email, provider_email_verified, profile_data, created_at, updated_at
         FROM user_auth_providers
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId]
      );
      return result.rows;
    },

    async findUserByProvider(provider, providerUserId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT u.id, u.email, u.first_name, u.last_name, u.display_name, u.avatar_url,
                u.email_verified, u.email_verified_at, u.role, u.reporting_currency, u.theme,
                u.timezone, u.preferences, u.is_active, u.created_at, u.updated_at,
                (u.password_hash IS NOT NULL) AS has_password,
                p.id AS provider_row_id, p.provider_email, p.provider_user_id
         FROM user_auth_providers p
         JOIN users u ON u.id = p.user_id
         WHERE p.provider = $1 AND p.provider_user_id = $2`,
        [provider, providerUserId]
      );
      return result.rows[0] || null;
    },

    async linkAuthProvider(
      { userId, provider, providerUserId, providerEmail, providerEmailVerified = true, profileData = {} },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO user_auth_providers (
           user_id, provider, provider_user_id, provider_email, provider_email_verified, profile_data
         )
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (user_id, provider) DO UPDATE
           SET provider_email = EXCLUDED.provider_email,
               provider_email_verified = EXCLUDED.provider_email_verified,
               profile_data = EXCLUDED.profile_data
         RETURNING id, user_id, provider, provider_user_id, provider_email, provider_email_verified, created_at`,
        [
          userId,
          provider,
          providerUserId,
          providerEmail || null,
          Boolean(providerEmailVerified),
          JSON.stringify(profileData || {}),
        ]
      );
      return result.rows[0];
    },

    async unlinkAuthProvider(userId, provider, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `DELETE FROM user_auth_providers
         WHERE user_id = $1 AND provider = $2
         RETURNING id`,
        [userId, provider]
      );
      return result.rows[0] || null;
    },

    async createEmailVerificationToken(
      { userId, purpose = 'VERIFY_EMAIL', targetEmail, tokenHash, codeHash = null, expiresAt },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO email_verification_tokens (
           user_id, purpose, target_email, token_hash, code_hash, expires_at
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, purpose, target_email, expires_at, created_at`,
        [userId, purpose, targetEmail, tokenHash, codeHash, expiresAt]
      );
      return result.rows[0];
    },

    async invalidateUnusedEmailTokens(userId, purpose, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE email_verification_tokens
         SET used_at = NOW()
         WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
        [userId, purpose]
      );
    },

    async findValidEmailVerificationByTokenHash(tokenHash, purpose = null, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, user_id, purpose, target_email, expires_at, used_at
         FROM email_verification_tokens
         WHERE token_hash = $1
           AND ($2::text IS NULL OR purpose = $2)
           AND used_at IS NULL
           AND expires_at > NOW()`,
        [tokenHash, purpose]
      );
      return result.rows[0] || null;
    },

    async findValidEmailVerificationByCode({ userId = null, email = null, codeHash, purpose }, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, user_id, purpose, target_email, expires_at, used_at
         FROM email_verification_tokens
         WHERE code_hash = $1
           AND purpose = $2
           AND ($3::uuid IS NULL OR user_id = $3)
           AND ($4::text IS NULL OR LOWER(target_email) = LOWER($4))
           AND used_at IS NULL
           AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1`,
        [codeHash, purpose, userId, email]
      );
      return result.rows[0] || null;
    },

    async markEmailVerificationUsed(tokenId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE email_verification_tokens
         SET used_at = NOW()
         WHERE id = $1`,
        [tokenId]
      );
    },

    async findPendingEmailChangeByUserId(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT target_email, expires_at
         FROM email_verification_tokens
         WHERE user_id = $1
           AND purpose = 'CHANGE_EMAIL'
           AND used_at IS NULL
           AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId]
      );
      return result.rows[0] || null;
    },

    async createRefreshToken(
      { userId, tokenFamilyId, tokenHash, clientType, rememberMe = true, expiresAt },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO refresh_tokens (user_id, token_family_id, token_hash, client_type, remember_me, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, token_family_id, client_type, remember_me, expires_at, created_at`,
        [userId, tokenFamilyId, tokenHash, clientType, Boolean(rememberMe), expiresAt]
      );
      return result.rows[0];
    },

    async findRefreshTokenByHash(tokenHash, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, user_id, token_family_id, token_hash, client_type, remember_me, expires_at, revoked_at, replaced_by_token_id
         FROM refresh_tokens
         WHERE token_hash = $1`,
        [tokenHash]
      );
      return result.rows[0] || null;
    },

    async markRefreshTokenRotated(tokenId, replacedByTokenId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE refresh_tokens
         SET revoked_at = NOW(), replaced_by_token_id = $2
         WHERE id = $1`,
        [tokenId, replacedByTokenId]
      );
    },

    async revokeRefreshTokenByHash(tokenHash) {
      const activePool = ensurePool(dbPool);
      await activePool.query(
        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE token_hash = $1`,
        [tokenHash]
      );
    },

    async revokeTokenFamily(tokenFamilyId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE token_family_id = $1 AND revoked_at IS NULL`,
        [tokenFamilyId]
      );
    },

    async revokeAllUserRefreshTokens(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId]
      );
    },

    async createPasswordResetToken({ userId, tokenHash, expiresAt }, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)
         RETURNING id, user_id, expires_at, created_at`,
        [userId, tokenHash, expiresAt]
      );
      return result.rows[0];
    },

    async invalidateUnusedPasswordResetTokens(userId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE password_reset_tokens
         SET used_at = NOW()
         WHERE user_id = $1 AND used_at IS NULL`,
        [userId]
      );
    },

    async findValidPasswordResetToken(tokenHash, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, user_id, expires_at, used_at
         FROM password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
        [tokenHash]
      );
      return result.rows[0] || null;
    },

    async markPasswordResetTokenUsed(tokenId, client = null) {
      const runner = client || ensurePool(dbPool);
      await runner.query(
        `UPDATE password_reset_tokens
         SET used_at = NOW()
         WHERE id = $1`,
        [tokenId]
      );
    },

    async exportUserArchive(userId) {
      const activePool = ensurePool(dbPool);
      const [
        accounts,
        strategies,
        trades,
        journals,
        backtestSessions,
        backtestTrades,
        achievements,
        propPayouts,
        propExpenses,
        cashflows,
      ] = await Promise.all([
        activePool.query('SELECT * FROM trading_accounts WHERE user_id = $1 ORDER BY created_at ASC', [userId]),
        activePool.query('SELECT * FROM strategies WHERE user_id = $1 ORDER BY created_at ASC', [userId]),
        activePool.query('SELECT * FROM trades WHERE user_id = $1 ORDER BY trade_date DESC, created_at DESC', [userId]),
        activePool.query('SELECT * FROM daily_journals WHERE user_id = $1 ORDER BY journal_date DESC', [userId]),
        activePool.query('SELECT * FROM backtest_sessions WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
        activePool.query('SELECT * FROM backtest_trades WHERE user_id = $1 ORDER BY trade_date DESC, created_at DESC', [userId]),
        activePool.query('SELECT * FROM achievements WHERE user_id = $1 ORDER BY achieved_at DESC', [userId]),
        activePool.query('SELECT * FROM prop_payouts WHERE user_id = $1 ORDER BY payout_date DESC', [userId]),
        activePool.query('SELECT * FROM prop_expenses WHERE user_id = $1 ORDER BY expense_date DESC', [userId]),
        activePool.query('SELECT * FROM account_cashflows WHERE user_id = $1 ORDER BY flow_date DESC', [userId]),
      ]);

      return {
        accounts: accounts.rows,
        strategies: strategies.rows,
        trades: trades.rows,
        journals: journals.rows,
        backtestSessions: backtestSessions.rows,
        backtestTrades: backtestTrades.rows,
        achievements: achievements.rows,
        propPayouts: propPayouts.rows,
        propExpenses: propExpenses.rows,
        cashflows: cashflows.rows,
      };
    },
  };
}
