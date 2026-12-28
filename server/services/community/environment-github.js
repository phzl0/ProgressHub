const { period, fail, access, ownerAccess } = require('./environments');

async function repositories(github) {
  const { data } = await github.get('/user/repos', {
    params: {
      visibility: 'public',
      affiliation: 'owner',
      sort: 'updated',
      per_page: 100
    }
  });
  return {
    repositories: data
      .filter((repo) => !repo.private)
      .map((repo) => ({
        fullName: repo.full_name,
        language: repo.language,
        url: `https://github.com/${repo.full_name}`
      })),
    limited: data.length === 100
  };
}
async function refresh(db, user, id, body, session, github) {
  const env = await access(db, user, id);
  if (env.owner === user.githubId) ownerAccess(env, user, session);
  const githubId = body.githubId || user.githubId;
  if (
    !env.members.includes(githubId) ||
    (user.githubId !== env.owner && githubId !== user.githubId)
  )
    fail(403, 'Você só pode atualizar seus dados neste ambiente.');
  const days = period(body.days);
  const filter = { environmentId: id, githubId, days };
  // Atomic lease caps GitHub traffic across sessions and concurrent requests.
  const now = new Date();
  let lease;
  try {
    lease = await db
      .collection('learningSnapshots')
      .findOneAndUpdate(
        {
          ...filter,
          $and: [
            {
              $or: [
                { nextRefreshAt: { $lte: now } },
                { nextRefreshAt: { $exists: false } }
              ]
            },
            {
              $or: [
                { leaseUntil: { $lte: now } },
                { leaseUntil: { $exists: false } }
              ]
            }
          ]
        },
        { $set: { leaseUntil: new Date(Date.now() + 180000) } },
        { upsert: true, returnDocument: 'after' }
      );
  } catch (error) {
    if (error.code === 11000)
      fail(429, 'Atualização em andamento ou recente. Aguarde cinco minutos.');
    throw error;
  }
  const target = await db.collection('users').findOne({ githubId });
  const projects = await db
    .collection('learningProjects')
    .find({ environmentId: id, githubId })
    .limit(5)
    .toArray();
  try {
    if (!target || !projects.length)
      fail(400, 'Vincule um projeto antes de atualizar.');
    if (Boolean(user.localTestAccount) !== Boolean(target.localTestAccount))
      fail(400, 'Contas locais só sincronizam dados simulados de outras contas locais.');
    const from = new Date(Date.now() - days * 86400000).toISOString();
    const to = new Date().toISOString();
    const { data } = await github.post('/graphql', {
      query: `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner isPrivate} contributions(first:100){nodes{commitCount occurredAt} pageInfo{hasNextPage}}}}}}`,
      variables: { login: target.githubLogin, from, to }
    });
    if (data.errors || !data.data?.user)
      fail(502, 'GitHub não retornou as contribuições. Tente novamente.');
    const contributions =
      data.data.user.contributionsCollection.commitContributionsByRepository;
    const rows = [];
    const commitsByDay = new Map();
    let commits = 0,
      pullRequests = 0,
      issues = 0,
      lastActivity = null;
    const languages = {};
    let partial = contributions.length >= 100;
    for (const project of projects) {
      // Recheck privacy on every refresh; never read a now-private repository.
      const { data: repo } = await github.get(`/repos/${project.repository}`);
      if (repo.private) {
        partial = true;
        continue;
      }
      const contribution = contributions.find(
        (row) =>
          !row.repository.isPrivate &&
          row.repository.nameWithOwner.toLowerCase() ===
            project.repository.toLowerCase()
      );
      partial ||= Boolean(contribution?.contributions.pageInfo.hasNextPage);
      const repoCommits = (contribution?.contributions.nodes || []).reduce(
        (sum, node) => sum + node.commitCount,
        0
      );
      for (const node of contribution?.contributions.nodes || []) {
        const day = node.occurredAt.slice(0, 10);
        commitsByDay.set(day, (commitsByDay.get(day) || 0) + node.commitCount);
      }
      const [prs, issue, lang] = await Promise.all([
        github.get('/search/issues', {
          params: {
            q: `repo:${project.repository} author:${target.githubLogin} is:pr created:${from.slice(0, 10)}..${to.slice(0, 10)}`,
            per_page: 1,
            sort: 'created',
            order: 'desc'
          }
        }),
        github.get('/search/issues', {
          params: {
            q: `repo:${project.repository} author:${target.githubLogin} is:issue created:${from.slice(0, 10)}..${to.slice(0, 10)}`,
            per_page: 1,
            sort: 'created',
            order: 'desc'
          }
        }),
        github.get(`/repos/${project.repository}/languages`)
      ]);
      partial ||= Boolean(
        prs.data.incomplete_results || issue.data.incomplete_results
      );
      for (const [language, bytes] of Object.entries(lang.data))
        languages[language] = (languages[language] || 0) + bytes;
      for (const date of [
        ...(contribution?.contributions.nodes || []).map((n) => n.occurredAt),
        ...prs.data.items.map((n) => n.created_at),
        ...issue.data.items.map((n) => n.created_at)
      ])
        if (!lastActivity || date > lastActivity) lastActivity = date;
      rows.push({
        repository: project.repository,
        commits: repoCommits,
        pullRequests: prs.data.total_count,
        issues: issue.data.total_count,
        url: project.url
      });
      commits += repoCommits;
      pullRequests += prs.data.total_count;
      issues += issue.data.total_count;
    }
    // Membership may have changed while waiting on GitHub: do not commit new data for a removed member.
    const current = await access(db, user, id);
    if (!current.members.includes(githubId))
      fail(403, 'Participante removido durante a atualização.');
    const snapshot = {
      commits,
      commitsByDay: [...commitsByDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count })),
      previous: !lease.value.partial && Number.isFinite(lease.value.commits) ? {
        commits: lease.value.commits, pullRequests: lease.value.pullRequests,
        issues: lease.value.issues, syncedAt: lease.value.syncedAt
      } : null,
      pullRequests,
      issues,
      languages,
      repositories: rows,
      lastActivity,
      partial,
      syncedAt: new Date(),
      nextRefreshAt: new Date(Date.now() + 300000),
      from,
      to
    };
    await db
      .collection('learningSnapshots')
      .updateOne(
        { ...filter, leaseUntil: lease.value.leaseUntil },
        { $set: snapshot, $unset: { leaseUntil: '' } }
      );
    return { ok: true };
  } catch (error) {
    await db
      .collection('learningSnapshots')
      .updateOne(
        { ...filter, leaseUntil: lease.value.leaseUntil },
        {
          $unset: { leaseUntil: '' },
          $set: { nextRefreshAt: new Date(Date.now() + 30000) }
        }
      );
    throw error;
  }
}
module.exports = { repositories, refresh };
