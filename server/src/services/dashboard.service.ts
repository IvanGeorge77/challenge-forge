import prisma from '../utils/prisma';
import { dateKey, daysUntil, shift } from '../utils/calendar';
import { getTodayTasks } from './daily.service';
import { checkMissedDays } from './streak.service';
import { getOverviewStats } from './stats.service';

// Keep the activity grid aligned to Monday, including the partial current week.
export function getDashboard(id: string, today: Date) {
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const start = shift(today, -daysSinceMonday - 23 * 7);
  const date = { gte: start, lte: today };
  return prisma.$transaction(async tx => {
    const [tasks, missedDays, stats, upcoming, points, streakDays, user] = await Promise.all([
      getTodayTasks(id, today, undefined, tx),
      checkMissedDays(id, today, tx),
      getOverviewStats(id, today, tx),
      tx.challenge.findMany({
        where: { userId: id, status: 'ACTIVE', startDate: { gt: today } },
        select: { id: true, name: true, startDate: true },
        orderBy: { startDate: 'asc' },
      }),
      tx.dailyTaskInstance.groupBy({
        by: ['date'], where: { userId: id, date, completed: true }, _sum: { pointsEarned: true },
      }),
      tx.dailyTaskInstance.groupBy({
        by: ['date'], where: { userId: id, date, completed: true, taskBlueprint: { taskType: 'MANDATORY' } },
      }),
      tx.user.findUniqueOrThrow({ where: { id }, select: { name: true, timezone: true } }),
    ]);
    const scores = new Map(points.map(p => [+p.date, p._sum.pointsEarned ?? 0]));
    const streak = new Set(streakDays.map(d => +d.date));
    const activity = daysUntil(start, shift(today, 1)).map(day => ({
      date: dateKey(day), points: scores.get(+day) ?? 0, contributed: streak.has(+day),
    }));
    return { tasks, missedDays, stats, upcoming, activity, user };
  }, { isolationLevel: 'RepeatableRead' });
}
