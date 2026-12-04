import crypto from 'node:crypto';
import { AppError } from '../../utils/AppError.js';
import {
  validateRegisterInput,
  validateLoginInput,
  validateVerifyEmailInput,
  validateEmailOnlyInput,
  validateProfileUpdateInput,
  validateChangePasswordInput,
  validateSetPasswordInput,
  validateEmailChangeRequestInput,
  validateEmailChangeConfirmInput,
  validateDeleteAccountInput,
  validateForgotPasswordInput,
  validateResetPasswordInput,
} from './auth.validator.js';

export const REFRESH_COOKIE_NAME = 'fj_refresh_token';
const OAUTH_STATE_COOKIE_NAME = 'fj_oauth_state';

function isMobileClient(req) {
  return String(req.headers['x-client-type'] || '').trim().toUpperCase() === 'MOBILE';
}

function getRefreshCookieOptions(isProduction, expiresAt, rememberMe = true) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth',
    ...(rememberMe && expiresAt ? { expires: expiresAt } : {}),
  };
}

function getOAuthStateCookieOptions(isProduction) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/api',
    maxAge: 10 * 60 * 1000,
  };
}

function extractRefreshToken(req) {
  return (
    req.cookies?.[REFRESH_COOKIE_NAME] ||
    req.body?.refreshToken ||
    req.headers['x-refresh-token'] ||
    null
  );
}

function sanitizeNextRoute(rawNext) {
  if (typeof rawNext !== 'string') return '/dashboard';
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/dashboard';
  }
  return trimmed;
}

