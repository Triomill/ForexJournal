import jwt from 'jsonwebtoken';
import { env, assertJwtSecret } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * Factory for JWT verification middleware so tests can inject a custom secret.
 * Attaches req.user = { id, email, role }.
 */
export function createAuthMiddleware(getJwtSecret = () => assertJwtSecret(env.jwtSecret)) {
  return function requireAuth(req, _res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(
        new AppError('Authentication required. Provide a Bearer access token.', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        })
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(
        new AppError('Authentication required. Access token is empty.', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        })
      );
    }

    try {
      const secret = typeof getJwtSecret === 'function' ? getJwtSecret() : getJwtSecret;
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });

      if (!payload?.sub || !payload?.email || !payload?.role) {
        return next(
          new AppError('Invalid access token payload.', {
            statusCode: 401,
            code: 'INVALID_TOKEN',
          })
        );
      }

      req.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };
      return next();
    } catch (err) {
      const isExpired = err?.name === 'TokenExpiredError';
      return next(
        new AppError(isExpired ? 'Access token has expired.' : 'Invalid access token.', {
          statusCode: 401,
          code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        })
      );
    }
  };
}

/**
 * Default JWT authentication middleware using configured JWT_SECRET.
 */
export const requireAuth = createAuthMiddleware();

/**
 * Enforces role-based authorization on protected routes (FR-013 Section 2 & 14.3).
 * Accepts roles case-insensitively (e.g. 'trader' or 'TRADER', 'admin' or 'ADMIN').
 */
export function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map((role) => String(role).toUpperCase());

  return function authorizeRole(req, _res, next) {
    if (!req.user) {
      return next(
        new AppError('Authentication required.', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        })
      );
    }

    const userRole = String(req.user.role || '').toUpperCase();
    if (!normalizedAllowed.includes(userRole)) {
      return next(
        new AppError('You do not have permission to perform this action.', {
          statusCode: 403,
          code: 'FORBIDDEN',
        })
      );
    }

    return next();
  };
}
