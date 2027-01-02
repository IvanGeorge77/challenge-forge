import type { Prisma } from '@prisma/client';
import { AppError } from '../utils/errors';
import prisma from '../utils/prisma';
import { calendarDay, daysUntil, shift } from '../utils/calendar';
import { challengeTotals, streaks } from './scoring.service';

export type Tx = Prisma.TransactionClient;

// Lock only this account. Two requests for different tasks also share the
// user's score, so locking just the individual task would lose updates.
export function withUser<T>(userId: string, work: (tx: Tx, today: Date) => Promise<T>) {
  return prisma.$transaction(async tx => {
    const [user] = await tx.$queryRaw<{ timezone: string }[]>
      `SELECT timezone FROM users WHERE id = ${userId} FOR UPDATE`;
    if (!user) throw new AppError('User not found', 404);
    return work(tx, calendarDay(user.timezone));
  }, { timeout: 15000 });
}

export async function refreshTotals(tx: Tx, userId: string, today: Date) {
  const challenges = await tx.challenge.findMany({
    where: { userId },
    select: {
      id: true, status: true, currentStreak: true, longestStreak: true,
      dailyStats: { select: { date: true, score: true, streakContributed: true, graceDayUsed: true } },
    },
  });
  let productivityScore = 0;
  for (const challenge of challenges) {
    const { score, currentStreak, longestStreak } = challengeTotals(
      challenge.dailyStats, today, challenge.status === 'COMPLETED'
    );
    productivityScore += score;
    if (challenge.currentStreak !== currentStreak || challenge.longestStreak !== longestStreak) {
      await tx.challenge.update({
        where: { id: challenge.id }, data: { currentStreak, longestStreak },
      });
    }
  }

  const dates = await tx.dailyTaskInstance.groupBy({
    by: ['date'], where: { userId, completed: true, taskBlueprint: { taskType: 'MANDATORY' } },
  });
  // streaks deduplicates dates shared by multiple challenges or completed tasks.
  const protectedDates = challenges.flatMap(c => c.dailyStats.filter(d => d.graceDayUsed).map(d => d.date));
  const { current, longest } = streaks([...dates.map(d => d.date), ...protectedDates], today);
  await tx.user.update({
    where: { id: userId },
    data: { productivityScore, globalStreak: current, longestGlobalStreak: longest },
  });
}

export async function refreshDays(tx: Tx, challengeId: string, dates: Date[]) {
  if (!dates.length) return;
  const instances = await tx.dailyTaskInstance.findMany({
    where: { challengeId, date: { in: dates } },
    select: { date: true, completed: true, pointsEarned: true, taskBlueprint: { select: { taskType: true } } },
  });
  const grouped = new Map(dates.map(d => [+d, { total: 0, done: 0, score: 0 }]));
  for (const item of instances) {
    const day = grouped.get(+item.date)!;
    if (item.completed) day.score += item.pointsEarned;
    if (item.taskBlueprint.taskType === 'MANDATORY') {
      day.total++;
      if (item.completed) day.done++;
    }
  }
  const rows = dates.map(date => {
    const { total, done, score } = grouped.get(+date)!;
    return {
      challengeId, date, score,
      completionRate: total ? done / total * 100 : 0,
      streakContributed: total > 0 && done === total,
    };
  });
  // New days (including skipped days) can be inserted in one round trip.
  const existing = await tx.dailyStats.findMany({
    where: { challengeId, date: { in: dates } }, select: { date: true },
  });
  const known = new Set(existing.map(row => +row.date));
  const missing = rows.filter(row => !known.has(+row.date));
  if (missing.length) await tx.dailyStats.createMany({ data: missing });
  for (const row of rows) {
    if (!known.has(+row.date)) continue;
    await tx.dailyStats.update({
      where: { challengeId_date: { challengeId, date: row.date } },
      data: { score: row.score, completionRate: row.completionRate, streakContributed: row.streakContributed },
    });
  }
}

export async function syncChallenge(tx: Tx, id: string, today: Date, rebuild = false) {
  const challenge = await tx.challenge.findUniqueOrThrow({
    where: { id },
    include: {
      taskBlueprints: { select: { id: true, activeFromDate: true } },
      dailyStats: { select: { date: true } },
    },
  });
  const { startDate, endDate, userId } = challenge;
  const known = new Set(challenge.dailyStats.map(row => +row.date));
  const dates = daysUntil(startDate, endDate).filter(d => d <= today && (rebuild || !known.has(+d)));
  const tasks = dates.flatMap(date => challenge.taskBlueprints
    .filter(bp => bp.activeFromDate <= date)
    .map(bp => ({ userId, challengeId: id, taskBlueprintId: bp.id, date })));
  if (tasks.length) await tx.dailyTaskInstance.createMany({ data: tasks, skipDuplicates: true });
  await refreshDays(tx, id, dates);
  if (endDate <= today && challenge.status === 'ACTIVE') {
    await tx.challenge.update({ where: { id }, data: { status: 'COMPLETED' } });
  }
}

// Check for rollover before any dashboard, analytics, or report read.
// Recheck under the lock because several pages can load concurrently.
export async function ensureSchedule(userId: string, today: Date) {
  const pending = (db: Tx, day: Date) => db.challenge.findMany({
    where: {
      userId, status: 'ACTIVE', startDate: { lte: day },
      OR: [{ endDate: { lte: day } }, { dailyStats: { none: { date: day } } }],
    },
    select: { id: true },
  });
  const [stale, due] = await Promise.all([prisma.user.findFirst({
    where: {
      id: userId, globalStreak: { gt: 0 },
      challenges: { none: { dailyStats: { some: { graceDayUsed: true, date: { gte: shift(today, -1) } } } } },
      dailyTaskInstances: { none: {
        date: { gte: shift(today, -1) }, completed: true, taskBlueprint: { taskType: 'MANDATORY' },
      } },
    }, select: { id: true },
  }), pending(prisma, today)]);
  if (!stale && !due.length) return;
  await withUser(userId, async (tx, day) => {
    const challenges = await pending(tx, day);
    for (const challenge of challenges) await syncChallenge(tx, challenge.id, day);
    if (stale || challenges.length) await refreshTotals(tx, userId, day);
  });
}
