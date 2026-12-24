import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { applyCandidate, git } from '../scripts/check-patch.mjs';
import { publishCandidate, startRepair, verifyCandidate } from '../scripts/agent-run.mjs';
import { repairAllowed } from '../scripts/quality.mjs';
import { normalizeTicket, policy } from '../scripts/ticket.mjs';

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'agentship-patch-'));
  t.after(() => rmSync(temp, { force: true, recursive: true }));
  const cwd = join(temp, 'repo');
  mkdirSync(join(cwd, 'app'), { recursive: true });
  git(cwd, 'init', '-b', 'main');
  git(cwd, 'config', 'core.autocrlf', 'false');
  git(cwd, 'config', 'user.name', 'AgentShip test');
  git(cwd, 'config', 'user.email', 'tester@example.test');
  const productPath = policy.scope.files[0] ?? `${policy.scope.directories[0]}fixture.ts`;
  for (const path of [productPath, 'app/original.mjs']) {
    mkdirSync(join(cwd, path, '..'), { recursive: true });
    writeFileSync(join(cwd, path), 'export const text = "original";\n');
  }
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-m', 'base');
  const baseSha = git(cwd, 'rev-parse', 'HEAD').trim();
  const patchPath = join(temp, 'candidate.patch');
  const ticket = normalizeTicket({
    jobId: 'manual-1', source: 'manual', baseSha, title: 'Change text',
    description: 'Change the product greeting', acceptance: ['Text updates'], complexity: 'simple'
  });
  function patch(change) {
    change();
    writeFileSync(patchPath, git(cwd, 'diff', '--binary', '--cached', baseSha));
    git(cwd, 'reset', '--hard', baseSha);
  }
  return { cwd, ticket, patchPath, productPath, patch };
}

test('mock candidate reaches verified local branch once; failed verification never publishes', async t => {
  const f = fixture(t);
  f.patch(() => {
    mkdirSync(join(f.cwd, f.productPath, '..'), { recursive: true });
    writeFileSync(join(f.cwd, f.productPath), 'export const text = "new";\n');
    git(f.cwd, 'add', '-A');
  });
  const failed = verifyCandidate(f.cwd, f.patchPath, f.ticket, () => ({ status: 1, stderr: 'Expected new headline' }));
  git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  let pulls = 0;
  let pushes = 0;
  let pr;
  const provider = {
    findPull: () => pr,
    mainSha: () => f.ticket.baseSha,
    branchTree: () => null,
    push(commit, branch) {
      git(f.cwd, 'branch', branch, commit);
      pushes++;
    },
    createPull() {
      pulls++;
      return pr = { number: 1, url: 'https://example.test/pr/1' };
    }
  };
  const args = { ...f, provider, runUrl: 'https://example.test/run/1' };
  await assert.rejects(() => publishCandidate({ ...args, verified: failed }), /no successful verification/);
  assert.equal(pulls, 0);
  const passed = verifyCandidate(f.cwd, f.patchPath, f.ticket, () => ({ status: 0 }));
  git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  assert.equal((await publishCandidate({ ...args, verified: passed })).number, 1);
  git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  await publishCandidate({ ...args, verified: passed });
  assert.equal(pushes, 1);
  assert.equal(pulls, 1);
  assert.equal(git(f.cwd, 'rev-parse', 'main').trim(), f.ticket.baseSha);
});

test('scope checks empty input, authorized text addition, outside paths, binary and modes', t => {
  const f = fixture(t);
  writeFileSync(f.patchPath, '');
  assert.equal(applyCandidate(f).status, 'NO_CHANGE');
  const outside = 'outside.mjs';
  f.patch(() => {
    writeFileSync(join(f.cwd, outside), 'export const outside = true;\n');
    git(f.cwd, 'add', '-A');
  });
  assert.throws(() => applyCandidate(f), /blocked/);
  git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  const scope = { ...policy.scope, directories: ['app/'] };
  const ticket = { ...f.ticket, allowedScope: ['app/'] };
  for (const [path, content, mode] of [
    ['app/new.mjs', 'export {};\n', null],
    ['app/binary.mjs', Buffer.from([1, 0, 2]), null],
    ['app/executable.mjs', 'export {};\n', '+x'],
    ['app/link.mjs', null, '120000']
  ]) {
    f.patch(() => {
      if (mode === '120000') {
        const blob = git(f.cwd, 'rev-parse', 'HEAD:app/original.mjs').trim();
        git(f.cwd, 'update-index', '--add', '--cacheinfo', mode, blob, path);
      } else {
        writeFileSync(join(f.cwd, path), content);
        git(f.cwd, 'add', '-A');
        if (mode) git(f.cwd, 'update-index', '--chmod=+x', path);
      }
    });
    const check = () => applyCandidate({ ...f, scope, ticket });
    if (path === 'app/new.mjs') assert.deepEqual(check().files, [path]);
    else assert.throws(check);
    git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  }
});

