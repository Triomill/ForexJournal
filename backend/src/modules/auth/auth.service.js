import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../../utils/AppError.js';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateOpaqueToken() {
  return crypto.randomBytes(32).toString('hex');
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function formatUserProfile(row, extras = {}) {
  const prefs = row.preferences || {};
  const hasPassword =
    typeof row.has_password === 'boolean'
      ? row.has_password
      : row.password_hash !== undefined
        ? Boolean(row.password_hash)
        : true;

  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name ?? prefs.firstName ?? '',
    lastName: row.last_name ?? prefs.lastName ?? '',
    displayName: row.display_name,
    avatarUrl: row.avatar_url ?? prefs.avatarDataUrl ?? null,
    emailVerified: row.email_verified !== false,
    emailVerifiedAt: row.email_verified_at || null,
    hasPassword,
    pendingEmail: extras.pendingEmail ?? null,
    authProviders: extras.authProviders ?? [],
    role: row.role,
    reportingCurrency: row.reporting_currency,
    theme: row.theme,
    timezone: row.timezone,
    preferences: prefs,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createAuthService({
  repository,
  getJwtSecret,
  accessExpiresIn = '15m',
  refreshExpiresDays = 7,
  rememberMeDays = 30,
  bcryptRounds = 12,
  requireEmailVerification = true,
  emailService = null,
  googleAuthService = null,
  onPasswordResetToken = null,
  onEmailVerificationToken = null,
  demoSeedService = null,
}) {
  function signAccessToken(user) {
    const secret = typeof getJwtSecret === 'function' ? getJwtSecret() : getJwtSecret;
    return jwt.sign(
      { email: user.email, role: user.role },
      secret,
      {
        algorithm: 'HS256',
        subject: user.id,
        expiresIn: accessExpiresIn,
      }
    );
  }

  async function enrichUser(row) {
    if (!row) return null;
    const [providers, pending] = await Promise.all([
      typeof repository.findAuthProvidersByUserId === 'function'
        ? repository.findAuthProvidersByUserId(row.id)
        : [],
      typeof repository.findPendingEmailChangeByUserId === 'function'
        ? repository.findPendingEmailChangeByUserId(row.id)
        : null,
    ]);

    return formatUserProfile(row, {
      authProviders: providers.map((p) => ({
        provider: p.provider,
        providerEmail: p.provider_email,
        connectedAt: p.created_at,
      })),
      pendingEmail: pending?.target_email || null,
    });
  }

  async function issueSessionTokens(user, clientType = 'WEB', { rememberMe = true } = {}) {
    const accessToken = signAccessToken(user);
    const rawRefreshToken = generateOpaqueToken();
    const tokenFamilyId = crypto.randomUUID();
    const ttlDays = rememberMe ? Math.max(refreshExpiresDays, rememberMeDays) : 1;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await repository.createRefreshToken({
      userId: user.id,
      tokenFamilyId,
      tokenHash: hashToken(rawRefreshToken),
      clientType,
      rememberMe,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshExpiresAt: expiresAt,
      rememberMe,
    };
  }

  async function dispatchVerificationEmail({ user, targetEmail, purpose }) {
    const rawToken = generateOpaqueToken();
    const code = generateOtpCode();
    const expiresMinutes = 30;
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    await repository.withTransaction(async (client) => {
      if (typeof repository.invalidateUnusedEmailTokens === 'function') {
        await repository.invalidateUnusedEmailTokens(user.id, purpose, client);
      }
      await repository.createEmailVerificationToken(
        {
          userId: user.id,
          purpose,
          targetEmail,
          tokenHash: hashToken(rawToken),
          codeHash: hashToken(code),
          expiresAt,
        },
        client
      );
    });

    if (typeof onEmailVerificationToken === 'function') {
      await onEmailVerificationToken({
        userId: user.id,
        email: targetEmail,
        purpose,
        token: rawToken,
        code,
        expiresAt,
      });
    }

    let emailDelivery = {
      configured: false,
      sent: false,
      provider: 'NONE',
    };

    if (emailService) {
      emailDelivery =
        purpose === 'CHANGE_EMAIL'
          ? await emailService.sendEmailChangeVerification({
              to: targetEmail,
              displayName: user.display_name || user.displayName,
              token: rawToken,
              code,
              expiresMinutes,
            })
          : await emailService.sendVerificationEmail({
              to: targetEmail,
              displayName: user.display_name || user.displayName,
              token: rawToken,
              code,
              expiresMinutes,
            });
    }

    return { emailDelivery, expiresAt };
  }

  return {
    getProviderConfig() {
      return {
        googleEnabled: Boolean(googleAuthService?.isEnabled?.()),
        emailDelivery: emailService?.getStatus?.() || { configured: false, provider: 'NONE' },
        requireEmailVerification: Boolean(requireEmailVerification),
      };
    },

    async register(input, clientType = 'WEB') {
      const existing = await repository.findUserByEmail(input.email);
      if (existing) {
        throw new AppError('An account with this email already exists.', {
          statusCode: 409,
          code: 'EMAIL_EXISTS',
        });
      }

      const passwordHash = await bcrypt.hash(input.password, bcryptRounds);
      const shouldVerify = Boolean(requireEmailVerification);

      const user = await repository.createUser({
        email: input.email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        displayName: input.displayName,
        emailVerified: !shouldVerify,
        reportingCurrency: input.reportingCurrency,
        timezone: input.timezone,
        preferences: {
          ...(input.firstName ? { firstName: input.firstName } : {}),
          ...(input.lastName ? { lastName: input.lastName } : {}),
        },
      });

      if (shouldVerify) {
        const { emailDelivery } = await dispatchVerificationEmail({
          user,
          targetEmail: user.email,
          purpose: 'VERIFY_EMAIL',
        });

        return {
          user: await enrichUser(user),
          verificationRequired: true,
          emailDelivery,
          accessToken: null,
          refreshToken: null,
        };
      }

      const tokens = await issueSessionTokens(user, clientType, { rememberMe: true });
      return {
        user: await enrichUser(user),
        verificationRequired: false,
        ...tokens,
      };
    },

    async verifyRegistrationEmail({ token, email, code }, clientType = 'WEB') {
      let record = null;
      if (token) {
        record = await repository.findValidEmailVerificationByTokenHash(
          hashToken(token),
          'VERIFY_EMAIL'
        );
      } else if (email && code) {
        record = await repository.findValidEmailVerificationByCode({
          email,
          codeHash: hashToken(code),
          purpose: 'VERIFY_EMAIL',
        });
      }

      if (!record) {
        throw new AppError('Verification link or code is invalid or has expired.', {
          statusCode: 400,
          code: 'INVALID_VERIFICATION_TOKEN',
        });
      }

      const verifiedUser = await repository.withTransaction(async (client) => {
        const updated = await repository.markEmailVerified(record.user_id, client);
        await repository.markEmailVerificationUsed(record.id, client);
        if (typeof repository.invalidateUnusedEmailTokens === 'function') {
          await repository.invalidateUnusedEmailTokens(record.user_id, 'VERIFY_EMAIL', client);
        }
        return updated;
      });

      if (!verifiedUser || !verifiedUser.is_active) {
        throw new AppError('Account no longer exists or is inactive.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }

      const tokens = await issueSessionTokens(verifiedUser, clientType, { rememberMe: true });
      return {
        user: await enrichUser(verifiedUser),
        ...tokens,
      };
    },

    async resendVerification(email) {
      const user = await repository.findUserByEmail(email);
      if (!user || !user.is_active) {
        return {
          requested: true,
          alreadyVerified: false,
          emailDelivery: emailService?.getStatus?.() || { configured: false, provider: 'NONE', sent: false },
        };
      }

      if (user.email_verified) {
        return {
          requested: true,
          alreadyVerified: true,
          emailDelivery: { configured: true, sent: false, provider: emailService?.getProvider?.() || 'NONE' },
        };
      }

      const { emailDelivery } = await dispatchVerificationEmail({
        user,
        targetEmail: user.email,
        purpose: 'VERIFY_EMAIL',
      });

      return {
        requested: true,
        alreadyVerified: false,
        emailDelivery,
      };
    },

    async login(input, clientType = 'WEB') {
      const user = await repository.findUserByEmail(input.email);
      if (!user || !user.is_active) {
        throw new AppError('Invalid email or password.', {
          statusCode: 401,
          code: 'INVALID_CREDENTIALS',
        });
      }

      if (!user.password_hash) {
        throw new AppError(
          'This account uses Google Sign-In. Click Continue with Google to sign in, or use Forgot Password to add a password.',
          {
            statusCode: 401,
            code: 'PASSWORD_NOT_SET',
          }
        );
      }

      const passwordMatches = await bcrypt.compare(input.password, user.password_hash);
      if (!passwordMatches) {
        throw new AppError('Invalid email or password.', {
          statusCode: 401,
          code: 'INVALID_CREDENTIALS',
        });
      }

      if (requireEmailVerification && user.email_verified === false) {
        throw new AppError(
          'Please verify your email address before signing in.',
          {
            statusCode: 403,
            code: 'EMAIL_NOT_VERIFIED',
            details: { email: user.email },
          }
        );
      }

      const rememberMe = input.rememberMe !== false;
      const tokens = await issueSessionTokens(user, clientType, { rememberMe });
      return {
        user: await enrichUser(user),
        ...tokens,
      };
    },

    async authenticateWithGoogleProfile(
      googleProfile,
      { clientType = 'WEB', rememberMe = true, linkToUserId = null } = {}
    ) {
      if (!googleProfile?.sub || !googleProfile?.email || !googleProfile.emailVerified) {
        throw new AppError('Verified Google identity and email are required.', {
          statusCode: 400,
          code: 'GOOGLE_PROFILE_INCOMPLETE',
        });
      }

      const existingLinked = await repository.findUserByProvider('GOOGLE', googleProfile.sub);

      if (linkToUserId) {
        if (existingLinked && existingLinked.id !== linkToUserId) {
          throw new AppError(
            'This Google account is already connected to another Forex Journal account.',
            {
              statusCode: 409,
              code: 'GOOGLE_ALREADY_LINKED',
            }
          );
        }

        const currentUser = await repository.findUserAuthById(linkToUserId);
        if (!currentUser || !currentUser.is_active) {
          throw new AppError('Authenticated user not found.', {
            statusCode: 404,
            code: 'USER_NOT_FOUND',
          });
        }

        await repository.linkAuthProvider({
          userId: currentUser.id,
          provider: 'GOOGLE',
          providerUserId: googleProfile.sub,
          providerEmail: googleProfile.email,
          providerEmailVerified: true,
          profileData: {
            name: googleProfile.fullName,
            picture: googleProfile.picture,
          },
        });

        const tokens = await issueSessionTokens(currentUser, clientType, { rememberMe });
        return {
          user: await enrichUser(currentUser),
          linked: true,
          ...tokens,
        };
      }

      if (existingLinked) {
        if (!existingLinked.is_active) {
          throw new AppError('This account has been deactivated.', {
            statusCode: 403,
            code: 'ACCOUNT_INACTIVE',
          });
        }

        // Keep provider metadata fresh without overwriting user-edited profile name/email
        await repository.linkAuthProvider({
          userId: existingLinked.id,
          provider: 'GOOGLE',
          providerUserId: googleProfile.sub,
          providerEmail: googleProfile.email,
          providerEmailVerified: true,
          profileData: {
            name: googleProfile.fullName,
            picture: googleProfile.picture,
          },
        });

        const tokens = await issueSessionTokens(existingLinked, clientType, { rememberMe });
        return {
          user: await enrichUser(existingLinked),
          isNewUser: false,
          ...tokens,
        };
      }

      // Security requirement: never auto-merge solely because email matches an existing password account
      const existingByEmail = await repository.findUserByEmail(googleProfile.email);
      if (existingByEmail) {
        throw new AppError(
          'An account with this email already exists. Sign in with your email and password, then connect Google in Account & Security settings.',
          {
            statusCode: 409,
            code: 'ACCOUNT_EXISTS_LINK_REQUIRED',
          }
        );
      }

      const fallbackDisplayName =
        googleProfile.fullName ||
        [googleProfile.firstName, googleProfile.lastName].filter(Boolean).join(' ') ||
        googleProfile.email.split('@')[0];

      const createdUser = await repository.withTransaction(async (client) => {
        const newUser = await repository.createUser(
          {
            email: googleProfile.email,
            passwordHash: null,
            firstName: googleProfile.firstName || null,
            lastName: googleProfile.lastName || null,
            displayName: fallbackDisplayName.slice(0, 100),
            avatarUrl: googleProfile.picture || null,
            emailVerified: true,
            reportingCurrency: 'USD',
            timezone: 'UTC',
            preferences: {
              ...(googleProfile.firstName ? { firstName: googleProfile.firstName } : {}),
              ...(googleProfile.lastName ? { lastName: googleProfile.lastName } : {}),
              ...(googleProfile.picture ? { avatarDataUrl: googleProfile.picture } : {}),
            },
          },
          client
        );

        await repository.linkAuthProvider(
          {
            userId: newUser.id,
            provider: 'GOOGLE',
            providerUserId: googleProfile.sub,
            providerEmail: googleProfile.email,
            providerEmailVerified: true,
            profileData: {
              name: googleProfile.fullName,
              picture: googleProfile.picture,
            },
          },
          client
        );

        return newUser;
      });

      const tokens = await issueSessionTokens(createdUser, clientType, { rememberMe });
      return {
        user: await enrichUser(createdUser),
        isNewUser: true,
        ...tokens,
      };
    },

    async unlinkGoogleProvider(userId) {
      const user = await repository.findUserAuthById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User not found.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }

      if (!user.password_hash) {
        throw new AppError(
          'Set an account password first before disconnecting Google so you do not lose access to your account.',
          {
            statusCode: 400,
            code: 'CANNOT_UNLINK_LAST_PROVIDER',
          }
        );
      }

      await repository.unlinkAuthProvider(userId, 'GOOGLE');
      return enrichUser(user);
    },

    async loginDemo({ reset = false } = {}, clientType = 'WEB') {
      if (!demoSeedService) {
        throw new AppError('Live Demo Mode is not configured on this server.', {
          statusCode: 503,
          code: 'DEMO_UNAVAILABLE',
        });
      }

      const demoUser = await demoSeedService.ensureDemoUserAndPortfolio({ reset: Boolean(reset) });
      const tokens = await issueSessionTokens(demoUser, clientType, { rememberMe: false });
      return {
        user: await enrichUser(demoUser),
        ...tokens,
      };
    },

    async resetDemoPortfolio(userId) {
      if (!demoSeedService) {
        throw new AppError('Live Demo Mode is not configured on this server.', {
          statusCode: 503,
          code: 'DEMO_UNAVAILABLE',
        });
      }

      const user = await repository.findUserById(userId);
      if (!user || !user.preferences?.isDemo) {
        throw new AppError('Only active demo sessions can reset the demo workspace.', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }

      const updatedUser = await demoSeedService.ensureDemoUserAndPortfolio({ reset: true });
      return enrichUser(updatedUser);
    },

    async refreshSession(rawRefreshToken, clientType = 'WEB') {
      if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
        throw new AppError('Refresh token is required.', {
          statusCode: 401,
          code: 'MISSING_REFRESH_TOKEN',
        });
      }

      const tokenHash = hashToken(rawRefreshToken);
      const storedToken = await repository.findRefreshTokenByHash(tokenHash);

      if (!storedToken) {
        throw new AppError('Invalid refresh token.', {
          statusCode: 401,
          code: 'INVALID_REFRESH_TOKEN',
        });
      }

      // Reuse detection: if an already-revoked token is replayed, revoke the entire token family
      if (storedToken.revoked_at) {
        await repository.revokeTokenFamily(storedToken.token_family_id);
        throw new AppError('Refresh token reuse detected. Please log in again.', {
          statusCode: 401,
          code: 'REFRESH_TOKEN_REUSED',
        });
      }

      if (new Date(storedToken.expires_at).getTime() <= Date.now()) {
        await repository.revokeRefreshTokenByHash(tokenHash);
        throw new AppError('Refresh token has expired. Please log in again.', {
          statusCode: 401,
          code: 'REFRESH_TOKEN_EXPIRED',
        });
      }

      const user = await repository.findUserById(storedToken.user_id);
      if (!user || !user.is_active) {
        await repository.revokeTokenFamily(storedToken.token_family_id);
        throw new AppError('Account is inactive or no longer exists.', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        });
      }

      if (requireEmailVerification && user.email_verified === false && !user.preferences?.isDemo) {
        await repository.revokeTokenFamily(storedToken.token_family_id);
        throw new AppError('Email verification is required before continuing.', {
          statusCode: 403,
          code: 'EMAIL_NOT_VERIFIED',
        });
      }

      const rememberMe = storedToken.remember_me !== false;
      const ttlDays = rememberMe ? Math.max(refreshExpiresDays, rememberMeDays) : 1;
      const newRawRefreshToken = generateOpaqueToken();
      const newExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

      await repository.withTransaction(async (client) => {
        const nextToken = await repository.createRefreshToken(
          {
            userId: user.id,
            tokenFamilyId: storedToken.token_family_id,
            tokenHash: hashToken(newRawRefreshToken),
            clientType: clientType || storedToken.client_type,
            rememberMe,
            expiresAt: newExpiresAt,
          },
          client
        );

        await repository.markRefreshTokenRotated(storedToken.id, nextToken.id, client);
      });

      return {
        user: await enrichUser(user),
        accessToken: signAccessToken(user),
        refreshToken: newRawRefreshToken,
        refreshExpiresAt: newExpiresAt,
        rememberMe,
      };
    },

    async logout(rawRefreshToken) {
      if (rawRefreshToken && typeof rawRefreshToken === 'string') {
        await repository.revokeRefreshTokenByHash(hashToken(rawRefreshToken));
      }
    },

    async logoutAll(userId) {
      await repository.revokeAllUserRefreshTokens(userId);
    },

    async getProfile(userId) {
      const user = await repository.findUserById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User profile not found.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }
      return enrichUser(user);
    },

    async updateProfile(userId, updates) {
      const existing = await repository.findUserById(userId);
      if (!existing || !existing.is_active) {
        throw new AppError('User profile not found.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }

      const nextUpdates = { ...updates };
      if (nextUpdates.email !== undefined) {
        if (nextUpdates.email.toLowerCase() !== existing.email.toLowerCase()) {
          throw new AppError(
            'Changing your email address requires verification. Use the Change Email workflow in Account & Security.',
            {
              statusCode: 400,
              code: 'EMAIL_VERIFICATION_REQUIRED',
            }
          );
        }
        delete nextUpdates.email;
      }

      if (updates.preferences !== undefined) {
        const incoming = { ...updates.preferences };
        delete incoming.isDemo;
        const merged = {
          ...(existing.preferences || {}),
          ...incoming,
        };
        if (existing.preferences?.isDemo) {
          merged.isDemo = true;
        }
        if (incoming.avatarDataUrl !== undefined) {
          nextUpdates.avatarUrl = incoming.avatarDataUrl || null;
        }
        if (incoming.firstName !== undefined && nextUpdates.firstName === undefined) {
          nextUpdates.firstName = incoming.firstName;
        }
        if (incoming.lastName !== undefined && nextUpdates.lastName === undefined) {
          nextUpdates.lastName = incoming.lastName;
        }
        nextUpdates.preferences = merged;
      }

      const updated = await repository.updateUserProfile(userId, nextUpdates);
      if (!updated) {
        throw new AppError('User profile not found.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }
      return enrichUser(updated);
    },

    async requestEmailChange(userId, { newEmail, currentPassword }) {
      const user = await repository.findUserAuthById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User not found.', { statusCode: 404, code: 'USER_NOT_FOUND' });
      }
      if (user.preferences?.isDemo) {
        throw new AppError('Demo account email cannot be changed.', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }

      if (newEmail.toLowerCase() === user.email.toLowerCase()) {
        throw new AppError('New email address must be different from your current email.', {
          statusCode: 400,
          code: 'SAME_EMAIL',
        });
      }

      const taken = await repository.findUserByEmail(newEmail);
      if (taken && taken.id !== userId) {
        throw new AppError('An account with this email already exists.', {
          statusCode: 409,
          code: 'EMAIL_EXISTS',
        });
      }

      if (user.password_hash) {
        if (!currentPassword) {
          throw new AppError('Current password is required to change your email address.', {
            statusCode: 401,
            code: 'REAUTH_REQUIRED',
          });
        }
        const matches = await bcrypt.compare(currentPassword, user.password_hash);
        if (!matches) {
          throw new AppError('Current password is incorrect.', {
            statusCode: 401,
            code: 'INVALID_CURRENT_PASSWORD',
          });
        }
      }

      const { emailDelivery } = await dispatchVerificationEmail({
        user,
        targetEmail: newEmail,
        purpose: 'CHANGE_EMAIL',
      });

      return {
        pendingEmail: newEmail,
        emailDelivery,
      };
    },

    async confirmEmailChange({ userId = null, token = null, code = null }) {
      let record = null;
      if (token) {
        record = await repository.findValidEmailVerificationByTokenHash(
          hashToken(token),
          'CHANGE_EMAIL'
        );
      } else if (userId && code) {
        record = await repository.findValidEmailVerificationByCode({
          userId,
          codeHash: hashToken(code),
          purpose: 'CHANGE_EMAIL',
        });
      }

      if (!record) {
        throw new AppError('Email verification link or code is invalid or has expired.', {
          statusCode: 400,
          code: 'INVALID_VERIFICATION_TOKEN',
        });
      }

      const taken = await repository.findUserByEmail(record.target_email);
      if (taken && taken.id !== record.user_id) {
        throw new AppError('An account with this email already exists.', {
          statusCode: 409,
          code: 'EMAIL_EXISTS',
        });
      }

      const updatedUser = await repository.withTransaction(async (client) => {
        const updated = await repository.updateUserEmailAndVerify(
          record.user_id,
          record.target_email,
          client
        );
        await repository.markEmailVerificationUsed(record.id, client);
        if (typeof repository.invalidateUnusedEmailTokens === 'function') {
          await repository.invalidateUnusedEmailTokens(record.user_id, 'CHANGE_EMAIL', client);
        }
        return updated;
      });

      return enrichUser(updatedUser);
    },

    async cancelEmailChange(userId) {
      if (typeof repository.invalidateUnusedEmailTokens === 'function') {
        await repository.invalidateUnusedEmailTokens(userId, 'CHANGE_EMAIL');
      }
      return this.getProfile(userId);
    },

    async exportUserArchive(userId) {
      const profile = await this.getProfile(userId);
      const records =
        typeof repository.exportUserArchive === 'function'
          ? await repository.exportUserArchive(userId)
          : {
              accounts: [],
              strategies: [],
              trades: [],
              journals: [],
              backtestSessions: [],
              backtestTrades: [],
              achievements: [],
              propPayouts: [],
              propExpenses: [],
              cashflows: [],
            };

      return {
        schemaVersion: '1.0',
        exportedAt: new Date().toISOString(),
        profile,
        ...records,
      };
    },

    async changePassword(userId, { currentPassword, newPassword }) {
      const user = await repository.findUserAuthById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User not found.', {
          statusCode: 404,
          code: 'USER_NOT_FOUND',
        });
      }
      if (user.preferences?.isDemo) {
        throw new AppError('Demo account password cannot be changed.', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }

      if (!user.password_hash) {
        throw new AppError('No password is set on this account yet. Use Set Password instead.', {
          statusCode: 400,
          code: 'PASSWORD_NOT_SET',
        });
      }

      const matches = await bcrypt.compare(currentPassword, user.password_hash);
      if (!matches) {
        throw new AppError('Current password is incorrect.', {
          statusCode: 401,
          code: 'INVALID_CURRENT_PASSWORD',
        });
      }

      const newPasswordHash = await bcrypt.hash(newPassword, bcryptRounds);

      await repository.withTransaction(async (client) => {
        await repository.updateUserPassword(userId, newPasswordHash, client);
        await repository.revokeAllUserRefreshTokens(userId, client);
      });
    },

    async setInitialPassword(userId, { newPassword }) {
      const user = await repository.findUserAuthById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User not found.', { statusCode: 404, code: 'USER_NOT_FOUND' });
      }
      if (user.password_hash) {
        throw new AppError('A password is already configured. Use Change Password instead.', {
          statusCode: 400,
          code: 'PASSWORD_ALREADY_SET',
        });
      }

      const newPasswordHash = await bcrypt.hash(newPassword, bcryptRounds);
      await repository.updateUserPassword(userId, newPasswordHash);
      return enrichUser(await repository.findUserById(userId));
    },

    async requestPasswordReset(email) {
      const emailStatus = emailService?.getStatus?.() || {
        configured: false,
        sent: false,
        provider: 'NONE',
      };

      const user = await repository.findUserByEmail(email);
      if (!user || !user.is_active || user.preferences?.isDemo) {
        return {
          requested: true,
          emailDelivery: { ...emailStatus, sent: false },
        };
      }

      const rawResetToken = generateOpaqueToken();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await repository.withTransaction(async (client) => {
        if (typeof repository.invalidateUnusedPasswordResetTokens === 'function') {
          await repository.invalidateUnusedPasswordResetTokens(user.id, client);
        }
        await repository.createPasswordResetToken(
          {
            userId: user.id,
            tokenHash: hashToken(rawResetToken),
            expiresAt,
          },
          client
        );
      });

      if (typeof onPasswordResetToken === 'function') {
        await onPasswordResetToken({
          email: user.email,
          displayName: user.display_name,
          resetToken: rawResetToken,
          expiresAt,
        });
      }

      let emailDelivery = { ...emailStatus, sent: false };
      if (emailService) {
        emailDelivery = await emailService.sendPasswordResetEmail({
          to: user.email,
          displayName: user.display_name,
          resetToken: rawResetToken,
          expiresMinutes: 30,
        });
      }

      return { requested: true, emailDelivery };
    },

    async resetPassword({ token, newPassword }) {
      const tokenHash = hashToken(token);
      const resetRecord = await repository.findValidPasswordResetToken(tokenHash);
      if (!resetRecord) {
        throw new AppError('Password reset link is invalid or has expired.', {
          statusCode: 400,
          code: 'INVALID_RESET_TOKEN',
        });
      }

      const newPasswordHash = await bcrypt.hash(newPassword, bcryptRounds);

      await repository.withTransaction(async (client) => {
        await repository.updateUserPassword(resetRecord.user_id, newPasswordHash, client);
        if (typeof repository.markEmailVerified === 'function') {
          await repository.markEmailVerified(resetRecord.user_id, client);
        }
        await repository.markPasswordResetTokenUsed(resetRecord.id, client);
        await repository.revokeAllUserRefreshTokens(resetRecord.user_id, client);
      });
    },

    async deleteAccount(userId, { currentPassword, confirmEmail }) {
      const user = await repository.findUserAuthById(userId);
      if (!user || !user.is_active) {
        throw new AppError('User not found.', { statusCode: 404, code: 'USER_NOT_FOUND' });
      }
      if (user.preferences?.isDemo) {
        throw new AppError('Demo account cannot be deleted.', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }

      if (user.password_hash) {
        if (!currentPassword) {
          throw new AppError('Current password is required to delete your account.', {
            statusCode: 401,
            code: 'REAUTH_REQUIRED',
          });
        }
        const matches = await bcrypt.compare(currentPassword, user.password_hash);
        if (!matches) {
          throw new AppError('Current password is incorrect.', {
            statusCode: 401,
            code: 'INVALID_CURRENT_PASSWORD',
          });
        }
      } else {
        if (!confirmEmail || confirmEmail !== user.email.toLowerCase()) {
          throw new AppError('Enter your exact account email address to confirm deletion.', {
            statusCode: 400,
            code: 'EMAIL_CONFIRMATION_MISMATCH',
          });
        }
      }

      await repository.withTransaction(async (client) => {
        await repository.revokeAllUserRefreshTokens(userId, client);
        await repository.deleteUserById(userId, client);
      });
    },
  };
}
