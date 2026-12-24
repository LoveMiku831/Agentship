import { strict as assert } from 'node:assert';
import { createHmac, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare, Response } from 'miniflare';
import { publishCandidate, verifyCandidate } from '../../scripts/agent-run.mjs';
import { git } from '../../scripts/check-patch.mjs';
import { planRun, prepareRun, reserveStage, readJson } from '../../scripts/control-plane.mjs';
import { requestPlan } from '../../scripts/plan.mjs';
import { activePolicyFingerprint, policyFingerprint, stageFor } from '../../scripts/model-policy.mjs';
import { mixedPolicy } from '../model-fixtures.mjs';

const settings = {
  GITHUB_REPOSITORY: 'fixture/agentship', GITHUB_DISPATCH_TOKEN: 'github-fixture',
  AGENTSHIP_INTERNAL_TOKEN: 'internal-fixture', LINEAR_API_KEY: 'linear-fixture',
  LINEAR_WEBHOOK_SECRET: 'signing-fixture', LINEAR_TEAM_ID: 'team', LINEAR_PROJECT_ID: 'project',
  LINEAR_READY_STATE_ID: 'ready', LINEAR_READY_LABEL_ID: 'ai-ready', LINEAR_SIMPLE_LABEL_ID: 'ai-simple',
  AGENTSHIP_PAGES_URL: 'https://pages.example.test', LINEAR_DONE_STATE_ID: 'done', LINEAR_MEDIUM_LABEL_ID: 'ai-medium'
};
const baseSha = 'a'.repeat(40);
const issue = (overrides = {}) => ({
  id: randomUUID(), identifier: 'LAB-1', title: 'Improve first course title',
  description: '## Goal\nUpdate the first course title.\n\n## Scope\napps/microlearn/src/\n\n## Acceptance\n- Displays the new title\n- Progress works',
  archivedAt: null, team: { id: 'team' }, project: { id: 'project' }, state: { id: 'ready' },
  labels: { nodes: [{ id: 'ai-ready' }, { id: 'ai-simple' }] }, ...overrides
});

