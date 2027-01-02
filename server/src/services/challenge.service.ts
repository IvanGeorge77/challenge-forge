import prisma from '../utils/prisma';
import { ChallengeStatus } from '@prisma/client';
import { daysBetween, shift } from '../utils/calendar';
import { AppError } from '../utils/errors';
import { refreshTotals, syncChallenge, withUser } from './progress.service';

// ============ VALIDATION SCHEMAS ============
import { z } from 'zod';
import { createTaskSchema } from './task.service';

export const createChallengeSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  description: z.string().max(500).optional(),
  strict: z.boolean().optional(),
  startDate: z.string().date().or(z.string().datetime()),
  tasks: z.array(createTaskSchema).min(1, 'At least one task is required'),
}).and(z.discriminatedUnion('duration', [
  z.object({ duration: z.enum(['7', '15', '30', '60', '90']) }),
  z.object({ duration: z.literal('custom'), endDate: z.string().date() }),
])).refine(data => data.duration !== 'custom' || data.endDate >= data.startDate.slice(0, 10), {
  path: ['endDate'], message: 'End date must be on or after the start date',
});

export const updateChallengeSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  status: z.literal('ARCHIVED').optional(),
  description: z.string().max(500).optional(),
});

// ============ SERVICE FUNCTIONS ============

export async function createChallenge(
  userId: string,
  data: z.infer<typeof createChallengeSchema>
) {
  const startDate = new Date(data.startDate.slice(0, 10));
  // The picker includes the final day. Scheduling uses an exclusive upper bound.
  const endDate = data.duration === 'custom'
    ? shift(new Date(data.endDate), 1)
    : shift(startDate, Number(data.duration));

  return withUser(userId, async (tx, today) => {
    const challenge = await tx.challenge.create({
      data: {
        userId,
        name: data.name,
        graceDaysTotal: data.strict ? 0 : 1,
        description: data.description,
        startDate,
        endDate,
        taskBlueprints: {
          create: data.tasks.map((task) => ({
            title: task.title,
            description: task.description,
            taskType: task.taskType,
            difficulty: task.difficulty,
            category: task.category,
            activeFromDate: startDate,
          })),
        },
      },
      include: {
        taskBlueprints: true,
      },
    });
    if (startDate <= today) {
      await syncChallenge(tx, challenge.id, today);
      await refreshTotals(tx, userId, today);
    }
    return tx.challenge.findUniqueOrThrow({
      where: { id: challenge.id }, include: { taskBlueprints: true },
    });
  });
}

export async function getChallenges(
  userId: string,
  status?: ChallengeStatus
) {
  return prisma.challenge.findMany({
    where: { userId, status },
    include: {
      taskBlueprints: true,
      _count: {
        select: {
          dailyTaskInstances: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getChallengeDetail(challengeId: string, userId: string, today: Date) {
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, userId },
    include: {
      taskBlueprints: true,
      dailyStats: {
        orderBy: { date: 'desc' },
        take: 7,
      },
    },
  });

  if (!challenge) {
    throw new AppError('Challenge not found', 404);
  }

  // Calculate progress
  const totalDays = daysBetween(challenge.endDate, challenge.startDate);
  const daysPassed = Math.min(
    Math.max(0, daysBetween(today, challenge.startDate) + 1),
    totalDays
  );

  const completedInstances = await prisma.dailyTaskInstance.count({
    where: {
      challengeId,
      completed: true,
    },
  });

  const totalInstances = await prisma.dailyTaskInstance.count({
    where: { challengeId },
  });

  return {
    ...challenge,
    progress: {
      totalDays,
      daysPassed: Math.max(0, daysPassed),
      daysRemaining: Math.max(0, totalDays - daysPassed),
      completedTasks: completedInstances,
      totalTasks: totalInstances,
      completionRate: totalInstances > 0
        ? Math.round((completedInstances / totalInstances) * 100)
        : 0,
    },
  };
}

export async function updateChallenge(
  challengeId: string,
  userId: string,
  data: z.infer<typeof updateChallengeSchema>
) {
  return withUser(userId, async (tx, today) => {
    const challenge = await tx.challenge.findFirst({ where: { id: challengeId, userId } });
    if (!challenge) throw new AppError('Challenge not found', 404);
    if (data.status && (challenge.status !== 'ACTIVE' || challenge.endDate <= today)) {
      throw new AppError('Only active challenges can be archived', 409);
    }
    return tx.challenge.update({ where: { id: challengeId }, data });
  });
}

export function deleteChallenge(challengeId: string, userId: string) {
  return withUser(userId, async (tx, today) => {
    await tx.challenge.delete({ where: { id: challengeId, userId } });
    await refreshTotals(tx, userId, today);
  });
}
