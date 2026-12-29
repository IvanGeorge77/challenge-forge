import { Request, Response, NextFunction } from 'express';
import { getAuth } from '@clerk/express';
import prisma from '../utils/prisma';
import { calendarDay } from '../utils/calendar';

declare global {
  namespace Express {
    interface Request {
      user: { id: string; today: Date };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: 'Please sign in' });
    return;
  }

  const clerkId = auth.userId;
  const claims = auth.sessionClaims;
  const select = { id: true, timezone: true };
  const user = await prisma.user.findUnique({ where: { clerkId }, select })
    ?? await prisma.user.upsert({
      where: { clerkId },
      create: {
        clerkId,
        email: typeof claims?.email === 'string' ? claims.email : clerkId + '@clerk.user',
        name: typeof claims?.name === 'string' ? claims.name : null,
      },
      // A non-empty update allows a native conflict-safe PostgreSQL upsert.
      update: { clerkId },
      select,
    });

  const today = calendarDay(user.timezone);
  req.user = { id: user.id, today };
  next();
}