let bundle;
async function fixture(t, config) {
  const buildWorker = () => build({
    entryPoints: ['services/dispatcher/src/index.ts'], platform: 'node', format: 'esm', bundle: true,
    target: 'es2022', write: false, plugins: config ? [{ name: 'policy-fixture', setup(builder) {
      builder.onLoad({ filter: /[\\/]config[\\/]policy\.json$/ }, () => ({ contents: JSON.stringify(config), loader: 'json' }));
    } }] : []
  }).then(result => result.outputFiles[0].text);
  const script = await (config ? buildWorker() : bundle ??= buildWorker());
  const persist = await mkdtemp(join(tmpdir(), 'agentship-d1-'));
  const mocks = {
    issues: new Map(), dispatches: [], comments: [], failComments: false, dispatchStatus: 204,
    runs: [], pull: null, pagesSha: null, mainSha: null, included: new Set(), stateChanges: []
  };
  const outboundService = async request => {
    const url = new URL(request.url);
    if (url.hostname === 'pages.example.test') {
      if (url.pathname === '/version.json') {
        return mocks.pagesSha ? Response.json({ sha: mocks.pagesSha }) : new Response(null, { status: 503 });
      }
      return new Response('MicroLearn');
    }
    if (url.hostname === 'api.linear.app') {
      const { query, variables } = await request.json();
      if (query.includes('AgentShipIssue')) {
        if (mocks.issueStatus) return new Response(null, { status: mocks.issueStatus });
        return Response.json({ data: { issue: mocks.issues.get(variables.id) ?? null } });
      }
      if (query.includes('AgentShipComments')) return Response.json({ data: {
        issue: { comments: { nodes: mocks.comments.map(body => ({ body })) }, state: { id: 'ready' } }
      } });
      if (query.includes('AgentShipDone')) {
        mocks.stateChanges.push(variables);
        return Response.json({ data: { issueUpdate: { success: true } } });
      }
      if (query.includes('AgentShipComment')) {
        if (mocks.failComments) return new Response(null, { status: 429 });
        mocks.comments.push(variables.body);
        return Response.json({ data: { commentCreate: { success: true } } });
      }
    }
    if (url.hostname === 'api.github.com') {
      if (url.pathname.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: mocks.mainSha } });
      if (url.pathname.includes('/compare/')) {
        const comparison = url.pathname.split('/').at(-1);
        return Response.json({ status: mocks.included.has(comparison) ? 'ahead' : 'diverged' });
      }
      if (url.pathname.endsWith('/dispatches')) {
        mocks.dispatches.push(await request.json());
        return new Response(null, { status: mocks.dispatchStatus });
      }
      if (url.pathname.endsWith('/agentship.yml/runs')) return Response.json({ workflow_runs: mocks.runs });
      if (url.pathname.includes('/actions/runs/')) return Response.json(mocks.runs.find(run => run.id === Number(url.pathname.split('/').at(-1))));
      if (url.pathname.endsWith('/pulls')) return Response.json(mocks.pull ? [mocks.pull] : []);
      if (url.pathname.includes('/pulls/')) return mocks.pull ? Response.json(mocks.pull) : new Response(null, { status: 404 });
    }
    return Response.json({ error: 'Unexpected HTTP mock request' }, { status: 500 });
  };
  const create = () => new Miniflare({
    resourcePersistencePath: persist, unsafeTriggerHandlers: true, enableDevRegistry: false,
    workers: [{
      config: {
        name: 'dispatcher', compatibilityDate: '2026-12-01', compatibilityFlags: ['nodejs_compat'],
        manifest: { mainModule: 'worker.mjs', modules: { 'worker.mjs': { type: 'esm', contents: script } } },
        env: {
          ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, { type: 'text', value }])),
          DB: { type: 'd1', id: 'fixture' }
        }
      },
      dev: { outboundService: { type: 'fetcher', handler: outboundService } }
    }]
  });
  let worker = create();
  t.after(async () => {
    await worker.dispose();
    await rm(persist, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
  });
  let db = await worker.getD1Database('DB');
  const migrations = ['0001_dispatcher.sql', '0002_model_usage.sql', '0003_deployments.sql', '0004_run_metrics.sql', '0005_model_policy.sql'];
  for (const filename of migrations) {
    const sql = await readFile(`services/dispatcher/migrations/${filename}`, 'utf8');
    await db.batch(sql.replace(/^--.*$/gm, '').split(/;\s*(?=CREATE|ALTER|UPDATE|$)/).filter(statement => statement.trim()).map(statement => db.prepare(statement)));
  }
  return {
    mocks, get db() { return db; },
    summary() {
      return worker.dispatchFetch('http://worker.test/internal/summary', {
        headers: { authorization: `Bearer ${settings.AGENTSHIP_INTERNAL_TOKEN}` }
      });
    },
    async restart() {
      await worker.dispose();
      worker = create();
      db = await worker.getD1Database('DB');
    },
    async scheduled() {
      return (await worker.getWorker()).scheduled({ cron: '*/5 * * * *' });
    },
    send(path, body, token = settings.AGENTSHIP_INTERNAL_TOKEN) {
      return worker.dispatchFetch(`http://worker.test${path}`, {
        method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body)
      });
    },
    webhook(data, options = {}) {
      const body = JSON.stringify({
        action: options.action ?? 'update', type: options.type ?? 'Issue',
        data: { id: data.id }, webhookTimestamp: options.at ?? Date.now()
      });
      const signature = createHmac('sha256', settings.LINEAR_WEBHOOK_SECRET).update(body).digest('hex');
      return worker.dispatchFetch('http://worker.test/webhooks/linear', {
        method: 'POST', body, headers: {
          'linear-signature': options.signature ?? signature, 'linear-delivery': options.delivery ?? randomUUID()
        }
      });
    }
  };
}

async function eventually(read, predicate) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const value = await read();
    if (predicate(value)) return value;
    await sleep(50);
  }
  assert.fail('Timed out waiting for dispatcher');
}

