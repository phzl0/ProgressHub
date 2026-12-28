const test = require('node:test');
const assert = require('node:assert/strict');
const { MongoClient, ObjectId } = require('mongodb');
const service = require('./environments');
const githubService = require('./environment-github');
const express = require('express');
const session = require('express-session');
const { createRouter } = require('../../routes/community/environments.routes');
const uri = process.env.MONGODB_TEST_URI;

test(
  'private learning environments: isolated MongoDB and HTTP flows',
  { skip: !uri },
  async (t) => {
    const client = await MongoClient.connect(uri);
    const db = client.db(`environments_test_${new ObjectId()}`);
    const owner = {
      githubId: '101',
      githubLogin: 'teacher',
      name: 'Professora',
      picture: '/teacher.png'
    };
    const student = {
      githubId: '202',
      githubLogin: 'student',
      name: 'Aluno',
      picture: '/student.png'
    };
    const stranger = {
      githubId: '303',
      githubLogin: 'stranger',
      name: 'Outro'
    };
    const classmate = {
      githubId: '404',
      githubLogin: 'classmate',
      name: 'Colega'
    };
    const ownerSession = {},
      studentSession = {},
      otherSession = {};
    const password = 'classroom-test-password-123';
    const github = {
      get: async (path, options) => {
        if (path === '/user/repos')
          return {
            data: [
              {
                full_name: 'student/public',
                private: false,
                language: 'JavaScript'
              },
              { full_name: 'student/private', private: true }
            ]
          };
        if (path.endsWith('/languages'))
          return { data: { JavaScript: 5000, Python: 1000 } };
        if (path === '/search/issues')
          return {
            data: {
              total_count: options.params.q.includes('is:pr') ? 2 : 1,
              items: [{ created_at: new Date().toISOString() }],
              incomplete_results: false
            }
          };
        return {
          data: {
            full_name: path.replace('/repos/', ''),
            private: false,
            owner: { login: path.split('/')[2] },
            language: 'JavaScript'
          }
        };
      },
      post: async () => ({
        data: {
          data: {
            user: {
              contributionsCollection: {
                commitContributionsByRepository: [
                  {
                    repository: {
                      nameWithOwner: 'student/public',
                      isPrivate: false
                    },
                    contributions: {
                      nodes: [
                        { commitCount: 7, occurredAt: new Date().toISOString() }
                      ],
                      pageInfo: { hasNextPage: false }
                    }
                  }
                ]
              }
            }
          }
        }
      })
    };
    let id, otherId, token, project, task, submission, server;
    try {
      await service.indexes(db);
      await db
        .collection('users')
        .insertMany([owner, student, stranger, classmate]);
      await t.test(
        'create hashes password, exposes safe metadata and grants only owner session',
        async () => {
          const result = await service.create(
            db,
            owner,
            { name: 'Turma Web', password },
            ownerSession
          );
          id = result.environment.id;
          assert.equal(result.environment.name, 'Turma Web');
          assert.equal(result.environment.passwordHash, undefined);
          const raw = await db
            .collection('learningEnvironments')
            .findOne({ _id: new ObjectId(id) });
          assert.notEqual(raw.passwordHash, password);
          assert.equal(raw.members.length, 1);
          assert.equal((await service.view(db, owner, id, {})).locked, true);
          assert.equal(
            (await service.view(db, owner, id, ownerSession)).locked,
            false
          );
          otherId = (
            await service.create(
              db,
              stranger,
              { name: 'Outro ambiente', password },
              otherSession
            )
          ).environment.id;
          await assert.rejects(
            service.create(db, student, { name: 'Turma', password: '123' }, {}),
            { status: 400 }
          );
        }
      );
      await t.test(
        'nonmembers cannot enumerate or read private workspace by ID',
        async () => {
          assert.equal(
            (await service.list(db, student)).environments.length,
            0
          );
          await assert.rejects(service.view(db, student, id, {}), {
            status: 404
          });
          await assert.rejects(service.view(db, owner, otherId, ownerSession), {
            status: 404
          });
          await assert.rejects(service.messages(db, stranger, id, {}), {
            status: 404
          });
        }
      );
      await t.test(
        'management requires owner AND correct password; wrong or expired grants fail',
        async () => {
          await assert.rejects(
            service.unlock(
              db,
              owner,
              id,
              { password: 'wrong-password-long' },
              {}
            ),
            { status: 403 }
          );
          await assert.rejects(
            service.manage(db, owner, id, { action: 'invite' }, {}),
            { status: 423 }
          );
          const session = {};
          await service.unlock(db, owner, id, { password }, session);
          session.learningUnlocks[id].until = 0;
          await assert.rejects(
            service.manage(db, owner, id, { action: 'invite' }, session),
            { status: 423 }
          );
        }
      );
      await t.test(
        'invites require explicit acceptance and revoke/rotation invalidate old codes',
        async () => {
          token = (
            await service.manage(
              db,
              owner,
              id,
              { action: 'invite' },
              ownerSession
            )
          ).token;
          const previous = token;
          token = (
            await service.manage(
              db,
              owner,
              id,
              { action: 'invite' },
              ownerSession
            )
          ).token;
          await assert.rejects(service.join(db, student, { token: previous }), {
            status: 404
          });
          await service.join(db, student, { token });
          await service.join(db, student, { token });
          await service.join(db, classmate, { token });
          assert.equal(
            (await service.view(db, owner, id, ownerSession)).members.length,
            3
          );
          await assert.rejects(
            service.unlock(db, student, id, { password }, {}),
            { status: 403 }
          );
          await service.manage(
            db,
            owner,
            id,
            { action: 'revoke' },
            ownerSession
          );
          await assert.rejects(service.join(db, stranger, { token }), {
            status: 404
          });
        }
      );
      await t.test(
        'private chat does not leak to global chat or other environments; delete only own',
        async () => {
          await service.send(
            db,
            student,
            id,
            { text: 'Olá turma!' },
            studentSession
          );
          const message = (await service.messages(db, owner, id, ownerSession))
            .messages[0];
          await service.deleteMessage(
            db,
            classmate,
            id,
            { messageId: String(message._id) },
            {}
          );
          assert.equal(
            (await service.messages(db, student, id, {})).messages.length,
            1
          );
          await assert.rejects(service.messages(db, student, otherId, {}), {
            status: 404
          });
          assert.equal(
            await db.collection('communityMessages').countDocuments({}),
            0
          );
          await service.deleteMessage(
            db,
            owner,
            id,
            { messageId: String(message._id) },
            ownerSession
          );
          assert.equal(
            (await service.messages(db, student, id, {})).messages.length,
            0
          );
          await assert.rejects(
            service.send(db, student, id, { text: 'a'.repeat(601) }, {}),
            { status: 400 }
          );
        }
      );
      await t.test(
        'projects verify own public GitHub repository and remain separate from public gallery',
        async () => {
          assert.equal(
            (await githubService.repositories(github)).repositories.length,
            1
          );
          await assert.rejects(
            service.addProject(
              db,
              student,
              id,
              { name: 'Teste', repository: 'teacher/project' },
              {},
              github
            ),
            { status: 403 }
          );
          await assert.rejects(
            service.addProject(
              db,
              student,
              id,
              { name: 'Teste', repository: 'student/private' },
              {},
              { get: async () => ({ data: { private: true } }) }
            ),
            { status: 403 }
          );
          await service.addProject(
            db,
            student,
            id,
            { name: 'Meu projeto', repository: 'student/public' },
            {},
            github
          );
          await service.addProject(
            db,
            student,
            id,
            { name: 'Meu projeto', repository: 'student/public' },
            {},
            github
          );
          assert.equal(
            await db
              .collection('learningProjects')
              .countDocuments({ environmentId: id }),
            1
          );
          assert.equal(
            await db.collection('communityProjects').countDocuments({}),
            0
          );
          project = await db
            .collection('learningProjects')
            .findOne({ environmentId: id });
        }
      );
      await t.test(
        'activities are owner-only and submitted projects must belong to participant and environment',
        async () => {
          const body = {
            title: 'Construir API',
            description: 'Documente e entregue uma API pública.',
            dueAt: new Date(Date.now() - 1000).toISOString()
          };
          await assert.rejects(service.activity(db, student, id, body, {}), {
            status: 403
          });
          await service.activity(db, owner, id, body, ownerSession);
          task = await db
            .collection('learningActivities')
            .findOne({ environmentId: id });
          await assert.rejects(
            service.submit(
              db,
              classmate,
              id,
              { activityId: String(task._id), projectId: String(project._id) },
              {}
            ),
            { status: 403 }
          );
          await assert.rejects(
            service.submit(
              db,
              stranger,
              otherId,
              { activityId: String(task._id), projectId: String(project._id) },
              otherSession
            ),
            { status: 404 }
          );
          await service.submit(
            db,
            student,
            id,
            {
              activityId: String(task._id),
              projectId: String(project._id),
              note: 'Entrega de teste'
            },
            {}
          );
          submission = await db
            .collection('learningSubmissions')
            .findOne({ environmentId: id });
          assert.equal(submission.late, true);
          assert.equal(
            (await service.view(db, classmate, id, {})).submissions.length,
            0
          );
          assert.equal(
            (await service.view(db, student, id, {})).submissions.length,
            1
          );
        }
      );
      await t.test(
        'reviews reject stale versions, block resubmission, and can reopen manually',
        async () => {
          await assert.rejects(
            service.review(
              db,
              classmate,
              id,
              {
                submissionId: String(submission._id),
                version: submission.version,
                feedback: 'ok'
              },
              {}
            ),
            { status: 403 }
          );
          await service.review(
            db,
            owner,
            id,
            {
              submissionId: String(submission._id),
              version: submission.version,
              feedback: 'Bom trabalho'
            },
            ownerSession
          );
          await assert.rejects(
            service.review(
              db,
              owner,
              id,
              {
                submissionId: String(submission._id),
                version: submission.version,
                feedback: 'Desatualizada'
              },
              ownerSession
            ),
            { status: 409 }
          );
          await assert.rejects(
            service.submit(
              db,
              student,
              id,
              { activityId: String(task._id), projectId: String(project._id) },
              {}
            ),
            { status: 409 }
          );
          submission = await db
            .collection('learningSubmissions')
            .findOne({ environmentId: id });
          await service.review(
            db,
            owner,
            id,
            {
              submissionId: String(submission._id),
              version: submission.version,
              reopen: true
            },
            ownerSession
          );
          await service.submit(
            db,
            student,
            id,
            {
              activityId: String(task._id),
              projectId: String(project._id),
              note: 'Revisada'
            },
            {}
          );
        }
      );
      await t.test(
        'GitHub snapshots scoped to selected repositories, periods and permissions without XP',
        async () => {
          await githubService.refresh(
            db,
            student,
            id,
            { days: 30 },
            {},
            github
          );
          const snap = (await service.view(db, owner, id, ownerSession))
            .snapshots[0];
          assert.equal(snap.commits, 7);
          assert.equal(snap.pullRequests, 2);
          assert.equal(snap.issues, 1);
          assert.equal(snap.languages.JavaScript, 5000);
          assert.equal(
            (await service.view(db, owner, id, ownerSession, { days: 7 }))
              .snapshots.length,
            0
          );
          await assert.rejects(
            githubService.refresh(db, student, id, { days: 30 }, {}, github),
            { status: 429 }
          );
          await assert.rejects(
            githubService.refresh(
              db,
              classmate,
              id,
              { githubId: student.githubId, days: 7 },
              {},
              github
            ),
            { status: 403 }
          );
          assert.equal(
            (
              await db
                .collection('users')
                .findOne({ githubId: student.githubId })
            ).xp,
            undefined
          );
          await assert.rejects(
            service.view(db, student, id, {}, { days: 365 }),
            { status: 400 }
          );
        }
      );
      await t.test(
        'HTTP router rejects anonymous requests and CSRF, persists unlock and scopes identifiers',
        async () => {
          const app = express();
          app.use(express.json());
          app.use(
            session({
              secret: 'test-only-session-secret-at-least-32-characters',
              resave: false,
              saveUninitialized: false
            })
          );
          app.post('/fixture-login', (req, res) => {
            req.session.fixtureUser = req.body.githubId;
            res.json({ ok: true });
          });
          app.use((req, _res, next) => {
            req.user = [owner, student, stranger].find(
              (u) => u.githubId === req.session.fixtureUser
            );
            req.isAuthenticated = () => Boolean(req.user);
            next();
          });
          app.use(
            '/environments',
            createRouter({ database: async () => db, github: () => github })
          );
          server = app.listen(0, '127.0.0.1');
          await new Promise((resolve) => server.once('listening', resolve));
          const base = `http://127.0.0.1:${server.address().port}`;
          assert.equal((await fetch(base + '/environments')).status, 401);
          const login = await fetch(base + '/fixture-login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ githubId: owner.githubId })
          });
          const cookie = login.headers.get('set-cookie').split(';')[0];
          const request = (path, body, origin = 'http://localhost:3000') =>
            fetch(base + '/environments' + path, {
              method: 'POST',
              headers: {
                Cookie: cookie,
                Origin: origin,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(body)
            });
          assert.equal(
            (
              await request(
                `/${id}/unlock`,
                { password },
                'https://evil.example'
              )
            ).status,
            403
          );
          assert.equal(
            (await request(`/${id}/unlock`, { password })).status,
            200
          );
          const view = await fetch(base + '/environments/' + id, {
            headers: { Cookie: cookie }
          });
          assert.equal(view.headers.get('cache-control'), 'private, no-store');
          assert.equal((await view.json()).locked, false);
          assert.equal(
            (await request(`/${otherId}/activities`, { title: 'test' })).status,
            404
          );
          await request(`/${id}/lock`, {});
          assert.equal(
            (
              await (
                await fetch(base + '/environments/' + id, {
                  headers: { Cookie: cookie }
                })
              ).json()
            ).locked,
            true
          );
        }
      );
      await t.test(
        'password rotation invalidates previous unlocks and removed members lose all access',
        async () => {
          await service.manage(
            db,
            owner,
            id,
            { action: 'password', password: 'replacement-password-123' },
            ownerSession
          );
          assert.equal(
            (await service.view(db, owner, id, ownerSession)).locked,
            true
          );
          await service.unlock(
            db,
            owner,
            id,
            { password: 'replacement-password-123' },
            ownerSession
          );
          await service.manage(
            db,
            owner,
            id,
            { action: 'remove', githubId: student.githubId },
            ownerSession
          );
          await assert.rejects(service.view(db, student, id, {}), {
            status: 404
          });
          await assert.rejects(
            service.send(db, student, id, { text: 'still here?' }, {}),
            { status: 404 }
          );
          assert.equal(
            await db
              .collection('learningSubmissions')
              .countDocuments({ environmentId: id }),
            1
          );
          await service.leave(db, classmate, id);
          await assert.rejects(service.messages(db, classmate, id, {}), {
            status: 404
          });
          await assert.rejects(service.leave(db, owner, id), { status: 400 });
        }
      );
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      await db.dropDatabase();
      await client.close();
    }
  }
);
