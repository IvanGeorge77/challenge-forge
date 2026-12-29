import prisma from '../utils/prisma';
import { TaskType, Difficulty, Category } from '@prisma/client';
import { AppError } from '../utils/errors';
import { z } from 'zod';
import { refreshDays, refreshTotals, syncChallenge, withUser, Tx } from './progress.service';

// ============ VALIDATION ============

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100),
  description: z.string().max(300).optional(),
  taskType: z.nativeEnum(TaskType),
  difficulty: z.nativeEnum(Difficulty).default('EASY'),
  category: z.nativeEnum(Category).default('PERSONAL'),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(300).optional(),
  difficulty: z.nativeEnum(Difficulty).optional(),
  category: z.nativeEnum(Category).optional(),
});

// ============ SERVICE ============

async function activeChallenge(tx: Tx, id: string, userId: string, today: Date) {
  const challenge = await tx.challenge.findFirst({ where: { id, userId } });
  if (!challenge) throw new AppError('Challenge not found', 404);
  if (challenge.status !== 'ACTIVE' || challenge.endDate <= today) {
    throw new AppError('Only active challenges can be edited', 409);
  }
  return challenge;
}

export function createTask(challengeId: string, userId: string, data: z.infer<typeof createTaskSchema>) {
  return withUser(userId, async (tx, today) => {
    const challenge = await activeChallenge(tx, challengeId, userId, today);
    const activeFromDate = today > challenge.startDate ? today : challenge.startDate;
    const task = await tx.taskBlueprint.create({
      data: { ...data, challengeId, activeFromDate },
    });
    if (activeFromDate <= today) {
      await tx.dailyTaskInstance.create({
        data: { userId, challengeId, taskBlueprintId: task.id, date: today },
      });
      await syncChallenge(tx, challengeId, today);
      await refreshDays(tx, challengeId, [today]);
      await refreshTotals(tx, userId, today);
    }
    return task;
  });
}

export async function getTasksForChallenge(challengeId: string, userId: string) {
  const challenge = await prisma.challenge.findFirst({
    where: { id: challengeId, userId },
  });

  if (!challenge) {
    throw new AppError('Challenge not found', 404);
  }

  return prisma.taskBlueprint.findMany({
    where: { challengeId },
    orderBy: [
      { taskType: 'asc' }, // MANDATORY first
      { createdAt: 'asc' },
    ],
  });
}

export async function updateTask(
  taskId: string,
  userId: string,
  data: z.infer<typeof updateTaskSchema>
) {
  return withUser(userId, async (tx, today) => {
    const task = await tx.taskBlueprint.findUniqueOrThrow({ where: { id: taskId } });
    await activeChallenge(tx, task.challengeId, userId, today);
    return tx.taskBlueprint.update({ where: { id: taskId }, data });
  });
}

export function deleteTask(taskId: string, userId: string) {
  return withUser(userId, async (tx, today) => {
    const task = await tx.taskBlueprint.findUniqueOrThrow({ where: { id: taskId } });
    const { challengeId } = task;
    await activeChallenge(tx, challengeId, userId, today);
    if (await tx.taskBlueprint.count({ where: { challengeId } }) <= 1) {
      throw new AppError('A challenge must have at least one task');
    }
    await tx.taskBlueprint.delete({ where: { id: taskId } });
    await syncChallenge(tx, challengeId, today, true);
    await refreshTotals(tx, userId, today);
  });
}