test('authenticates Linear deliveries and ignores ineligible issues before dispatch', async t => {
  const f = await fixture(t);
  const ready = issue();
  assert.equal((await f.webhook(ready, { signature: '0'.repeat(64) })).status, 401);
  assert.equal((await f.webhook(ready, { at: Date.now() - 80_000 })).status, 401);
  const ignored = await f.webhook(ready, { type: 'Comment' });
  assert.equal(ignored.status, 200);
  assert.deepEqual(await ignored.json(), { ignored: true });
  for (const entry of [
    issue({ team: { id: 'other' } }), issue({ project: { id: 'other' } }),
    issue({ state: { id: 'backlog' } }), issue({ labels: { nodes: [] } })
  ]) {
    f.mocks.issues.set(entry.id, entry);
    assert.equal((await f.webhook(entry)).status, 200);
  }
  await eventually(() => f.db.prepare("SELECT COUNT(*) AS total FROM deliveries WHERE status = 'IGNORED'").first(), row => row?.total === 4);
  assert.equal(f.mocks.dispatches.length, 0);
  assert.equal((await f.send('/internal/jobs/manual', {}, 'invalid')).status, 401);
});

test('explicit Linear retry preserves the failed job and queues the same revision only once', async t => {
  const f = await fixture(t);
  const entry = issue();
  f.mocks.issues.set(entry.id, entry);
  await f.webhook(entry);
  await eventually(() => Promise.resolve(f.mocks.dispatches.length), count => count === 1);
  const id = f.mocks.dispatches[0].inputs.job_id;
  const path = `/internal/jobs/${id}`;
  const claim = { runId: '10', runAttempt: 1, baseSha };
  assert.equal((await f.send(path + '/claim', claim)).status, 200);
  assert.equal((await f.send(path + '/retry', {})).status, 409);
  const failure = { ...claim, status: 'FAILED', errorCode: 'SCOPE', eventId: 'run:10:result', firstPass: false };
  assert.equal((await f.send(path + '/result', failure)).status, 200);
  assert.equal((await f.send(path + '/retry', {}, 'invalid')).status, 401);
  const retry = await f.send(path + '/retry', {});
  assert.equal(retry.status, 201);
  const { jobId } = await retry.json();
  assert.notEqual(jobId, id);
  assert.equal((await f.send(path + '/retry', {})).status, 409);
  const { results } = await f.db.prepare('SELECT * FROM jobs ORDER BY retry_generation').all();
  assert.equal(results.length, 2);
  const [old, next] = results;
  assert.deepEqual([old.job_id, old.status, old.error_code, old.run_id], [id, 'FAILED', 'SCOPE', '10']);
  assert.deepEqual([next.job_id, next.status, next.retry_generation, next.base_sha], [jobId, 'QUEUED', 1, null]);
  assert.equal(next.issue_id, entry.id);
  assert.equal(next.revision_hash, old.revision_hash);
  await f.scheduled();
  assert.deepEqual(f.mocks.dispatches.map(d => d.inputs.job_id), [id, jobId]);
});

test('persists and deduplicates deliveries, revisions, claims, results and Linear comments', async t => {
  const f = await fixture(t);
  const entry = issue();
  f.mocks.issues.set(entry.id, entry);
  const delivery = randomUUID();
  assert.equal((await f.webhook(entry, { delivery })).status, 200);
  const duplicate = await f.webhook(entry, { delivery });
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).duplicate, true);
  await f.webhook(entry);
  await eventually(() => f.db.prepare("SELECT COUNT(*) AS total FROM deliveries WHERE status = 'PROCESSED'").first(), row => row?.total === 2);
  await eventually(() => Promise.resolve(f.mocks.dispatches.length), count => count === 1);
  const { inputs, ref } = f.mocks.dispatches[0];
  assert.equal(ref, 'main');
  const id = inputs.job_id;
  await f.restart();
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS total FROM jobs').first()).total, 1);
  const claim = { runId: '10', runAttempt: 1, baseSha };
  const claims = await Promise.all([f.send(`/internal/jobs/${id}/claim`, claim), f.send(`/internal/jobs/${id}/claim`, claim)]);
  assert.deepEqual(claims.map(response => response.status).sort(), [200, 409]);
  const ticket = (await claims.find(response => response.status === 200).json()).ticket;
  assert.deepEqual(ticket.acceptance, ['Displays the new title', 'Progress works']);
  assert.equal(ticket.complexity, 'simple');
  const outcome = { ...claim, status: 'PR_OPEN', eventId: 'run:10:result', prNumber: 7 };
  assert.equal((await f.send(`/internal/jobs/${id}/result`, { ...outcome, runId: '11' })).status, 409);
  const accepted = await f.send(`/internal/jobs/${id}/result`, outcome);
  assert.deepEqual(await accepted.json(), { accepted: true, duplicate: false });
  assert.equal((await (await f.send(`/internal/jobs/${id}/result`, outcome)).json()).duplicate, true);
  f.mocks.pull = { number: 7, state: 'open', base: { ref: 'main' }, head: { ref: `agent/${id}`, repo: { full_name: 'fixture/agentship' } } };
  f.mocks.failComments = true;
  await f.scheduled();
  assert.equal(f.mocks.comments.length, 0);
  f.mocks.failComments = false;
  await f.db.prepare('UPDATE jobs SET next_notify_at = 0').run();
  await f.scheduled();
  await f.scheduled();
  assert.equal(f.mocks.comments.length, 1);
  assert.match(f.mocks.comments[0], /pull\/7/);
  f.mocks.pull.state = 'closed';
  await f.db.prepare('UPDATE jobs SET next_attempt_at = 0').run();
  await f.scheduled();
  assert.equal((await f.db.prepare('SELECT status FROM jobs').first()).status, 'CANCELED');
});