test('a failing product test repairs from the original candidate and verifies the new patch', t => {
  const f = fixture(t);
  const file = join(f.cwd, f.productPath);
  const quality = (_command, [, gate]) => gate === 'test' && !readFileSync(file, 'utf8').includes('corrected')
    ? { status: 1, stderr: 'The product fixture expects corrected text' } : { status: 0 };
  f.patch(() => {
    writeFileSync(file, 'export const text = "broken";\n');
    git(f.cwd, 'add', '-A');
  });
  const first = verifyCandidate(f.cwd, f.patchPath, f.ticket, quality);
  assert.equal(first.failure, 'QUALITY');
  git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  const directory = dirname(f.patchPath);
  writeFileSync(join(directory, 'prompt.md'), 'Product requirements');
  startRepair(f.cwd, directory, f.patchPath, first, f.ticket);
  assert.match(readFileSync(file, 'utf8'), /broken/);
  assert.match(readFileSync(join(directory, 'prompt.md'), 'utf8'), /expects corrected text/);
  f.patch(() => {
    writeFileSync(file, 'export const text = "corrected";\n');
    git(f.cwd, 'add', '-A');
  });
  const repaired = verifyCandidate(f.cwd, f.patchPath, f.ticket, quality);
  assert.equal(repaired.status, 'PASS');
  assert.notEqual(repaired.digest, first.digest);
  assert.equal(git(f.cwd, 'rev-parse', 'HEAD').trim(), f.ticket.baseSha);
});

test('whitespace is repairable only on the verified patch and must be fixed before publication', async t => {
  const f = fixture(t);
  const file = join(f.cwd, f.productPath);
  const directory = dirname(f.patchPath);
  const prompt = join(directory, 'prompt.md');
  const original = 'export const text = "candidate only";  \n \t// indent\n\n';
  const reset = () => git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  f.patch(() => {
    writeFileSync(file, original);
    git(f.cwd, 'add', '-A');
  });
  const first = verifyCandidate(f.cwd, f.patchPath, f.ticket, () => assert.fail('premature gate'));
  assert.equal(first.status, 'FAILED');
  assert.equal(first.gate, 'whitespace');
  assert.equal(first.failure, 'QUALITY');
  assert.deepEqual(first.files, [f.productPath]);
  assert.match(first.log, /:1: trailing whitespace\./);
  assert.match(first.log, /:2: space before tab in indent\./);
  assert.match(first.log, /new blank line at EOF/);
  assert.doesNotMatch(first.log, /candidate only/);
  assert.equal(repairAllowed(f.ticket, 'live', 1, first), true);
  assert.equal(repairAllowed(f.ticket, 'live', 3, first), false);
  reset();
  await assert.rejects(publishCandidate({ ...f, verified: { ...first, status: 'PASS' } }), /whitespace/);
  reset();
  writeFileSync(prompt, 'Original goal');
  for (const invalid of [{ digest: 'changed' }, { signature: 'changed' }, { gate: 'test' }, { failure: 'SCOPE' }]) {
    assert.throws(() => startRepair(f.cwd, directory, f.patchPath, { ...first, ...invalid }, f.ticket),
      /REPAIR_BASE_MISMATCH/);
    reset();
  }
  assert.equal(readFileSync(prompt, 'utf8'), 'Original goal');
  startRepair(f.cwd, directory, f.patchPath, { ...first, log: 'untrusted replacement' }, f.ticket);
  assert.equal(readFileSync(file, 'utf8'), original);
  assert.match(readFileSync(prompt, 'utf8'), /trailing whitespace/);
  assert.doesNotMatch(readFileSync(prompt, 'utf8'), /untrusted replacement|candidate only/);
  f.patch(() => {
    writeFileSync(file, 'export const text = "candidate only";\n\t// indent\n');
    git(f.cwd, 'add', '-A');
  });
  const gates = [];
  const repaired = verifyCandidate(f.cwd, f.patchPath, f.ticket, (_, [, gate]) => {
    gates.push(gate);
    return { status: 0 };
  });
  assert.deepEqual(gates, ['lint', 'typecheck', 'test', 'build']);
  assert.equal(repaired.status, 'PASS');
  assert.notEqual(repaired.digest, first.digest);
});

test('whitespace never masks an out-of-scope file, unsafe mode, binary, deletion or conflict marker', t => {
  const f = fixture(t);
  for (const kind of ['outside', 'executable', 'binary', 'delete', 'conflict']) {
    f.patch(() => {
      const path = f.productPath.replace('fixture.ts', 'other.ts');
      writeFileSync(join(f.cwd, path), 'export const other = 1; \n');
      if (kind === 'outside') writeFileSync(join(f.cwd, 'outside.ts'), 'export {};\n');
      if (kind === 'binary') writeFileSync(join(f.cwd, f.productPath), Buffer.from([0, 1]));
      if (kind === 'delete') rmSync(join(f.cwd, f.productPath));
      if (kind === 'conflict') writeFileSync(join(f.cwd, f.productPath), '<<<<<<< HEAD\n');
      git(f.cwd, 'add', '-A');
      if (kind === 'executable') git(f.cwd, 'update-index', '--chmod=+x', path);
    });
    const result = verifyCandidate(f.cwd, f.patchPath, f.ticket, () => assert.fail('unsafe gate'));
    assert.equal(result.failure, 'SCOPE', kind);
    assert.equal(repairAllowed(f.ticket, 'live', 1, result), false);
    assert.equal(result.log, undefined);
    git(f.cwd, 'reset', '--hard', f.ticket.baseSha);
  }
});
