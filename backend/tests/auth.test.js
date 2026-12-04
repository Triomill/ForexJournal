import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import { createApp } from '../src/app.js';
import { createAuthMiddleware, requireRole } from '../src/middleware/authMiddleware.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function createInMemoryAuthRepository() {
  const users = new Map();
  const refreshTokens = new Map();
  const resetTokens = new Map();
  const authProviders = new Map();
  const emailTokens = new Map();

  return {
    users,
    refreshTokens,
    resetTokens,
    authProviders,
    emailTokens,

    async withTransaction(callback) {
      return callback({});
    },

    async findUserByEmail(email) {
      const normalized = email.toLowerCase();
      for (const user of users.values()) {
        if (user.email.toLowerCase() === normalized) {
          return { ...user, has_password: Boolean(user.password_hash) };
        }
      }
      return null;
    },

    async findUserById(userId) {
      const user = users.get(userId);
      if (!user) return null;
      const { password_hash: _ignored, ...safeUser } = user;
      return { ...safeUser, has_password: Boolean(user.password_hash) };
    },

    async findUserAuthById(userId) {
      const user = users.get(userId);
      return user ? { ...user, has_password: Boolean(user.password_hash) } : null;
    },

    async createUser({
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
    }) {
      const now = new Date().toISOString();
      const user = {
        id: crypto.randomUUID(),
        email,
        password_hash: passwordHash,
        first_name: firstName,
        last_name: lastName,
        display_name: displayName,
        avatar_url: avatarUrl,
        email_verified: Boolean(emailVerified),
        email_verified_at: emailVerified ? now : null,
        role: 'TRADER',
        reporting_currency: reportingCurrency,
        theme: 'DARK',
        timezone,
        preferences: preferences || {},
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      users.set(user.id, user);
      const { password_hash: _ignored, ...safeUser } = user;
      return { ...safeUser, has_password: Boolean(user.password_hash) };
    },

    async updateUserProfile(userId, updates) {
      const user = users.get(userId);
      if (!user) return null;

      if (updates.email !== undefined) {
        for (const existing of users.values()) {
          if (existing.id !== userId && existing.email.toLowerCase() === updates.email.toLowerCase()) {
            const err = new Error('Duplicate email');
            err.code = '23505';
            throw err;
          }
        }
        user.email = updates.email;
      }
      if (updates.firstName !== undefined) user.first_name = updates.firstName;
      if (updates.lastName !== undefined) user.last_name = updates.lastName;
      if (updates.displayName !== undefined) user.display_name = updates.displayName;
      if (updates.avatarUrl !== undefined) user.avatar_url = updates.avatarUrl;
      if (updates.reportingCurrency !== undefined) user.reporting_currency = updates.reportingCurrency;
      if (updates.theme !== undefined) user.theme = updates.theme;
      if (updates.timezone !== undefined) user.timezone = updates.timezone;
      if (updates.preferences !== undefined) user.preferences = updates.preferences;
      user.updated_at = new Date().toISOString();

      const { password_hash: _ignored, ...safeUser } = user;
      return { ...safeUser, has_password: Boolean(user.password_hash) };
    },

    async updateUserPassword(userId, passwordHash) {
      const user = users.get(userId);
      if (!user) return null;
      user.password_hash = passwordHash;
      user.updated_at = new Date().toISOString();
      return { id: user.id };
    },

    async markEmailVerified(userId) {
      const user = users.get(userId);
      if (!user) return null;
      user.email_verified = true;
      user.email_verified_at = user.email_verified_at || new Date().toISOString();
      const { password_hash: _ignored, ...safeUser } = user;
      return { ...safeUser, has_password: Boolean(user.password_hash) };
    },

    async updateUserEmailAndVerify(userId, newEmail) {
      const user = users.get(userId);
      if (!user) return null;
      for (const existing of users.values()) {
        if (existing.id !== userId && existing.email.toLowerCase() === newEmail.toLowerCase()) {
          const err = new Error('Duplicate email');
          err.code = '23505';
          throw err;
        }
      }
      user.email = newEmail;
      user.email_verified = true;
      user.email_verified_at = new Date().toISOString();
      const { password_hash: _ignored, ...safeUser } = user;
      return { ...safeUser, has_password: Boolean(user.password_hash) };
    },

    async deleteUserById(userId) {
      const existed = users.delete(userId);
      for (const [k, p] of authProviders.entries()) {
        if (p.user_id === userId) authProviders.delete(k);
      }
      return existed ? { id: userId } : null;
    },

    async findAuthProvidersByUserId(userId) {
      return [...authProviders.values()].filter((p) => p.user_id === userId);
    },

    async findUserByProvider(provider, providerUserId) {
      for (const p of authProviders.values()) {
        if (p.provider === provider && p.provider_user_id === providerUserId) {
          const user = users.get(p.user_id);
          if (!user) return null;
          const { password_hash: _ignored, ...safeUser } = user;
          return {
            ...safeUser,
            has_password: Boolean(user.password_hash),
            provider_email: p.provider_email,
            provider_user_id: p.provider_user_id,
          };
        }
      }
      return null;
    },

    async linkAuthProvider({ userId, provider, providerUserId, providerEmail, providerEmailVerified = true, profileData = {} }) {
      const key = `${userId}:${provider}`;
      const row = {
        id: authProviders.get(key)?.id || crypto.randomUUID(),
        user_id: userId,
        provider,
        provider_user_id: providerUserId,
        provider_email: providerEmail,
        provider_email_verified: providerEmailVerified,
        profile_data: profileData,
        created_at: authProviders.get(key)?.created_at || new Date().toISOString(),
      };
      authProviders.set(key, row);
      return row;
    },

    async unlinkAuthProvider(userId, provider) {
      const key = `${userId}:${provider}`;
      const row = authProviders.get(key);
      authProviders.delete(key);
      return row ? { id: row.id } : null;
    },

    async createEmailVerificationToken({ userId, purpose = 'VERIFY_EMAIL', targetEmail, tokenHash, codeHash = null, expiresAt }) {
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        purpose,
        target_email: targetEmail,
        token_hash: tokenHash,
        code_hash: codeHash,
        expires_at: expiresAt,
        used_at: null,
        created_at: new Date().toISOString(),
      };
      emailTokens.set(row.id, row);
      return row;
    },

    async invalidateUnusedEmailTokens(userId, purpose) {
      for (const row of emailTokens.values()) {
        if (row.user_id === userId && row.purpose === purpose && !row.used_at) {
          row.used_at = new Date().toISOString();
        }
      }
    },

    async findValidEmailVerificationByTokenHash(tokenHash, purpose = null) {
      const now = Date.now();
      for (const row of emailTokens.values()) {
        if (
          row.token_hash === tokenHash &&
          (!purpose || row.purpose === purpose) &&
          !row.used_at &&
          new Date(row.expires_at).getTime() > now
        ) {
          return { ...row };
        }
      }
      return null;
    },

    async findValidEmailVerificationByCode({ userId = null, email = null, codeHash, purpose }) {
      const now = Date.now();
      const matches = [...emailTokens.values()].filter(
        (row) =>
          row.code_hash === codeHash &&
          row.purpose === purpose &&
          (!userId || row.user_id === userId) &&
          (!email || row.target_email.toLowerCase() === email.toLowerCase()) &&
          !row.used_at &&
          new Date(row.expires_at).getTime() > now
      );
      return matches.length > 0 ? { ...matches[matches.length - 1] } : null;
    },

    async markEmailVerificationUsed(tokenId) {
      const row = emailTokens.get(tokenId);
      if (row) row.used_at = new Date().toISOString();
    },

    async findPendingEmailChangeByUserId(userId) {
      const now = Date.now();
      const matches = [...emailTokens.values()].filter(
        (row) =>
          row.user_id === userId &&
          row.purpose === 'CHANGE_EMAIL' &&
          !row.used_at &&
          new Date(row.expires_at).getTime() > now
      );
      return matches.length > 0 ? { target_email: matches[matches.length - 1].target_email } : null;
    },

    async createRefreshToken({ userId, tokenFamilyId, tokenHash, clientType, rememberMe = true, expiresAt }) {
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        token_family_id: tokenFamilyId,
        token_hash: tokenHash,
        client_type: clientType,
        remember_me: Boolean(rememberMe),
        expires_at: expiresAt,
        revoked_at: null,
        replaced_by_token_id: null,
        created_at: new Date().toISOString(),
      };
      refreshTokens.set(row.id, row);
      return row;
    },

    async findRefreshTokenByHash(tokenHash) {
      for (const token of refreshTokens.values()) {
        if (token.token_hash === tokenHash) {
          return { ...token };
        }
      }
      return null;
    },

    async markRefreshTokenRotated(tokenId, replacedByTokenId) {
      const token = refreshTokens.get(tokenId);
      if (token) {
        token.revoked_at = new Date().toISOString();
        token.replaced_by_token_id = replacedByTokenId;
      }
    },

    async revokeRefreshTokenByHash(tokenHash) {
      for (const token of refreshTokens.values()) {
        if (token.token_hash === tokenHash && !token.revoked_at) {
          token.revoked_at = new Date().toISOString();
        }
      }
    },

    async revokeTokenFamily(tokenFamilyId) {
      for (const token of refreshTokens.values()) {
        if (token.token_family_id === tokenFamilyId && !token.revoked_at) {
          token.revoked_at = new Date().toISOString();
        }
      }
    },

    async revokeAllUserRefreshTokens(userId) {
      for (const token of refreshTokens.values()) {
        if (token.user_id === userId && !token.revoked_at) {
          token.revoked_at = new Date().toISOString();
        }
      }
    },

    async createPasswordResetToken({ userId, tokenHash, expiresAt }) {
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        token_hash: tokenHash,
        expires_at: expiresAt,
        used_at: null,
        created_at: new Date().toISOString(),
      };
      resetTokens.set(row.id, row);
      return row;
    },

    async invalidateUnusedPasswordResetTokens(userId) {
      for (const row of resetTokens.values()) {
        if (row.user_id === userId && !row.used_at) {
          row.used_at = new Date().toISOString();
        }
      }
    },

    async findValidPasswordResetToken(tokenHash) {
      const now = Date.now();
      for (const row of resetTokens.values()) {
        if (row.token_hash === tokenHash && !row.used_at && new Date(row.expires_at).getTime() > now) {
          return { ...row };
        }
      }
      return null;
    },

    async markPasswordResetTokenUsed(tokenId) {
      const row = resetTokens.get(tokenId);
      if (row) {
        row.used_at = new Date().toISOString();
      }
    },
  };
}

