import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { greeting } from '../app/greeting.mjs';

// Verify both the intended copy and the demo's rendering contract.
test('headline is the expected greeting', () => assert.equal(greeting, 'Hello AgentShip'));
test('page uses textContent to render the headline', () => {
  const page = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(page, /textContent\s*=\s*greeting/);
});
