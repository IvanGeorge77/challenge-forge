import type { Tx } from './progress.service';
import prisma from '../utils/prisma';
import { AppError } from '../utils/errors';
import { dateKey, shift } from '../utils/calendar';
import { refreshTotals, withUser } from './progress.service';

function eligible(userId: string, date: Date, today: Date) {
  return {
    userId, status: 'ACTIVE' as const, startDate: { lte: date }, endDate: { gt: today },
    taskBlueprints: { some: { taskType: 'MANDATORY' as const, activeFromDate: { lte: date } } },
    dailyTaskInstances: { none: { date, completed: true, taskBlueprint: { taskType: 'MANDATORY' as const } } },
    dailyStats: { none: { date, OR: [{ graceDayUsed: true }, { streakContributed: true }, { completionRate: { gt: 0 } }] } },
  };
}

export async function checkMissedDays(userId: string, today: Date, db: Tx = prisma) {
  const date = shift(today, -1);
  const missed = await db.challenge.findMany({ where: eligible(userId, date, today) });
  return missed.map(c => ({
    challengeId: c.id, challengeName: c.name, date: dateKey(date),
    graceDaysRemaining: c.graceDaysTotal - c.graceDaysUsed,
  }));
}

export function applyGraceDay(challengeId: string, userId: string, date: Date) {
  return withUser(userId, async (tx, today) => {
    if (+date !== +shift(today, -1)) throw new AppError('Only yesterday can use a grace day');
    const challenge = await tx.challenge.findFirst({
      where: { id: challengeId, ...eligible(userId, date, today) },
    });
    if (!challenge) throw new AppError('Day is not eligible for grace', 409);
    if (challenge.graceDaysUsed >= challenge.graceDaysTotal) {
      throw new AppError('No grace days remaining', 409);
    }

    await tx.dailyStats.upsert({
      where: { challengeId_date: { challengeId, date } },
      create: { challengeId, date, graceDayUsed: true, streakContributed: true },
      update: { graceDayUsed: true, streakContributed: true },
    });
    await tx.challenge.update({
      where: { id: challengeId }, data: { graceDaysUsed: { increment: 1 } },
    });
    await refreshTotals(tx, userId, today);
    return tx.challenge.findUniqueOrThrow({
      where: { id: challengeId },
      select: { graceDaysUsed: true, graceDaysTotal: true, currentStreak: true, longestStreak: true },
    });
  });
}
