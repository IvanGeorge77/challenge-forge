import { z } from 'zod';
import { Router } from 'express';
import {
  getHeatmapData,
  getOverviewStats,
  getCategoryBreakdown,
  getDifficultyBreakdown,
} from '../services/stats.service';
import { applyGraceDay } from '../services/streak.service';
import { predictChallengeCompletion } from '../services/prediction.service';

const router = Router();

// GET /api/stats/overview — Aggregated stats across all challenges
router.get(
  '/overview',
  async (req, res) => {
    const stats = await getOverviewStats(req.user.id, req.user.today);
    res.json(stats);
  }
);

// GET /api/stats/categories — Category breakdown
router.get(
  '/categories',
  async (req, res) => {
    const breakdown = await getCategoryBreakdown(req.user.id);
    res.json(breakdown);
  }
);

// GET /api/stats/difficulties — Difficulty breakdown
router.get(
  '/difficulties',
  async (req, res) => {
    const breakdown = await getDifficultyBreakdown(req.user.id);
    res.json(breakdown);
  }
);

// GET /api/stats/challenge/:id/heatmap — Heatmap data for a challenge
router.get(
  '/challenge/:id/heatmap',
  async (req, res) => {
    const heatmap = await getHeatmapData(req.params.id, req.user.id, req.user.today);
    res.json(heatmap);
  }
);

// POST /api/stats/challenge/:id/grace-day — Apply grace day
router.post(
  '/challenge/:id/grace-day',
  async (req, res) => {
    const { date } = z.object({ date: z.string().date() }).parse(req.body);
    const result = await applyGraceDay(
      req.params.id,
      req.user.id,
      new Date(date)
    );
    res.json(result);
  }
);

// GET /api/stats/challenge/:id/prediction — Prediction for challenge
router.get(
  '/challenge/:id/prediction',
  async (req, res) => {
    const prediction = await predictChallengeCompletion(
      req.params.id,
      req.user.id,
      req.user.today
    );
    res.json(prediction);
  }
);

export default router;
