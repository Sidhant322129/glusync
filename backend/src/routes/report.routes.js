import { Router } from 'express';
import { createReportController } from '../controllers/report.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { validateQuery } from '../middleware/validate.middleware.js';
import { createReportQuerySchema } from '../schemas/report.schema.js';
import { createReportService } from '../services/report.service.js';

/**
 * Creates the /api/reports router with authentication, Cache-Control: no-store,
 * strict Zod query validation, and daily/month-to-date/previous-month handlers.
 * @param {object} [options]
 */
export function createReportRouter({ queryFn, jwtSecret, getNow } = {}) {
  const router = Router();
  const authenticate = createAuthMiddleware({ jwtSecret });
  const querySchema = createReportQuerySchema({ getNow });
  const reportService = createReportService({ queryFn, getNow });
  const controller = createReportController(reportService);

  router.use(authenticate);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/daily', validateQuery(querySchema), controller.daily);
  router.get('/month-to-date', validateQuery(querySchema), controller.monthToDate);
  router.get('/previous-month', validateQuery(querySchema), controller.previousMonth);

  return router;
}
