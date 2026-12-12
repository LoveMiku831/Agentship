import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { canDeploy, checkPages, sendDeployment } from '../scripts/deploy.mjs';

const origin = 'https://microlearn.example.test';
const sha = 'a'.repeat(40);
const previous = 'b'.repeat(40);

test('only current main builds can deploy', () => {
  assert.equal(canDeploy('refs/heads/main', sha, sha), true);
  assert.equal(canDeploy('refs/heads/main', sha, previous), false);
  assert.equal(canDeploy('refs/heads/feature', sha, sha), false);
});

test('Pages health checks the exact published version and real site status', async () => {
  const requested = [];
  const transport = async url => {
    requested.push(new URL(url).pathname);
    return new URL(url).pathname === '/version.json' ? Response.json({ sha }) : new Response('MicroLearn');
  };
  assert.deepEqual(await checkPages(origin, sha, { transport, attempts: 1 }), { status: 'DEPLOYED', url: origin, sha });
  assert.deepEqual(requested, ['/version.json', '/']);
  await assert.rejects(() => checkPages(origin, previous, { transport, attempts: 1 }), /VERSION_MISMATCH/);
  await assert.rejects(() => checkPages(origin, sha, {
    attempts: 1, transport: async url => new URL(url).pathname === '/version.json'
      ? Response.json({ sha }) : new Response(null, { status: 503 })
  }), /PAGE_HTTP/);
});

test('deployment callback retry preserves identity and does not retry authorization failure', async () => {
  const payload = { sha, status: 'DEPLOYED', url: origin };
  const env = { GITHUB_RUN_ID: '1000', GITHUB_RUN_ATTEMPT: '2', GITHUB_SHA: sha };
  let calls = 0;
  const call = async (_env, path, body) => {
    assert.equal(path, '/internal/deployments');
    assert.deepEqual(body, { ...payload, runId: '1000', runAttempt: 2, baseSha: sha });
    if (++calls === 1) throw Object.assign(new Error('temporarily unavailable'), { status: 503 });
    return { accepted: true };
  };
  assert.deepEqual(await sendDeployment(env, payload, { call, delay: async () => {} }), { accepted: true });
  assert.equal(calls, 2);
  await assert.rejects(() => sendDeployment(env, payload, {
    call: async () => { throw Object.assign(new Error('denied'), { status: 401 }); },
    delay: () => assert.fail('should not retry unauthorized callback')
  }), /denied/);
});
