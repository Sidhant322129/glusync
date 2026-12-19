/**
 * Creates Express route handlers for authentication endpoints.
 * @param {ReturnType<import('../services/auth.service.js').createAuthService>} authService
 */
export function createAuthController(authService) {
  return {
    async register(req, res, next) {
      try {
        const user = await authService.register(req.body);
        return res.status(201).json({ user });
      } catch (error) {
        return next(error);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login(req.body);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async google(req, res, next) {
      try {
        const result = await authService.loginWithGoogle(req.body);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async linkGoogleWithPassword(req, res, next) {
      try {
        const result = await authService.linkGoogleWithPassword(req.body);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async linkGoogle(req, res, next) {
      try {
        const user = await authService.linkGoogleToAuthenticatedUser(req.user.id, req.body);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json({ user });
      } catch (error) {
        return next(error);
      }
    },

    async unlinkGoogle(req, res, next) {
      try {
        const user = await authService.unlinkGoogleFromAuthenticatedUser(req.user.id);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json({ user });
      } catch (error) {
        return next(error);
      }
    },

    async me(req, res, next) {
      try {
        const user = await authService.getProfile(req.user.id);
        return res.status(200).json({ user });
      } catch (error) {
        return next(error);
      }
    },
  };
}
