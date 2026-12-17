/**
 * Creates Express route handlers for glucose report endpoints.
 * @param {ReturnType<import('../services/report.service.js').createReportService>} reportService
 */
export function createReportController(reportService) {
  return {
    async daily(req, res, next) {
      try {
        const report = await reportService.getDailyReport(req.user.id, req.query.date);
        return res.status(200).json(report);
      } catch (error) {
        return next(error);
      }
    },

    async monthToDate(req, res, next) {
      try {
        const report = await reportService.getMonthToDateReport(
          req.user.id,
          req.query.date
        );
        return res.status(200).json(report);
      } catch (error) {
        return next(error);
      }
    },

    async previousMonth(req, res, next) {
      try {
        const report = await reportService.getPreviousMonthReport(
          req.user.id,
          req.query.date
        );
        return res.status(200).json(report);
      } catch (error) {
        return next(error);
      }
    },
  };
}
