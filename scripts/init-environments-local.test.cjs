const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('local lab generator never imports production URI or secrets and preserves existing file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-lab-config-test-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    const script = path.join(root, 'scripts', 'init-environments-local.cjs');
    fs.copyFileSync(path.join(__dirname, 'init-environments-local.cjs'), script);
    fs.writeFileSync(path.join(root, '.env.test'), 'MONGODB_URI=mongodb+srv://DO-NOT-COPY\nGITHUB_CLIENT_SECRET=DO-NOT-COPY\n');
    execFileSync(process.execPath, [script]);
    const file = path.join(root, '.env.environments.local');
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('DO-NOT-COPY'), false);
    assert.equal(content.includes('MONGODB_URI'), false);
    assert.match(content, /GITHUB_TOKEN_KEY="[a-f0-9]{64}"/);
    assert.match(content, /SESSION_SECRET="[a-f0-9]{96}"/);
    assert.match(content, /GITHUB_CLIENT_ID=""/);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    execFileSync(process.execPath, [script]);
    assert.equal(fs.readFileSync(file, 'utf8'), content);
    const compose = fs.readFileSync(path.join(__dirname, '..', 'compose.environments.yml'), 'utf8');
    assert.match(compose, /MONGODB_URI: mongodb:\/\/mongodb:27017\/progresshub_environments_lab/);
    assert.equal(compose.includes('${MONGODB_URI'), false);
    assert.match(compose, /127\.0\.0\.1:3100:3000/);
    assert.match(compose, /127\.0\.0\.1:3101:3001/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
