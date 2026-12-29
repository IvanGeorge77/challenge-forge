import type { Tx } from './progress.service';
import prisma from '../utils/prisma';
import { daysUntil, shift } from '../utils/calendar';
import { AppError } from '../utils/errors';

// ============ HEATMAP ============

/**
 * Get heatmap data for a challenge — array of { date, completionRate, score }.
 */
export async function getHeatmapData(challengeId: string, userId: string, today: Date) {
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, userId },
  });

  if (!challenge) {
    throw new AppError('Challenge not found', 404);
  }

  const endDate = challenge.endDate <= today ? challenge.endDate : shift(today, 1);

  // Get all daily stats
  const stats = await prisma.dailyStats.findMany({
    where: { challengeId },
    orderBy: { date: 'asc' },
  });

  // Build complete date range with fill for missing days
  const allDays = daysUntil(challenge.startDate, endDate);

  const statsMap = new Map(
    stats.map((s) => [s.date.toISOString().split('T')[0], s])
  );

  return allDays.map((day) => {
    const key = day.toISOString().split('T')[0];
    const stat = statsMap.get(key);
    return {
      date: key,
      completionRate: stat?.completionRate ?? 0,
      score: stat?.score ?? 0,
      streakContributed: stat?.streakContributed ?? false,
      graceDayUsed: stat?.graceDayUsed ?? false,
    };
  });
}

// ============ OVERVIEW STATS ============

/**
 * Get aggregated stats across all challenges for a user.
 */
type Counts = { mandatoryTotal: number; mandatoryCompleted: number };

export async function getOverviewStats(userId: string, today: Date, db: Tx = prisma, groups?: Counts[]) {
  // Dashboard requests have already loaded today's tasks. The separate analytics
  // endpoint can count mandatory rows without fetching individual task records.
  const totals = groups
    ? groups.map(g => ({ total: g.mandatoryTotal, done: g.mandatoryCompleted }))
    : (await db.dailyTaskInstance.groupBy({
        by: ['completed'],
        where: { userId, date: today, challenge: { status: 'ACTIVE' }, taskBlueprint: { taskType: 'MANDATORY' } },
        _count: true,
      })).map(g => ({ total: g._count, done: g.completed ? g._count : 0 }));
  const todayTotalTasks = totals.reduce((n, g) => n + g.total, 0);
  const todayCompletedTasks = totals.reduce((n, g) => n + g.done, 0);
  const [counts, totalTasksCompleted, average, profile] = await Promise.all([
    db.challenge.groupBy({ by: ['status'], where: { userId }, _count: true }),
    db.dailyTaskInstance.count({ where: { userId, completed: true } }),
    db.dailyStats.aggregate({
      where: { challenge: { userId }, date: { gte: shift(today, -6), lte: today } },
      _avg: { completionRate: true },
    }),
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { productivityScore: true, globalStreak: true, longestGlobalStreak: true },
    }),
  ]);
  return {
    today: today.toISOString().slice(0, 10),
    activeChallenges: counts.find(c => c.status === 'ACTIVE')?._count ?? 0,
    completedChallenges: counts.find(c => c.status === 'COMPLETED')?._count ?? 0,
    totalChallenges: counts.reduce((n, c) => n + c._count, 0),
    totalTasksCompleted, todayCompletedTasks, todayTotalTasks,
    todayCompletion: todayTotalTasks ? Math.round(todayCompletedTasks / todayTotalTasks * 100) : 0,
    last7DayAverage: Math.round(average._avg.completionRate ?? 0),
    ...profile,
  };
}

// ============ CATEGORY & DIFFICULTY BREAKDOWN ============

export async function getCategoryBreakdown(userId: string) {
  const instances = await prisma.dailyTaskInstance.findMany({
    where: { userId },
    include: {
      taskBlueprint: {
        select: { category: true, taskType: true },
      },
    },
  });

  const categories: Record<string, { total: number; completed: number }> = {};

  for (const inst of instances) {
    const cat = inst.taskBlueprint.category;
    if (!categories[cat]) {
      categories[cat] = { total: 0, completed: 0 };
    }
    categories[cat].total++;
    if (inst.completed) {
      categories[cat].completed++;
    }
  }

  return Object.entries(categories).map(([category, data]) => ({
    category,
    total: data.total,
    completed: data.completed,
    completionRate: data.total > 0
      ? Math.round((data.completed / data.total) * 100)
      : 0,
  }));
}

export async function getDifficultyBreakdown(userId: string) {
  const instances = await prisma.dailyTaskInstance.findMany({
    where: { userId },
    include: {
      taskBlueprint: {
        select: { difficulty: true },
      },
    },
  });

  const difficulties: Record<string, { total: number; completed: number }> = {};

  for (const inst of instances) {
    const diff = inst.taskBlueprint.difficulty;
    if (!difficulties[diff]) {
      difficulties[diff] = { total: 0, completed: 0 };
    }
    difficulties[diff].total++;
    if (inst.completed) {
      difficulties[diff].completed++;
    }
  }

  return Object.entries(difficulties).map(([difficulty, data]) => ({
    difficulty,
    total: data.total,
    completed: data.completed,
    completionRate: data.total > 0
      ? Math.round((data.completed / data.total) * 100)
      : 0,
  }));
}
