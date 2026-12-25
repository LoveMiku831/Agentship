import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modelSettings } from './model-policy.mjs';
import { createModelRelay, relayKey } from './opencode-relay.mjs';

export const opencodeVersion = '1.19.6';
const entry = fileURLToPath(new URL('./opencode-entry.mjs', import.meta.url));

export function buildOpenCodeConfig(model) {
  return {
    autoupdate: false, share: 'disabled', snapshot: false, formatter: false, lsp: false,
    enabled_providers: ['agentship'],
    provider: {
      agentship: {
        npm: '@ai-sdk/openai-compatible', name: 'AgentShip selected provider',
        options: { baseURL: 'http://127.0.0.1:17331/v1', apiKey: relayKey },
        models: { [model.id]: { name: model.id, tool_call: true, reasoning: model.capabilities.reasoning !== 'none',
          limit: { context: model.price.maxStandardInput, output: 8192 } } }
      }
    },
    permission: {
      '*': 'deny', read: 'allow', glob: 'allow', grep: 'allow', list: 'allow',
      edit: { '*': 'deny', 'apps/microlearn/src/**': 'allow' },
      bash: { '*': 'deny', 'git status': 'allow', 'git status *': 'allow',
        'git diff': 'allow', 'git diff *': 'allow', 'npm run lint': 'allow', 'npm run typecheck': 'allow' }
    }
  };
}

export function dockerArguments({ cwd, folder, binary, name, uid, model }) {
  const bind = (source, dest, writable = false) => ['--mount', `type=bind,src=${source},dst=${dest}${writable ? '' : ',readonly'}`];
  const dir = 'apps/microlearn/src';
  return ['run', '--rm', '--name', name, '--read-only', '--network', 'none', '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges', '--pids-limit', '256', '--memory', '2g',
    '--user', uid, '--tmpfs', '/tmp:exec,mode=1777', '--workdir', '/workspace',
    ...bind(cwd, '/workspace'), ...bind(join(cwd, dir), `/workspace/${dir}`, true),
    ...bind(folder, '/input'), ...bind(binary, '/tool/opencode'), ...bind(entry, '/tool/entry.mjs'),
    '--env', 'HOME=/tmp/home', '--env', 'XDG_CONFIG_HOME=/tmp/home/.config',
    '--env', 'OPENCODE_CONFIG=/input/opencode.json', '--env', 'OPENCODE_DISABLE_PROJECT_CONFIG=1',
    '--env', 'OPENCODE_DISABLE_DEFAULT_PLUGINS=1', '--env', 'OPENCODE_DISABLE_MODELS_FETCH=1',
    '--env', 'OPENCODE_DISABLE_AUTOUPDATE=1', '--env', 'OPENCODE_DISABLE_LSP_DOWNLOAD=1',
    '--env', 'OPENCODE_DISABLE_CLAUDE_CODE=1', '--env', 'OPENCODE_PURE=1',
    '--env', `AGENTSHIP_MODEL=agentship/${model.id}`, 'node:22-bookworm', 'node', '/tool/entry.mjs'];
}

function execute(args, name, timeout, diagnose, metrics) {
  return new Promise(resolveResult => {
    let pending = '';
    let failed = false;
    let finished = false;
    let timedOut = false;
    let diagnostic = '';
    const toolEvents = [];
    const child = spawn('docker', args, { stdio: ['ignore', 'pipe', diagnose ? 'pipe' : 'ignore'] });
    child.stderr?.setEncoding('utf8').on('data', part => { diagnostic = (diagnostic + part).slice(-2500); });
    const timer = setTimeout(() => {
      timedOut = true;
      spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore', timeout: 5000 });
      child.kill();
    }, timeout);
    child.stdout.setEncoding('utf8').on('data', part => {
      pending += part;
      const lines = pending.split('\n');
      pending = lines.pop();
      if (pending.length > 2_000_000) {
        failed = true;
        pending = '';
      }
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          if (event.type === 'tool_use') metrics?.tool(event.part?.state?.status);
          failed ||= event.type === 'error';
          if (diagnose && event.type === 'error') diagnostic = JSON.stringify(event.error ?? {}).slice(0, 2500);
          if (diagnose && event.type === 'tool_use' && toolEvents.length < 8) {
            const { tool, state } = event.part ?? {};
            toolEvents.push({ tool, status: state?.status, error: String(state?.error ?? '').slice(0, 500) });
          }
          finished ||= event.type === 'step_finish';
        } catch {
          // CLI logs and model text are never forwarded to Actions.
        }
      }
    });
    child.once('error', () => { failed = true; });
    child.once('close', code => {
      clearTimeout(timer);
      const error = timedOut ? 'CODER_TIMEOUT' : code === 0 && !failed && finished ? null : 'OPENCODE_FAILED';
      resolveResult({ error, diagnostic: diagnose ? { diagnostic, toolEvents } : undefined });
    });
  });
}

export async function runOpenCode({ cwd, promptPath, stage, key, binary, config, transport, metrics }) {
  const { provider, model } = modelSettings(stage, config);
  if (stage.backend !== 'opencode' || provider.protocol !== 'chat' || !key) throw new Error('OPENCODE_CONFIGURATION');
  if (process.platform !== 'linux' || !binary) throw new Error('OPENCODE_ISOLATION_UNAVAILABLE');
  const root = await realpath(cwd);
  const product = join(root, 'apps/microlearn/src');
  if (await realpath(product) !== product) throw new Error('OPENCODE_WORKSPACE');
  const bin = await realpath(resolve(binary));
  for (const path of [root, bin]) if (path.includes(',')) throw new Error('OPENCODE_WORKSPACE');
  const folder = await mkdtemp(join(tmpdir(), 'agentship-model-'));
  const name = `agentship-${randomUUID()}`;
  const deadline = AbortSignal.timeout(stage.timeoutMs);
  // Keep the diagnostic switch tied to the test transport, never the metrics wrapper.
  const relay = createModelRelay({ key, provider, model, stage, transport: metrics?.wrap(transport) ?? transport, signal: deadline });
  try {
    await mkdir(folder, { recursive: true });
    const socket = join(folder, 'relay.sock');
    await writeFile(join(folder, 'opencode.json'), JSON.stringify(buildOpenCodeConfig(model)));
    await writeFile(join(folder, 'prompt.md'), await readFile(promptPath));
    relay.server.listen(socket);
    await once(relay.server, 'listening');
    await chmod(socket, 0o600);
    const args = dockerArguments({ cwd: root, folder, binary: bin, name, uid: `${process.getuid()}:${process.getgid()}`, model });
    const outcome = await execute(args, name, stage.timeoutMs, Boolean(transport), metrics);
    const failure = outcome.error && (relay.failure() ?? outcome.error);
    const usage = relay.usage();
    return { status: failure ? 'FAILED' : 'COMPLETED', model: stage.model, provider: stage.provider, backend: stage.backend,
      usage, usageSource: usage ? 'provider_proxy' : 'unavailable', failure, diagnostic: outcome.diagnostic };
  } finally {
    relay.server.closeAllConnections();
    await new Promise(done => relay.server.close(done));
    await rm(folder, { recursive: true, force: true });
  }
}
