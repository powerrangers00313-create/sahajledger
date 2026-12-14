import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import {
  exportReportFile,
  getDailyCollectionSummary,
  getMemberReport,
  getMonthlyReport,
  getOverallGroupReport,
} from './reports.service';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

function parseFormat(raw: unknown): 'pdf' | 'xlsx' | 'csv' {
  if (raw === 'xlsx' || raw === 'csv') return raw;
  return 'pdf';
}

reportsRouter.get('/daily', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const result = await getDailyCollectionSummary(req.user!.userId, date);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/daily/export', async (req, res, next) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const format = parseFormat(req.query.format);
    const file = await exportReportFile('daily', format, req.user!.userId, date);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/monthly/:monthNumber', async (req, res, next) => {
  try {
    const result = await getMonthlyReport(req.user!.userId, Number(req.params.monthNumber));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/monthly/:monthNumber/export', async (req, res, next) => {
  try {
    const format = parseFormat(req.query.format);
    const file = await exportReportFile('monthly', format, req.user!.userId, req.params.monthNumber);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/member/:memberId', async (req, res, next) => {
  try {
    const result = await getMemberReport(req.user!.userId, req.params.memberId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/member/:memberId/export', async (req, res, next) => {
  try {
    const format = parseFormat(req.query.format);
    const file = await exportReportFile('member', format, req.user!.userId, req.params.memberId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/group', async (req, res, next) => {
  try {
    const result = await getOverallGroupReport(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/group/export', async (req, res, next) => {
  try {
    const format = parseFormat(req.query.format);
    const file = await exportReportFile('group', format, req.user!.userId);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
});
