import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  approveReminder,
  approveRemindersBulk,
  cancelReminder,
  generateReminders,
  listPendingMembersForReminders,
  listReminders,
  openReminderInWhatsApp,
  updateReminder,
} from './reminders.service';

export const remindersRouter = Router();

remindersRouter.use(requireAuth);

const generateSchema = z.object({
  monthNumber: z.coerce.number().int().min(1).max(120),
  memberIds: z.array(z.string().min(1)).optional(),
  selectAllPending: z.boolean().optional(),
  scheduledDate: z.string().optional(),
  customTemplate: z.string().max(1000).optional(),
});

const updateSchema = z.object({
  messageText: z.string().min(5).max(1000).optional(),
  scheduledDate: z.string().optional(),
  markReviewed: z.boolean().optional(),
});

const bulkApproveSchema = z.object({
  reminderIds: z.array(z.string().min(1)).min(1),
});

remindersRouter.get('/pending', async (req, res, next) => {
  try {
    const monthNumber = Number(req.query.monthNumber || 1);
    const result = await listPendingMembersForReminders(req.user!.userId, monthNumber);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.get('/', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const monthNumber = req.query.monthNumber ? Number(req.query.monthNumber) : undefined;
    const result = await listReminders(req.user!.userId, { status, monthNumber });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.post('/generate', validateBody(generateSchema), async (req, res, next) => {
  try {
    const result = await generateReminders(
      req.user!.userId,
      req.user!.userId,
      req.body as z.infer<typeof generateSchema>
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.post('/approve-bulk', validateBody(bulkApproveSchema), async (req, res, next) => {
  try {
    const { reminderIds } = req.body as z.infer<typeof bulkApproveSchema>;
    const result = await approveRemindersBulk(req.user!.userId, req.user!.userId, reminderIds);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.put('/:id', validateBody(updateSchema), async (req, res, next) => {
  try {
    const result = await updateReminder(
      req.user!.userId,
      req.user!.userId,
      req.params.id,
      req.body as z.infer<typeof updateSchema>
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.post('/:id/approve', async (req, res, next) => {
  try {
    const result = await approveReminder(req.user!.userId, req.user!.userId, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const result = await cancelReminder(req.user!.userId, req.user!.userId, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

remindersRouter.post('/:id/open-whatsapp', async (req, res, next) => {
  try {
    const result = await openReminderInWhatsApp(
      req.user!.userId,
      req.user!.userId,
      req.params.id
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
