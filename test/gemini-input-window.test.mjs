import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geminiInputWindow } from '../scripts/gemini-input-window.mjs';

test('the minimum interval holds for concurrent starts and wakeups', () => {
  const reserve = geminiInputWindow();
  for (let i = 0; i < 12; i++) {
    const now = i * 5000;
    assert.equal(reserve(now, 1000).wait, 0);
    assert.equal(reserve(now, 1000).wait, 5000);
    assert.equal(reserve(now + 4999, 1000).wait, 1);
  }
});

test('large prompts wait for input capacity even below the request limit', () => {
  const reserve = geminiInputWindow();
  for (let i = 0; i < 7; i++) reserve(i * 5000, 40000).observe(30000);
  assert.equal(reserve(35000, 60000).wait, 25000);
  assert.equal(reserve(59999, 60000).wait, 1);
  assert.equal(reserve(60000, 60000).wait, 0);
  assert.equal(reserve(60000, 60000).wait, 5000);
});

test('missing usage retains weight and late usage updates only its original slot', () => {
  const reserve = geminiInputWindow();
  const first = reserve(0, 200000);
  const second = reserve(5000, 200000);
  second.observe(null);
  first.observe(101000);
  assert.equal(reserve(10000, 20000).wait, 50000);
  assert.equal(reserve(60000, 220000).wait, 0);
  first.observe(500000);
  assert.equal(reserve(65000, 200000).wait, 0);
});

test('one large estimate gets a separate window without blocking new stages', () => {
  const reserve = geminiInputWindow();
  assert.equal(reserve(0, 600000).wait, 0);
  assert.equal(reserve(5000, 100).wait, 55000);
  assert.equal(reserve(60000, 100).wait, 0);
  assert.equal(geminiInputWindow()(0, 100).wait, 0);
});
