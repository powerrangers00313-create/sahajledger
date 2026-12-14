import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import {
  allocateMemberAdvance,
  generatePaymentReceiptPdf,
  getPaymentContext,
  listPayments,
  recordPayment,
  reversePayment,
} from './payments.service';

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth);

const recordPaymentSchema = z.object({
  memberId: z.string().min(1),
  monthNumber: z.coerce.number().int().min(1).max(120),
  amountRupees: z.coerce.number().positive('Amount must be greater than 0'),
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER']),
  upiReference: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8).max(120),
  paymentDate: z.string().optional(),
});

const allocateAdvanceSchema = z.object({
  memberId: z.string().min(1),
  monthNumber: z.coerce.number().int().min(1).max(120),
  amountRupees: z.coerce.number().positive(),
  idempotencyKey: z.string().min(8).max(120),
  notes: z.string().max(500).optional(),
});

const reversePaymentSchema = z.object({
  reason: z.string().min(3, 'Reversal reason is required').max(500),
});

paymentsRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const method = typeof req.query.method === 'string' ? req.query.method : undefined;
    const result = await listPayments(req.user!.userId, { search, status, method });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

paymentsRouter.get('/context', async (req, res, next) => {
  try {
    const memberId = String(req.query.memberId || '');
    const monthNumber = Number(req.query.monthNumber || 1);
    const result = await getPaymentContext(req.user!.userId, memberId, monthNumber);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post('/', validateBody(recordPaymentSchema), async (req, res, next) => {
  try {
    const result = await recordPayment(
      req.user!.userId,
      req.user!.userId,
      req.body as z.infer<typeof recordPaymentSchema>
    );
    res.status(result.duplicatePrevented ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post(
  '/allocate-advance',
  validateBody(allocateAdvanceSchema),
  async (req, res, next) => {
    try {
      const result = await allocateMemberAdvance(
        req.user!.userId,
        req.user!.userId,
        req.body as z.infer<typeof allocateAdvanceSchema>
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

paymentsRouter.post(
  '/:id/reverse',
  validateBody(reversePaymentSchema),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof reversePaymentSchema>;
      const payment = await reversePayment(
        req.user!.userId,
        req.user!.userId,
        req.params.id,
        reason
      );
      res.json({ payment });
    } catch (err) {
      next(err);
    }
  }
);

paymentsRouter.get('/:id/receipt', async (req, res, next) => {
  try {
    const pdf = await generatePaymentReceiptPdf(req.user!.userId, req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="receipt-${req.params.id}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});
