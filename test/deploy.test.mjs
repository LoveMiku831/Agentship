import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { activePolicyFingerprint } from '../scripts/model-policy.mjs';
import { productionConfig } from '../scripts/setup-cloudflare.mjs';
import { canDeploy, checkPages, sendDeployment } from '../scripts/deploy.mjs';

const origin = 'https://microlearn.example.test';
const sha = 'a'.repeat(40);
const previous = 'b'.repeat(40);

test('mock preflight reads only the authenticated ledger, checks the policy and hides usage', async t => {
  let policyHash = activePolicyFingerprint;
  let requests = 0;
  const server = createServer((req, res) => {
    requests++;
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/internal/summary');
    assert.equal(req.headers.authorization, 'Bearer local-fixture');
    res.end(JSON.stringify({ budget: { policyHash, remainingMicrousd: 0, usage: ['private-canary'] } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const check = () => promisify(execFile)(process.execPath, ['scripts/smoke-live.mjs', '--check'], {
    env: { AGENTSHIP_WORKER_URL: `http://127.0.0.1:${server.address().port}`, AGENTSHIP_INTERNAL_TOKEN: 'local-fixture' }
  });
  const result = await check();
  assert.doesNotMatch(result.stdout + result.stderr, /private-canary|local-fixture/);
  policyHash = 'other';
  await assert.rejects(check(), /POLICY_MISMATCH/);
  assert.equal(requests, 2);
});

test('production config validates the routing IDs and never copies environment secrets', () => {
  const env = {
    CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), AGENTSHIP_D1_DATABASE_ID: randomUUID(), AGENTSHIP_PAGES_URL: origin,
    LINEAR_TEAM_ID: randomUUID(), LINEAR_PROJECT_ID: randomUUID(), LINEAR_READY_STATE_ID: randomUUID(),
    LINEAR_READY_LABEL_ID: randomUUID(), LINEAR_DONE_STATE_ID: randomUUID(),
    LINEAR_API_KEY: 'fixture-only', AGENTSHIP_INTERNAL_TOKEN: 'fixture-only', CLOUDFLARE_API_TOKEN: 'fixture-only'
  };
  const config = productionConfig(env);
  assert.equal(config.vars.LINEAR_PROJECT_ID, env.LINEAR_PROJECT_ID);
  assert.equal(config.d1_databases[0].database_id, env.AGENTSHIP_D1_DATABASE_ID);
  assert.equal(config.vars.AGENTSHIP_PAGES_URL, origin);
  assert.equal(JSON.stringify(config).includes('fixture-only'), false);
  assert.throws(() => productionConfig({ ...env, LINEAR_PROJECT_ID: '' }), /LINEAR_PROJECT_ID/);
  assert.throws(() => productionConfig({ ...env, LINEAR_DONE_STATE_ID: env.LINEAR_READY_STATE_ID }), /distinct/);
  assert.throws(() => productionConfig({ ...env, LINEAR_SIMPLE_LABEL_ID: 'fixture-only' }), /SIMPLE_LABEL/);
  assert.throws(() => productionConfig({ ...env, AGENTSHIP_PAGES_URL: 'http://example.test' }), /PAGES_ORIGIN/);
});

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