function signStatePayload(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedStatePayload(rawCookie, secret) {
  if (!rawCookie || typeof rawCookie !== 'string' || !rawCookie.includes('.')) {
    return null;
  }
  const [encoded, sig] = rawCookie.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Date.now() > Number(parsed.exp || 0)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function verifyWebOriginIfCookieUsed(req, allowedOrigins) {
  if (isMobileClient(req) || !req.cookies?.[REFRESH_COOKIE_NAME]) {
    return;
  }

  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) {
    throw new AppError('Origin is not allowed for cookie-based authentication.', {
      statusCode: 403,
      code: 'CSRF_ORIGIN_MISMATCH',
    });
  }

  const referer = req.headers.referer;
  if (!origin && referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (!allowedOrigins.includes(refererOrigin)) {
        throw new AppError('Referer origin is not allowed for cookie-based authentication.', {
          statusCode: 403,
          code: 'CSRF_ORIGIN_MISMATCH',
        });
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError('Invalid Referer header for cookie-based authentication.', {
        statusCode: 403,
        code: 'CSRF_ORIGIN_MISMATCH',
      });
    }
  }
}

export function createAuthController({
  authService,
  googleAuthService = null,
  getJwtSecret = null,
  isProduction = false,
  allowedOrigins = ['http://localhost:5173'],
}) {
  const primaryFrontend = (allowedOrigins[0] || 'http://localhost:5173').replace(/\/+$/, '');

  function resolveStateSecret() {
    if (typeof getJwtSecret === 'function') return getJwtSecret();
    if (typeof getJwtSecret === 'string' && getJwtSecret) return getJwtSecret;
    return 'fallback-oauth-state-secret';
  }

  function sendAuthResponse(res, statusCode, result, mobileClient) {
    if (!mobileClient && result.refreshToken) {
      res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshToken,
        getRefreshCookieOptions(isProduction, result.refreshExpiresAt, result.rememberMe !== false)
      );
    }

    return res.status(statusCode).json({
      success: true,
      data: {
        user: result.user,
        ...(result.accessToken ? { accessToken: result.accessToken } : {}),
        ...(result.refreshToken ? { refreshToken: result.refreshToken } : {}),
        ...(result.verificationRequired !== undefined
          ? { verificationRequired: result.verificationRequired }
          : {}),
        ...(result.emailDelivery ? { emailDelivery: result.emailDelivery } : {}),
      },
    });
  }

  function beginGoogleRedirect(res, { rememberMe = true, nextPath = '/dashboard', linkUserId = null }) {
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(24).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');

    const payload = {
      state,
      nonce,
      codeVerifier,
      rememberMe: Boolean(rememberMe),
      next: sanitizeNextRoute(nextPath),
      linkUserId: linkUserId || null,
      exp: Date.now() + 10 * 60 * 1000,
    };

    const signedCookie = signStatePayload(payload, resolveStateSecret());
    res.cookie(OAUTH_STATE_COOKIE_NAME, signedCookie, getOAuthStateCookieOptions(isProduction));

    return googleAuthService.createAuthorizationRequest({ state, nonce, codeVerifier });
  }

  return {
    async getProviders(_req, res, next) {
      try {
        return res.status(200).json({
          success: true,
          data: authService.getProviderConfig(),
        });
      } catch (err) {
        return next(err);
      }
    },

    async register(req, res, next) {
      try {
        const input = validateRegisterInput(req.body);
        const mobileClient = isMobileClient(req);
        const result = await authService.register(input, mobileClient ? 'MOBILE' : 'WEB');
        return sendAuthResponse(res, 201, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async verifyEmail(req, res, next) {
      try {
        const input = validateVerifyEmailInput(req.body);
        const mobileClient = isMobileClient(req);
        const result = await authService.verifyRegistrationEmail(
          input,
          mobileClient ? 'MOBILE' : 'WEB'
        );
        return sendAuthResponse(res, 200, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async resendVerification(req, res, next) {
      try {
        const { email } = validateEmailOnlyInput(req.body);
        const result = await authService.resendVerification(email);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async login(req, res, next) {
      try {
        const input = validateLoginInput(req.body);
        const mobileClient = isMobileClient(req);
        const result = await authService.login(input, mobileClient ? 'MOBILE' : 'WEB');
        return sendAuthResponse(res, 200, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async googleStart(req, res) {
      const nextPath = sanitizeNextRoute(req.query.next);
      const rememberMe = req.query.remember !== 'false';

      if (!googleAuthService?.isEnabled?.()) {
        const params = new URLSearchParams({
          auth_error: 'GOOGLE_NOT_CONFIGURED',
          auth_message:
            'Google Sign-In is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        });
        return res.redirect(`${primaryFrontend}/login?${params.toString()}`);
      }

      try {
        const authorizeUrl = beginGoogleRedirect(res, { rememberMe, nextPath });
        return res.redirect(authorizeUrl);
      } catch (err) {
        const params = new URLSearchParams({
          auth_error: err.code || 'GOOGLE_START_FAILED',
          auth_message: err.message || 'Unable to start Google authentication.',
        });
        return res.redirect(`${primaryFrontend}/login?${params.toString()}`);
      }
    },

    async googleLinkIntent(req, res, next) {
      try {
        if (!googleAuthService?.isEnabled?.()) {
          throw new AppError(
            'Google authentication is not configured on this server.',
            { statusCode: 503, code: 'GOOGLE_NOT_CONFIGURED' }
          );
        }
        const authorizeUrl = beginGoogleRedirect(res, {
          rememberMe: true,
          nextPath: '/settings?tab=security&google_linked=1',
          linkUserId: req.user.id,
        });
        return res.status(200).json({
          success: true,
          data: { authorizeUrl },
        });
      } catch (err) {
        return next(err);
      }
    },

    async googleCallback(req, res) {
      const clearState = () =>
        res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: '/api', sameSite: 'lax', secure: isProduction });

      const rawStateCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
      const statePayload = verifySignedStatePayload(rawStateCookie, resolveStateSecret());
      clearState();

      const fallbackErrorTarget = statePayload?.linkUserId ? '/settings?tab=security' : '/login';

      if (req.query.error) {
        const params = new URLSearchParams({
          auth_error: 'GOOGLE_ACCESS_DENIED',
          auth_message: 'Google sign-in was cancelled or denied.',
        });
        return res.redirect(`${primaryFrontend}${fallbackErrorTarget}${fallbackErrorTarget.includes('?') ? '&' : '?'}${params.toString()}`);
      }

      const incomingState = typeof req.query.state === 'string' ? req.query.state : '';
      if (
        !statePayload ||
        !incomingState ||
        incomingState.length !== String(statePayload.state).length ||
        !crypto.timingSafeEqual(Buffer.from(incomingState), Buffer.from(statePayload.state))
      ) {
        const params = new URLSearchParams({
          auth_error: 'CSRF_STATE_MISMATCH',
          auth_message: 'Security validation failed for Google sign-in. Please try again.',
        });
        return res.redirect(`${primaryFrontend}/login?${params.toString()}`);
      }

      const code = typeof req.query.code === 'string' ? req.query.code : '';
      if (!code) {
        const params = new URLSearchParams({
          auth_error: 'GOOGLE_MISSING_CODE',
          auth_message: 'Google did not return an authorization code.',
        });
        return res.redirect(`${primaryFrontend}/login?${params.toString()}`);
      }

      try {
        const googleProfile = await googleAuthService.exchangeCodeAndVerify({
          code,
          codeVerifier: statePayload.codeVerifier,
          expectedNonce: statePayload.nonce,
        });

        const result = await authService.authenticateWithGoogleProfile(googleProfile, {
          clientType: 'WEB',
          rememberMe: statePayload.rememberMe !== false,
          linkToUserId: statePayload.linkUserId || null,
        });

        res.cookie(
          REFRESH_COOKIE_NAME,
          result.refreshToken,
          getRefreshCookieOptions(isProduction, result.refreshExpiresAt, result.rememberMe !== false)
        );

        const nextRoute = sanitizeNextRoute(statePayload.next);
        const cbParams = new URLSearchParams({ next: nextRoute });
        return res.redirect(`${primaryFrontend}/oauth/callback?${cbParams.toString()}`);
      } catch (err) {
        const params = new URLSearchParams({
          auth_error: err.code || 'GOOGLE_AUTH_FAILED',
          auth_message: err.message || 'Unable to sign in with Google.',
        });
        const sep = fallbackErrorTarget.includes('?') ? '&' : '?';
        return res.redirect(`${primaryFrontend}${fallbackErrorTarget}${sep}${params.toString()}`);
      }
    },

    async googleTokenLogin(req, res, next) {
      try {
        if (!googleAuthService?.verifyIdToken) {
          throw new AppError('Google authentication is not configured on this server.', {
            statusCode: 503,
            code: 'GOOGLE_NOT_CONFIGURED',
          });
        }
        const idToken = req.body?.idToken;
        const rememberMe = req.body?.rememberMe === undefined ? true : Boolean(req.body.rememberMe);
        const googleProfile = await googleAuthService.verifyIdToken(idToken);
        const mobileClient = isMobileClient(req);
        const result = await authService.authenticateWithGoogleProfile(googleProfile, {
          clientType: mobileClient ? 'MOBILE' : 'WEB',
          rememberMe,
        });
        return sendAuthResponse(res, 200, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async unlinkGoogle(req, res, next) {
      try {
        const user = await authService.unlinkGoogleProvider(req.user.id);
        return res.status(200).json({
          success: true,
          data: { user, message: 'Google account disconnected.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async demoLogin(req, res, next) {
      try {
        const mobileClient = isMobileClient(req);
        const reset = Boolean(req.body?.reset);
        const result = await authService.loginDemo(
          { reset },
          mobileClient ? 'MOBILE' : 'WEB'
        );
        return sendAuthResponse(res, 200, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async resetDemo(req, res, next) {
      try {
        const user = await authService.resetDemoPortfolio(req.user.id);
        return res.status(200).json({
          success: true,
          data: {
            user,
            message: 'Demo workspace reset to initial dataset.',
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        verifyWebOriginIfCookieUsed(req, allowedOrigins);
        const mobileClient = isMobileClient(req);
        const rawRefreshToken = extractRefreshToken(req);

        const result = await authService.refreshSession(
          rawRefreshToken,
          mobileClient ? 'MOBILE' : 'WEB'
        );
        return sendAuthResponse(res, 200, result, mobileClient);
      } catch (err) {
        return next(err);
      }
    },

    async logout(req, res, next) {
      try {
        verifyWebOriginIfCookieUsed(req, allowedOrigins);
        const rawRefreshToken = extractRefreshToken(req);

        await authService.logout(rawRefreshToken);

        if (!isMobileClient(req)) {
          res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(isProduction));
        }

        return res.status(200).json({
          success: true,
          data: { message: 'Logged out successfully.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async logoutAll(req, res, next) {
      try {
        await authService.logoutAll(req.user.id);
        if (!isMobileClient(req)) {
          res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(isProduction));
        }

        return res.status(200).json({
          success: true,
          data: { message: 'Logged out of all active sessions.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getMe(req, res, next) {
      try {
        const user = await authService.getProfile(req.user.id);
        return res.status(200).json({
          success: true,
          data: { user },
        });
      } catch (err) {
        return next(err);
      }
    },

    async updateProfile(req, res, next) {
      try {
        const updates = validateProfileUpdateInput(req.body);
        const user = await authService.updateProfile(req.user.id, updates);
        return res.status(200).json({
          success: true,
          data: { user },
        });
      } catch (err) {
        return next(err);
      }
    },

    async changePassword(req, res, next) {
      try {
        const input = validateChangePasswordInput(req.body);
        await authService.changePassword(req.user.id, input);

        if (!isMobileClient(req)) {
          res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(isProduction));
        }

        return res.status(200).json({
          success: true,
          data: { message: 'Password updated successfully. Please log in again.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async setPassword(req, res, next) {
      try {
        const input = validateSetPasswordInput(req.body);
        const user = await authService.setInitialPassword(req.user.id, input);
        return res.status(200).json({
          success: true,
          data: { user, message: 'Password configured for your account.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async requestEmailChange(req, res, next) {
      try {
        const input = validateEmailChangeRequestInput(req.body);
        const result = await authService.requestEmailChange(req.user.id, input);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async confirmEmailChange(req, res, next) {
      try {
        const input = validateEmailChangeConfirmInput(req.body);
        const user = await authService.confirmEmailChange({
          userId: req.user?.id || null,
          ...input,
        });
        return res.status(200).json({
          success: true,
          data: { user, message: 'Email address verified and updated.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async cancelEmailChange(req, res, next) {
      try {
        const user = await authService.cancelEmailChange(req.user.id);
        return res.status(200).json({
          success: true,
          data: { user, message: 'Pending email change cancelled.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async forgotPassword(req, res, next) {
      try {
        const { email } = validateForgotPasswordInput(req.body);
        const result = await authService.requestPasswordReset(email);
        const configured = result?.emailDelivery?.configured !== false;
        return res.status(200).json({
          success: true,
          data: {
            emailDelivery: result?.emailDelivery,
            message: configured
              ? 'If an account exists for that email, a password reset link has been sent.'
              : 'Outbound email delivery is not configured on this server. Configure SMTP or Resend to deliver recovery emails.',
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const input = validateResetPasswordInput(req.body);
        await authService.resetPassword(input);
        return res.status(200).json({
          success: true,
          data: { message: 'Password has been reset successfully. Please log in.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async deleteAccount(req, res, next) {
      try {
        const input = validateDeleteAccountInput(req.body);
        await authService.deleteAccount(req.user.id, input);

        if (!isMobileClient(req)) {
          res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions(isProduction));
        }

        return res.status(200).json({
          success: true,
          data: { message: 'Your account and associated data have been permanently deleted.' },
        });
      } catch (err) {
        return next(err);
      }
    },

    async exportData(req, res, next) {
      try {
        const archive = await authService.exportUserArchive(req.user.id);
        const dateStamp = new Date().toISOString().slice(0, 10);
        const filename = `forex-journal-backup-${dateStamp}.json`;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.status(200).send(JSON.stringify(archive, null, 2));
      } catch (err) {
        return next(err);
      }
    },
  };
}
