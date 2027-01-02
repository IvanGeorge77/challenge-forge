import type { Tx } from './progress.service';
import prisma from '../utils/prisma';
import { AppError } from '../utils/errors';
import { dateKey, shift } from '../utils/calendar';
import { refreshTotals, withUser } from './progress.service';

function eligible(userId: string, date: Date, today: Date) {
  return {
    userId, graceDaysTotal: { gt: 0 }, status: 'ACTIVE' as const, startDate: { lte: date }, endDate: { gt: today },
    taskBlueprints: { some: { taskType: 'MANDATORY' as const, activeFromDate: { lte: date } } },
    dailyTaskInstances: { none: { date, completed: true, taskBlueprint: { taskType: 'MANDATORY' as const } } },
    dailyStats: { none: { date, OR: [{ graceDayUsed: true }, { streakContributed: true }, { completionRate: { gt: 0 } }] } },
  };
}

export async function checkMissedDays(userId: string, today: Date, db: Tx = prisma) {
  const date = shift(today, -1);
  const [missed, adjacent] = await Promise.all([
    db.challenge.findMany({ where: eligible(userId, date, today) }),
    adjacentGrace(db, userId, date),
  ]);
  return missed.map(c => ({
    challengeId: c.id, challengeName: c.name, date: dateKey(date),
    consecutive: !!adjacent,
    graceDaysRemaining: c.graceDaysTotal - c.graceDaysUsed,
  }));
}

function adjacentGrace(db: Tx, userId: string, date: Date) {
  return db.dailyStats.findFirst({
    where: { challenge: { userId }, graceDayUsed: true, date: { in: [shift(date, -1), shift(date, 1)] } },
    select: { date: true },
  });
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

    if (await adjacentGrace(tx, userId, date)) {
      throw new AppError('Grace days cannot be used on consecutive dates', 409);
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
