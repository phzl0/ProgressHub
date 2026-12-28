const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { createHash, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { ObjectId } = require('mongodb');

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
function localTestEnabled(env = process.env) {
  if (env.NODE_ENV !== 'development' || env.LOCAL_TEST_LOGIN !== '1') return false;
  try {
    const frontend = new URL(env.CLIENT || 'http://localhost:3000');
    const database = new URL(env.MONGODB_URI);
    return frontend.protocol === 'http:' && loopback.has(frontend.hostname) &&
      database.protocol === 'mongodb:' && (loopback.has(database.hostname) || database.hostname === 'mongodb');
  } catch (_) { return false; }
}

function createLocalTestRouter({ database, env = process.env }) {
  const router = Router();
  const error = (res, status, message) => res.status(status).json({ error: message });
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!localTestEnabled(env)) return error(res, 404, 'Login de teste indisponível.');
    if (req.method !== 'GET' && req.get('Origin') !== new URL(env.CLIENT || 'http://localhost:3000').origin)
      return error(res, 403, 'Origem não autorizada.');
    next();
  });
  router.get('/', (_req, res) => res.json({ enabled: true }));
  const limit = rateLimit({ windowMs: 15 * 60_000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } });
  router.post('/', limit, async (req, res) => {
    const { username, password, action } = req.body || {};
    const handle = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9-]{2,23}$/.test(handle) || typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72 || !['register', 'login'].includes(action))
      return error(res, 400, 'Use um usuário de 3–24 letras, números ou hífens e senha de 8 a 72 bytes.');
    try {
      const db = await database();
      const credentials = db.collection('localTestCredentials');
      const users = db.collection('users');
      const key = createHash('sha256').update(`progresshub-local:${handle}`).digest('hex');
      let account;
      if (action === 'register') {
        account = { _id: key, userId: new ObjectId(), handle, passwordHash: await bcrypt.hash(password, 12) };
        try { await credentials.insertOne(account); }
        catch (e) { if (e.code === 11000) return error(res, 409, 'Usuário já cadastrado. Selecione Entrar.'); throw e; }
      } else {
        account = await credentials.findOne({ _id: key });
        if (!account || !await bcrypt.compare(password, account.passwordHash)) return error(res, 401, 'Usuário ou senha incorretos.');
      }
      const githubId = `99${(BigInt(`0x${account.userId}`) % 10n ** 18n).toString().padStart(18, '0')}`;
      const githubLogin = `teste-local-${handle}`;
      await users.updateOne({ _id: account.userId, localTestAccount: true }, { $setOnInsert: {
        githubId, githubLogin, localTestAccount: true, name: handle, picture: '/progress-hub.svg',
        createdAt: new Date(), communityOptIn: false, isOptIn: false, xp: 0, level: 1
      } }, { upsert: true });
      const user = await users.findOne({ _id: account.userId, localTestAccount: true });
      await new Promise((resolve, reject) => req.login(user, e => e ? reject(e) : resolve()));
      res.json({ ok: true });
    } catch (_) { error(res, 503, 'Não foi possível entrar no laboratório local.'); }
  });
  return router;
}
module.exports = { localTestEnabled, createLocalTestRouter };
