import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  assignPayoutRecipient,
  confirmPayout,
  generatePayoutReceiptPdf,
  listPayouts,
} from './payouts.service';

export const payoutsRouter = Router();

payoutsRouter.use(requireAuth);

const assignSchema = z.object({
  memberId: z.string().nullable(),
});

const confirmSchema = z.object({
  memberId: z.string().min(1),
  actualAmountRupees: z.coerce.number().positive(),
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER']),
  reference: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8).max(120),
});

payoutsRouter.get('/', async (req, res, next) => {
  try {
    const result = await listPayouts(req.user!.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

payoutsRouter.post('/:monthNumber/assign', validateBody(assignSchema), async (req, res, next) => {
  try {
    const monthNumber = Number(req.params.monthNumber);
    const { memberId } = req.body as z.infer<typeof assignSchema>;
    const result = await assignPayoutRecipient(
      req.user!.userId,
      req.user!.userId,
      monthNumber,
      memberId
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

payoutsRouter.post(
  '/:monthNumber/confirm',
  validateBody(confirmSchema),
  async (req, res, next) => {
    try {
      const monthNumber = Number(req.params.monthNumber);
      const result = await confirmPayout(
        req.user!.userId,
        req.user!.userId,
        monthNumber,
        req.body as z.infer<typeof confirmSchema>
      );
      res.status(result.duplicatePrevented ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

payoutsRouter.get('/:monthNumber/receipt', async (req, res, next) => {
  try {
    const monthNumber = Number(req.params.monthNumber);
    const pdf = await generatePayoutReceiptPdf(req.user!.userId, monthNumber);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="payout-month-${monthNumber}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});