test('a temporarily failed dispatch is reconciled when GitHub already accepted it', async t => {
  const f = await fixture(t);
  const entry = issue();
  f.mocks.issues.set(entry.id, entry);
  f.mocks.dispatchStatus = 503;
  await f.webhook(entry);
  await eventually(() => f.db.prepare("SELECT * FROM jobs WHERE status = 'DISPATCHING'").first(),
    row => row && f.mocks.dispatches.length === 1 && row.next_attempt_at - row.updated_at < 4 * 60_000);
  const id = f.mocks.dispatches[0].inputs.job_id;
  f.mocks.runs.push({ id: 55, status: 'queued', conclusion: null, display_title: `AgentShip ${id}` });
  await f.db.prepare('UPDATE jobs SET next_attempt_at = 0').run();
  await f.scheduled();
  assert.equal(f.mocks.dispatches.length, 1);
  assert.equal((await f.db.prepare('SELECT run_id FROM jobs').first()).run_id, '55');
  const input = { runId: '55', runAttempt: 1, baseSha };
  assert.equal((await f.send(`/internal/jobs/${id}/claim`, { ...input, runId: '56' })).status, 409);
  assert.equal((await f.send(`/internal/jobs/${id}/claim`, input)).status, 200);
});

test('the D1 ledger serializes stage authorization, settles real usage and retains unknown cost across months', async t => {
  const f = await fixture(t);
  const ticket = { title: 'Update course layout', description: 'Improve the product layout', acceptance: ['Updates the layout'], complexity: 'medium' };
  const register = (runId, input) => f.send('/internal/jobs/manual', { runId, runAttempt: 1, baseSha, ticket: input });
  assert.equal((await register('100', ticket)).status, 200);
  assert.equal((await register('101', ticket)).status, 409);
  assert.equal((await register('102', { ...ticket, title: 'Maintain Stripe payments' })).status, 202);
  const stage = (input, runId = '100') => f.send(`/internal/jobs/manual-${runId}/stage`, { runId, runAttempt: 1, policyHash: activePolicyFingerprint, ...input });
  const plan = { action: 'reserve', stage: 'plan', attempt: 1, key: 'gemini-plan', provider: 'gemini-free', backend: 'none', model: 'gemini-3.5-flash-lite', effort: 'medium' };
  const code = { action: 'reserve', stage: 'code', attempt: 1, key: 'gemini-code', provider: 'gemini-free', backend: 'opencode', model: 'gemini-3.1-flash-lite', effort: 'medium' };
  assert.equal((await (await stage(code)).json()).reason, 'STAGE_ORDER');
  assert.equal((await stage({ ...plan, model: 'unapproved' })).status, 409);
  const decisions = await Promise.all([stage(plan), stage(plan)]);
  const reservations = await Promise.all(decisions.map(r => r.json()));
  assert.equal(reservations.filter(r => r.authorized).length, 1);
  assert.equal(reservations.find(r => !r.authorized).reason, 'DUPLICATE_STAGE');
  const previous = '2026-01';
  await f.db.prepare("UPDATE model_usage SET month = ? WHERE stage = 'plan'").bind(previous).run();
  const settlement = { action: 'settle', stage: 'plan', attempt: 1, usage: { input: 90, output: 80, reasoning: 10 } };
  const settled = await (await stage(settlement)).json();
  assert.equal(settled.cost_microusd, 227);
  assert.equal(settled.month, previous);
  assert.equal((await (await stage({ ...settlement, usage: { input: 0, output: 0 } })).json()).cost_microusd, 227);
  assert.equal((await (await stage(code)).json()).authorized, true);
  const spending = async () => (await (await f.summary()).json()).metrics.spend;
  const pending = await spending();
  assert.deepEqual(pending, { pricedStages: 1, stages: 2, actualMicrousd: null, estimatedMicrousd: 227,
    reservedMicrousd: 310000, unknownHeldMicrousd: 0, heldMicrousd: 310000 });
  assert.equal((await f.send('/internal/jobs/manual-100/result', {
    runId: '100', runAttempt: 1, status: 'FAILED', eventId: '100:1:result', errorCode: 'QUALITY'
  })).status, 200);
  const forecast = (await (await f.summary()).json()).budget;
  assert.equal(forecast.consumedMicrousd, 310000);
  assert.equal(forecast.usage.find(row => row.stage === 'code').cost_status, 'unknown');
  assert.equal(forecast.usage.find(row => row.stage === 'code').cost_microusd, null);
  assert.equal(forecast.usage.find(row => row.stage === 'plan').cost_status, 'estimated');
  assert.deepEqual(await spending(), { ...pending, reservedMicrousd: 0, unknownHeldMicrousd: 310000 });
  await f.db.prepare("UPDATE model_usage SET cost_status='actual', cost_microusd=1500, usage_source='fixture_bill' WHERE stage='plan'").run();
  assert.deepEqual(await spending(), { ...pending, actualMicrousd: 1500, estimatedMicrousd: null,
    reservedMicrousd: 0, unknownHeldMicrousd: 310000 });
  await f.db.prepare("UPDATE model_usage SET reserved_microusd = 39950000 WHERE stage = 'code'").run();
  assert.equal((await register('103', { ...ticket, complexity: 'simple' })).status, 200);
  const denied = await (await stage({ ...code, effort: 'low' }, '103')).json();
  assert.deepEqual(denied, { authorized: false, reason: 'BLOCKED_BUDGET' });
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS total FROM model_usage WHERE job_id = 'manual-103'").first()).total, 0);
});