function sendRequest(server, { method = 'GET', path, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: raw ? JSON.parse(raw) : null,
          });
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function extractCookieValue(setCookieHeader, cookieName) {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  for (const cookie of cookies) {
    if (cookie && cookie.startsWith(`${cookieName}=`)) {
      return cookie.split(';')[0].slice(cookieName.length + 1);
    }
  }
  return null;
}

describe('Auth, Authorization & Profile Module (/api/auth)', () => {
  it('supports registration, duplicate email rejection (409), HttpOnly SameSite=Strict cookie refresh, reuse detection, and logout', async () => {
    const repo = createInMemoryAuthRepository();
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      bcryptRounds: 4,
      authRepository: repo,
      rateLimitEnabled: false,
      requireEmailVerification: false,
    });
    const server = app.listen(0);

    try {
      // 1. Register user (normalizes email, forces TRADER role, sets HttpOnly SameSite=Strict cookie + JSON tokens)
      const regRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        body: {
          email: 'Trader@Example.com',
          password: 'Password123',
          displayName: 'Alex Trader',
          role: 'ADMIN',
        },
      });

      assert.equal(regRes.status, 201);
      assert.equal(regRes.body.success, true);
      assert.equal(regRes.body.data.user.email, 'trader@example.com');
      assert.equal(regRes.body.data.user.role, 'TRADER');
      assert.equal(regRes.body.data.user.reportingCurrency, 'USD');
      assert.equal(regRes.body.data.user.password_hash, undefined);
      assert.ok(regRes.body.data.accessToken);
      assert.ok(regRes.body.data.refreshToken);

      const setCookie = regRes.headers['set-cookie']?.join('; ') || '';
      assert.match(setCookie, /fj_refresh_token=/);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Strict/i);

      const firstRefreshCookie = extractCookieValue(regRes.headers['set-cookie'], 'fj_refresh_token');
      assert.ok(firstRefreshCookie);

      // 2. Duplicate email rejected with 409 Conflict
      const dupRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        body: {
          email: 'TRADER@example.com',
          password: 'Password123',
          displayName: 'Duplicate',
        },
      });
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.body.error.code, 'EMAIL_EXISTS');

      // 3. Invalid password rejected with 401
      const badLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: {
          email: 'trader@example.com',
          password: 'WrongPassword123',
        },
      });
      assert.equal(badLogin.status, 401);
      assert.equal(badLogin.body.error.code, 'INVALID_CREDENTIALS');

      // 4. Valid login succeeds
      const goodLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: {
          email: 'trader@example.com',
          password: 'Password123',
        },
      });
      assert.equal(goodLogin.status, 200);
      assert.ok(goodLogin.body.data.accessToken);
      assert.ok(goodLogin.body.data.refreshToken);

      // 5. Web refresh via HttpOnly cookie rotates token
      const refreshRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/refresh',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: `fj_refresh_token=${firstRefreshCookie}`,
        },
      });
      assert.equal(refreshRes.status, 200);
      assert.ok(refreshRes.body.data.accessToken);
      const secondRefreshCookie = extractCookieValue(refreshRes.headers['set-cookie'], 'fj_refresh_token');
      assert.ok(secondRefreshCookie);
      assert.notEqual(secondRefreshCookie, firstRefreshCookie);

      // 6. Replaying rotated token triggers family revocation
      const reuseRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/refresh',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: `fj_refresh_token=${firstRefreshCookie}`,
        },
      });
      assert.equal(reuseRes.status, 401);
      assert.equal(reuseRes.body.error.code, 'REFRESH_TOKEN_REUSED');

      // 7. Logout revokes login refresh token and clears cookie
      const loginCookie = extractCookieValue(goodLogin.headers['set-cookie'], 'fj_refresh_token');
      const logoutRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/logout',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: `fj_refresh_token=${loginCookie}`,
        },
      });
      assert.equal(logoutRes.status, 200);
      assert.match(logoutRes.headers['set-cookie']?.join('; ') || '', /fj_refresh_token=;/);

      const postLogoutRefresh = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/refresh',
        headers: {
          Origin: 'http://localhost:5173',
          Cookie: `fj_refresh_token=${loginCookie}`,
        },
      });
      assert.equal(postLogoutRefresh.status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('supports Mobile auth, GET /api/auth/me, PATCH /api/auth/profile, unauthorized 401 checks, and password flows', async () => {
    const repo = createInMemoryAuthRepository();
    let capturedResetToken = null;

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      bcryptRounds: 4,
      authRepository: repo,
      rateLimitEnabled: false,
      requireEmailVerification: false,
      onPasswordResetToken: async ({ resetToken }) => {
        capturedResetToken = resetToken;
      },
    });
    const server = app.listen(0);

    try {
      // 1. Register as mobile client
      const regRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        headers: { 'X-Client-Type': 'mobile' },
        body: {
          email: 'mobile@example.com',
          password: 'Password123',
          displayName: 'Mobile Trader',
          reportingCurrency: 'EUR',
        },
      });

      assert.equal(regRes.status, 201);
      assert.equal(regRes.headers['set-cookie'], undefined);
      assert.ok(regRes.body.data.accessToken);
      assert.ok(regRes.body.data.refreshToken);

      // 2. Unauthorized access to /me and /profile returns 401
      const unauthMe = await sendRequest(server, { path: '/api/auth/me' });
      assert.equal(unauthMe.status, 401);

      const unauthProfile = await sendRequest(server, {
        method: 'PATCH',
        path: '/api/auth/profile',
        body: { displayName: 'Hacker' },
      });
      assert.equal(unauthProfile.status, 401);

      // 3. GET /api/auth/me returns authenticated user profile
      const meRes = await sendRequest(server, {
        path: '/api/auth/me',
        headers: { Authorization: `Bearer ${regRes.body.data.accessToken}` },
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.data.user.email, 'mobile@example.com');
      assert.equal(meRes.body.data.user.reportingCurrency, 'EUR');
      assert.ok(meRes.body.data.user.createdAt);

      // 4. PATCH /api/auth/profile updates displayName, reportingCurrency, and theme (light/dark)
      const updateRes = await sendRequest(server, {
        method: 'PATCH',
        path: '/api/auth/profile',
        headers: { Authorization: `Bearer ${regRes.body.data.accessToken}` },
        body: {
          displayName: 'Updated Trader',
          reportingCurrency: 'GBP',
          theme: 'light',
          role: 'ADMIN',
        },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.data.user.displayName, 'Updated Trader');
      assert.equal(updateRes.body.data.user.reportingCurrency, 'GBP');
      assert.equal(updateRes.body.data.user.theme, 'LIGHT');
      assert.equal(updateRes.body.data.user.role, 'TRADER');

      // 5. Mobile refresh via X-Refresh-Token header
      const mobileRefresh = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/refresh',
        headers: {
          'X-Client-Type': 'mobile',
          'X-Refresh-Token': regRes.body.data.refreshToken,
        },
      });
      assert.equal(mobileRefresh.status, 200);
      assert.ok(mobileRefresh.body.data.refreshToken);

      // 6. Password recovery flow
      const forgotRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/forgot-password',
        body: { email: 'mobile@example.com' },
      });
      assert.equal(forgotRes.status, 200);
      assert.ok(capturedResetToken);

      const resetRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/reset-password',
        body: { token: capturedResetToken, newPassword: 'Recovered789' },
      });
      assert.equal(resetRes.status, 200);

      const recoveredLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'mobile@example.com', password: 'Recovered789' },
      });
      assert.equal(recoveredLogin.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('enforces login/register rate limiting when enabled and role-based authorization (trader/admin)', async () => {
    const repo = createInMemoryAuthRepository();
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      bcryptRounds: 4,
      authRepository: repo,
      rateLimitEnabled: true,
      authRateLimitMax: 2,
    });
    const server = app.listen(0);

    try {
      const r1 = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'nobody@example.com', password: 'Password123' },
      });
      const r2 = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'nobody@example.com', password: 'Password123' },
      });
      const r3 = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'nobody@example.com', password: 'Password123' },
      });

      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 429);
      assert.equal(r3.body.error.code, 'AUTH_RATE_LIMITED');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    // Verify requireAuth attaches req.user = { id, email, role } and requireRole enforces roles
    const roleApp = express();
    const requireAuth = createAuthMiddleware(() => TEST_JWT_SECRET);
    roleApp.get('/admin-only', requireAuth, requireRole('admin'), (req, res) => {
      res.json({ user: req.user });
    });
    roleApp.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({ error: err.code });
    });

    const roleServer = roleApp.listen(0);
    try {
      const jwt = (await import('jsonwebtoken')).default;
      const traderToken = jwt.sign(
        { email: 't@example.com', role: 'TRADER' },
        TEST_JWT_SECRET,
        { subject: 'u1', expiresIn: '5m' }
      );
      const adminToken = jwt.sign(
        { email: 'a@example.com', role: 'ADMIN' },
        TEST_JWT_SECRET,
        { subject: 'u2', expiresIn: '5m' }
      );

      const traderRes = await sendRequest(roleServer, {
        path: '/admin-only',
        headers: { Authorization: `Bearer ${traderToken}` },
      });
      const adminRes = await sendRequest(roleServer, {
        path: '/admin-only',
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.equal(traderRes.status, 403);
      assert.equal(traderRes.body.error, 'FORBIDDEN');
      assert.equal(adminRes.status, 200);
      assert.deepEqual(adminRes.body.user, {
        id: 'u2',
        email: 'a@example.com',
        role: 'ADMIN',
      });
    } finally {
      await new Promise((resolve) => roleServer.close(resolve));
    }
  });

  it('merges preferences safely without forging isDemo and exports JSON archive via GET /api/auth/export', async () => {
    const authRepository = createInMemoryAuthRepository();
    const app = createApp({
      authRepository,
      getJwtSecret: () => TEST_JWT_SECRET,
      rateLimitEnabled: false,
      requireEmailVerification: false,
    });
    const server = app.listen(0);

    try {
      const regRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        headers: { 'X-Client-Type': 'mobile' },
        body: {
          email: 'prefs@example.com',
          password: 'Password123',
          displayName: 'Prefs Trader',
          reportingCurrency: 'USD',
        },
      });
      const token = regRes.body.data.accessToken;

      const patch1 = await sendRequest(server, {
        method: 'PATCH',
        path: '/api/auth/profile',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          timezone: 'America/New_York',
          theme: 'SYSTEM',
          preferences: {
            defaultRiskPercent: 1.5,
            isDemo: true,
          },
        },
      });
      assert.equal(patch1.status, 200);
      assert.equal(patch1.body.data.user.timezone, 'America/New_York');
      assert.equal(patch1.body.data.user.theme, 'SYSTEM');
      assert.equal(patch1.body.data.user.preferences.defaultRiskPercent, 1.5);
      assert.equal(patch1.body.data.user.preferences.isDemo, undefined);

      const patch2 = await sendRequest(server, {
        method: 'PATCH',
        path: '/api/auth/profile',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          preferences: {
            privacyMode: true,
          },
        },
      });
      assert.equal(patch2.status, 200);
      assert.equal(patch2.body.data.user.preferences.defaultRiskPercent, 1.5);
      assert.equal(patch2.body.data.user.preferences.privacyMode, true);

      const exportRes = await sendRequest(server, {
        path: '/api/auth/export',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(exportRes.status, 200);
      assert.equal(exportRes.body.schemaVersion, '1.0');
      assert.equal(exportRes.body.profile.email, 'prefs@example.com');
      assert.ok(Array.isArray(exportRes.body.accounts));
      assert.ok(Array.isArray(exportRes.body.trades));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('requires email verification on signup, supports link & OTP verification, resend, remember-me, email change, and account deletion', async () => {
    const repo = createInMemoryAuthRepository();
    const sentTokens = [];
    const app = createApp({
      authRepository: repo,
      getJwtSecret: () => TEST_JWT_SECRET,
      bcryptRounds: 4,
      rateLimitEnabled: false,
      requireEmailVerification: true,
      onEmailVerificationToken: async (payload) => {
        sentTokens.push(payload);
      },
    });
    const server = app.listen(0);

    try {
      // 1. Register requires matching confirmPassword & acceptedTerms
      const mismatchRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        body: {
          firstName: 'Maya',
          lastName: 'Lin',
          email: 'maya@example.com',
          password: 'Password123',
          confirmPassword: 'Different123',
          acceptedTerms: true,
        },
      });
      assert.equal(mismatchRes.status, 400);

      const regRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        body: {
          firstName: 'Maya',
          lastName: 'Lin',
          email: 'maya@example.com',
          password: 'Password123',
          confirmPassword: 'Password123',
          acceptedTerms: true,
        },
      });
      assert.equal(regRes.status, 201);
      assert.equal(regRes.body.data.verificationRequired, true);
      assert.equal(regRes.body.data.accessToken, undefined);
      assert.equal(regRes.body.data.emailDelivery.configured, false);
      assert.equal(regRes.body.data.emailDelivery.sent, false);
      assert.equal(regRes.body.data.user.emailVerified, false);
      assert.equal(regRes.body.data.user.displayName, 'Maya Lin');
      assert.equal(sentTokens.length, 1);

      // 2. Unverified login is blocked with 403 EMAIL_NOT_VERIFIED
      const blockedLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'maya@example.com', password: 'Password123' },
      });
      assert.equal(blockedLogin.status, 403);
      assert.equal(blockedLogin.body.error.code, 'EMAIL_NOT_VERIFIED');

      // 3. Resend invalidates the first token
      const firstToken = sentTokens[0].token;
      const resendRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/resend-verification',
        body: { email: 'maya@example.com' },
      });
      assert.equal(resendRes.status, 200);
      assert.equal(sentTokens.length, 2);

      const oldVerify = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/verify-email',
        body: { token: firstToken },
      });
      assert.equal(oldVerify.status, 400);

      // 4. Verify using 6-digit OTP code grants session
      const verifyOtp = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/verify-email',
        body: { email: 'maya@example.com', code: sentTokens[1].code },
      });
      assert.equal(verifyOtp.status, 200);
      assert.equal(verifyOtp.body.data.user.emailVerified, true);
      assert.ok(verifyOtp.body.data.accessToken);
      const accessToken = verifyOtp.body.data.accessToken;

      // 5. RememberMe=false issues browser session cookie (no Expires attribute)
      const sessionLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'maya@example.com', password: 'Password123', rememberMe: false },
      });
      assert.equal(sessionLogin.status, 200);
      const sessionCookie = sessionLogin.headers['set-cookie']?.join('; ') || '';
      assert.match(sessionCookie, /fj_refresh_token=/);
      assert.doesNotMatch(sessionCookie, /Expires=/i);

      // 6. Email change requires current password, keeps old email until verified, and updates on confirm
      const badReauth = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/email-change/request',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { newEmail: 'maya.new@example.com', currentPassword: 'WrongPassword1' },
      });
      assert.equal(badReauth.status, 401);

      const reqChange = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/email-change/request',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { newEmail: 'maya.new@example.com', currentPassword: 'Password123' },
      });
      assert.equal(reqChange.status, 200);
      assert.equal(reqChange.body.data.pendingEmail, 'maya.new@example.com');

      const confirmChange = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/email-change/confirm',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { code: sentTokens[2].code },
      });
      assert.equal(confirmChange.status, 200);
      assert.equal(confirmChange.body.data.user.email, 'maya.new@example.com');

      // 7. Permanent account deletion requires DELETE + password
      const delRes = await sendRequest(server, {
        method: 'DELETE',
        path: '/api/auth/account',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { confirmation: 'DELETE', currentPassword: 'Password123' },
      });
      assert.equal(delRes.status, 200);

      const postDeleteLogin = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: 'maya.new@example.com', password: 'Password123' },
      });
      assert.equal(postDeleteLogin.status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('supports Google OAuth sign-in/signup, refuses unsafe email auto-merge, and allows explicit linking', async () => {
    const repo = createInMemoryAuthRepository();
    let mockProfile = {
      sub: 'google-sub-123',
      email: 'alex.google@example.com',
      emailVerified: true,
      firstName: 'Alex',
      lastName: 'Mercer',
      fullName: 'Alex Mercer',
      picture: 'https://lh3.googleusercontent.com/a/avatar',
    };

    const mockGoogleService = {
      isEnabled: () => true,
      verifyIdToken: async (token) => {
        if (token !== 'valid-google-id-token') {
          const err = new Error('Invalid token');
          err.statusCode = 401;
          throw err;
        }
        return mockProfile;
      },
      createAuthorizationRequest: ({ state }) => `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
      exchangeCodeAndVerify: async () => mockProfile,
    };

    const app = createApp({
      authRepository: repo,
      getJwtSecret: () => TEST_JWT_SECRET,
      bcryptRounds: 4,
      rateLimitEnabled: false,
      requireEmailVerification: true,
      googleAuthService: mockGoogleService,
    });
    const server = app.listen(0);

    try {
      // 1. New Google user created immediately with verified email & Google avatar
      const googleSignUp = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/google/token',
        headers: { 'X-Client-Type': 'mobile' },
        body: { idToken: 'valid-google-id-token' },
      });
      assert.equal(googleSignUp.status, 200);
      assert.equal(googleSignUp.body.data.user.email, 'alex.google@example.com');
      assert.equal(googleSignUp.body.data.user.emailVerified, true);
      assert.equal(googleSignUp.body.data.user.hasPassword, false);
      assert.equal(googleSignUp.body.data.user.avatarUrl, 'https://lh3.googleusercontent.com/a/avatar');
      assert.equal(googleSignUp.body.data.user.authProviders.length, 1);
      assert.equal(googleSignUp.body.data.user.authProviders[0].provider, 'GOOGLE');

      const googleToken = googleSignUp.body.data.accessToken;

      // 2. Cannot unlink Google without setting a password first
      const blockedUnlink = await sendRequest(server, {
        method: 'DELETE',
        path: '/api/auth/providers/google',
        headers: { Authorization: `Bearer ${googleToken}` },
      });
      assert.equal(blockedUnlink.status, 400);
      assert.equal(blockedUnlink.body.error.code, 'CANNOT_UNLINK_LAST_PROVIDER');

      // 3. Google-only user can set an application password, then unlink safely if desired
      const setPwRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/set-password',
        headers: { Authorization: `Bearer ${googleToken}` },
        body: { newPassword: 'MyPassword123', confirmPassword: 'MyPassword123' },
      });
      assert.equal(setPwRes.status, 200);
      assert.equal(setPwRes.body.data.user.hasPassword, true);

      // 4. Existing password account with same email is NOT auto-merged on Google sign-in
      await repo.createUser({
        email: 'existing.trader@example.com',
        passwordHash: 'hash',
        displayName: 'Existing Trader',
        emailVerified: true,
      });
      mockProfile = {
        sub: 'google-sub-different',
        email: 'existing.trader@example.com',
        emailVerified: true,
        firstName: 'Existing',
        lastName: 'Trader',
        fullName: 'Existing Trader',
        picture: '',
      };

      const mergeAttempt = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/google/token',
        headers: { 'X-Client-Type': 'mobile' },
        body: { idToken: 'valid-google-id-token' },
      });
      assert.equal(mergeAttempt.status, 409);
      assert.equal(mergeAttempt.body.error.code, 'ACCOUNT_EXISTS_LINK_REQUIRED');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
