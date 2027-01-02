import prisma from '../utils/prisma';
import { dateKey, daysUntil, shift } from '../utils/calendar';
import { getTodayTasks } from './daily.service';
import { checkMissedDays } from './streak.service';
import { getOverviewStats } from './stats.service';

// Keep the activity grid aligned to Monday, including the partial current week.
export function getDashboard(id: string, today: Date) {
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const start = shift(today, -daysSinceMonday - 23 * 7);
  return prisma.$transaction(async tx => {
    const tasks = await getTodayTasks(id, today, undefined, tx);
    const [missedDays, stats, upcoming, history, protectedDays, user] = await Promise.all([
      checkMissedDays(id, today, tx),
      getOverviewStats(id, today, tx, tasks),
      tx.challenge.findMany({
        where: { userId: id, status: 'ACTIVE', startDate: { gt: today } },
        select: { id: true, name: true, startDate: true },
        orderBy: { startDate: 'asc' },
      }),
      tx.$queryRaw<{ date: Date; points: number; contributed: boolean }[]>`
        SELECT i.date, SUM(i.points_earned)::int AS points,
               BOOL_OR(b.task_type = 'MANDATORY') AS contributed
        FROM daily_task_instances i
        JOIN task_blueprints b ON b.id = i.task_blueprint_id
        WHERE i.user_id = ${id} AND i.completed AND i.date BETWEEN ${start} AND ${today}
        GROUP BY i.date
      `,
      tx.dailyStats.findMany({
        where: { challenge: { userId: id }, graceDayUsed: true, date: { gte: start, lte: today } },
        select: { date: true },
      }),
      tx.user.findUniqueOrThrow({ where: { id }, select: { name: true, timezone: true } }),
    ]);
    const grace = new Set(protectedDays.map(row => +row.date));
    const byDate = new Map(history.map(row => [+row.date, row]));
    const activity = daysUntil(start, shift(today, 1)).map(day => {
      const row = byDate.get(+day);
      return { date: dateKey(day), grace: grace.has(+day), points: row?.points ?? 0, contributed: row?.contributed ?? false };
    });
    return { tasks, missedDays, stats, upcoming, activity, user };
  }, { isolationLevel: 'RepeatableRead' });
}