test('Pages failures affect only merged ancestors and healthy production recovers a lost result callback', async t => {
  const f = await fixture(t);
  const rollout = baseSha;
  const squash = 'b'.repeat(40);
  const merge = 'c'.repeat(40);
  const unrelated = 'd'.repeat(40);
  f.mocks.mainSha = rollout;
  f.mocks.included = new Set([`${squash}...${rollout}`, `${merge}...${rollout}`]);
  const time = Date.now() - 5000;
  for (const [id, state, sha, pr, source] of [
    ['squashed', 'MERGED', squash, 1, 'linear'], ['merged', 'MERGED', merge, 2, 'manual'],
    ['other', 'MERGED', unrelated, 3, 'manual'], ['review', 'PR_OPEN', null, 4, 'manual']
  ]) {
    await f.db.prepare(`INSERT INTO jobs (job_id, source, issue_id, revision_hash, ticket_json, status, merge_sha, pr_number,
      pr_url, next_attempt_at, created_at, updated_at) VALUES (?, ?, ?, ?, '{}', ?, ?, ?, ?, 0, ?, ?)`)
      .bind(id, source, source === 'linear' ? randomUUID() : null, id, state, sha, pr,
        `https://github.com/fixture/agentship/pull/${pr}`, time, time).run();
  }
  const callback = {
    runId: '400', runAttempt: 1, sha: rollout, status: 'DEPLOY_FAILED', url: 'https://pages.example.test'
  };
  assert.equal((await f.send('/internal/deployments', { ...callback, url: 'https://other.example.test' })).status, 400);
  assert.equal((await (await f.send('/internal/deployments', callback)).json()).duplicate, false);
  assert.equal((await (await f.send('/internal/deployments', callback)).json()).duplicate, true);
  assert.equal((await f.send('/internal/deployments', { ...callback, status: 'DEPLOYED' })).status, 409);
  await f.scheduled();
  async function state() {
    const { results } = await f.db.prepare('SELECT job_id, status FROM jobs ORDER BY job_id').all();
    return Object.fromEntries(results.map(row => [row.job_id, row.status]));
  }
  assert.deepEqual(await state(), { merged: 'DEPLOY_FAILED', other: 'MERGED', review: 'PR_OPEN', squashed: 'DEPLOY_FAILED' });
  f.mocks.pagesSha = rollout;
  await f.db.prepare('UPDATE jobs SET next_attempt_at = 0').run();
  await f.scheduled();
  assert.deepEqual(await state(), { merged: 'DEPLOYED', other: 'MERGED', review: 'PR_OPEN', squashed: 'DEPLOYED' });
  assert.match(f.mocks.comments.at(-1), /pages\.example\.test/);
  assert.equal(f.mocks.stateChanges.at(-1).state, 'done');
  assert.equal((await f.db.prepare('SELECT COUNT(*) AS count FROM model_usage').first()).count, 0);
});

