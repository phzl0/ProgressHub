const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticateToken } = require('../../middleware/auth');
const { connectToDatabase } = require('../../db');
const { communityRateKey } = require('../../config/production');
const { githubClient, decryptToken } = require('../../services/github/client');
const service = require('../../services/community/environments');
const githubService = require('../../services/community/environment-github');
const { demoGithub } = require('../../services/community/local-demo-github');

function createRouter({
  database = connectToDatabase,
  github = (user) => user.localTestAccount ? demoGithub(user) : githubClient(decryptToken(user.githubToken))
} = {}) {
  const router = express.Router();
  router.use(authenticateToken, (req, res, next) =>
    req.user?.githubId
      ? next()
      : res.status(403).json({ error: 'Entre com GitHub.' })
  );
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (
      req.method !== 'GET' &&
      req.get('Origin') !==
        new URL(process.env.CLIENT || 'http://localhost:3000').origin
    )
      return res.status(403).json({ error: 'Origem não autorizada.' });
    next();
  });
  const passwordLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 10,
    keyGenerator: communityRateKey,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Aguarde 15 minutos.' }
  });
  router.post('/', passwordLimit);
  router.post('/:id/unlock', passwordLimit);
  const route = (method, path, handler) =>
    router[method](path, async (req, res) => {
      try {
        const result = await handler(await database(), req);
        if (req.method !== 'GET')
          await new Promise((resolve, reject) =>
            req.session.save((error) => (error ? reject(error) : resolve()))
          );
        res.json(result);
      } catch (error) {
        res
          .status(error.status || 503)
          .json({
            error: error.status
              ? error.message
              : 'Não foi possível concluir. Confira a conexão com o GitHub e tente novamente.'
          });
      }
    });
  route('get', '/', (db, req) => service.list(db, req.user));
  route('post', '/', (db, req) =>
    service.create(db, req.user, req.body, req.session)
  );
  route('post', '/join', (db, req) => service.join(db, req.user, req.body));
  route('get', '/repositories', (_db, req) =>
    githubService.repositories(github(req.user))
  );
  route('get', '/:id', (db, req) =>
    service.view(db, req.user, req.params.id, req.session, req.query)
  );
  route('post', '/:id/unlock', (db, req) =>
    service.unlock(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/lock', async (_db, req) => {
    delete req.session.learningUnlocks?.[req.params.id];
    return { ok: true };
  });
  route('post', '/:id/manage', (db, req) =>
    service.manage(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/projects', (db, req) =>
    service.addProject(
      db,
      req.user,
      req.params.id,
      req.body,
      req.session,
      github(req.user)
    )
  );
  route('post', '/:id/activities', (db, req) =>
    service.activity(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/submit', (db, req) =>
    service.submit(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/review', (db, req) =>
    service.review(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/refresh', (db, req) =>
    githubService.refresh(
      db,
      req.user,
      req.params.id,
      req.body,
      req.session,
      github(req.user)
    )
  );
  route('get', '/:id/messages', (db, req) =>
    service.messages(db, req.user, req.params.id, req.session, req.query)
  );
  route('post', '/:id/messages', (db, req) =>
    service.send(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/messages/delete', (db, req) =>
    service.deleteMessage(db, req.user, req.params.id, req.body, req.session)
  );
  route('post', '/:id/leave', (db, req) =>
    service.leave(db, req.user, req.params.id)
  );
  return router;
}
module.exports = { createRouter };
