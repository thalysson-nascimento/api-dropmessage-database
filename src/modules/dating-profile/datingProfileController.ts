import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ensureAuthenticateUserAdmin } from '../../middlewares/ensureAuthenticateUserAdmin';
import { DatingProfileUseCase } from './datingProfileUseCase';
export const datingRoutes = Router();
datingRoutes.use(ensureAuthenticateUserAdmin);
const service = new DatingProfileUseCase();
const decisions = rateLimit({
  windowMs: 60_000,
  max: 60,
  keyGenerator: (r) => r.id_client,
  standardHeaders: true,
  legacyHeaders: false,
});
const comments = rateLimit({
  windowMs: 60_000,
  max: 10,
  keyGenerator: (r) => r.id_client,
  standardHeaders: true,
  legacyHeaders: false,
});
datingRoutes.get('/profile', async (req, res) =>
  res.json(await service.own(req.id_client))
);
datingRoutes.put('/profile', async (req, res) =>
  res.json(await service.save(req.id_client, req.body))
);
datingRoutes.put('/location', async (req, res) => {
  await service.location(req.id_client, req.body);
  res.sendStatus(204);
});
datingRoutes.get('/discover', async (req, res) =>
  res.json(await service.list(req.id_client, req.query.cursor))
);
datingRoutes.get('/likes', async (req, res) =>
  res.json(await service.list(req.id_client, req.query.cursor, true))
);
datingRoutes.get('/profiles/:hash', async (req, res) =>
  res.json(await service.detail(req.id_client, req.params.hash))
);
datingRoutes.post('/profiles/:hash/decision', decisions, async (req, res) =>
  res.json(await service.decide(req.id_client, req.params.hash, req.body))
);
datingRoutes.post('/profiles/:hash/comments', comments, async (req, res) => {
  await service.comment(req.id_client, req.params.hash, req.body);
  res.sendStatus(204);
});
datingRoutes.delete('/photos/:id', async (req, res) => {
  await service.removePhoto(req.id_client, req.params.id);
  res.sendStatus(204);
});
datingRoutes.get('/global-chat/unread-count', async (req, res) =>
  res.json(await service.unread(req.id_client))
);
datingRoutes.put('/global-chat/read', async (req, res) =>
  res.json(await service.read(req.id_client))
);
