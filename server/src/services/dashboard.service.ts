import prisma from '../utils/prisma';
import { getTodayTasks } from './daily.service';
import { checkMissedDays } from './streak.service';
import { getOverviewStats } from './stats.service';

// Consistent snapshot even if a second tab toggles a task during the read.
export function getDashboard(id: string, today: Date) {
  return prisma.$transaction(async tx => {
    const [tasks, missedDays, stats, upcoming] = await Promise.all([
      getTodayTasks(id, today, undefined, tx),
      checkMissedDays(id, today, tx),
      getOverviewStats(id, today, tx),
      tx.challenge.findMany({
        where: { userId: id, status: 'ACTIVE', startDate: { gt: today } },
        select: { id: true, name: true, startDate: true },
        orderBy: { startDate: 'asc' },
      }),
    ]);
    return { tasks, missedDays, stats, upcoming };
  }, { isolationLevel: 'RepeatableRead' });
}
