import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  createLoginLimiter,
  createRegisterLimiter,
} from '../middleware/rateLimit.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  googleAuthSchema,
  linkGoogleWithPasswordSchema,
  loginSchema,
  registerSchema,
} from '../schemas/auth.schema.js';
import { createAuthService } from '../services/auth.service.js';

/**
 * Creates the /api/auth router with registration, login, and profile endpoints.
 * @param {object} [options]
 */
export function createAuthRouter({
  queryFn,
  bcryptRounds,
  jwtSecret,
  jwtExpiresIn,
  googleClientId,
  googleClientSecret,
  verifyGoogleToken,
  registerLimiterOptions,
  loginLimiterOptions,
} = {}) {
  const router = Router();
  const authService = createAuthService({
    queryFn,
    bcryptRounds,
    jwtSecret,
    jwtExpiresIn,
    googleClientId,
    googleClientSecret,
    verifyGoogleToken,
  });
  const controller = createAuthController(authService);
  const authenticate = createAuthMiddleware({ jwtSecret });
  const registerLimiter = createRegisterLimiter(registerLimiterOptions);
  const loginLimiter = createLoginLimiter(loginLimiterOptions);

  router.post(
    '/register',
    registerLimiter,
    validateBody(registerSchema),
    controller.register
  );

  router.post(
    '/login',
    loginLimiter,
    validateBody(loginSchema),
    controller.login
  );

  router.post(
    '/google',
    loginLimiter,
    validateBody(googleAuthSchema),
    controller.google
  );

  router.post(
    '/google/link-password',
    loginLimiter,
    validateBody(linkGoogleWithPasswordSchema),
    controller.linkGoogleWithPassword
  );

  router.post(
    '/google/link',
    authenticate,
    loginLimiter,
    validateBody(googleAuthSchema),
    controller.linkGoogle
  );

  router.delete('/google/link', authenticate, controller.unlinkGoogle);

  router.get('/me', authenticate, controller.me);

  return router;
}
