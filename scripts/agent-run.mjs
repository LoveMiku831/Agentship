import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyCandidate, git, PatchWhitespaceError } from './check-patch.mjs';
import { validJobId } from './ticket.mjs';
import { identity, outputs, planRun, prepareRun, readJson, reserveStage, selectedStage, settleStage, workerCall, writeJson } from './control-plane.mjs';
import { activePolicyFingerprint } from './model-policy.mjs';
import { runOpenCode } from './opencode-runner.mjs';
import { requestPlan } from './plan.mjs';
import { requestMetrics } from './request-metrics.mjs';
import { checkQuality, repairAllowed } from './quality.mjs';

function inspectCandidate(cwd, patchPath, ticket) {
  try {
    return applyCandidate({ cwd, patchPath, ticket });
  } catch (error) {
    if (error instanceof PatchWhitespaceError) return error.result;
    return { status: 'FAILED', failure: 'SCOPE', exitCode: 1 };
  }
}

export function verifyCandidate(cwd, patchPath, ticket, run) {
  const patch = inspectCandidate(cwd, patchPath, ticket);
  if (patch.status !== 'PATCH_OK') return patch;
  return { ...patch, ...checkQuality(cwd, run) };
}

export function startRepair(cwd, directory, candidate, previous, ticket) {
  const checked = inspectCandidate(cwd, candidate, ticket);
  const format = previous.gate === 'whitespace';
  const matches = format
    ? checked.gate === 'whitespace' && checked.signature === previous.signature
    : checked.status === 'PATCH_OK';
  if (!matches || checked.digest !== previous.digest || previous.status !== 'FAILED' || previous.failure !== 'QUALITY') {
    throw new Error('REPAIR_BASE_MISMATCH');
  }
  const template = readFileSync(new URL('../prompts/repair.md', import.meta.url), 'utf8');
  appendFileSync(join(directory, 'prompt.md'), `\n${template}\n${JSON.stringify({
    gate: previous.gate, signature: previous.signature, diagnostic: (format ? checked.log : previous.log).slice(-4000)
  })}\n`);
}

export async function publishCandidate({ cwd, patchPath, ticket, verified, provider, runUrl, details }) {
  if (verified.status !== 'PASS' || !validJobId(ticket.jobId)) throw new Error('Candidate has no successful verification');
  const checked = applyCandidate({ cwd, patchPath, ticket });
  if (checked.status !== 'PATCH_OK' || checked.digest !== verified.digest) throw new Error('Candidate changed after verification');
  const branch = `agent/${ticket.jobId}`;
  const existing = await provider.findPull(branch);
  if (existing) return existing;
  if (await provider.mainSha() !== ticket.baseSha) throw new Error('STALE_BASE');
  const remoteTree = await provider.branchTree(branch);
  const tree = git(cwd, 'write-tree').trim();
  if (remoteTree && (remoteTree.tree !== tree || remoteTree.base !== ticket.baseSha)) throw new Error('BRANCH_EXISTS');
  if (!remoteTree) {
    const commit = git(cwd, '-c', 'user.name=github-actions[bot]', '-c',
      'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit-tree', tree, '-p', ticket.baseSha, '-m', 'AgentShip: implement product ticket').trim();
    try {
      await provider.push(commit, branch);
    } catch (error) {
      const competing = await provider.branchTree(branch);
      if (competing?.tree !== tree || competing.base !== ticket.baseSha) throw error;
    }
  }
  const body = [
    'Automated product candidate. Human review and merge required.',
    `Ticket: ${ticket.identifier.replace(/[^a-zA-Z0-9-]/g, '')}`,
    'Acceptance:', ...ticket.acceptance.map(line => `- ${escapeMarkdown(line)}`),
    `Verification: lint, typecheck, unit tests, build (exit ${verified.exitCode})`,
    `Model and cost: ${details ?? 'configured coder; usage unknown'}`, `Run: ${runUrl}`
  ].join('\n\n');
  try {
    return await provider.createPull(branch, `AgentShip: ${ticket.title.replace(/[\r\n]/g, ' ').slice(0, 150)}`, body);
  } catch (error) {
    const competing = await provider.findPull(branch);
    if (competing) return competing;
    throw error;
  }
}

