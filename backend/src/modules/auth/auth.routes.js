import { Router } from 'express';
import { createAuthRateLimiter } from '../../middleware/rateLimiter.js';

export function createAuthRouter({
  controller,
  requireAuth,
  rateLimitEnabled = process.env.NODE_ENV !== 'test',
  rateLimitMax = 15,
}) {
  const router = Router();
  const authRateLimiter = createAuthRateLimiter({
    enabled: rateLimitEnabled,
    max: rateLimitMax,
  });

  // Public auth endpoints (strict rate limiting on credential & recovery routes)
  router.get('/providers', controller.getProviders);
  router.post('/register', authRateLimiter, controller.register);
  router.post('/verify-email', authRateLimiter, controller.verifyEmail);
  router.post('/resend-verification', authRateLimiter, controller.resendVerification);
  router.post('/login', authRateLimiter, controller.login);
  router.post('/demo', authRateLimiter, controller.demoLogin);
  router.post('/refresh', authRateLimiter, controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/forgot-password', authRateLimiter, controller.forgotPassword);
  router.post('/reset-password', authRateLimiter, controller.resetPassword);
  router.post('/email-change/confirm-token', authRateLimiter, controller.confirmEmailChange);

  // Google OAuth 2.0 endpoints
  router.get('/google/start', controller.googleStart);
  router.get('/google/callback', controller.googleCallback);
  router.post('/google/token', authRateLimiter, controller.googleTokenLogin);
  router.post('/google/link-intent', requireAuth, controller.googleLinkIntent);
  router.delete('/providers/google', requireAuth, controller.unlinkGoogle);

  // Authenticated profile, security & session endpoints
  router.post('/demo/reset', requireAuth, controller.resetDemo);
  router.post('/logout-all', requireAuth, controller.logoutAll);
  router.get('/me', requireAuth, controller.getMe);
  router.get('/export', requireAuth, controller.exportData);
  router.patch('/profile', requireAuth, controller.updateProfile);
  router.patch('/password', requireAuth, controller.changePassword);
  router.post('/set-password', requireAuth, controller.setPassword);
  router.post('/email-change/request', requireAuth, controller.requestEmailChange);
  router.post('/email-change/confirm', requireAuth, controller.confirmEmailChange);
  router.post('/email-change/cancel', requireAuth, controller.cancelEmailChange);
  router.delete('/account', requireAuth, controller.deleteAccount);

  return router;
}
