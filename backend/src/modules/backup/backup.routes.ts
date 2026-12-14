import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import {
  createGroupBackup,
  listBackupRecords,
  runFinancialReconciliation,
  verifyGroupBackup,
} from './backup.service';

export const backupRouter = Router();

backupRouter.use(requireAuth);

backupRouter.get('/', async (req, res, next) => {
  try {
    const result = await listBackupRecords(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

backupRouter.post('/create', async (req, res, next) => {
  try {
    const result = await createGroupBackup(req.user!.userId, req.user!.userId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

backupRouter.post('/verify', async (req, res, next) => {
  try {
    const { backup, checksum } = req.body as {
      backup: Record<string, unknown>;
      checksum?: string;
    };
    const result = await verifyGroupBackup(
      req.user!.userId,
      req.user!.userId,
      backup,
      checksum
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

backupRouter.get('/reconcile', async (req, res, next) => {
  try {
    const result = await runFinancialReconciliation(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
