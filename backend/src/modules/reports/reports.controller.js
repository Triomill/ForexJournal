export function createReportsController({ reportsService }) {
  return {
    async getSummary(req, res, next) {
      try {
        const report = await reportsService.getStructuredReport(req.user.id, req.query);
        return res.status(200).json({
          success: true,
          data: { report },
        });
      } catch (err) {
        return next(err);
      }
    },

    async exportTradesCsv(req, res, next) {
      try {
        const result = await reportsService.exportCsv(req.user.id, {
          ...req.query,
          reportType: 'TRADE_HISTORY',
        });
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        return res.status(200).send(result.content);
      } catch (err) {
        return next(err);
      }
    },

    async exportCsv(req, res, next) {
      try {
        const result = await reportsService.exportCsv(req.user.id, req.query);
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        return res.status(200).send(result.content);
      } catch (err) {
        return next(err);
      }
    },

    async exportPdf(req, res, next) {
      try {
        const result = await reportsService.exportPdf(req.user.id, req.query);
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        return res.status(200).send(result.content);
      } catch (err) {
        return next(err);
      }
    },

    async listHistory(req, res, next) {
      try {
        const history = await reportsService.listHistory(req.user.id);
        return res.status(200).json({
          success: true,
          data: { history },
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
