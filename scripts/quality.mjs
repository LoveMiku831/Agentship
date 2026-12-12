import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { hash } from './ticket.mjs';
import { stageFor } from './models.mjs';

const gates = [
  { name: 'lint', failure: 'LINT' },
  { name: 'typecheck', failure: 'QUALITY' },
  { name: 'test', failure: 'QUALITY' },
  { name: 'build', failure: 'QUALITY' }
];
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runGate(cwd, gate) {
  const options = { cwd, encoding: 'utf8', timeout: 140_000, maxBuffer: 3_000_000 };
  if (process.env.GITHUB_ACTIONS === 'true') {
    // The candidate can write only inside the disposable, networkless container.
    return spawnSync('docker', [
      'run', '--rm', '--read-only', '--network', 'none', '--cap-drop', 'ALL',
      '--security-opt', 'no-new-privileges', '--pids-limit', '512', '--memory', '3g',
      '--user', '1001:1001', '--tmpfs', '/tmp:exec,mode=1777',
      '--mount', `type=bind,src=${cwd},dst=/source,readonly`, '--env', 'HOME=/tmp/home',
      'node:22-bookworm', 'bash', '-c',
      'set -eu; mkdir -p /tmp/checkout /tmp/home; cp -R /source/. /tmp/checkout; cd /tmp/checkout; exec npm run "$1"',
      'agentship-check', gate
    ], options);
  }
  if (process.platform === 'win32') return spawnSync(`npm.cmd run ${gate}`, [], { ...options, shell: true });
  return spawnSync(npmCommand, ['run', gate], options);
}

function lastLines(raw, cwd) {
  return raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replaceAll(cwd, '.')
    .replace(/\/tmp\/checkout\//g, '').split(/\r?\n/)
    .filter(line => !/duration_ms|Start at\s+\d|Duration\s+[\d.]+|^\s*$/.test(line))
    .slice(-38).join('\n').slice(-4000);
}

export function checkQuality(cwd, run = (_command, args) => runGate(cwd, args[1])) {
  for (const gate of gates) {
    const result = run(npmCommand, ['run', gate.name]);
    const raw = [result.stdout, result.stderr].filter(Boolean).join('\n');
    if (process.env.GITHUB_ACTIONS === 'true' && raw) {
      const marker = randomUUID();
      console.log(`::stop-commands::${marker}\n${raw}\n::${marker}::`);
    }
    if (result.status === 0) continue;
    const infrastructure = result.error || result.signal || result.status == null ||
      [125, 126, 127].includes(result.status) || /npm error Missing script:|docker: Error response from daemon/i.test(raw);
    const log = lastLines(raw, cwd);
    // Remove variable timing fragments so the same diagnostic compares equal.
    const stable = log.replace(/\b\d+(?:\.\d+)?(?:ms|s)\b/g, '<duration>');
    return {
      status: 'FAILED', failure: infrastructure ? 'ENVIRONMENT' : gate.failure, exitCode: result.status ?? 1,
      gate: gate.name, signature: hash(`${gate.name}\n${stable}`), log
    };
  }
  return { status: 'PASS', exitCode: 0 };
}

export function repairAllowed(ticket, mode, attempt, previous) {
  if (mode === 'smoke' || previous?.status !== 'FAILED' || previous.failure !== 'QUALITY') return false;
  const route = stageFor(ticket, 'repair', attempt);
  return Boolean(route && (!previous.repeated || route.model !== previous.model ||
    (previous.provider && route.provider !== previous.provider)));
}
