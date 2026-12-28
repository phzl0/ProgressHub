const test = require('node:test');
const assert = require('node:assert/strict');
const { localTestEnabled } = require('../../routes/local-test-auth');
const { MongoClient } = require('mongodb');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');

const safe = { NODE_ENV: 'development', LOCAL_TEST_LOGIN: '1', CLIENT: 'http://localhost:3000', MONGODB_URI: 'mongodb://mongodb:27017/usersDB' };
test('local login is disabled on production, remote frontend, remote MongoDB and without opt-in', () => {
  assert.equal(localTestEnabled(safe), true);
  for (const change of [
    { NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { LOCAL_TEST_LOGIN: '0' },
    { CLIENT: 'https://site.example' }, { MONGODB_URI: 'mongodb+srv://example.net/usersDB' },
    { MONGODB_URI: 'mongodb://127.0.0.1,example.net/usersDB' }, { MONGODB_URI: '' }
  ]) assert.equal(localTestEnabled({ ...safe, ...change }), false);
});

test('local accounts establish independent sessions and exercise classroom features with no OAuth', { skip: !process.env.MONGODB_TEST_URI }, async () => {
  const client = await MongoClient.connect(process.env.MONGODB_TEST_URI);
  const db = client.db(`local_login_test_${randomUUID().replaceAll('-', '')}`);
  const reserve = require('node:net').createServer();
  reserve.listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const child = require('node:child_process').spawn(process.execPath, ['server.js'], {
    cwd: require('node:path').resolve(__dirname, '../..'), stdio: 'ignore',
    env: { ...process.env, ...safe, PORT: String(port), MONGODB_URI: process.env.MONGODB_TEST_URI, MONGODB_DB: db.databaseName,
      SESSION_SECRET: 'local-integration-session-secret-32-chars', GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '', COMMUNITY_WORKER_MODE: 'separate' }
  });
  try {
    const origin = safe.CLIENT;
    const base = `http://127.0.0.1:${port}/api`;
    let ready = false;
    for (let n = 0; n < 100 && child.exitCode === null; n++) {
      try { ready = (await fetch(base + '/health')).ok; } catch (_) {}
      if (ready) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'local server started');
    const auth = '/auth/local-test';
    const environments = '/community/environments';
    const request = (path, { body, cookie, source = origin } = {}) => fetch(base + path, {
      method: body ? 'POST' : 'GET', headers: { Origin: source, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const account = (username, action = 'register', password = 'senha-local-teste') => ({ username, password, action });
    const login = async body => {
      const response = await request(auth, { body });
      assert.equal(response.status, 200, await response.text());
      return response.headers.get('set-cookie').split(';')[0];
    };
    assert.deepEqual(await (await request(auth)).json(), { enabled: true });
    assert.equal((await request(auth, { body: account('professor'), source: 'https://other.test' })).status, 403);
    const teacher = await login(account('professor'));
    const student = await login(account('aluno'));
    assert.notEqual(teacher, student);
    assert.equal((await request(auth, { body: account('professor') })).status, 409);
    assert.equal((await request(auth, { body: account('professor', 'login', 'senha-errada') })).status, 401);
    const teacherAgain = await login(account('professor', 'login'));
    const teacherMe = await (await request('/community/me', { cookie: teacherAgain })).json();
    const studentMe = await (await request('/community/me', { cookie: student })).json();
    assert.equal(teacherMe.localTestAccount, true);
    assert.equal(teacherMe.name, 'professor');
    assert.notEqual(teacherMe.githubId, studentMe.githubId);
    const credentials = await db.collection('localTestCredentials').findOne({ handle: 'professor' });
    assert.notEqual(credentials.passwordHash, 'senha-local-teste');
    assert.equal(await db.collection('users').countDocuments({ githubToken: { $exists: true } }), 0);
    const created = await request(environments, { cookie: teacher, body: { name: 'Turma teste', password: 'senha-de-gestao' } });
    assert.equal(created.status, 200);
    const { environment: { id } } = await created.json();
    assert.equal((await request(`${environments}/${id}`, { cookie: student })).status, 404);
    const { token } = await (await request(`${environments}/${id}/manage`, { cookie: teacher, body: { action: 'invite' } })).json();
    assert.ok(token);
    assert.equal((await request(`${environments}/join`, { cookie: student, body: { token } })).status, 200);
    const repoResponse = await request(`${environments}/repositories`, { cookie: student });
    const repoData = await repoResponse.json();
    assert.equal(repoResponse.status, 200, JSON.stringify(repoData));
    const { repositories } = repoData;
    assert.equal(repositories[0].fullName, 'teste-local-aluno/projeto-demo');
    assert.equal((await request(`${environments}/${id}/projects`, { cookie: student, body: { name: 'Projeto Demo', repository: repositories[0].fullName } })).status, 200);
    assert.equal((await request(`${environments}/${id}/refresh`, { cookie: teacher, body: { githubId: studentMe.githubId, days: 30 } })).status, 200);
    const snapshots = db.collection('learningSnapshots');
    const snapshotQuery = { environmentId: id, githubId: studentMe.githubId, days: 30 };
    const snapshot = await snapshots.findOne(snapshotQuery);
    assert.equal(snapshot.commits, 6);
    assert.equal(snapshot.commitsByDay.reduce((total, row) => total + row.count, 0), 6);
    assert.equal(snapshot.previous, null);
    await snapshots.updateOne(snapshotQuery, { $set: { nextRefreshAt: new Date(0) } });
    assert.equal((await request(`${environments}/${id}/refresh`, { cookie: teacher, body: { githubId: studentMe.githubId, days: 30 } })).status, 200);
    assert.equal((await snapshots.findOne(snapshotQuery)).previous.commits, 6);
    assert.equal((await request('/auth/logout', { body: {}, cookie: teacher })).status, 200);
    assert.equal((await request('/community/me', { cookie: teacher })).status, 401);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
    await db.dropDatabase();
    await client.close();
  }
});
