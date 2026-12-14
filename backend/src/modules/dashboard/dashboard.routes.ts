import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { getDashboardSummary } from './dashboard.service';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/summary', async (req, res, next) => {
  try {
    const summary = await getDashboardSummary(req.user!.userId);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});
