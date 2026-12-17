function formatValidationError(res, zodError) {
  const details = zodError.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));

  const message = details[0]?.message || 'Validation failed.';
  return res.status(400).json({
    success: false,
    error: message,
    message,
    details,
  });
}

/**
 * Express middleware factory that validates req.body against a Zod schema.
 * Rejects unexpected fields when the schema uses .strict().
 * @param {import('zod').ZodTypeAny} schema
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
    const result = schema.safeParse(payload);

    if (!result.success) {
      return formatValidationError(res, result.error);
    }

    req.body = result.data;
    return next();
  };
}

/**
 * Express middleware factory that validates req.params against a Zod schema.
 * @param {import('zod').ZodTypeAny} schema
 */
export function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params || {});
    if (!result.success) {
      return formatValidationError(res, result.error);
    }
    req.params = result.data;
    return next();
  };
}

/**
 * Express middleware factory that validates req.query against a Zod schema.
 * @param {import('zod').ZodTypeAny} schema
 */
export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query || {});
    if (!result.success) {
      return formatValidationError(res, result.error);
    }
    req.query = result.data;
    return next();
  };
}
