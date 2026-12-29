import { z } from 'zod';
import { dateKey, daysBetween } from '../utils/calendar';
import type { Tx } from './progress.service';
import prisma from '../utils/prisma';
import { AppError } from '../utils/errors';
import { getPoints } from './scoring.service';
import { refreshDays, refreshTotals, withUser } from './progress.service';

export async function getTodayTasks(userId: string, today: Date, challengeId?: string, db: Tx = prisma) {
  // Fetch today's instances with blueprint details
  const instances = await db.dailyTaskInstance.findMany({
    where: {
      userId,
      date: today,
      challenge: { status: 'ACTIVE', startDate: { lte: today }, endDate: { gt: today } },
      ...(challengeId ? { challengeId } : {}),
    },
    include: {
      taskBlueprint: {
        select: {
          title: true,
          description: true,
          taskType: true,
          difficulty: true,
          category: true,
        },
      },
      challenge: {
        select: {
          id: true,
          name: true,
          startDate: true,
          endDate: true,
        },
      },
    },
    orderBy: [
      { challenge: { createdAt: 'asc' } },
      { taskBlueprint: { createdAt: 'asc' } },
      { id: 'asc' },
    ],
  });

  // Group by challenge
  const grouped: Record<string, {
    challengeId: string;
    challengeName: string;
    tasks: typeof instances;
    mandatoryCompleted: number;
    mandatoryTotal: number;
    completionRate: number;
  }> = {};

  for (const instance of instances) {
    const cId = instance.challengeId;
    if (!grouped[cId]) {
      grouped[cId] = {
        challengeId: cId,
        challengeName: instance.challenge.name,
        tasks: [],
        mandatoryCompleted: 0,
        mandatoryTotal: 0,
        completionRate: 0,
      };
    }
    grouped[cId].tasks.push(instance);

    if (instance.taskBlueprint.taskType === 'MANDATORY') {
      grouped[cId].mandatoryTotal++;
      if (instance.completed) {
        grouped[cId].mandatoryCompleted++;
      }
    }
  }

  // Calculate completion rates
  for (const group of Object.values(grouped)) {
    group.completionRate = group.mandatoryTotal > 0
      ? Math.round((group.mandatoryCompleted / group.mandatoryTotal) * 100)
      : 0;
  }

  return Object.values(grouped);
}

export function setTaskCompleted(instanceId: string, userId: string, completed: boolean) {
  return withUser(userId, async (tx, today) => {
    const instance = await tx.dailyTaskInstance.findFirst({
      where: { id: instanceId, userId },
      include: { taskBlueprint: true, challenge: true },
    });
    if (!instance) throw new AppError('Task instance not found', 404);
    const { challenge, challengeId, date } = instance;
    if (+date !== +today || challenge.status !== 'ACTIVE' ||
        challenge.startDate > today || challenge.endDate <= today) {
      throw new AppError("Only today's active tasks can be changed", 409);
    }
    if (instance.completed === completed) return instance;
    const result = await tx.dailyTaskInstance.update({
      where: { id: instanceId },
      data: {
        completed, completedAt: completed ? new Date() : null,
        pointsEarned: completed ? getPoints(instance.taskBlueprint.difficulty) : 0,
      },
      include: { taskBlueprint: true, challenge: true },
    });
    await refreshDays(tx, challengeId, [date]);
    await refreshTotals(tx, userId, today);
    return result;
  });
}

export async function saveNote(userId: string, today: Date, id: string, input: unknown) {
  const note = z.string().max(2000).parse(input).trim() || null;
  const result = await prisma.dailyTaskInstance.updateMany({
    where: { id, userId, date: today, challenge: { status: 'ACTIVE' } },
    data: { note },
  });
  if (!result.count) throw new AppError('Task unavailable for today. Refresh your dashboard.', 404);
  return { note };
}

export async function getHistory(userId: string, today: Date, id: string) {
  const challenge = await prisma.challenge.findFirst({
    where: { id, userId },
    select: {
      startDate: true,
      dailyStats: { where: { graceDayUsed: true }, select: { date: true } },
      dailyTaskInstances: {
        where: { userId, date: { lte: today } },
        orderBy: [{ date: 'desc' }, { taskBlueprint: { createdAt: 'asc' } }, { id: 'asc' }],
        select: { id: true, date: true, completed: true, note: true,
          taskBlueprint: { select: { title: true, taskType: true } } },
      },
    },
  });
  if (!challenge) throw new AppError('Challenge not found', 404);
  const grace = new Set(challenge.dailyStats.map(row => dateKey(row.date)));
  type Activity = { id: string; title: string; status: string; note: string | null };
  const days = new Map<string, { date: string; day: number; grace: boolean; tasks: Activity[] }>();
  for (const row of challenge.dailyTaskInstances) {
    const date = dateKey(row.date);
    const group = days.get(date) ?? {
      date, day: daysBetween(row.date, challenge.startDate) + 1, grace: grace.has(date), tasks: [],
    };
    const status = row.completed ? 'Completed' : +row.date === +today ? 'Pending'
      : row.taskBlueprint.taskType === 'OPTIONAL' ? 'Skipped' : 'Failed';
    group.tasks.push({ id: row.id, title: row.taskBlueprint.title, status, note: row.note });
    days.set(date, group);
  }
  return Array.from(days.values());
}
