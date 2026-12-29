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
export async function getOverviewStats(userId: string, today: Date, db: Tx = prisma) {
  const challenges = await db.challenge.findMany({
    where: { userId },
    select: {
      id: true,
      status: true,
      currentStreak: true,
      longestStreak: true,
    },
  });

  const activeChallenges = challenges.filter((c) => c.status === 'ACTIVE');
  const completedChallenges = challenges.filter((c) => c.status === 'COMPLETED');

  // Total tasks completed
  const totalCompleted = await db.dailyTaskInstance.count({
    where: { userId, completed: true },
  });

  // Today's stats
  const todayInstances = await db.dailyTaskInstance.findMany({
    where: { userId, date: today, challenge: { status: 'ACTIVE' } },
    include: { taskBlueprint: { select: { taskType: true } } },
  });

  const todayMandatory = todayInstances.filter(
    (i) => i.taskBlueprint.taskType === 'MANDATORY'
  );
  const todayCompleted = todayMandatory.filter((i) => i.completed).length;
  const todayCompletion = todayMandatory.length > 0
    ? Math.round((todayCompleted / todayMandatory.length) * 100)
    : 0;

  // Last 7 days average
  const last7Start = shift(today, -6);
  const last7Stats = await db.dailyStats.findMany({
    where: {
      challengeId: { in: challenges.map((c) => c.id) },
      date: { gte: last7Start, lte: today },
    },
  });

  const last7Avg = last7Stats.length > 0
    ? Math.round(
        last7Stats.reduce((sum, s) => sum + s.completionRate, 0) / last7Stats.length
      )
    : 0;

  // User profile data
  const user = await db.user.findFirst({
    where: { id: userId },
    select: {
      productivityScore: true,
      globalStreak: true,
      longestGlobalStreak: true,
    },
  });

  return {
    today: today.toISOString().slice(0, 10),
    activeChallenges: activeChallenges.length,
    completedChallenges: completedChallenges.length,
    totalChallenges: challenges.length,
    totalTasksCompleted: totalCompleted,
    todayCompletion,
    todayCompletedTasks: todayCompleted,
    todayTotalTasks: todayMandatory.length,
    last7DayAverage: last7Avg,
    productivityScore: user?.productivityScore ?? 0,
    globalStreak: user?.globalStreak ?? 0,
    longestGlobalStreak: user?.longestGlobalStreak ?? 0,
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
