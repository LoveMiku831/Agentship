import { strict as assert } from 'node:assert';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { git, applyCandidate } from '../scripts/check-patch.mjs';
import { dockerArguments, runOpenCode } from '../scripts/opencode-runner.mjs';
import { createModelRelay, relayKey } from '../scripts/opencode-relay.mjs';
import { modelSettings, stageFor } from '../scripts/model-policy.mjs';
import { mixedPolicy } from './model-fixtures.mjs';

const config = mixedPolicy();
const ticket = { complexity: 'medium', risk: 'product', allowedScope: ['apps/microlearn/src/'] };
const stage = stageFor(ticket, 'code', 1, config);
const { provider, model } = modelSettings(stage, config);

test('OpenCode runs on a networkless container with a read-only repository and one writable product mount', () => {
  const args = dockerArguments({ cwd: '/repo', folder: '/relay', binary: '/trusted/opencode', name: 'fixture', uid: '1001:1001', model });
  assert.ok(args.includes('--read-only'));
  assert.equal(args[args.indexOf('--network') + 1], 'none');
  assert.ok(args.includes('type=bind,src=/repo,dst=/workspace,readonly'));
  assert.ok(args.some(arg => arg.includes('dst=/workspace/apps/microlearn/src') && !arg.endsWith('readonly')));
  assert.ok(args.includes('type=bind,src=/relay,dst=/input,readonly'));
  for (const name of ['GITHUB_TOKEN', 'CLOUDFLARE_API_TOKEN', 'AGENTSHIP_INTERNAL_TOKEN', 'MODEL_API_KEY']) {
    assert.ok(!args.some(arg => arg.includes(name)));
  }
});

test('relay authenticates one model, shapes provider requests and collects structured usage', async t => {
  let calls = 0;
  const relay = createModelRelay({ provider, model, stage, key: 'provider-test-secret',
    transport: async (url, request) => {
      calls++;
      assert.equal(String(url), 'https://api.deepseek.com/chat/completions');
      assert.equal(request.redirect, 'error');
      assert.equal(request.headers.authorization, 'Bearer provider-test-secret');
      const payload = JSON.parse(request.body);
      assert.equal(payload.model, model.id);
      assert.equal(Object.hasOwn(payload, 'api_key'), false);
      assert.equal(Object.hasOwn(payload, 'provider'), false);
      return Response.json({ usage: { prompt_tokens: 20, completion_tokens: 10, prompt_cache_hit_tokens: 3 } });
    } });
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  t.after(() => new Promise(done => { relay.server.closeAllConnections(); relay.server.close(done); }));
  const base = `http://127.0.0.1:${relay.server.address().port}`;
  const send = (path, name, key = relayKey) => fetch(base + path, {
    method: 'POST', headers: { authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: name, messages: [], api_key: 'wrong', provider: 'wrong' })
  });
  assert.equal((await send('/v1/models', model.id)).status, 404);
  assert.equal((await send('/v1/chat/completions', model.id, 'wrong')).status, 404);
  assert.equal((await send('/v1/chat/completions', 'other')).status, 400);
  assert.equal(calls, 0);
  await (await send('/v1/chat/completions', model.id)).json();
  assert.equal(calls, 1);
  assert.deepEqual(relay.usage(), { input: 20, output: 10, cacheRead: 3, cacheWrite: 0, reasoning: 0 });
});

test('Gemini relays restore the matching tool signature and stop on quota exhaustion', async t => {
  const spec = stageFor(ticket, 'code', 1);
  const settings = modelSettings(spec);
  let count = 0;
  const relay = createModelRelay({ ...settings, stage: spec, key: 'mock-project',
    transport: async (url, init) => {
      assert.equal(String(url), 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
      const body = JSON.parse(init.body);
      count++;
      if (count === 1) {
        const calls = [{ index: 0, id: 'one', function: { name: 'read' } },
          { index: 0, extra_content: { google: { thought_signature: 'opaque-test-value' } } }];
        const events = calls.map(call => ({ choices: [{ delta: { tool_calls: [call] } }] }));
        events.push({ choices: [], usage: { prompt_tokens: 25, completion_tokens: 11 } });
        return new Response(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('') + 'data: [DONE]\n\n',
          { headers: { 'content-type': 'text/event-stream' } });
      }
      const [matching, differentId, differentName] = body.messages[0].tool_calls;
      assert.equal(matching.extra_content.google.thought_signature, 'opaque-test-value');
      assert.equal(differentId.extra_content, undefined);
      assert.equal(differentName.extra_content, undefined);
      return new Response('private quota details', { status: 429 });
    } });
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  t.after(() => new Promise(resolve => { relay.server.closeAllConnections(); relay.server.close(resolve); }));
  const send = messages => fetch('http://127.0.0.1:' + relay.server.address().port + '/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + relayKey },
    body: JSON.stringify({ model: spec.model, messages, stream: true })
  });
  await (await send([])).text();
  assert.equal(relay.usage().input, 25);
  const rejected = await send([{ role: 'assistant', tool_calls: [
    { id: 'one', function: { name: 'read' } }, { id: 'two', function: { name: 'read' } },
    { id: 'one', function: { name: 'edit' } }
  ] }]);
  assert.equal(rejected.status, 429);
  assert.doesNotMatch(await rejected.text(), /private|opaque-test-value/);
  assert.equal((await send([])).status, 429);
  assert.equal(count, 2);
  assert.equal(relay.failure(), 'MODEL_HTTP_429');
  assert.equal(relay.usage(), null);
});