test('smoke:mock signs a Linear ticket, plans, verifies and publishes a Git candidate, then records deployment', async t => {
  const f = await fixture(t);
  const directory = await mkdtemp(join(tmpdir(), 'agentship-smoke-'));
  t.after(() => rm(directory, { force: true, recursive: true, maxRetries: 4, retryDelay: 200 }));
  const cwd = join(directory, 'project');
  const product = 'apps/microlearn/src/';
  const titleFile = product + 'title.mjs';
  const progressFile = product + 'progress.mjs';
  await mkdir(join(cwd, product), { recursive: true });
  await mkdir(join(cwd, 'tests'), { recursive: true });
  await writeFile(join(cwd, titleFile), 'export const title = "Original";\n');
  await writeFile(join(cwd, progressFile), 'export const progress = 0;\n');
  const gate = 'node --check ' + titleFile;
  await writeFile(join(cwd, 'package.json'), JSON.stringify({
    name: 'agentship-smoke-fixture', private: true,
    scripts: { lint: gate, typecheck: gate, test: 'node --test tests/product.test.mjs', build: gate }
  }));
  await writeFile(join(cwd, 'tests/product.test.mjs'), `
    import assert from 'node:assert/strict';
    import { test } from 'node:test';
    import { title } from '../${titleFile}';
    import { progress } from '../${progressFile}';
    test('product acceptance', () => { assert.equal(title, 'AI foundations'); assert.equal(progress, 1); });
  `);
  git(cwd, 'init', '-b', 'main');
  git(cwd, 'config', 'core.autocrlf', 'false');
  git(cwd, 'config', 'user.name', 'AgentShip fixture');
  git(cwd, 'config', 'user.email', 'agentship@example.test');
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-m', 'Trusted smoke fixture');
  const gitSha = git(cwd, 'rev-parse', 'HEAD').trim();

  const entry = issue({
    title: 'Update the course name and initial lesson count',
    description: '## Goal\nUse the new title and lesson count.\n## Scope\napps/microlearn/src/\n## Acceptance\n- Use AI foundations\n- Show one lesson complete',
    labels: { nodes: [{ id: 'ai-ready' }, { id: 'ai-medium' }] }
  });
  f.mocks.issues.set(entry.id, entry);
  await f.webhook(entry);
  await eventually(() => Promise.resolve(f.mocks.dispatches.length), length => length === 1);
  const jobId = f.mocks.dispatches[0].inputs.job_id;
  const env = {
    GITHUB_RUN_ID: '600', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: gitSha,
    LINEAR_JOB_ID: jobId, GEMINI_FREE_API_KEY: 'fixture-only'
  };
  const call = async (_env, path, body) => {
    const response = await f.send(path, body);
    if (!response.ok) throw Object.assign(new Error('Mock Worker call failed'), { status: response.status });
    return response.json();
  };
  const runDir = join(directory, 'run');
  assert.equal((await prepareRun(env, runDir, call)).claimed, true);
  const plan = { summary: 'Update title and progress', files: [titleFile, progressFile],
    steps: ['Change the exports'], tests: ['Run product assertions'], risks: [] };
  const planned = await planRun(env, runDir, {
    call, planner: (ticket, stage, key) => requestPlan(ticket, stage, key, {
      paths: [titleFile, progressFile],
      fetch: async (_url, options) => {
        assert.equal(String(_url), 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
        assert.equal(JSON.parse(options.body).model, 'gemini-3.5-flash-lite');
        return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(plan) } }],
          usage: { prompt_tokens: 110, completion_tokens: 95 } });
      }
    })
  });
  assert.equal(planned.planned, true);
  assert.match(await readFile(join(runDir, 'prompt.md'), 'utf8'), /Update title and progress/);
  const code = await reserveStage(env, runDir, 'code', 1, call);
  assert.equal(code.authorized, true);
  assert.equal(code.model, 'gemini-3.1-flash-lite');
  assert.equal(code.backend, 'opencode');
  await writeFile(join(cwd, titleFile), 'export const title = "AI foundations";\n');
  await writeFile(join(cwd, progressFile), 'export const progress = 1;\n');
  git(cwd, 'add', '-A');
  const patchPath = join(directory, 'candidate.patch');
  await writeFile(patchPath, git(cwd, 'diff', '--cached', '--binary', gitSha));
  git(cwd, 'reset', '--hard', gitSha);
  const ticket = readJson(join(runDir, 'ticket.json'));
  const verified = verifyCandidate(cwd, patchPath, ticket);
  assert.equal(verified.status, 'PASS', verified.log);
  assert.equal(verified.files.length, 2);
  git(cwd, 'reset', '--hard', gitSha);
  const branch = `agent/${jobId}`;
  const mergedSha = '7'.repeat(40);
  const pr = await publishCandidate({
    cwd, patchPath, ticket, verified, runUrl: 'https://example.test/actions/runs/600',
    provider: {
      findPull: () => null,
      mainSha: () => gitSha,
      branchTree: () => null,
      push(ref, target) {
        assert.equal(target, branch);
        git(cwd, 'branch', target, ref);
      },
      createPull(target) {
        assert.equal(target, branch);
        f.mocks.pull = { number: 23, state: 'open', merged_at: null, merge_commit_sha: null,
          base: { ref: 'main' }, head: { ref: target, repo: { full_name: 'fixture/agentship' } } };
        return { number: 23, url: 'https://github.com/fixture/agentship/pull/23' };
      }
    }
  });
  assert.equal(git(cwd, 'rev-parse', 'main').trim(), gitSha);
  const report = await call(env, `/internal/jobs/${jobId}/result`, {
    runId: '600', runAttempt: 1, status: 'PR_OPEN', eventId: '600:1:result', prNumber: pr.number, firstPass: true
  });
  assert.equal(report.accepted, true);
  await f.scheduled();
  assert.match(f.mocks.comments.at(-1), /PR_OPEN/);

  // Only the external human merge observation may advance the pull request.
  Object.assign(f.mocks.pull, { state: 'closed', merged_at: new Date().toISOString(), merge_commit_sha: mergedSha });
  f.mocks.mainSha = mergedSha;
  f.mocks.pagesSha = mergedSha;
  await call(env, '/internal/deployments', { runId: '601', runAttempt: 1, sha: mergedSha,
    status: 'DEPLOYED', url: settings.AGENTSHIP_PAGES_URL });
  await f.db.prepare('UPDATE jobs SET next_attempt_at = 0').run();
  await f.scheduled();
  assert.match(f.mocks.comments.at(-1), /DEPLOYED/);
  const summary = await (await f.summary()).json();
  assert.equal(summary.metrics.firstPassRate, 1);
  assert.equal(summary.metrics.firstPassSample, 1);
  assert.equal(summary.metrics.acceptedPrCount, 1);
  assert.equal(summary.metrics.spend.pricedStages, 1);
  assert.equal(summary.metrics.spend.stages, 2);
  assert.equal(summary.metrics.spend.actualMicrousd, null);
  assert.equal(summary.metrics.spend.heldMicrousd, 310000);
});

