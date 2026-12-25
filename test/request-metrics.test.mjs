import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { test } from 'node:test';
import { requestMetrics } from '../scripts/request-metrics.mjs';
import { createModelRelay, relayKey } from '../scripts/opencode-relay.mjs';
import { modelSettings, stageFor } from '../scripts/model-policy.mjs';
import { requestPlan } from '../scripts/plan.mjs';

const ticket = { risk: 'product', allowedScope: ['apps/microlearn/src/'], complexity: 'medium' };

function capture(stage, attempt) {
  const events = [];
  const metrics = requestMetrics(stage, attempt, line => events.push(line));
  return { metrics, read() {
    assert.doesNotMatch(events.join(''), /test-private|https?:|Bearer|messages|authorization|prompt/i);
    return events.map(line => JSON.parse(line.slice('AGENTSHIP_METRIC_V1 '.length)));
  } };
}

test('a remote 429 is counted once, local rejections and subsequent short circuits never count', async t => {
  const { metrics, read } = capture('repair', 2);
  const stage = stageFor(ticket, 'repair', 2);
  const relay = createModelRelay({ ...modelSettings(stage), stage, key: 'test-private',
    transport: metrics.wrap(async () => new Response('test-private', { status: 429 })) });
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  t.after(() => new Promise(done => { relay.server.closeAllConnections(); relay.server.close(done); }));
  const send = model => fetch('http://127.0.0.1:' + relay.server.address().port + '/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + relayKey },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: 'test-private' }] })
  });
  assert.equal((await send('wrong')).status, 400);
  assert.equal((await send(stage.model)).status, 429);
  assert.equal((await send(stage.model)).status, 429);
  metrics.finish();
  assert.deepEqual(read().map(e => [e.event, e.http]), [['start', undefined], ['response', 429], ['end', undefined]]);
  assert.equal(read().at(-1).requests, 1);
  assert.equal(relay.usage(), null);
});

test('an HTTP success is independent of planning validity and token availability', async () => {
  const { metrics, read } = capture('plan', 1);
  const result = await requestPlan(ticket, stageFor(ticket, 'plan', 1), 'test-private', {
    paths: [], fetch: metrics.wrap(async () => Response.json({ choices: [] }))
  });
  metrics.finish();
  assert.equal(result.failure, 'PLAN_INCOMPLETE');
  assert.equal(result.usage, null);
  assert.equal(read()[1].http, 200);
});

test('concurrent calls preserve identity, errors, untouched bodies and redacted tool counts', async () => {
  const { metrics, read } = capture('code', 1);
  const error = new Error('test-private');
  const response = new Response('test-private');
  let resume;
  const fetcher = metrics.wrap(ok => ok ? new Promise(resolve => { resume = resolve; }) : Promise.reject(error));
  const pending = fetcher(true);
  await assert.rejects(fetcher(false), e => e === error);
  resume(response);
  assert.equal(await pending, response);
  assert.equal(await response.text(), 'test-private');
  for (const status of ['running', 'test-private', 'completed', 'error']) metrics.tool(status);
  metrics.finish();
  const events = read();
  assert.deepEqual(events.filter(e => e.event === 'response').map(e => [e.seq, e.http]), [[2, null], [1, 200]]);
  assert.ok(events.filter(e => e.event === 'response').every(e => e.headerMs >= 0));
  assert.deepEqual(events.at(-1), { stage: 'code', attempt: 1, event: 'end', requests: 2, toolsCompleted: 1, toolsFailed: 1 });
  assert.throws(() => requestMetrics('test-private', 1));
  const broken = requestMetrics('code', 1, () => { throw error; });
  assert.equal(await broken.wrap(() => response)(), response);
  broken.finish();
});
