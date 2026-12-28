#!/usr/bin/env node
// Local configuration only. Never read a remote environment or copy a database URI.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const target = path.join(root, '.env.environments.local');
if (fs.existsSync(target)) {
  console.log(
    '.env.environments.local já existe; nenhum valor foi substituído.'
  );
  process.exit(0);
}
const values = {
  GITHUB_CLIENT_ID: '',
  GITHUB_CLIENT_SECRET: '',
  GITHUB_TOKEN_KEY: crypto.randomBytes(32).toString('hex'),
  SESSION_SECRET: crypto.randomBytes(48).toString('hex'),
  COMMUNITY_ADMIN_GITHUB_IDS: ''
};
fs.writeFileSync(
  target,
  '# Somente testes locais. Configure um OAuth App dedicado; nao altere o app online.\n' +
    Object.entries(values)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join('\n') +
    '\n',
  { mode: 0o600, flag: 'wx' }
);
console.log(
  'Configuração local criada, sem copiar a URI do Atlas. Confira o OAuth App local conforme docs/PRIVATE_ENVIRONMENTS.md.'
);
