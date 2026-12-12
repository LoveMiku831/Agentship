import { strict as assert } from 'node:assert';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { estimateCost, selectRoute, validatePlan } from '../scripts/models.mjs';
import { planRun, prepareRun } from '../scripts/control-plane.mjs';
import { requestPlan } from '../scripts/plan.mjs';
import { policy } from '../scripts/ticket.mjs';

const paths = ['apps/microlearn/src/content.ts'];
const ticket = { complexity: 'medium', risk: 'product', allowedScope: paths };
const candidate = { summary: 'Edit title', files: paths, steps: ['Update heading'], tests: ['Read new heading'], risks: [] };

test('routes all tiers, rejects sensitive work and rejects unpriced models', () => {
  assert.equal(selectRoute({ ...ticket, complexity: 'simple' }).plan, null);
  assert.equal(selectRoute(ticket).plan.model, policy.models.strong);
  assert.equal(selectRoute(ticket).code.model, policy.models.cheap);
  const complex = selectRoute({ ...ticket, complexity: 'complex' });
  assert.equal(complex.plan.effort, 'high');
  assert.equal(complex.code.model, policy.models.strong);
  assert.equal(complex.repairs.length, 1);
  assert.equal(selectRoute({ ...ticket, risk: 'sensitive' }).status, 'NEEDS_REVIEW');
  const broken = structuredClone(policy);
  broken.models.cheap = 'not-priced';
  assert.throws(() => selectRoute(ticket, broken), /Unpriced/);
});

test('prices cache hits and rounds microdollars without charging reasoning twice', () => {
  const price = policy.models.prices[policy.models.cheap];
  assert.equal(estimateCost({ input: 1000, cacheRead: 800, output: 500, reasoning: 300 }, price), 2460);
  assert.equal(estimateCost({ input: 1, output: 0 }, price), 1);
  assert.equal(estimateCost({ input: 270001, output: 0 }, price), null);
  assert.equal(estimateCost({ input: 100, cacheWrite: 20, output: 10 }, price), null);
  assert.equal(estimateCost(null, price), null);
});

test('plans have a bounded schema and a product-only scope with structured provider usage', async () => {
  assert.throws(() => validatePlan({ ...candidate, files: ['.github/workflows/ci.yml'] }, ticket), /PLAN_SCOPE/);
  assert.throws(() => validatePlan({ ...candidate, steps: [] }, ticket), /PLAN_SCHEMA/);
  const result = await requestPlan(ticket, selectRoute(ticket).plan, 'test-key', {
    paths, fetch: async (url, init) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const params = JSON.parse(init.body);
      assert.deepEqual(params.tools, []);
      assert.equal(params.store, false);
      assert.equal(params.text.format.type, 'json_schema');
      return Response.json({ status: 'completed', output: [{ content: [
        { type: 'output_text', text: JSON.stringify(candidate) }
      ] }], usage: { input_tokens: 90, output_tokens: 80, output_tokens_details: { reasoning_tokens: 10 } } });
    }
  });
  assert.deepEqual(result.plan, candidate);
  assert.equal(result.usage.input, 90);
  assert.equal(result.usage.reasoning, 10);
});

test('manual routing refuses an unmetered bypass and budget denial prevents planning', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'agentship-plan-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const env = { GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: 'a'.repeat(40), TASK_TITLE: 'Improve title',
    TASK_COMPLEXITY: 'medium', TASK_MODE: 'live', OPENAI_API_KEY: 'test-key', AGENTSHIP_WORKER_URL: 'https://worker.test',
    AGENTSHIP_ALLOW_UNMETERED_SMOKE: 'true' };
  await assert.rejects(() => prepareRun({ ...env, TASK_MODE: 'smoke' }, dir), /UNMETERED_SMOKE_DISABLED/);
  let calls = 0;
  const call = async (_env, path) => {
    calls++;
    if (path.endsWith('/manual')) return { ticket: { ...ticket, jobId: 'manual-42', baseSha: env.GITHUB_SHA } };
    return { authorized: false, reason: 'BLOCKED_BUDGET' };
  };
  await prepareRun(env, dir, call);
  const result = await planRun(env, dir, { call, planner: () => assert.fail('planner must not be called') });
  assert.equal(result.state, 'BLOCKED_BUDGET');
  assert.equal(calls, 2);
});
