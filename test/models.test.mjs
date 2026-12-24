import { strict as assert } from 'node:assert';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { estimateCost, selectRoute, validatePlan } from '../scripts/models.mjs';
import { planRun, prepareRun } from '../scripts/control-plane.mjs';
import { requestPlan } from '../scripts/plan.mjs';
import { policy } from '../scripts/ticket.mjs';
import { modelPolicy, policyFingerprint, validatePolicy } from '../scripts/model-policy.mjs';
import { activeModelSecrets } from '../scripts/model-cli.mjs';
import { normalizeUsage, providerRequest } from '../scripts/providers.mjs';
import { normalizeTicket } from '../scripts/ticket.mjs';
import { legacyPolicy, mixedPolicy, openAIPolicy, withModel } from './model-fixtures.mjs';

const paths = ['apps/microlearn/src/content.ts'];
const ticket = { complexity: 'medium', risk: 'product', allowedScope: paths };
const candidate = { summary: 'Edit title', files: paths, steps: ['Update heading'], tests: ['Read new heading'], risks: [] };

test('routes all tiers, rejects sensitive work and rejects unpriced models', () => {
  assert.equal(selectRoute({ ...ticket, complexity: 'simple' }).plan, null);
  assert.equal(selectRoute(ticket).plan.model, 'gemini-3.5-flash-lite');
  assert.equal(selectRoute(ticket).code.model, 'gemini-3.1-flash-lite');
  const complex = selectRoute({ ...ticket, complexity: 'complex' });
  assert.equal(complex.plan.effort, 'high');
  assert.equal(complex.code.model, 'gemini-3.5-flash-lite');
  assert.equal(complex.repairs.length, 1);
  assert.equal(selectRoute({ ...ticket, risk: 'sensitive' }).status, 'NEEDS_REVIEW');
  const broken = structuredClone(policy);
  delete broken.models['gemini-code'].price;
  assert.throws(() => selectRoute(ticket, broken), /Unpriced/);
});

test('only the isolated free project can serve any active stage, including retries', () => {
  assert.deepEqual(activeModelSecrets(), ['GEMINI_FREE_API_KEY']);
  assert.deepEqual(activeModelSecrets(openAIPolicy()), ['OPENAI_API_KEY']);
  for (const complexity of ['simple', 'medium', 'complex']) {
    const route = selectRoute({ ...ticket, complexity });
    for (const spec of [route.plan, route.code, ...route.repairs].filter(Boolean)) {
      assert.equal(spec.provider, 'gemini-free');
      assert.equal(spec.backend, spec === route.plan ? 'none' : 'opencode');
    }
  }
  for (const replacement of [{ secret: 'GEMINI_API_KEY' }, { secret: 'OPENAI_API_KEY' },
    { baseUrl: 'https://example.test' }, { kind: 'custom', secret: 'CUSTOM_OTHER_API_KEY' }]) {
    const invalid = structuredClone(policy);
    Object.assign(invalid.providers['gemini-free'], replacement);
    assert.throws(() => validatePolicy(invalid), /free project binding/);
  }
});

test('Gemini discovery uses its native directory without credentials in URLs', async () => {
  await providerRequest(policy.providers['gemini-free'], 'models', 'fixture', {
    fetch: (url, init) => {
      assert.equal(url.origin + url.pathname, 'https://generativelanguage.googleapis.com/v1beta/models');
      assert.equal(url.search, '?pageSize=1000');
      assert.equal(init.method, 'GET');
      assert.equal(init.redirect, 'error');
      assert.deepEqual(init.headers, { 'x-goog-api-key': 'fixture' });
      return Response.json({ models: [] });
    }
  });
});

test('mock jobs never select a repository model secret', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'agentship-mock-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const run = await prepareRun({ GITHUB_RUN_ID: '81', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: 'b'.repeat(40),
    TASK_MODE: 'mock', TASK_COMPLEXITY: 'medium' }, dir);
  for (const key of ['planSecret', 'codeSecret', 'repairSecret', 'escalationSecret']) assert.equal(run[key], '');
});

test('prices cache hits and rounds microdollars without charging reasoning twice', () => {
  const price = policy.models.cheap.price;
  assert.equal(estimateCost({ input: 1000, cacheRead: 800, output: 500, reasoning: 300 }, price), 2460);
  assert.equal(estimateCost({ input: 1, output: 0 }, price), 1);
  assert.equal(estimateCost({ input: 270001, output: 0 }, price), null);
  assert.equal(estimateCost({ input: 100, cacheWrite: 20, output: 10 }, price), null);
  assert.equal(estimateCost(null, price), null);
});

test('uses standard GPT-5.4 rates for both planning and escalation', () => {
  const usage = { input: 20000, cacheRead: 4000, output: 2000, reasoning: 1000 };
  for (const alias of ['strong-plan', 'strong']) {
    assert.equal(estimateCost(usage, policy.models[alias].price), 71000);
  }
  assert.equal(estimateCost(usage, policy.models.cheap.price), 21300);
});

