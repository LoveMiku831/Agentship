import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { selectRoute } from '../scripts/model-policy.mjs';
import { checkQuality, repairAllowed } from '../scripts/quality.mjs';

const ticket = { complexity: 'simple', risk: 'product', allowedScope: ['apps/microlearn/src/'] };
const failTest = (label, elapsed, seen = []) => checkQuality('repo', (_command, [, gate]) => {
  seen.push(gate);
  return gate === 'test' ? { status: 1, stderr: `Expected ${label}\nDuration ${elapsed}ms` } : { status: 0 };
});

test('a first pass runs the four quality gates and never schedules repair', () => {
  const gates = [];
  const checked = checkQuality('repo', (_command, [, gate]) => {
    gates.push(gate);
    return { status: 0 };
  });
  assert.deepEqual(gates, ['lint', 'typecheck', 'test', 'build']);
  assert.equal(checked.status, 'PASS');
  assert.equal(repairAllowed(ticket, 'live', 1, checked), false);
});

test('repeated business failure can escalate once and the second repair is a hard limit', () => {
  const seen = [];
  const first = failTest('new heading', 3, seen);
  const repeated = failTest('new heading', 48);
  assert.deepEqual(seen, ['lint', 'typecheck', 'test']);
  assert.equal(first.signature, repeated.signature);
  assert.notEqual(first.signature, failTest('a different heading', 3).signature);
  const initial = { ...first, model: selectRoute(ticket).code.model };
  assert.equal(repairAllowed(ticket, 'live', 1, initial), true);
  assert.equal(repairAllowed(ticket, 'live', 1, { ...initial, repeated: true }), false);
  assert.equal(repairAllowed(ticket, 'live', 2, { ...initial, repeated: true }), true);
  assert.equal(repairAllowed(ticket, 'live', 3, repeated), false);
  assert.equal(repairAllowed({ ...ticket, complexity: 'complex' }, 'live', 2, repeated), false);
});

test('authorization, environment, lint and scope failures never request model repair', () => {
  const missing = checkQuality('repo', () => ({ status: 127 }));
  assert.equal(missing.failure, 'ENVIRONMENT');
  assert.equal(checkQuality('repo', () => ({ status: 1 })).failure, 'LINT');
  for (const failure of ['SCOPE', 'ENVIRONMENT', 'LINT', 'BLOCKED_BUDGET']) {
    assert.equal(repairAllowed(ticket, 'live', 1, { status: 'FAILED', failure }), false);
  }
  assert.equal(repairAllowed(ticket, 'smoke', 1, failTest('heading', 6)), false);
});
