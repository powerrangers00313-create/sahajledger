import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { requireAuth } from '../../middleware/auth';
import { serializeBigInts } from '../../utils/money';

export const activityRouter = Router();

activityRouter.use(requireAuth);

activityRouter.get('/', async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
    const where: { userId: string; entityType?: string } = {
      userId: req.user!.userId,
    };

    if (category && category !== 'ALL') {
      where.entityType = category;
    }

    const logs = await prisma.activityLog.findMany({
      where,
      include: {
        user: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    res.json(serializeBigInts({ logs }));
  } catch (err) {
    next(err);
  }
});
