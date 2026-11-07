// Only used for authenticated local test accounts. No network requests.
const { fail } = require('./environments');
const suffix = '/projeto-demo';
const handlePattern = /^teste-local-[a-z0-9][a-z0-9-]{2,23}$/;
const repository = login => ({ full_name: login + suffix, owner: { login }, language: 'JavaScript', private: false });
function demoGithub(user) {
  return {
    async get(path, options) {
      if (path === '/user/repos') return { data: [repository(user.githubLogin)] };
      if (path === '/search/issues') return { data: { total_count: options.params.q.includes('is:pr') ? 2 : 1, items: [{ created_at: new Date().toISOString() }], incomplete_results: false } };
      const match = path.match(/^\/repos\/([^/]+)\/projeto-demo(\/languages)?$/);
      if (match && handlePattern.test(match[1])) return { data: match[2] ? { JavaScript: 5300, CSS: 1100 } : repository(match[1]) };
      fail(404, 'Na conta de teste, use o repositório fictício Projeto Demo.');
    },
    async post(_path, { variables: { login } }) {
      if (!handlePattern.test(login)) fail(400, 'A coleta de teste só está disponível para contas locais.');
      return { data: { data: { user: { contributionsCollection: { commitContributionsByRepository: [{
        repository: { nameWithOwner: login + suffix, isPrivate: false },
        contributions: { nodes: [{ commitCount: 6, occurredAt: new Date().toISOString() }], pageInfo: { hasNextPage: false } }
      }] } } } } };
    }
  };
}
module.exports = { demoGithub };
