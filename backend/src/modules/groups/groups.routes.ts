import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { createGroup, getActiveGroup, updateGroupSettings } from './groups.service';

export const groupsRouter = Router();

groupsRouter.use(requireAuth);

const groupSchema = z.object({
  name: z.string().min(2).max(120),
  totalMembers: z.coerce.number().int().min(2).max(200),
  durationMonths: z.coerce.number().int().min(2).max(120),
  basicInstallmentRupees: z.coerce.number().int().positive(),
  additionalContributionRupees: z.coerce.number().int().nonnegative(),
  collectorCommissionRupees: z.coerce.number().int().nonnegative(),
  startDate: z.string().min(1),
  collectionDay: z.coerce.number().int().min(1).max(28),
});

groupsRouter.get('/active', async (req, res, next) => {
  try {
    const group = await getActiveGroup(req.user!.userId);
    res.json({ group });
  } catch (err) {
    next(err);
  }
});

groupsRouter.post('/', validateBody(groupSchema), async (req, res, next) => {
  try {
    const group = await createGroup(req.user!.userId, req.body as z.infer<typeof groupSchema>);
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
});

groupsRouter.put('/:id', validateBody(groupSchema.partial()), async (req, res, next) => {
  try {
    const group = await updateGroupSettings(
      req.user!.userId,
      req.params.id,
      req.body as Partial<z.infer<typeof groupSchema>>
    );
    res.json({ group });
  } catch (err) {
    next(err);
  }
});
