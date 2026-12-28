const { ObjectId } = require('mongodb');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const oid = (value) =>
  /^[a-f0-9]{24}$/.test(String(value))
    ? new ObjectId(String(value))
    : fail(400, 'Identificador inválido.');
const text = (value, min, max, label) =>
  typeof value === 'string' &&
  value.trim().length >= min &&
  value.trim().length <= max
    ? value.trim()
    : fail(400, `${label}: informe de ${min} a ${max} caracteres.`);
const password = (value) =>
  typeof value === 'string' &&
  value.length >= 10 &&
  Buffer.byteLength(value) <= 72
    ? value
    : fail(400, 'Senha: use pelo menos 10 caracteres e no máximo 72 bytes.');
const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');
const publicEnvironment = (env) => ({
  id: String(env._id),
  name: env.name,
  owner: env.owner,
  members: env.members.length,
  createdAt: env.createdAt
});
const profile = (user) => ({
  githubId: user.githubId,
  login: user.githubLogin,
  name: user.name || user.githubLogin,
  picture: user.picture
});

async function indexes(db) {
  await db.collection('learningEnvironments').createIndex({ members: 1 });
  for (const name of [
    'learningProjects',
    'learningActivities',
    'learningMessages'
  ])
    await db.collection(name).createIndex({ environmentId: 1, _id: -1 });
  await db
    .collection('learningProjects')
    .createIndex(
      { environmentId: 1, githubId: 1, repository: 1 },
      { unique: true }
    );
  await db
    .collection('learningSubmissions')
    .createIndex(
      { environmentId: 1, activityId: 1, githubId: 1 },
      { unique: true }
    );
  await db
    .collection('learningSnapshots')
    .createIndex({ environmentId: 1, githubId: 1, days: 1 }, { unique: true });
}
async function access(db, user, id) {
  const env = await db
    .collection('learningEnvironments')
    .findOne({ _id: oid(id), members: user.githubId });
  if (!env) fail(404, 'Ambiente não encontrado ou participação encerrada.');
  return env;
}
function ownerAccess(env, user, session) {
  if (env.owner !== user.githubId)
    fail(403, 'Somente o responsável pode realizar esta ação.');
  const grant = session.learningUnlocks?.[String(env._id)];
  if (
    !grant ||
    grant.version !== env.passwordVersion ||
    grant.until < Date.now()
  )
    fail(423, 'Digite a senha para desbloquear a gestão deste ambiente.');
}
function unlockSession(session, env) {
  // Bound the session payload and expire access after two hours.
  session.learningUnlocks = Object.fromEntries(
    Object.entries(session.learningUnlocks || {})
      .filter(([, value]) => value.until > Date.now())
      .slice(-19)
  );
  session.learningUnlocks[String(env._id)] = {
    version: env.passwordVersion,
    until: Date.now() + 2 * 3600000
  };
}
async function list(db, user) {
  return {
    environments: (
      await db
        .collection('learningEnvironments')
        .find({ members: user.githubId })
        .sort({ _id: -1 })
        .limit(50)
        .toArray()
    ).map((env) => ({
      ...publicEnvironment(env),
      role: env.owner === user.githubId ? 'owner' : 'member'
    }))
  };
}
async function create(db, user, body, session) {
  const name = text(body.name, 3, 80, 'Nome');
  const passwordHash = await bcrypt.hash(password(body.password), 12);
  const env = {
    _id: new ObjectId(),
    name,
    owner: user.githubId,
    members: [user.githubId],
    passwordHash,
    passwordVersion: crypto.randomBytes(12).toString('hex'),
    createdAt: new Date()
  };
  // A per-account creation reservation prevents concurrent requests bypassing the beta limit.
  const quota = await db
    .collection('learningQuotas')
    .findOneAndUpdate(
      {
        _id: user.githubId,
        $or: [{ count: { $lt: 10 } }, { count: { $exists: false } }]
      },
      { $inc: { count: 1 } },
      { upsert: true, returnDocument: 'after' }
    )
    .catch((error) =>
      error.code === 11000
        ? fail(409, 'Limite beta: 10 ambientes por responsável.')
        : Promise.reject(error)
    );
  if (!quota.value) fail(409, 'Limite beta de ambientes atingido.');
  try {
    await db.collection('learningEnvironments').insertOne(env);
  } catch (error) {
    await db
      .collection('learningQuotas')
      .updateOne({ _id: user.githubId }, { $inc: { count: -1 } });
    throw error;
  }
  unlockSession(session, env);
  return { environment: publicEnvironment(env) };
}
async function unlock(db, user, id, body, session) {
  const env = await access(db, user, id);
  if (env.owner !== user.githubId)
    fail(403, 'Esta senha é exclusiva da gestão.');
  if (!(await bcrypt.compare(password(body.password), env.passwordHash)))
    fail(403, 'Senha incorreta.');
  unlockSession(session, env);
  return { ok: true };
}
async function manage(db, user, id, body, session) {
  const env = await access(db, user, id);
  ownerAccess(env, user, session);
  const condition = { _id: env._id, passwordVersion: env.passwordVersion };
  if (body.action === 'invite') {
    const token = crypto.randomBytes(24).toString('hex');
    const result = await db
      .collection('learningEnvironments')
      .updateOne(condition, {
        $set: {
          inviteHash: hash(token),
          inviteExpiresAt: new Date(Date.now() + 7 * 86400000)
        }
      });
    if (!result.matchedCount)
      fail(409, 'A configuração mudou. Reabra o ambiente.');
    return { token, expiresAt: new Date(Date.now() + 7 * 86400000) };
  }
  if (body.action === 'revoke')
    await db
      .collection('learningEnvironments')
      .updateOne(condition, {
        $unset: { inviteHash: '', inviteExpiresAt: '' }
      });
  else if (body.action === 'remove') {
    if (body.githubId === env.owner)
      fail(400, 'O responsável não pode ser removido.');
    text(body.githubId, 1, 20, 'Participante');
    await db
      .collection('learningEnvironments')
      .updateOne(condition, { $pull: { members: body.githubId } });
  } else if (body.action === 'password') {
    const passwordHash = await bcrypt.hash(password(body.password), 12);
    const result = await db
      .collection('learningEnvironments')
      .updateOne(condition, {
        $set: {
          passwordHash,
          passwordVersion: crypto.randomBytes(12).toString('hex')
        }
      });
    if (!result.matchedCount) fail(409, 'A senha já foi alterada.');
    delete session.learningUnlocks?.[id];
  } else if (body.action === 'rename')
    await db
      .collection('learningEnvironments')
      .updateOne(condition, { $set: { name: text(body.name, 3, 80, 'Nome') } });
  else if (body.action !== 'revoke') fail(400, 'Ação inválida.');
  return { ok: true };
}
async function join(db, user, body) {
  if (typeof body.token !== 'string' || !/^[a-f0-9]{48}$/.test(body.token))
    fail(400, 'Convite inválido.');
  const env = await db
    .collection('learningEnvironments')
    .findOneAndUpdate(
      {
        inviteHash: hash(body.token),
        inviteExpiresAt: { $gt: new Date() },
        'members.99': { $exists: false }
      },
      { $addToSet: { members: user.githubId } },
      { returnDocument: 'after' }
    );
  if (!env.value)
    fail(404, 'Convite expirado, revogado ou ambiente com 100 participantes.');
  return { environment: publicEnvironment(env.value) };
}
async function view(db, user, id, session, query = {}) {
  const env = await access(db, user, id);
  const owner = env.owner === user.githubId;
  // Owners must unlock before receiving private workspace data.
  if (owner) {
    try {
      ownerAccess(env, user, session);
    } catch (error) {
      if (error.status === 423)
        return {
          environment: publicEnvironment(env),
          role: 'owner',
          locked: true
        };
      throw error;
    }
  }
  const days = period(query.days);
  const environmentId = String(env._id);
  const [members, projects, activities, submissions, snapshots] =
    await Promise.all([
      db
        .collection('users')
        .find(
          { githubId: { $in: env.members } },
          { projection: { githubId: 1, githubLogin: 1, name: 1, picture: 1 } }
        )
        .toArray(),
      db
        .collection('learningProjects')
        .find({ environmentId })
        .sort({ _id: -1 })
        .limit(500)
        .toArray(),
      db
        .collection('learningActivities')
        .find({ environmentId })
        .sort({ _id: -1 })
        .limit(200)
        .toArray(),
      db
        .collection('learningSubmissions')
        .find({ environmentId, ...(!owner ? { githubId: user.githubId } : {}) })
        .limit(20000)
        .toArray(),
      db
        .collection('learningSnapshots')
        .find({ environmentId, days, githubId: { $in: env.members } })
        .toArray()
    ]);
  return {
    environment: publicEnvironment(env),
    role: owner ? 'owner' : 'member',
    locked: false,
    days,
    members: members.map(profile),
    projects,
    activities,
    submissions,
    snapshots,
    inviteActive:
      owner && Boolean(env.inviteHash && env.inviteExpiresAt > new Date())
  };
}
function period(value = 30) {
  const days = Number(value);
  return [7, 30, 90].includes(days)
    ? days
    : fail(400, 'Período deve ser 7, 30 ou 90 dias.');
}
function repoName(value) {
  return typeof value === 'string' &&
    /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(value) &&
    !value.split('/').some((s) => s === '.' || s === '..')
    ? value
    : fail(400, 'Selecione um repositório válido.');
}
async function addProject(db, user, id, body, session, github) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  const repository = repoName(body.repository);
  if (repository.split('/')[0].toLowerCase() !== user.githubLogin.toLowerCase())
    fail(403, 'Use um repositório público da sua própria conta.');
  const { data: repo } = await github.get(`/repos/${repository}`);
  if (
    repo.private ||
    repo.owner?.login?.toLowerCase() !== user.githubLogin.toLowerCase()
  )
    fail(403, 'Repositório privado ou de outra pessoa.');
  if (
    (await db
      .collection('learningProjects')
      .countDocuments({ environmentId: id, githubId: user.githubId })) >= 5
  )
    fail(409, 'Limite beta: 5 projetos por pessoa e ambiente.');
  const doc = {
    _id: new ObjectId(),
    environmentId: id,
    githubId: user.githubId,
    name: text(body.name, 2, 100, 'Projeto'),
    description: text(body.description || '', 0, 1000, 'Descrição'),
    repository: repo.full_name,
    url: `https://github.com/${repo.full_name}`,
    language: repo.language || 'Não informada',
    createdAt: new Date()
  };
  await db
    .collection('learningProjects')
    .updateOne(
      {
        environmentId: id,
        githubId: user.githubId,
        repository: repo.full_name
      },
      { $setOnInsert: doc },
      { upsert: true }
    );
  return { ok: true };
}
async function activity(db, user, id, body, session) {
  const env = await access(db, user, id);
  ownerAccess(env, user, session);
  const dueAt = new Date(body.dueAt);
  if (!Number.isFinite(dueAt.getTime())) fail(400, 'Prazo inválido.');
  const doc = {
    environmentId: id,
    title: text(body.title, 3, 120, 'Título'),
    description: text(body.description, 3, 3000, 'Descrição'),
    dueAt,
    referenceRepository: body.referenceRepository
      ? repoName(body.referenceRepository)
      : null,
    createdAt: new Date()
  };
  if (
    (await db
      .collection('learningActivities')
      .countDocuments({ environmentId: id })) >= 200
  )
    fail(409, 'Limite beta: 200 atividades por ambiente.');
  await db.collection('learningActivities').insertOne(doc);
  return { ok: true };
}
async function submit(db, user, id, body, session) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  const task = await db
    .collection('learningActivities')
    .findOne({ _id: oid(body.activityId), environmentId: id });
  if (!task) fail(404, 'Atividade não encontrada neste ambiente.');
  const project = await db
    .collection('learningProjects')
    .findOne({
      _id: oid(body.projectId),
      environmentId: id,
      githubId: user.githubId
    });
  if (!project) fail(403, 'Escolha um projeto seu deste ambiente.');
  const filter = {
    environmentId: id,
    activityId: String(task._id),
    githubId: user.githubId
  };
  const previous = await db.collection('learningSubmissions').findOne(filter);
  if (previous && previous.reviewedAt)
    fail(409, 'Entrega avaliada. Peça ao responsável para reabrir.');
  const update = {
    projectId: String(project._id),
    repository: project.repository,
    note: text(body.note || '', 0, 2000, 'Observação'),
    submittedAt: new Date(),
    late: Date.now() > task.dueAt.getTime(),
    version: crypto.randomBytes(12).toString('hex')
  };
  if (previous) {
    const result = await db
      .collection('learningSubmissions')
      .updateOne(
        {
          ...filter,
          version: previous.version,
          reviewedAt: { $exists: false }
        },
        { $set: update }
      );
    if (!result.matchedCount)
      fail(409, 'Entrega alterada durante o envio. Recarregue.');
  } else {
    try {
      await db
        .collection('learningSubmissions')
        .insertOne({ ...filter, ...update });
    } catch (error) {
      if (error.code === 11000) fail(409, 'Entrega já recebida. Recarregue.');
      throw error;
    }
  }
  return { ok: true };
}
async function review(db, user, id, body, session) {
  const env = await access(db, user, id);
  ownerAccess(env, user, session);
  const update = body.reopen
    ? { $unset: { feedback: '', reviewedAt: '' } }
    : {
        $set: {
          feedback: text(body.feedback, 1, 2000, 'Comentário'),
          reviewedAt: new Date()
        }
      };
  update.$set = {
    ...update.$set,
    version: crypto.randomBytes(12).toString('hex')
  };
  const result = await db
    .collection('learningSubmissions')
    .updateOne(
      {
        _id: oid(body.submissionId),
        environmentId: id,
        version: text(body.version, 24, 24, 'Versão')
      },
      update
    );
  if (!result.matchedCount)
    fail(
      409,
      'Entrega desatualizada ou de outro ambiente. Recarregue antes de avaliar.'
    );
  return { ok: true };
}
async function messages(db, user, id, session, query = {}) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  const filter = {
    environmentId: id,
    ...(query.before ? { _id: { $lt: oid(query.before) } } : {})
  };
  return {
    messages: (
      await db
        .collection('learningMessages')
        .find(filter)
        .sort({ _id: -1 })
        .limit(50)
        .toArray()
    ).reverse()
  };
}
async function send(db, user, id, body, session) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  const message = {
    environmentId: id,
    githubId: user.githubId,
    author: profile(user),
    text: text(body.text, 1, 600, 'Mensagem'),
    createdAt: new Date()
  };
  await db.collection('learningMessages').insertOne(message);
  return { ok: true };
}
async function deleteMessage(db, user, id, body, session) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  await db
    .collection('learningMessages')
    .deleteOne({
      _id: oid(body.messageId),
      environmentId: id,
      ...(env.owner !== user.githubId ? { githubId: user.githubId } : {})
    });
  return { ok: true };
}
async function leave(db, user, id) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId)
    fail(400, 'O responsável não pode sair do próprio ambiente.');
  await db
    .collection('learningEnvironments')
    .updateOne({ _id: env._id }, { $pull: { members: user.githubId } });
  return { ok: true };
}
module.exports = {
  indexes,
  access,
  ownerAccess,
  list,
  create,
  unlock,
  manage,
  join,
  view,
  period,
  repoName,
  addProject,
  activity,
  submit,
  review,
  messages,
  send,
  deleteMessage,
  leave,
  fail
};
