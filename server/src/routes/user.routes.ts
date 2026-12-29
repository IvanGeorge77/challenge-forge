import { z } from 'zod';
import { validZone } from '../utils/calendar';
import { Router } from 'express';
import prisma from '../utils/prisma';

const router = Router();

// GET /api/user/profile — Get current user profile
router.get(
  '/profile',
  async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        productivityScore: true,
        globalStreak: true,
        longestGlobalStreak: true,
        timezone: true,
        createdAt: true,
        _count: {
          select: {
            challenges: true,
            dailyTaskInstances: true,
          },
        },
      },
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Count completed challenges
    const completedChallenges = await prisma.challenge.count({
      where: { userId: req.user.id, status: 'COMPLETED' },
    });

    const activeChallenges = await prisma.challenge.count({
      where: { userId: req.user.id, status: 'ACTIVE' },
    });

    const totalTasksCompleted = await prisma.dailyTaskInstance.count({
      where: { userId: req.user.id, completed: true },
    });

    res.json({
      ...user,
      today: req.user.today.toISOString().slice(0, 10),
      completedChallenges,
      activeChallenges,
      totalTasksCompleted,
    });
  }
);

// PUT /api/user/profile — Update profile
router.put(
  '/profile',
  async (req, res) => {
    const { name, timezone } = z.object({
      name: z.string().trim().max(100).optional(),
      timezone: z.string().refine(validZone, 'Invalid timezone').optional(),
    }).parse(req.body);

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(name !== undefined && { name }),
        ...(timezone !== undefined && { timezone }),
      },
    });

    res.json(user);
  }
);

export default router;
