/**
 * Express middleware factory that validates req.body against a Zod schema.
 * Rejects unexpected fields when the schema uses .strict().
 * @param {import('zod').ZodTypeAny} schema
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const payload = req.body && typeof req.body === 'object' ? req.body : {};
    const result = schema.safeParse(payload);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'body',
        message: issue.message,
      }));

      return res.status(400).json({
        error: details[0]?.message || 'Validation failed.',
        details,
      });
    }

    req.body = result.data;
    return next();
  };
}
