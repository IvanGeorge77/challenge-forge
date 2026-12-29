import { Router } from 'express';
import {
  createTask,
  getTasksForChallenge,
  updateTask,
  deleteTask,
  createTaskSchema,
  updateTaskSchema,
} from '../services/task.service';

const router = Router();

// POST /api/challenges/:challengeId/tasks — Add task to challenge
router.post(
  '/:challengeId/tasks',
  async (req, res) => {
    const task = await createTask(
      req.params.challengeId,
      req.user.id,
      createTaskSchema.parse(req.body)
    );
    res.status(201).json(task);
  }
);

// GET /api/challenges/:challengeId/tasks — List tasks
router.get(
  '/:challengeId/tasks',
  async (req, res) => {
    const tasks = await getTasksForChallenge(
      req.params.challengeId,
      req.user.id
    );
    res.json(tasks);
  }
);

// PUT /api/challenges/tasks/:id — Update task (mounted under /api/challenges but uses task ID)
router.put(
  '/tasks/:id',
  async (req, res) => {
    const task = await updateTask(req.params.id, req.user.id, updateTaskSchema.parse(req.body));
    res.json(task);
  }
);

// DELETE /api/challenges/tasks/:id — Delete task
router.delete(
  '/tasks/:id',
  async (req, res) => {
    await deleteTask(req.params.id, req.user.id);
    res.status(204).send();
  }
);

export default router;
