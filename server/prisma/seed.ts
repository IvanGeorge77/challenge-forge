import prisma from '../src/utils/prisma';
import { calendarDay, shift, daysUntil } from '../src/utils/calendar';
import { refreshDays, refreshTotals, syncChallenge } from '../src/services/progress.service';
import { getPoints } from '../src/services/scoring.service';

const samples = [
  {
    name: '30-Day DSA Challenge', description: 'Master data structures and algorithms through daily practice',
    duration: 30, started: 10, graceDaysTotal: 2,
    tasks: [
      { title: 'Solve 2 LeetCode problems', taskType: 'MANDATORY' as const, difficulty: 'MEDIUM' as const, category: 'LEARNING' as const },
      { title: 'Review yesterday\'s solutions', taskType: 'MANDATORY' as const, difficulty: 'EASY' as const, category: 'LEARNING' as const },
      { title: 'Watch a topic video (30 min)', taskType: 'MANDATORY' as const, difficulty: 'EASY' as const, category: 'LEARNING' as const },
      { title: 'Practice competitive programming', taskType: 'OPTIONAL' as const, difficulty: 'HARD' as const, category: 'LEARNING' as const },
    ],
  },
  {
    name: '15-Day Fitness Sprint', description: 'Get fit with daily workouts and healthy habits',
    duration: 15, started: 3, graceDaysTotal: 1,
    tasks: [
      { title: '30 min workout', taskType: 'MANDATORY' as const, difficulty: 'MEDIUM' as const, category: 'FITNESS' as const },
      { title: 'Drink 3L water', taskType: 'MANDATORY' as const, difficulty: 'EASY' as const, category: 'HEALTH' as const },
      { title: '10 min meditation', taskType: 'OPTIONAL' as const, difficulty: 'EASY' as const, category: 'HEALTH' as const },
    ],
  },
  {
    name: 'Reading Habit Builder', description: 'Read for at least 30 minutes every day',
    duration: 15, started: 20, graceDaysTotal: 1,
    tasks: [
      { title: 'Read 30 pages', taskType: 'MANDATORY' as const, difficulty: 'MEDIUM' as const, category: 'PERSONAL' as const },
      { title: 'Write book notes', taskType: 'OPTIONAL' as const, difficulty: 'EASY' as const, category: 'LEARNING' as const },
    ],
  },
];

export async function seedDemo() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seed is for development only');
  const clerkId = 'demo_user_001';
  const timezone = 'Asia/Kolkata';
  const today = calendarDay(timezone);
  await prisma.$transaction(async tx => {
    const user = await tx.user.upsert({
      where: { clerkId }, update: { timezone },
      create: { clerkId, email: 'demo@challengeforge.dev', name: 'Demo User', timezone },
    });
    const userId = user.id;
    await tx.challenge.deleteMany({ where: { userId } });

    for (const sample of samples) {
      const { name, description, duration, started, tasks, graceDaysTotal } = sample;
      const startDate = shift(today, -started);
      const endDate = shift(startDate, duration);
      const missed = shift(startDate, 5);
      const challenge = await tx.challenge.create({
        data: {
          userId, name, description, startDate, endDate, graceDaysTotal,
          graceDaysUsed: endDate <= today ? 1 : 0,
          taskBlueprints: { create: tasks.map(task => ({ ...task, activeFromDate: startDate })) },
        },
        include: { taskBlueprints: true },
      });
      const challengeId = challenge.id;
      await syncChallenge(tx, challengeId, today);
      for (const bp of challenge.taskBlueprints) {
        await tx.dailyTaskInstance.updateMany({
          where: { taskBlueprintId: bp.id, date: { lt: today, not: missed } },
          data: { completed: true, pointsEarned: getPoints(bp.difficulty) },
        });
      }
      await tx.$executeRaw`UPDATE daily_task_instances SET completed_at = date
        WHERE challenge_id = ${challengeId} AND completed`;
      await refreshDays(tx, challengeId, daysUntil(startDate, endDate < today ? endDate : today));
      if (endDate <= today) {
        await tx.dailyStats.update({
          where: { challengeId_date: { challengeId, date: missed } },
          data: { graceDayUsed: true, streakContributed: true },
        });
      }
    }
    await refreshTotals(tx, userId, today);
  }, { timeout: 15000 });
}

if (require.main === module) {
  seedDemo()
    .then(() => console.log('Demo account ready'))
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
