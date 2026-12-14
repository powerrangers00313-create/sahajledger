import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import {
  generateMonthInstallments,
  getMonthRegister,
  listGroupMonths,
} from './collections.service';

export const collectionsRouter = Router();

collectionsRouter.use(requireAuth);

collectionsRouter.get('/months', async (req, res, next) => {
  try {
    const result = await listGroupMonths(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

collectionsRouter.get('/months/:monthNumber', async (req, res, next) => {
  try {
    const monthNumber = Number(req.params.monthNumber);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const result = await getMonthRegister(req.user!.userId, req.user!.userId, monthNumber, {
      search,
      status,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

collectionsRouter.post('/months/:monthNumber/generate', async (req, res, next) => {
  try {
    const monthNumber = Number(req.params.monthNumber);
    const result = await generateMonthInstallments(
      req.user!.userId,
      req.user!.userId,
      monthNumber
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
