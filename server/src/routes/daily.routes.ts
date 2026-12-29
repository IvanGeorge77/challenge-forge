import { Router } from 'express';
import {
  getTodayTasks,
  getHistory,
  saveNote,
  setTaskCompleted,
} from '../services/daily.service';
import { getDashboard } from '../services/dashboard.service';

const router = Router();

router.get('/:challengeId/history', async (req, res) => {
  res.json(await getHistory(req.user.id, req.user.today, req.params.challengeId));
});

router.put('/:instanceId/note', async (req, res) => {
  res.json(await saveNote(req.user.id, req.user.today, req.params.instanceId, req.body?.note));
});

// GET /api/daily — Get all tasks for today (across all challenges)
router.get(
  '/',
  async (req, res) => {
    const { id, today } = req.user;
    res.json(await getDashboard(id, today));
  }
);

// GET /api/daily/:challengeId — Get today's tasks for a specific challenge
router.get(
  '/:challengeId',
  async (req, res) => {
    const tasks = await getTodayTasks(req.user.id, req.user.today, req.params.challengeId);
    res.json({ tasks, missedDays: [] });
  }
);

// PUT /api/daily/:instanceId/complete — Mark task as completed
router.put(
  '/:instanceId/complete',
  async (req, res) => {
    const instance = await setTaskCompleted(req.params.instanceId, req.user.id, true);
    res.json(instance);
  }
);

// PUT /api/daily/:instanceId/uncomplete — Unmark task
router.put(
  '/:instanceId/uncomplete',
  async (req, res) => {
    const instance = await setTaskCompleted(req.params.instanceId, req.user.id, false);
    res.json(instance);
  }
);

export default router;
