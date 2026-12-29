import express from 'express';
import prisma from './utils/prisma';
import { ensureSchedule } from './services/progress.service';
import { requireAuth } from './middleware/auth';
import { clientOrigin } from './utils/origin';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';
import { errorHandler } from './middleware/errorHandler';
import challengeRoutes from './routes/challenge.routes';
import taskRoutes from './routes/task.routes';
import dailyRoutes from './routes/daily.routes';
import userRoutes from './routes/user.routes';
import statsRoutes from './routes/stats.routes';
import reportRoutes from './routes/report.routes';

const app = express();
const allowedOrigin = clientOrigin(process.env);

// Middleware
app.use(cors({
  origin: (origin, callback) => callback(null, origin === allowedOrigin),
  credentials: true,
  maxAge: 600,
}));
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/ready', async (_req, res) => {
  try {
    await prisma.user.findFirst({ select: { id: true } });
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'database unavailable' });
  }
});

// Authenticate once before dispatching to the routers.
app.use('/api', clerkMiddleware(), requireAuth);
app.use('/api', async (req, _res, next) => {
  if (req.method === 'GET') await ensureSchedule(req.user.id, req.user.today);
  next();
});
app.use('/api/user', userRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/challenges', taskRoutes);
app.use('/api/daily', dailyRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/challenges', reportRoutes);

// Error handler (must be last)
app.use(errorHandler);

export default app;
