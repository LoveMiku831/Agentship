import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { validateSecret } from '../scripts/setup-secrets.mjs';

const target = { account_id: 'a'.repeat(32), page: 'sample', vars: {
  LINEAR_PROJECT_ID: 'project', LINEAR_TEAM_ID: 'lm', AGENTSHIP_PAGES_URL: 'https://sample.pages.dev'
} };

test('secret bootstrap defaults to preview and refuses piped input in apply mode', () => {
  for (const args of [[], ['--apply']]) {
    const run = spawnSync(process.execPath, ['scripts/setup-secrets.mjs', ...args], { input: 'private-canary', encoding: 'utf8' });
    assert.equal(run.status, args.length ? 1 : 0);
    assert.doesNotMatch(run.stdout + run.stderr, /private-canary/);
  }
});

test('runtime credentials are checked only at their own service and cannot follow redirects', async () => {
  const github = 'github_pat_' + 'fictional-value';
  const linear = 'lin_api_' + 'fictional-value';
  const cloudflare = 'fixture-pages-value';
  const calls = [];
  const mock = async (url, options) => {
    assert.equal(options.redirect, 'error');
    const header = options.headers.authorization;
    calls.push(new URL(url).hostname);
    if (header === linear) {
      assert.equal(url, 'https://api.linear.app/graphql');
      return Response.json({ data: { project: { id: 'project', teams: { nodes: [{ id: 'lm' }] } } } });
    }
    if (header === `Bearer ${github}`) {
      assert.ok(url.startsWith('https://api.github.com/repos/LoveMiku831/Agentship/'));
      return Response.json({ state: 'active', path: '.github/workflows/agentship.yml' });
    }
    assert.equal(header, `Bearer ${cloudflare}`);
    assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${target.account_id}/pages/projects/sample`);
    return Response.json({ success: true, result: { production_branch: 'main', subdomain: 'sample.pages.dev' } });
  };
  await validateSecret('GITHUB_DISPATCH_TOKEN', github, target, mock);
  await validateSecret('LINEAR_API_KEY', linear, target, mock);
  await validateSecret('CLOUDFLARE_API_TOKEN', cloudflare, target, mock);
  await validateSecret('LINEAR_WEBHOOK_SECRET', 'fixture-signature-only', target, mock);
  await assert.rejects(validateSecret('CLOUDFLARE_API_TOKEN', github, target, mock));
  await assert.rejects(validateSecret('LINEAR_WEBHOOK_SECRET', linear, target, mock));
  assert.deepEqual(calls, ['api.github.com', 'api.github.com', 'api.github.com', 'api.linear.app', 'api.cloudflare.com']);
  await assert.rejects(validateSecret('LINEAR_API_KEY', linear, { ...target,
    vars: { ...target.vars, LINEAR_TEAM_ID: 'other' } }, mock), /Wrong project/);
});
