import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyCandidate, git } from './check-patch.mjs';
import { normalizeTicket, policy, validJobId } from './ticket.mjs';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const save = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2));
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export function prepareManual(env, directory) {
  const ticket = normalizeTicket({
    jobId: `manual-${env.GITHUB_RUN_ID}`, source: 'manual', baseSha: env.GITHUB_SHA,
    title: env.TASK_TITLE, description: env.TASK_DESCRIPTION || env.TASK_TITLE,
    acceptance: env.TASK_ACCEPTANCE || 'All quality gates pass.',
    complexity: env.TASK_COMPLEXITY || 'simple'
  });
  mkdirSync(directory, { recursive: true });
  save(join(directory, 'ticket.json'), ticket);
  writeFileSync(join(directory, 'prompt.md'), readFileSync('prompts/code.md', 'utf8') + '\n' + JSON.stringify(ticket));
  return ticket;
}

export function verifyCandidate(cwd, patchPath, ticket, run = (command, args) =>
  spawnSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' })) {
  let patch;
  try {
    patch = applyCandidate({ cwd, patchPath, ticket });
  } catch {
    return { status: 'FAILED', failure: 'SCOPE', exitCode: 1 };
  }
  if (patch.status === 'NO_CHANGE') return patch;
  const result = run(npmCommand, ['run', 'check']);
  const status = result.error || result.signal ? 'ENVIRONMENT' : 'QUALITY';
  const log = [result.stdout, result.stderr].filter(Boolean).join('\n').split(/\r?\n/).slice(-40).join('\n').slice(-4000);
  return {
    ...patch, status: result.status === 0 ? 'PASS' : 'FAILED', exitCode: result.status ?? 1,
    ...(result.status === 0 ? {} : { failure: status, log })
  };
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
    `Verification: npm run check (exit ${verified.exitCode})`,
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
    const ticket = prepareManual(env, directory);
    const values = { model: policy.models.cheap, effort: policy.models.cheapEffort, risk: ticket.risk };
    if (env.GITHUB_OUTPUT) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(env.GITHUB_OUTPUT, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(''));
    }
    return;
  }
  const ticket = json(join(directory, 'ticket.json'));
  const patchPath = resolve(patchArg ?? join(directory, 'candidate.patch'));
  if (command === 'export') {
    git(cwd, 'add', '-A');
    writeFileSync(patchPath, git(cwd, 'diff', '--cached', '--binary', '--no-ext-diff', ticket.baseSha, '--'));
  } else if (command === 'verify') {
    const result = verifyCandidate(cwd, patchPath, ticket);
    save(join(directory, 'check-result.json'), result);
    console.log(JSON.stringify({ status: result.status, failure: result.failure, exitCode: result.exitCode }));
    if (result.status === 'FAILED') process.exitCode = 1;
  } else if (command === 'publish') {
    const result = await publishCandidate({ cwd, patchPath, ticket,
      verified: json(join(directory, 'check-result.json')), provider: github(cwd, env.GITHUB_REPOSITORY),
      runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` });
    save(join(directory, 'pull-result.json'), result);
  } else {
    throw new Error('Unknown AgentShip command');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
