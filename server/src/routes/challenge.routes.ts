import { z } from 'zod';
import { Router } from 'express';
import {
  createChallenge,
  getChallenges,
  getChallengeDetail,
  updateChallenge,
  deleteChallenge,
  createChallengeSchema,
  updateChallengeSchema,
} from '../services/challenge.service';
import { ChallengeStatus } from '@prisma/client';

const router = Router();

// POST /api/challenges — Create a new challenge
router.post(
  '/',
  async (req, res) => {
    const challenge = await createChallenge(req.user.id, createChallengeSchema.parse(req.body));
    res.status(201).json(challenge);
  }
);

// GET /api/challenges — List user's challenges
router.get(
  '/',
  async (req, res) => {
    const status = z.nativeEnum(ChallengeStatus).optional().parse(req.query.status);
    const challenges = await getChallenges(req.user.id, status);
    res.json(challenges);
  }
);

// GET /api/challenges/:id — Get challenge detail
router.get(
  '/:id',
  async (req, res) => {
    const challenge = await getChallengeDetail(req.params.id, req.user.id, req.user.today);
    res.json(challenge);
  }
);

// PUT /api/challenges/:id — Update challenge
router.put(
  '/:id',
  async (req, res) => {
    const challenge = await updateChallenge(
      req.params.id,
      req.user.id,
      updateChallengeSchema.parse(req.body)
    );
    res.json(challenge);
  }
);

// DELETE /api/challenges/:id — Delete challenge
router.delete(
  '/:id',
  async (req, res) => {
    await deleteChallenge(req.params.id, req.user.id);
    res.status(204).send();
  }
);

export default router;
