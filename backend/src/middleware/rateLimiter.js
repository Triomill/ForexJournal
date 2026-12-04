import rateLimit from 'express-rate-limit';

/**
 * General API rate limiter.
 */
export function createApiRateLimiter({ enabled = process.env.NODE_ENV !== 'test', max = 300 } = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    skip: () => !enabled,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
      },
    },
  });
}

/**
 * Strict brute-force rate limiter for login, registration, and token recovery endpoints.
 * Disabled automatically when NODE_ENV === 'test' unless explicitly enabled.
 */
export function createAuthRateLimiter({
  enabled = process.env.NODE_ENV !== 'test',
  max = 15,
  windowMs = 15 * 60 * 1000,
} = {}) {
  return rateLimit({
    windowMs,
    max,
    skip: () => !enabled,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again in 15 minutes.',
      },
    },
  });
}