function escapeMarkdown(value) {
  return value.replace(/[<>&@`\[\]]/g, char => `&#${char.charCodeAt(0)};`).replace(/\n/g, ' ');
}

function github(cwd, repo) {
  const gh = (...args) => execFileSync('gh', args, { cwd, encoding: 'utf8' });
  const api = endpoint => JSON.parse(gh('api', `repos/${repo}/${endpoint}`));
  return {
    findPull(branch) {
      const params = new URLSearchParams({ state: 'all', base: 'main', head: `${repo.split('/')[0]}:${branch}` });
      const [pr] = api(`pulls?${params}`);
      return pr && { number: pr.number, url: pr.html_url, state: pr.merged_at ? 'merged' : pr.state };
    },
    mainSha: () => api('git/ref/heads/main').object.sha,
    branchTree(branch) {
      if (!git(cwd, 'ls-remote', 'origin', `refs/heads/${branch}`).trim()) return null;
      const commit = api(`commits/${branch}`);
      return { tree: commit.commit.tree.sha, base: commit.parents[0]?.sha };
    },
    push(commit, branch) {
      gh('auth', 'setup-git');
      git(cwd, 'push', 'origin', `${commit}:refs/heads/${branch}`);
    },
    createPull(branch, title, body) {
      const pr = JSON.parse(gh('api', '--method', 'POST', `repos/${repo}/pulls`,
        '-f', `head=${branch}`, '-f', 'base=main', '-f', `title=${title}`, '-f', `body=${body}`));
      return { number: pr.number, url: pr.html_url, state: pr.state };
    }
  };
}

async function main() {
  const [, , command, directoryArg, patchArg] = process.argv;
  const directory = resolve(directoryArg ?? '.');
  const cwd = process.cwd();
  const env = process.env;
  if (command === 'prepare') {
    outputs(await prepareRun(env, directory));
    return;
  }
  if (command === 'plan') {
    const result = await planRun(env, directory, {
      async planner(ticket, spec, key) {
        const metrics = requestMetrics('plan', 1);
        try {
          return await requestPlan(ticket, spec, key, { fetch: metrics.wrap() });
        } finally {
          metrics.finish();
        }
      }
    });
    outputs({ state: result.state, reason: result.reason ?? '', planned: result.planned ?? false });
    return;
  }
  if (command === 'authorize') {
    const stage = env.STAGE ?? 'code';
    const attempt = Number(env.ATTEMPT ?? '1');
    const { run, ticket, spec } = selectedStage(directory, stage, attempt);
    if (run.mode !== 'mock' && env.HAS_MODEL_KEY !== 'true') {
      outputs({ authorized: false, reason: 'MODEL_SECRET_MISSING' });
      return;
    }
    if (stage === 'repair' && !repairAllowed(ticket, run.mode, attempt, readJson(resolve(patchArg)))) {
      outputs({ authorized: false, reason: 'REPAIR_NOT_ALLOWED' });
      return;
    }
    let result;
    try {
      result = await reserveStage(env, directory, stage, attempt);
    } catch (error) {
      if (error.message !== 'POLICY_MISMATCH') throw error;
      result = { authorized: false, reason: 'POLICY_MISMATCH' };
    }
    outputs({ authorized: result.authorized, reason: result.reason ?? '', model: result.model ?? '',
      provider: result.provider ?? '', effort: result.effort ?? '', backend: result.backend ?? '',
      timeout: Math.ceil((spec?.timeoutMs ?? 60_000) / 60_000), policyHash: activePolicyFingerprint });
    return;
  }
  if (command === 'opencode' || command === 'settle-coding') {
    const stage = env.STAGE ?? 'code';
    const attempt = Number(env.ATTEMPT ?? '1');
    const { run, spec } = selectedStage(directory, stage, attempt);
    if (run.mode !== 'live' || !run.claimed || spec?.backend !== 'opencode' ||
        env.AUTHORIZED_POLICY_HASH !== activePolicyFingerprint) throw new Error('STAGE_POLICY_MISMATCH');
    if (command === 'settle-coding') {
      const result = readJson(resolve(patchArg));
      if (result.provider !== spec.provider || result.model !== spec.model || result.backend !== spec.backend ||
          result.policyHash !== activePolicyFingerprint) throw new Error('EXECUTION_POLICY_MISMATCH');
      await settleStage(env, run.jobId, stage, attempt, result.usage, result.usageSource);
      return;
    }
    const metrics = requestMetrics(stage, attempt);
    const result = await runOpenCode({ cwd, promptPath: join(directory, 'prompt.md'), stage: spec,
      key: env.MODEL_API_KEY, binary: env.OPENCODE_BIN, metrics }).finally(() => metrics.finish());
    writeJson(resolve(patchArg), { ...result, policyHash: activePolicyFingerprint });
    outputs({ completed: result.status === 'COMPLETED', execution: true, reason: result.failure ?? '' });
    console.log(JSON.stringify({ status: result.status, failure: result.failure }));
    return;
  }
  if (command === 'report') {
    const jobId = env.CLAIMED_JOB_ID;
    if (!validJobId(jobId)) throw new Error('REPORT_JOB_ID');
    const prNumber = env.PR_NUMBER ? Number(env.PR_NUMBER) : undefined;
    const run = identity(env);
    await workerCall(env, `/internal/jobs/${jobId}/result`, {
      ...run, prNumber, status: env.RESULT_STATUS, errorCode: env.RESULT_ERROR || undefined,
      firstPass: env.FIRST_VERIFICATION === 'PASS' ? true : env.FIRST_VERIFICATION === 'FAILED' ? false : undefined,
      eventId: `${run.runId}:${run.runAttempt}:result`
    });
    return;
  }
  const ticket = readJson(join(directory, 'ticket.json'));
  const patchPath = resolve(patchArg ?? join(directory, 'candidate.patch'));
  if (command === 'export') {
    git(cwd, 'add', '-A');
    writeFileSync(patchPath, git(cwd, 'diff', '--cached', '--binary', '--no-ext-diff', ticket.baseSha, '--'));
  } else if (command === 'mock') {
    writeFileSync(join(cwd, 'apps/microlearn/src/agentship-mock.ts'), 'export const agentShipMock = true;\n');
  } else if (command === 'repair-start') {
    startRepair(cwd, directory, patchPath, readJson(resolve(process.argv[5])), ticket);
  } else if (command === 'verify') {
    const result = verifyCandidate(cwd, patchPath, ticket);
    const previous = process.argv[5] ? readJson(resolve(process.argv[5])) : null;
    result.repeated = Boolean(result.signature && previous?.signature === result.signature);
    result.model = env.CODER_MODEL ?? null;
    result.provider = env.CODER_PROVIDER ?? null;
    writeJson(join(directory, 'check-result.json'), result);
    outputs({ status: result.status, failure: result.failure ?? '' });
    console.log(JSON.stringify({ status: result.status, failure: result.failure, exitCode: result.exitCode }));
    if (result.status === 'FAILED') process.exitCode = 1;
  } else if (command === 'publish') {
    const result = await publishCandidate({ cwd, patchPath, ticket,
      verified: readJson(join(directory, 'check-result.json')), provider: github(cwd, env.GITHUB_REPOSITORY),
      details: env.CODER_MODEL ? `${env.CODER_PROVIDER || 'openai'}/${env.CODER_MODEL}; usage tracked by D1` : undefined,
      runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` });
    writeJson(join(directory, 'pull-result.json'), result);
    outputs({ pr: result.number });
  } else {
    throw new Error('Unknown AgentShip command');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