test('Linear is rechecked after queueing and before each paid authorization', async t => {
  const f = await fixture(t);
  for (const [index, variant] of ['labels', 'revision', 'archive', 'unchanged'].entries()) {
    const entry = issue();
    f.mocks.issues.set(entry.id, entry);
    await f.webhook(entry);
    await eventually(() => Promise.resolve(f.mocks.dispatches.length), n => n === index + 1);
    const job = f.mocks.dispatches[index].inputs.job_id;
    const identity = { runId: String(750 + index), runAttempt: 1, baseSha };
    assert.equal((await f.send(`/internal/jobs/${job}/claim`, identity)).status, 200);
    const endpoint = `/internal/jobs/${job}/stage`;
    const stage = { ...identity, action: 'reserve', stage: 'code', attempt: 1, policyHash: activePolicyFingerprint, key: 'gemini-code', provider: 'gemini-free', backend: 'opencode', model: 'gemini-3.1-flash-lite', effort: 'low' };
    if (variant === 'labels') entry.labels = { nodes: [] };
    if (variant === 'revision') entry.title += ' with revised requirements';
    if (variant === 'archive') entry.archivedAt = new Date().toISOString();
    if (variant === 'unchanged') {
      f.mocks.issueStatus = 503;
      assert.equal((await (await f.send(endpoint, stage)).json()).reason, 'LINEAR_RECHECK_RETRY');
      assert.equal((await f.db.prepare('SELECT status FROM jobs WHERE job_id = ?').bind(job).first()).status, 'RUNNING');
      f.mocks.issueStatus = 0;
    }
    const reservation = await (await f.send(endpoint, stage)).json();
    const usage = await f.db.prepare('SELECT COUNT(*) AS total FROM model_usage WHERE job_id = ?').bind(job).first();
    assert.equal(usage.total, variant === 'unchanged' ? 1 : 0);
    if (variant === 'unchanged') assert.equal(reservation.authorized, true);
    else {
      assert.equal(reservation.reason, variant === 'revision' ? 'LINEAR_REVISION_CHANGED' : 'LINEAR_NOT_READY');
      assert.equal((await f.db.prepare('SELECT status FROM jobs WHERE job_id = ?').bind(job).first()).status, 'CANCELED');
    }
  }
});

