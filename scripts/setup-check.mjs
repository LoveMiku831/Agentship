import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { workerCall } from './control-plane.mjs';
import { activeModelSecrets } from './model-cli.mjs';

function command(bin, args, options = {}) {
  const result = spawnSync(bin, args, {
    encoding: 'utf8', timeout: 15_000, windowsHide: true,
    shell: options.shell ?? false, env: { ...process.env, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' }
  });
  return result.status === 0 ? result.stdout.trim() : null;
}

function cliVersion(bin) {
  const raw = process.platform === 'win32' ? command(`${bin} --version`, [], { shell: true }) : command(bin, ['--version']);
  return raw?.match(/\d+\.\d+\.\d+/)?.[0] ?? 'unavailable';
}

function gitRepository() {
  const remote = command('git', ['remote', 'get-url', 'origin']) ?? '';
  try {
    const url = new URL(remote.replace(/^git@github\.com:/, 'https://github.com/'));
    if (url.hostname !== 'github.com') return null;
    const path = url.pathname.replace(/^\//, '').replace(/\.git$/, '');
    return /^[\w.-]+\/[\w.-]+$/.test(path) ? path : null;
  } catch {
    return null;
  }
}

function names(scope, kind, repo) {
  const args = [kind, 'list', '--repo', repo, '--json', 'name'];
  if (scope) args.push('--env', scope);
  const result = command('gh', args);
  if (!result) return null;
  try {
    return new Set(JSON.parse(result).map(item => item.name));
  } catch {
    return null;
  }
}

const env = process.env;
const option = process.argv[2];
if (option && (option !== '--write' || process.argv.length !== 3)) throw new Error('Use --write or no arguments');
const repo = gitRepository();
const gh = cliVersion('gh');
const ghLogin = gh !== 'unavailable' && command('gh', ['auth', 'status']) !== null;
const tools = {
  Node: process.versions.node, npm: cliVersion('npm'), Git: cliVersion('git'), gh,
  Codex: cliVersion('codex'),
  Wrangler: existsSync('node_modules/wrangler/package.json') ? JSON.parse(readFileSync('node_modules/wrangler/package.json', 'utf8')).version : 'unavailable'
};
const states = [
  ['GitHub repository', repo ?? 'unavailable'],
  ['gh session', ghLogin ? 'available' : 'not verified'],
  ['GitHub environment agentship-control / AGENTSHIP_INTERNAL_TOKEN', 'not verified'],
  ['GitHub environment pages-production / CLOUDFLARE_API_TOKEN', 'not verified']
];
let variables = null;
let repositorySecrets = null;
if (ghLogin && repo) {
  for (const [index, scope, name] of [
    [2, 'agentship-control', 'AGENTSHIP_INTERNAL_TOKEN'], [3, 'pages-production', 'CLOUDFLARE_API_TOKEN']
  ]) {
    const present = names(scope, 'secret', repo);
    states[index][1] = present ? (present.has(name) ? 'present' : 'missing') : 'not verified';
  }
  variables = names(null, 'variable', repo);
  repositorySecrets = names(null, 'secret', repo);
}
for (const secret of activeModelSecrets()) {
  states.push([`GitHub repository ${secret}`, repositorySecrets ? (repositorySecrets.has(secret) ? 'present' : 'missing') : 'not verified']);
}
for (const name of [
  'AGENTSHIP_WORKER_URL', 'AGENTSHIP_PAGES_URL', 'AGENTSHIP_PAGES_PROJECT', 'CLOUDFLARE_ACCOUNT_ID',
  'AGENTSHIP_D1_DATABASE_ID', 'LINEAR_TEAM_ID', 'LINEAR_PROJECT_ID', 'LINEAR_READY_STATE_ID', 'LINEAR_READY_LABEL_ID',
  'LINEAR_API_KEY', 'LINEAR_WEBHOOK_SECRET', 'GITHUB_DISPATCH_TOKEN', 'AGENTSHIP_INTERNAL_TOKEN'
]) {
  const state = env[name] ? 'present in local environment' :
    variables?.has(name) ? 'GitHub variable present' : 'not visible locally';
  states.push([name, state]);
}
let healthy = 'not verified';
if (env.AGENTSHIP_WORKER_URL) {
  try {
    const origin = new URL(env.AGENTSHIP_WORKER_URL);
    if (origin.protocol === 'https:' || (origin.protocol === 'http:' && origin.hostname === '127.0.0.1')) {
      const response = await fetch(new URL('/health', origin), { signal: AbortSignal.timeout(8000), redirect: 'error' });
      healthy = response.ok && (await response.json()).ok === true ? 'available' : 'unhealthy';
    }
  } catch {
    healthy = 'unreachable';
  }
}
states.push(['Worker health', healthy]);
let ledger = 'not verified';
if (healthy === 'available' && env.AGENTSHIP_INTERNAL_TOKEN) {
  try {
    await workerCall(env, '/internal/summary');
    ledger = 'available';
  } catch {
    ledger = 'unavailable';
  }
}
states.push(['Authenticated ledger', ledger]);

const body = [
  '# 外部配置预检',
  '',
  '此表由 npm run setup:check -- --write 生成。未验证表示当前环境未能确认远端设置。',
  '',
  '| 项目 | 结果 |',
  '| --- | --- |',
  ...Object.entries(tools).concat(states).map(([label, value]) => `| ${label} | ${value} |`),
  '',
  '需要的人工操作见 [HUMAN_ACTIONS](../HUMAN_ACTIONS.md)。部署步骤见 [setup](../setup.md)。',
  ''
].join('\n');
if (option === '--write') {
  mkdirSync(join('docs', 'delivery'), { recursive: true });
  writeFileSync(join('docs', 'delivery', 'EXTERNAL_SETUP.md'), body);
}
console.log(body);