test('plans have a bounded schema and a product-only scope with structured provider usage', async () => {
  assert.throws(() => validatePlan({ ...candidate, files: ['.github/workflows/ci.yml'] }, ticket), /PLAN_SCOPE/);
  assert.throws(() => validatePlan({ ...candidate, steps: [] }, ticket), /PLAN_SCHEMA/);
  const config = openAIPolicy();
  const result = await requestPlan(ticket, selectRoute(ticket, config).plan, 'test-key', {
    paths, config, fetch: async (url, init) => {
      assert.equal(String(url), 'https://api.openai.com/v1/responses');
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
    TASK_COMPLEXITY: 'medium', TASK_MODE: 'live', GEMINI_FREE_API_KEY: 'test-key', AGENTSHIP_WORKER_URL: 'https://worker.test',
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

test('legacy policy migrates without changing models, rates, efforts or budget', () => {
  const legacy = legacyPolicy();
  const migrated = validatePolicy(legacy);
  assert.equal(migrated.version, 2);
  for (const complexity of ['simple', 'medium', 'complex']) {
    assert.deepEqual(selectRoute({ ...ticket, complexity }, legacy), selectRoute({ ...ticket, complexity }, openAIPolicy()));
  }
  assert.deepEqual(migrated.models.cheap.price, modelPolicy.models.cheap.price);
});

test('chooses independent providers and rejects ambiguous credentials, protocols and unsupported routes', () => {
  const config = mixedPolicy();
  const route = selectRoute(ticket, config);
  assert.equal(route.plan.provider, 'openai');
  assert.equal(route.code.provider, 'deepseek');
  assert.equal(route.code.backend, 'opencode');
  assert.equal(route.repairs[0].provider, 'gemini');
  assert.equal(route.repairs[1].provider, 'openai');
  const onlyGeminiPlan = structuredClone(config);
  onlyGeminiPlan.budget.routes.medium.plan = { model: 'gemini-fixture', reserve: 120000 };
  onlyGeminiPlan.budget.routes.medium.code = { model: 'cheap', reserve: 310000 };
  assert.deepEqual([selectRoute(ticket, onlyGeminiPlan).plan.provider, selectRoute(ticket, onlyGeminiPlan).code.provider], ['gemini', 'openai']);
  assert.equal(selectRoute({ ...ticket, complexity: 'simple' }, config).plan, null);
  assert.equal(selectRoute({ ...ticket, complexity: 'simple' }, config).code.model, modelPolicy.models.cheap.id);
  const custom = withModel(config, 'custom');
  assert.equal(validatePolicy(config).models[custom].provider, 'custom');
  assert.notEqual(policyFingerprint(config), policyFingerprint(modelPolicy));
  const sorted = Object.fromEntries(Object.entries(config).reverse());
  assert.equal(policyFingerprint(config), policyFingerprint(sorted));
  for (const mutate of [
    p => { p.providers.openai.baseUrl = 'https://models.example.test/v1'; },
    p => { p.providers.custom.secret = 'OPENAI_API_KEY'; },
    p => { p.providers.custom.secret = 'AGENTSHIP_INTERNAL_TOKEN'; },
    p => { p.providers.custom.apiKey = 'fixture'; },
    p => { p.models[custom].backend = 'codex'; },
    p => { p.models['deepseek-fixture'].enabled = false; },
    p => { delete p.models['deepseek-fixture'].price; },
    p => { p.budget.routes.medium.code.model = 'unlisted'; }
  ]) {
    const invalid = structuredClone(config);
    mutate(invalid);
    assert.throws(() => validatePolicy(invalid));
  }
  const raw = normalizeTicket({ title: 'Update course text', description: 'Update course text', acceptance: 'Keeps quiz working.',
    source: 'manual', jobId: 'manual-4', baseSha: 'a'.repeat(40), complexity: 'simple',
    provider: 'custom', model: 'malicious', baseUrl: 'https://untrusted.example', secret: 'GITHUB_TOKEN' });
  assert.equal(selectRoute(raw, config).code.provider, 'openai');
  assert.equal(Object.hasOwn(raw, 'baseUrl'), false);
});

test('normalizes Chat providers without assuming support for OpenAI-specific options', async () => {
  const config = mixedPolicy();
  const custom = withModel(config, 'custom');
  for (const [alias, endpoint] of [
    ['gemini-fixture', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'],
    ['deepseek-fixture', 'https://api.deepseek.com/chat/completions'],
    [custom, 'https://models.example.test/v1/chat/completions']
  ]) {
    config.budget.routes.medium.plan = { model: alias, reserve: 120000 };
    const stage = selectRoute(ticket, config).plan;
    const result = await requestPlan(ticket, stage, 'test-key', { config, paths, fetch: async (url, init) => {
      assert.equal(String(url), endpoint);
      assert.equal(init.redirect, 'error');
      const params = JSON.parse(init.body);
      assert.equal(params.model, stage.model);
      assert.equal(Object.hasOwn(params, 'reasoning'), false);
      assert.equal(Object.hasOwn(params, 'reasoning_effort'), false);
      assert.equal(Object.hasOwn(params, 'response_format'), stage.provider !== 'gemini');
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(candidate) } }],
        usage: { prompt_tokens: 40, completion_tokens: 12, prompt_tokens_details: { cached_tokens: 10 },
          prompt_cache_hit_tokens: 20, prompt_cache_miss_tokens: 20 } });
    } });
    assert.equal(result.provider, stage.provider);
    assert.equal(result.usage.cacheRead, stage.provider === 'deepseek' ? 20 : 10);
    assert.deepEqual(result.plan, candidate);
    await assert.rejects(() => requestPlan(ticket, stage, 'test-key', { paths, config,
      fetch: async () => new Response(null, { status: 404 }) }), /MODEL_NOT_FOUND/);
    await assert.rejects(() => requestPlan(ticket, stage, '', { paths, config,
      fetch: () => assert.fail('missing key must never call provider') }), /MODEL_SECRET_MISSING/);
  }
  assert.equal(normalizeUsage('chat', { prompt_tokens: 1, completion_tokens: 2 }, 'deepseek'), null);
  const price = { ...modelPolicy.models.cheap.price, reasoning: 'separate' };
  assert.equal(estimateCost({ input: 100, output: 20, reasoning: 30 }, price), 300);
});
