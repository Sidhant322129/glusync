/**
 * Creates Express route handlers for glucose reading CRUD endpoints.
 * @param {ReturnType<import('../services/reading.service.js').createReadingService>} readingService
 */
export function createReadingController(readingService) {
  return {
    async create(req, res, next) {
      try {
        const reading = await readingService.createReading(req.user.id, req.body);
        return res.status(201).json({
          success: true,
          message: 'Reading added successfully.',
          reading,
        });
      } catch (error) {
        return next(error);
      }
    },

    async list(req, res, next) {
      try {
        const readings = await readingService.listReadings(req.user.id, req.query);
        return res.status(200).json({
          success: true,
          readings,
        });
      } catch (error) {
        return next(error);
      }
    },

    async getById(req, res, next) {
      try {
        const reading = await readingService.getReadingById(req.user.id, req.params.id);
        return res.status(200).json({
          success: true,
          reading,
        });
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      try {
        const reading = await readingService.updateReading(
          req.user.id,
          req.params.id,
          req.body
        );
        return res.status(200).json({
          success: true,
          message: 'Reading updated successfully.',
          reading,
        });
      } catch (error) {
        return next(error);
      }
    },

    async remove(req, res, next) {
      try {
        await readingService.deleteReading(req.user.id, req.params.id);
        return res.status(204).send();
      } catch (error) {
        return next(error);
      }
    },
  };
}