test('free Gemini paces concurrent requests and cancels pending work at the stage deadline', async t => {
  const spec = stageFor(ticket, 'code', 1);
  const controller = new AbortController();
  const starts = [];
  const relay = createModelRelay({ ...modelSettings(spec), stage: spec, key: 'mock-project',
    signal: controller.signal, transport: async () => {
      starts.push(performance.now());
      return Response.json({ usage: { prompt_tokens: 8, completion_tokens: 2 } });
    } });
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  t.after(() => new Promise(resolve => { relay.server.closeAllConnections(); relay.server.close(resolve); }));
  const send = () => fetch('http://127.0.0.1:' + relay.server.address().port + '/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + relayKey },
    body: JSON.stringify({ model: spec.model, messages: [] })
  });
  const responses = await Promise.all([send(), send()]);
  assert.deepEqual(responses.map(r => r.status), [200, 200]);
  assert.ok(starts[1] - starts[0] >= 4900);
  assert.equal(relay.usage().input, 16);
  const pending = send();
  await once(relay.server, 'request');
  controller.abort();
  assert.equal((await pending).status, 502);
  assert.equal(starts.length, 2);
});

function chatStream(tool, modelName, index) {
  const data = (delta, finish_reason = null) => ({
    id: `chatcmpl-agentship-test-${index}`, object: 'chat.completion.chunk', created: 1, model: modelName,
    choices: [{ index: 0, delta, finish_reason }]
  });
  const events = [data({ role: 'assistant' })];
  if (tool) {
    events.push(data({ tool_calls: [{ index: 0, id: tool.id, type: 'function',
      function: { name: tool.name, arguments: JSON.stringify(tool.args) } }] }));
  } else {
    events.push(data({ content: 'Product fixture updated.' }));
  }
  events.push(data({}, tool ? 'tool_calls' : 'stop'), {
    ...data({}), choices: [], usage: { prompt_tokens: 32, completion_tokens: 8, prompt_cache_hit_tokens: 0 }
  });
  return new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n',
    { headers: { 'content-type': 'text/event-stream' } });
}

test('actual OpenCode writes a scoped patch under Docker with mocked provider traffic', {
  skip: process.env.AGENTSHIP_TEST_OPENCODE !== '1', timeout: 100_000
}, async t => {
  const folder = await mkdtemp(join(tmpdir(), 'agentship-opencode-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const cwd = join(folder, 'project');
  const file = 'apps/microlearn/src/title.ts';
  const path = '/workspace/' + file;
  await mkdir(join(cwd, 'apps/microlearn/src'), { recursive: true });
  const original = 'export const title = "Original";\n';
  const edited = 'export const title = "Revised";\n';
  await writeFile(join(cwd, file), original);
  await writeFile(join(cwd, 'package.json'), '{"name":"boundary-test","private":true}\n');
  const prompt = join(folder, 'prompt.md');
  await writeFile(prompt, 'Change Original to Revised in the lesson title.');
  git(cwd, 'init', '-b', 'main');
  git(cwd, 'config', 'user.name', 'AgentShip fixture');
  git(cwd, 'config', 'user.email', 'agentship@example.test');
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-m', 'Trusted fixture');
  const baseSha = git(cwd, 'rev-parse', 'HEAD').trim();
  const steps = [
    { id: 'read-one', name: 'read', args: { filePath: path } },
    { id: 'edit-one', name: 'edit', args: { filePath: path, oldString: original, newString: edited } }
  ];
  let count = 0;
  let agentRequests = 0;
  const traffic = [];
  const result = await runOpenCode({ cwd, promptPath: prompt, stage, config, key: 'provider-test-secret', binary: process.env.OPENCODE_BIN,
    transport: async (_url, request) => {
      assert.equal(request.headers.authorization, 'Bearer provider-test-secret');
      assert.doesNotMatch(request.body, /agentship-test-canary|provider-test-secret/);
      const body = JSON.parse(request.body);
      traffic.push(body.messages);
      // A title or other auxiliary request can arrive before the tool loop.
      const hasTools = body.tools?.some(tool => tool.function?.name === 'read');
      return chatStream(hasTools ? steps[agentRequests++] : undefined, model.id, ++count);
    } });
  assert.equal(result.status, 'COMPLETED', JSON.stringify({ failure: result.failure, providerRequests: count, diagnostic: result.diagnostic }));
  assert.equal(agentRequests, 3);
  const toolReplies = traffic.map(messages => messages.filter(message => message.role === 'tool'));
  const diagnosis = JSON.stringify({ execution: result.diagnostic, toolReplies }).slice(-5500);
  assert.equal(await readFile(join(cwd, file), 'utf8'), edited, diagnosis);
  assert.ok(toolReplies.flat().some(message => JSON.stringify(message.content).includes('Original')), diagnosis);
  assert.equal(git(cwd, 'rev-parse', 'HEAD').trim(), baseSha);
  assert.equal(result.usage?.input, 32 * count);
  const patchPath = join(folder, 'candidate.patch');
  await writeFile(patchPath, git(cwd, 'diff', '--binary', baseSha));
  git(cwd, 'reset', '--hard', baseSha);
  const applied = applyCandidate({ cwd, patchPath, ticket: { ...ticket, baseSha } });
  assert.equal(applied.status, 'PATCH_OK');
  assert.deepEqual(applied.files, [file]);
});
