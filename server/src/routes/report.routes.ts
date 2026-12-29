import { Router } from 'express';
import { getOrGenerateReport } from '../services/report.service';

const router = Router();

// GET /api/challenges/:id/report — Get or generate challenge report
router.get(
  '/:id/report',
  async (req, res) => {
    const report = await getOrGenerateReport(req.params.id, req.user.id);
    res.json(report);
  }
);

export default router;
