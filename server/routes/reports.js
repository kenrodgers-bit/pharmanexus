import express from 'express';
import { query } from 'express-validator';
import { authenticateAccessToken, requireRoles } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { buildDailyReport, buildSummaryReport } from '../utils/reporting.js';
import {
  buildExportReport,
  getReportFilename,
  renderReportCsv,
  renderReportDocx,
  renderReportPdf,
} from '../utils/reportExports.js';

const router = express.Router();

router.get('/daily', authenticateAccessToken, requireRoles(['admin']), [query('date').optional().trim()], validateRequest, async (req, res, next) => {
  try {
    const report = await buildDailyReport(req.query.date);
    res.json(report);
  } catch (error) {
    next(error);
  }
});

router.get('/summary', authenticateAccessToken, requireRoles(['admin']), [query('range').optional().trim()], validateRequest, async (req, res, next) => {
  try {
    const summary = await buildSummaryReport(req.query.range || '7d');
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/export',
  authenticateAccessToken,
  requireRoles(['admin']),
  [
    query('format').optional().isIn(['pdf', 'docx', 'csv']).withMessage('Format must be pdf, docx, or csv'),
    query('from').optional().isISO8601().withMessage('From must be a valid ISO date'),
    query('to').optional().isISO8601().withMessage('To must be a valid ISO date'),
    query('period').optional().trim(),
  ],
  validateRequest,
  async (req, res, next) => {
    try {
      const format = req.query.format || 'pdf';
      const report = await buildExportReport({
        from: req.query.from,
        to: req.query.to,
        period: req.query.period || 'custom',
      });

      const renderers = {
        pdf: {
          contentType: 'application/pdf',
          buffer: () => renderReportPdf(report),
        },
        docx: {
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer: () => renderReportDocx(report),
        },
        csv: {
          contentType: 'text/csv; charset=utf-8',
          buffer: () => renderReportCsv(report),
        },
      };

      const output = await renderers[format].buffer();
      res.setHeader('Content-Type', renderers[format].contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${getReportFilename(report, format)}"`);
      res.send(output);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