test('D1 meters OpenAI planning, DeepSeek coding and Gemini repair under one policy', async t => {
  const config = mixedPolicy();
  const f = await fixture(t, config);
  const identity = { runId: '850', runAttempt: 1, baseSha };
  const manual = { ...identity, ticket: { title: 'Update course copy', description: 'Improve the product title',
    acceptance: ['Displays the new title'], complexity: 'medium' } };
  const response = await f.send('/internal/jobs/manual', manual);
  assert.equal(response.status, 200);
  const { ticket } = await response.json();
  const hash = policyFingerprint(config);
  const endpoint = '/internal/jobs/manual-850/stage';
  const request = body => f.send(endpoint, { ...identity, policyHash: hash, ...body });
  const plans = stageFor(ticket, 'plan', 1, config);
  assert.equal((await request({ ...plans, stage: 'plan', action: 'reserve', attempt: 1,
    policyHash: activePolicyFingerprint })).status, 409);
  const rejected = await f.db.prepare('SELECT COUNT(*) AS total FROM model_usage').first();
  assert.equal(rejected.total, 0);
  for (const [stage, provider] of [['plan', 'openai'], ['code', 'deepseek'], ['repair', 'gemini']]) {
    const spec = stageFor(ticket, stage, 1, config);
    const reservation = await (await request({ ...spec, stage, action: 'reserve', attempt: 1 })).json();
    assert.equal(reservation.authorized, true);
    assert.equal(reservation.provider, provider);
    await request({ action: 'settle', stage, attempt: 1, usageSource: 'provider_proxy',
      usage: stage === 'code' ? null : { input: 50, output: 25, cacheRead: 10 } });
  }
  const { budget } = await (await f.summary()).json();
  const rows = Object.fromEntries(budget.usage.map(row => [row.provider, row]));
  assert.equal(rows.openai.backend, 'http');
  assert.equal(rows.openai.cost_status, 'estimated');
  assert.equal(rows.deepseek.backend, 'opencode');
  assert.equal(rows.deepseek.cost_status, 'unknown');
  assert.equal(rows.deepseek.reserved_microusd, 310000);
  assert.equal(rows.gemini.usage_source, 'provider_proxy');
  assert.equal(rows.gemini.policy_version, 2);
  assert.equal(rows.gemini.policy_hash, hash);
});
