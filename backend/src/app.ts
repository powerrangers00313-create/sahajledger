import fs from 'fs';
import path from 'path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { errorHandler } from './middleware/errorHandler';
import { activityRouter } from './modules/activity/activity.routes';
import { authRouter } from './modules/auth/auth.routes';
import { backupRouter } from './modules/backup/backup.routes';
import { collectionsRouter } from './modules/collections/collections.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { groupsRouter } from './modules/groups/groups.routes';
import { membersRouter } from './modules/members/members.routes';
import { paymentsRouter } from './modules/payments/payments.routes';
import { payoutsRouter } from './modules/payouts/payouts.routes';
import { remindersRouter } from './modules/reminders/reminders.routes';
import { reportsRouter } from './modules/reports/reports.routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(500).json({ status: 'error', database: 'disconnected' });
    }
  });

  app.use('/api/activity', activityRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/backup', backupRouter);
  app.use('/api/collections', collectionsRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api/members', membersRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/payouts', payoutsRouter);
  app.use('/api/reminders', remindersRouter);
  app.use('/api/reports', reportsRouter);

  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (env.NODE_ENV === 'production' && fs.existsSync(path.join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
