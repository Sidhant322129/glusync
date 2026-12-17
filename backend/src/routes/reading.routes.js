import { Router } from 'express';
import { createReadingController } from '../controllers/reading.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware.js';
import {
  createReadingSchema,
  listReadingsQuerySchema,
  readingIdParamSchema,
  updateReadingSchema,
} from '../schemas/reading.schema.js';
import { createReadingService } from '../services/reading.service.js';

/**
 * Creates the /api/readings router with authentication, Cache-Control: no-store,
 * strict Zod validation, and ownership-scoped CRUD handlers.
 * @param {object} [options]
 */
export function createReadingRouter({ queryFn, withTransaction, jwtSecret } = {}) {
  const router = Router();
  const authenticate = createAuthMiddleware({ jwtSecret });
  const readingService = createReadingService({ queryFn, withTransaction });
  const controller = createReadingController(readingService);

  router.use(authenticate);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/', validateBody(createReadingSchema), controller.create);
  router.get('/', validateQuery(listReadingsQuerySchema), controller.list);
  router.get('/:id', validateParams(readingIdParamSchema), controller.getById);
  router.patch(
    '/:id',
    validateParams(readingIdParamSchema),
    validateBody(updateReadingSchema),
    controller.update
  );
  router.delete('/:id', validateParams(readingIdParamSchema), controller.remove);

  return router;
}
