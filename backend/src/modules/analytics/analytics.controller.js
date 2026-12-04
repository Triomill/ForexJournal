import { validateAnalyticsFilters } from './analytics.validator.js';

export function createAnalyticsController({ analyticsService }) {
  return {
    async getTruthHub(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const hub = await analyticsService.getTruthAnalyticsHub(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: hub,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getDashboard(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const dashboard = await analyticsService.getDashboard(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: dashboard,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getPerformance(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const performance = await analyticsService.getPerformanceAnalytics(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: performance,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getStrategies(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const result = await analyticsService.getStrategyComparison(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getPsychology(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const result = await analyticsService.getPsychologyAnalytics(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async compareAccounts(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const result = await analyticsService.compareAccounts(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getRisk(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const result = await analyticsService.getRiskAnalytics(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getCalendar(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const calendar = await analyticsService.getTradingCalendar(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: calendar,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getPropFirm(req, res, next) {
      try {
        const filters = validateAnalyticsFilters(req.query);
        const result = await analyticsService.getPropFirmAnalytics(req.user.id, filters);
        return res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
