import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  createMember,
  getMemberProfile,
  listMembers,
  setMemberArchiveState,
  updateMember,
} from './members.service';

export const membersRouter = Router();

membersRouter.use(requireAuth);

const memberCreateSchema = z.object({
  fullName: z.string().min(2, 'Full name is required').max(120),
  mobile: z.string().regex(/^[0-9]{10}$/, 'Enter a valid 10-digit mobile number'),
  address: z.string().max(500).optional(),
  joiningDate: z.string().min(1, 'Joining date is required'),
  assignedPayoutMonth: z.coerce.number().int().min(1).max(120).nullable().optional(),
  notes: z.string().max(1000).optional(),
});

const memberUpdateSchema = memberCreateSchema.partial();

membersRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : undefined;
    const result = await listMembers(req.user!.userId, {
      search,
      filter: filter as 'all' | 'active' | 'archived' | 'payout_received' | 'awaiting_payout',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

membersRouter.post('/', validateBody(memberCreateSchema), async (req, res, next) => {
  try {
    const member = await createMember(
      req.user!.userId,
      req.user!.userId,
      req.body as z.infer<typeof memberCreateSchema>
    );
    res.status(201).json({ member });
  } catch (err) {
    next(err);
  }
});

membersRouter.get('/:id', async (req, res, next) => {
  try {
    const profile = await getMemberProfile(req.user!.userId, req.params.id);
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

membersRouter.put('/:id', validateBody(memberUpdateSchema), async (req, res, next) => {
  try {
    const member = await updateMember(
      req.user!.userId,
      req.user!.userId,
      req.params.id,
      req.body as z.infer<typeof memberUpdateSchema>
    );
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

membersRouter.post('/:id/archive', async (req, res, next) => {
  try {
    const member = await setMemberArchiveState(
      req.user!.userId,
      req.user!.userId,
      req.params.id,
      true
    );
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

membersRouter.post('/:id/restore', async (req, res, next) => {
  try {
    const member = await setMemberArchiveState(
      req.user!.userId,
      req.user!.userId,
      req.params.id,
      false
    );
    res.json({ member });
  } catch (err) {
    next(err);
  }
});
